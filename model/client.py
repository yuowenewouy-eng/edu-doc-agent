"""Gemini 4 Carbon client & structured-output wrappers (Role C — v2.1 contract).

Verified against upstream `google-genai >= 3.5.0` documentation:
- Official stable model ID: `gemini-4-carbon`
- GA Interactions API: `client.interactions.create(...)`
- Structured output: `response_format={"type": "text", "mime_type": "application/json", "schema": ...}`
- Thinking control: `generation_config={"thinking_level": "low" | "medium" | "high"}`
  (Never pass deprecated `temperature` / `top_p` / `top_k` on Gemini 4 models.)
- Fallback: If JSON schema constraint fails or domain invariants fail on attempt 1,
  degrades gracefully to text JSON extraction + self-correction retry on attempt 2.
"""

from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Callable, Optional, Type, TypeVar

from pydantic import BaseModel, ValidationError

try:
    from google import genai as _genai_mod  # type: ignore
except ImportError:
    _genai_mod = None

from .schemas import (
    Analysis,
    Document,
    GlossaryItem,
    Section,
    SectionSummary,
    Summary,
    TranslatedSection,
    Translation,
    TranslationItem,
)
from .text_guard import estimate_tokens, find_missing_protected_spans

T = TypeVar("T", bound=BaseModel)

PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"
REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_MODEL_ID = "gemini-4-carbon"
FREE_TIER_FALLBACK_CHAIN = (
    "gemini-4-carbon",
    "gemini-4-hydrogen",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
)
DEFAULT_MAX_BATCH_TOKENS = 8_500  # Ensures >10k-token documents deterministically chunk & merge
SUMMARY_MAP_REDUCE_TOKENS = 24_000

_ACTIVE_RUNTIME_MODEL: Optional[str] = None
_ZERO_QUOTA_MODELS: set[str] = set()


def get_last_used_model() -> str:
    """Return the actual Gemini model ID used in the most recent API call."""
    return _ACTIVE_RUNTIME_MODEL or (os.environ.get("GEMINI_MODEL", DEFAULT_MODEL_ID).strip() or DEFAULT_MODEL_ID)


class ModelLayerError(RuntimeError):
    """Structured domain error raised by model layer functions."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


class _SingleLangTranslationPayload(BaseModel):
    sections: list[TranslatedSection]
    glossary: list[GlossaryItem]


class _PartialSectionSummariesPayload(BaseModel):
    section_summaries: list[SectionSummary]


def _read_key_from_dotenv(dotenv_path: Path, var_name: str = "GOOGLE_API_KEY") -> str:
    if not dotenv_path.is_file():
        return ""
    try:
        for raw_line in dotenv_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            if line.startswith("export "):
                line = line[len("export ") :].strip()
            if "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == var_name:
                val = v.strip()
                if len(val) >= 2 and val[0] == val[-1] and val[0] in {"'", '"'}:
                    val = val[1:-1]
                return val.strip()
    except OSError:
        return ""
    return ""


def _resolve_google_api_key() -> str:
    """Resolve `GOOGLE_API_KEY` strictly without falling back to `GEMINI_API_KEY`."""
    env_val = os.environ.get("GOOGLE_API_KEY", "").strip()
    if env_val:
        return env_val

    for candidate in (REPO_ROOT / ".env", Path.home() / ".env"):
        val = _read_key_from_dotenv(candidate, "GOOGLE_API_KEY")
        if val and val != "your_google_ai_studio_api_key_here":
            return val

    raise ModelLayerError(
        "MISSING_API_KEY",
        "GOOGLE_API_KEY is not configured. Set environment variable GOOGLE_API_KEY or add it to .env.",
    )


def _get_client():
    api_key = _resolve_google_api_key()
    genai = _genai_mod
    if genai is None:
        try:
            from google import genai as _imported_genai  # type: ignore

            genai = _imported_genai
        except ImportError as exc:
            raise ModelLayerError(
                "MISSING_SDK",
                "google-genai SDK (>=3.5.0) is not installed. Run `pip install -U google-genai`.",
            ) from exc
    timeout_sec = float(os.environ.get("MODEL_TIMEOUT_SEC", "120"))
    timeout_ms = max(5_000, int(timeout_sec * 1000))
    return genai.Client(
        api_key=api_key,
        http_options={
            "timeout": timeout_ms,
            "retry_options": {"attempts": 1},
        },
    )


def _load_prompt(filename: str) -> str:
    path = PROMPTS_DIR / filename
    if not path.exists():
        raise ModelLayerError("MISSING_PROMPT_FILE", f"Prompt file not found: {path}")
    return path.read_text(encoding="utf-8")


def extract_json_from_text(raw_text: str) -> str:
    """Extract top-level JSON object/array from fenced Markdown or prose wrapper.

    Uses a string-aware balanced delimiter scanner so inner Markdown code fences
    (e.g. ```python inside JSON string values) never prematurely truncate extraction.
    """
    text = raw_text.strip()
    # Strip outer markdown fence if wrapped at the very start/end
    if text.startswith("```"):
        first_nl = text.find("\n")
        if first_nl != -1:
            inner = text[first_nl + 1 :].strip()
            if inner.endswith("```"):
                inner = inner[:-3].strip()
            text = inner

    obj_start = text.find("{")
    arr_start = text.find("[")
    if obj_start == -1 and arr_start == -1:
        return text

    if obj_start != -1 and (arr_start == -1 or obj_start < arr_start):
        start, open_ch, close_ch = obj_start, "{", "}"
    else:
        start, open_ch, close_ch = arr_start, "[", "]"

    depth = 0
    in_str = False
    esc = False
    for idx in range(start, len(text)):
        ch = text[idx]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        else:
            if ch == '"':
                in_str = True
            elif ch == open_ch:
                depth += 1
            elif ch == close_ch:
                depth -= 1
                if depth == 0:
                    extracted = text[start : idx + 1]
                    return re.sub(r",(\s*[}\]])", r"\1", extracted)
    return re.sub(r",(\s*[}\]])", r"\1", text)


def _sanitize_schema_for_gemini(node):
    """Strip string/array cardinality bounds (`maxLength`/`minLength`/`maxItems`/`minItems`)
    that cause server-side constrained-decoding FSM blowup; enforced locally in `validator_fn`.
    """
    if isinstance(node, dict):
        return {
            k: _sanitize_schema_for_gemini(v)
            for k, v in node.items()
            if k not in {"maxLength", "minLength", "maxItems", "minItems"}
        }
    if isinstance(node, list):
        return [_sanitize_schema_for_gemini(x) for x in node]
    return node


def _is_transient_overload_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(
        needle in msg
        for needle in (
            "503",
            "502",
            "504",
            "high demand",
            "service_unavailable",
            "overloaded",
            "bad gateway",
            "deadline_exceeded",
            "temporarily unavailable",
        )
    )


def _pick_initial_model(configured_model: str, allow_fallback: bool) -> str:
    if not allow_fallback or configured_model != DEFAULT_MODEL_ID:
        return configured_model
    for candidate in FREE_TIER_FALLBACK_CHAIN:
        if candidate not in _ZERO_QUOTA_MODELS:
            return candidate
    return configured_model


def _next_free_tier_fallback(current_model: str) -> Optional[str]:
    if current_model in FREE_TIER_FALLBACK_CHAIN:
        idx = FREE_TIER_FALLBACK_CHAIN.index(current_model)
        for candidate in FREE_TIER_FALLBACK_CHAIN[idx + 1 :]:
            if candidate not in _ZERO_QUOTA_MODELS:
                return candidate
    return None


def _is_free_tier_zero_quota_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return ("429" in msg or "rate limit" in msg or "too_many_requests" in msg) and (
        "free tier" in msg or "limit: 0" in msg
    )


def _is_transient_rate_limit_error(exc: Exception) -> bool:
    if _is_free_tier_zero_quota_error(exc):
        return False
    msg = str(exc).lower()
    return "429" in msg or "resource_exhausted" in msg or "too_many_requests" in msg


def _call_structured(
    *,
    system_instruction: str,
    user_input: str,
    schema_cls: Type[T],
    thinking_level: str = "low",
    validator_fn: Optional[Callable[[T], None]] = None,
    client=None,
) -> T:
    """Invoke Gemini 4 Carbon with JSON Schema constraint first, degrading to text JSON + retry on failure.

    If `gemini-4-carbon` is rejected with HTTP 429 `limit: 0 on Free Tier` (unbilled AI Studio key),
    transparently falls back to `gemini-4-hydrogen` (official Free-Tier Gemini 4 frontier model) unless
    `DISABLE_FREE_TIER_FALLBACK=1` is set.
    """
    global _ACTIVE_RUNTIME_MODEL
    if client is None:
        client = _get_client()

    if _ACTIVE_RUNTIME_MODEL is None:
        _ZERO_QUOTA_MODELS.clear()

    configured_model = os.environ.get("GEMINI_MODEL", DEFAULT_MODEL_ID).strip() or DEFAULT_MODEL_ID
    allow_fallback = os.environ.get("DISABLE_FREE_TIER_FALLBACK", "0").strip() not in {"1", "true", "yes"}
    model_id = _pick_initial_model(configured_model, allow_fallback)
    effective_thinking = os.environ.get("GEMINI_THINKING_LEVEL", "").strip() or thinking_level
    json_schema = _sanitize_schema_for_gemini(schema_cls.model_json_schema())
    per_call_timeout = float(os.environ.get("MODEL_TIMEOUT_SEC", "60"))

    import time

    last_err: Optional[Exception] = None

    for attempt in range(2):
        use_schema_constraint = attempt == 0
        if attempt == 0:
            effective_input = user_input
        else:
            effective_input = (
                f"{user_input}\n\n"
                f"[SELF-CORRECTION RETRY]\n"
                f"Your previous output failed validation: {last_err}\n"
                f"Output ONLY a single raw valid JSON object strictly conforming to this JSON Schema "
                f"(no prose, no omissions):\n{json.dumps(json_schema, ensure_ascii=False)}"
            )

        kwargs: dict = {
            "model": model_id,
            "system_instruction": system_instruction,
            "input": effective_input,
            "generation_config": {"thinking_level": effective_thinking},
            "timeout": per_call_timeout,
        }
        if use_schema_constraint:
            kwargs["response_format"] = {
                "type": "text",
                "mime_type": "application/json",
                "schema": json_schema,
            }

        try:
            interaction = None
            same_model_retries = 0
            wrapped_once = False
            for _step in range(24):
                try:
                    interaction = client.interactions.create(**kwargs)
                    break
                except Exception as api_exc:
                    if allow_fallback and _is_free_tier_zero_quota_error(api_exc):
                        _ZERO_QUOTA_MODELS.add(model_id)
                        next_model = _next_free_tier_fallback(model_id)
                        if next_model:
                            model_id = next_model
                            kwargs["model"] = model_id
                            same_model_retries = 0
                            continue
                    if _is_transient_overload_error(api_exc) or _is_transient_rate_limit_error(api_exc):
                        if same_model_retries < 1:
                            same_model_retries += 1
                            time.sleep(1.5)
                            continue
                        if allow_fallback:
                            next_model = _next_free_tier_fallback(model_id)
                            if next_model:
                                time.sleep(0.8)
                                model_id = next_model
                                kwargs["model"] = model_id
                                same_model_retries = 0
                                continue
                            if not wrapped_once:
                                wrapped_once = True
                                time.sleep(2.5)
                                model_id = _pick_initial_model(configured_model, allow_fallback)
                                kwargs["model"] = model_id
                                same_model_retries = 0
                                continue
                    raise

            _ACTIVE_RUNTIME_MODEL = model_id
            raw_output = getattr(interaction, "output_text", None) or ""
            if not raw_output.strip():
                raise ValueError("Model returned empty output_text.")

            try:
                parsed = schema_cls.model_validate_json(raw_output)
            except ValidationError:
                extracted = extract_json_from_text(raw_output)
                parsed = schema_cls.model_validate_json(extracted)

            if validator_fn is not None:
                validator_fn(parsed)

            return parsed
        except Exception as exc:
            last_err = exc

    raise ModelLayerError(
        "MODEL_CALL_FAILED",
        f"Failed to produce valid {schema_cls.__name__} via {model_id} after fallback retry: {last_err}",
    )


def _normalize_lang_base(lang_code: str) -> str:
    cleaned = lang_code.strip().lower().replace("_", "-")
    return cleaned.split("-", 1)[0]


_HELPER_LANG_NAMES = {
    "zh": "Simplified Chinese (简体中文)",
    "ms": "Bahasa Melayu (Malay)",
    "en": "English",
    "ja": "Japanese (日本語)",
    "ko": "Korean (한국어)",
    "es": "Spanish (Español)",
    "fr": "French (Français)",
    "de": "German (Deutsch)",
    "ar": "Arabic (العربية)",
}
_HAN_RE = re.compile(r"[\u4e00-\u9fff]")
_KANA_RE = re.compile(r"[\u3040-\u30ff]")
_HANGUL_RE = re.compile(r"[\uac00-\ud7af]")


def _describe_helper_lang(code: str) -> str:
    base = _normalize_lang_base(code)
    return _HELPER_LANG_NAMES.get(base, f"ISO language '{code}'")


def _assert_text_matches_helper_lang(text: str, helper_lang: str, field_name: str) -> None:
    base = _normalize_lang_base(helper_lang)
    cleaned = text.strip()
    if not cleaned:
        return
    if base == "zh" and len(_HAN_RE.findall(cleaned)) < 2:
        raise ValueError(
            f"Field '{field_name}' must be written in Simplified Chinese (helper_lang='zh'), "
            f"but contained almost no Chinese characters: {cleaned[:80]!r}"
        )
    if base == "ja" and len(_KANA_RE.findall(cleaned)) < 2:
        raise ValueError(
            f"Field '{field_name}' must be written in Japanese (helper_lang='ja'), "
            f"but contained no Japanese Kana: {cleaned[:80]!r}"
        )
    if base == "ko" and len(_HANGUL_RE.findall(cleaned)) < 2:
        raise ValueError(
            f"Field '{field_name}' must be written in Korean (helper_lang='ko'), "
            f"but contained no Korean Hangul: {cleaned[:80]!r}"
        )


def _validate_non_empty_doc(doc: Document) -> None:
    if not doc.sections:
        raise ModelLayerError(
            "EMPTY_DOCUMENT",
            "Document has no sections. Ensure the uploaded file or scanned PDF contains readable text.",
        )
    has_any_text = any(s.content_md and s.content_md.strip() for s in doc.sections)
    if not has_any_text:
        raise ModelLayerError(
            "EMPTY_DOCUMENT",
            "Document sections contain no readable text (image-only PDF without recognizable text).",
        )


def batch_sections_by_tokens(
    sections: list[Section],
    max_batch_tokens: int = DEFAULT_MAX_BATCH_TOKENS,
) -> list[list[Section]]:
    """Split sections into ordered batches so >10k-token documents chunk cleanly at section boundaries."""
    batches: list[list[Section]] = []
    current: list[Section] = []
    current_tokens = 0

    for sec in sections:
        sec_tokens = estimate_tokens(f"{sec.heading}\n{sec.content_md}")
        if current and (current_tokens + sec_tokens > max_batch_tokens):
            batches.append(current)
            current = [sec]
            current_tokens = sec_tokens
        else:
            current.append(sec)
            current_tokens += sec_tokens

    if current:
        batches.append(current)
    return batches


def _render_prompt_input(template: str, payload: dict) -> tuple[str, str]:
    payload_str = json.dumps(payload, ensure_ascii=False, indent=2)
    if "{{INPUT_JSON}}" in template:
        parts = template.split("{{INPUT_JSON}}", 1)
        sys_inst = parts[0].strip()
        return sys_inst, payload_str
    return template, payload_str


def translate(
    doc: Document,
    target_langs: list[str],
    progress_cb: Optional[Callable[[str], None]] = None,
    *,
    _client=None,
    _max_batch_tokens: int = DEFAULT_MAX_BATCH_TOKENS,
) -> Translation:
    """Translate `Document` into `target_langs` preserving formulas, code, citations, and glossary consistency."""
    _validate_non_empty_doc(doc)

    cleaned_langs: list[str] = []
    for raw_lang in target_langs:
        norm = raw_lang.strip().lower()
        if norm and norm not in cleaned_langs:
            cleaned_langs.append(norm)

    if not cleaned_langs:
        raise ModelLayerError("INVALID_TARGET_LANGS", "At least one non-empty ISO 639-1 target language is required.")

    raw_template = _load_prompt("translate.md")
    batches = batch_sections_by_tokens(doc.sections, max_batch_tokens=_max_batch_tokens)
    src_base = _normalize_lang_base(doc.source_lang)
    items: list[TranslationItem] = []

    for lang in cleaned_langs:
        if _normalize_lang_base(lang) == src_base:
            if progress_cb:
                progress_cb(f"{lang}: source==target passthrough")
            items.append(
                TranslationItem(
                    lang=lang,
                    sections=[
                        TranslatedSection(id=s.id, heading=s.heading, content_md=s.content_md)
                        for s in doc.sections
                    ],
                    glossary=[],
                )
            )
            continue

        accumulated_glossary: dict[str, GlossaryItem] = {}
        translated_sections: list[TranslatedSection] = []

        for batch_idx, batch in enumerate(batches, start=1):
            if progress_cb:
                progress_cb(f"{lang}: batch {batch_idx}/{len(batches)}")

            locked_glossary = [g.model_dump() for g in accumulated_glossary.values()]
            payload = {
                "source_lang": doc.source_lang,
                "target_lang": lang,
                "existing_glossary": locked_glossary,
                "sections": [s.model_dump() for s in batch],
            }
            sys_prompt, user_json = _render_prompt_input(raw_template, payload)

            def _validate_translation_batch(
                res: _SingleLangTranslationPayload,
                expected_batch: list[Section] = batch,
            ) -> None:
                by_id = {s.id: s for s in res.sections}
                missing_ids = [orig.id for orig in expected_batch if orig.id not in by_id]
                if missing_ids:
                    raise ValueError(f"Missing translated section IDs: {missing_ids}")

                for orig in expected_batch:
                    trans_sec = by_id[orig.id]
                    if not trans_sec.content_md.strip():
                        raise ValueError(f"Translated content_md for section '{orig.id}' is empty.")
                    for img_match in re.finditer(r"!\[[^\]]*\]\((/api/documents/[^)]+)\)", orig.content_md):
                        asset_url = img_match.group(1).strip()
                        if asset_url not in trans_sec.content_md:
                            trans_sec.content_md = f"{trans_sec.content_md.rstrip()}\n\n{img_match.group(0)}"
                    missing_spans = find_missing_protected_spans(orig.content_md, trans_sec.content_md)
                    if missing_spans:
                        raise ValueError(
                            f"Section '{orig.id}' altered or dropped protected formulas/code/links/citations: "
                            f"{missing_spans}"
                        )

            res = _call_structured(
                system_instruction=sys_prompt,
                user_input=user_json,
                schema_cls=_SingleLangTranslationPayload,
                thinking_level="low",
                validator_fn=_validate_translation_batch,
                client=_client,
            )

            by_id = {s.id: s for s in res.sections}
            for orig_sec in batch:
                translated_sections.append(by_id[orig_sec.id])

            for g in res.glossary:
                src_clean = g.src.strip()
                tgt_clean = g.tgt.strip()
                key = src_clean.lower()
                if key and tgt_clean and key not in accumulated_glossary:
                    accumulated_glossary[key] = GlossaryItem(src=src_clean, tgt=tgt_clean, lang=lang)

        items.append(
            TranslationItem(
                lang=lang,
                sections=translated_sections,
                glossary=list(accumulated_glossary.values()),
            )
        )

    return Translation(target_langs=cleaned_langs, items=items)


def summarize(
    doc: Document,
    helper_lang: str = "zh",
    *,
    _client=None,
    _map_reduce_threshold_tokens: int = SUMMARY_MAP_REDUCE_TOKENS,
    _enforce_lang_script: Optional[bool] = None,
) -> Summary:
    """Produce faithful executive summary (<=300 chars), 3–8 key points, and aligned section summaries."""
    _validate_non_empty_doc(doc)
    raw_template = _load_prompt("summarize.md")
    expected_ids = [s.id for s in doc.sections]
    expected_id_set = set(expected_ids)
    effective_helper_lang = helper_lang.strip() or "zh"
    helper_lang_desc = _describe_helper_lang(effective_helper_lang)
    enforce_script = (_client is None) if _enforce_lang_script is None else _enforce_lang_script

    total_tokens = sum(estimate_tokens(f"{s.heading}\n{s.content_md}") for s in doc.sections)

    def _validate_summary(res: Summary) -> None:
        exec_len = len(res.executive_summary.strip())
        if exec_len == 0 or exec_len > 300:
            raise ValueError(f"executive_summary length must be 1..300 characters, got {exec_len}.")
        if not (3 <= len(res.key_points) <= 8):
            raise ValueError(f"key_points must contain 3..8 items, got {len(res.key_points)}.")
        got_ids = {s.id for s in res.section_summaries}
        missing = [sid for sid in expected_ids if sid not in got_ids]
        if missing:
            raise ValueError(f"section_summaries missed section IDs: {missing}")
        if enforce_script:
            _assert_text_matches_helper_lang(res.executive_summary, effective_helper_lang, "executive_summary")
            _assert_text_matches_helper_lang(" ".join(res.key_points), effective_helper_lang, "key_points")
            _assert_text_matches_helper_lang(
                " ".join(s.summary for s in res.section_summaries),
                effective_helper_lang,
                "section_summaries",
            )

    lang_override_rule = (
        f"\n\n## ACTIVE LANGUAGE OVERRIDE\n"
        f"You MUST write `executive_summary`, `key_points`, and `section_summaries[].summary` "
        f"strictly in {helper_lang_desc} (helper_lang='{effective_helper_lang}'), "
        f"NOT in '{doc.source_lang}' when helper_lang != source_lang."
    )

    if total_tokens <= _map_reduce_threshold_tokens or len(doc.sections) <= 1:
        payload = {
            "output_language_requirement": (
                f"Write executive_summary, key_points, and section_summaries[].summary "
                f"strictly in {helper_lang_desc} (helper_lang='{effective_helper_lang}')."
            ),
            "title": doc.title,
            "source_lang": doc.source_lang,
            "helper_lang": effective_helper_lang,
            "sections": [s.model_dump() for s in doc.sections],
        }
        sys_prompt, user_json = _render_prompt_input(raw_template, payload)
        res = _call_structured(
            system_instruction=sys_prompt + lang_override_rule,
            user_input=user_json,
            schema_cls=Summary,
            thinking_level="low",
            validator_fn=_validate_summary,
            client=_client,
        )
        by_id = {s.id: s for s in res.section_summaries if s.id in expected_id_set}
        res.section_summaries = [by_id[sid] for sid in expected_ids]
        return res

    # Map-reduce path for ultra-long documents
    batches = batch_sections_by_tokens(doc.sections, max_batch_tokens=DEFAULT_MAX_BATCH_TOKENS)
    collected_sec_summaries: dict[str, SectionSummary] = {}

    for batch in batches:
        batch_ids = [s.id for s in batch]
        map_payload = {
            "output_language_requirement": (
                f"Write all section_summaries[].summary strictly in {helper_lang_desc} "
                f"(helper_lang='{effective_helper_lang}')."
            ),
            "title": doc.title,
            "source_lang": doc.source_lang,
            "helper_lang": effective_helper_lang,
            "mode": "map_section_summaries",
            "sections": [s.model_dump() for s in batch],
        }
        sys_prompt, user_json = _render_prompt_input(raw_template, map_payload)

        def _validate_partial(p: _PartialSectionSummariesPayload, req_ids: list[str] = batch_ids) -> None:
            got = {s.id for s in p.section_summaries}
            miss = [sid for sid in req_ids if sid not in got]
            if miss:
                raise ValueError(f"Partial section summaries missed IDs: {miss}")
            if enforce_script:
                _assert_text_matches_helper_lang(
                    " ".join(s.summary for s in p.section_summaries),
                    effective_helper_lang,
                    "section_summaries",
                )

        part = _call_structured(
            system_instruction=sys_prompt + lang_override_rule,
            user_input=user_json,
            schema_cls=_PartialSectionSummariesPayload,
            thinking_level="low",
            validator_fn=_validate_partial,
            client=_client,
        )
        for s_sum in part.section_summaries:
            collected_sec_summaries[s_sum.id] = s_sum

    reduce_sections = [
        {"id": sid, "level": 1, "heading": collected_sec_summaries[sid].heading, "content_md": collected_sec_summaries[sid].summary}
        for sid in expected_ids
    ]
    reduce_payload = {
        "output_language_requirement": (
            f"Write executive_summary, key_points, and section_summaries[].summary "
            f"strictly in {helper_lang_desc} (helper_lang='{effective_helper_lang}')."
        ),
        "title": doc.title,
        "source_lang": doc.source_lang,
        "helper_lang": effective_helper_lang,
        "sections": reduce_sections,
    }
    sys_prompt, user_json = _render_prompt_input(raw_template, reduce_payload)
    reduced = _call_structured(
        system_instruction=sys_prompt + lang_override_rule,
        user_input=user_json,
        schema_cls=Summary,
        thinking_level="low",
        validator_fn=_validate_summary,
        client=_client,
    )
    reduced.section_summaries = [collected_sec_summaries[sid] for sid in expected_ids]
    return reduced


def analyze(
    doc: Document,
    helper_lang: str = "zh",
    *,
    _client=None,
    _enforce_lang_script: Optional[bool] = None,
) -> Analysis:
    """Produce pedagogical structure, bilingual key terms, difficult points, outline, and 3–5 traceable quiz items."""
    _validate_non_empty_doc(doc)
    raw_template = _load_prompt("analyze.md")
    effective_helper_lang = helper_lang.strip() or "zh"
    helper_lang_desc = _describe_helper_lang(effective_helper_lang)
    enforce_script = (_client is None) if _enforce_lang_script is None else _enforce_lang_script

    valid_ids = {s.id for s in doc.sections}
    heading_to_id = {s.heading.strip().lower(): s.id for s in doc.sections}

    def _resolve_ref(ref_str: str) -> Optional[str]:
        cleaned = ref_str.strip()
        if cleaned in valid_ids:
            return cleaned
        if f"sec-{cleaned}" in valid_ids:
            return f"sec-{cleaned}"
        mapped = heading_to_id.get(cleaned.lower())
        if mapped:
            return mapped
        # Handle refs like "sec-1: Introduction" or "Section 1"
        prefix = cleaned.split(":", 1)[0].strip()
        if prefix in valid_ids:
            return prefix
        m_num = re.fullmatch(r"(?:section|sec|part)?\s*[-_#]?\s*(\d+)", cleaned, flags=re.IGNORECASE)
        if m_num and f"sec-{m_num.group(1)}" in valid_ids:
            return f"sec-{m_num.group(1)}"
        return None

    def _validate_analysis(res: Analysis) -> None:
        if not res.structure:
            raise ValueError("structure cannot be empty.")
        for st in res.structure:
            norm_id = _resolve_ref(st.id)
            if not norm_id:
                raise ValueError(f"structure item id '{st.id}' is not in valid section IDs {sorted(valid_ids)}.")
            st.id = norm_id

        if not res.outline.objectives:
            raise ValueError("outline.objectives cannot be empty.")
        if not res.outline.sections:
            raise ValueError("outline.sections cannot be empty.")
        for osec in res.outline.sections:
            norm_id = _resolve_ref(osec.id)
            if not norm_id:
                raise ValueError(f"outline section id '{osec.id}' is not in valid section IDs {sorted(valid_ids)}.")
            osec.id = norm_id

        if not (3 <= len(res.quiz) <= 5):
            raise ValueError(f"quiz must contain 3..5 questions, got {len(res.quiz)}.")

        for idx, q in enumerate(res.quiz):
            if not (0 <= q.answer_index < len(q.options)):
                raise ValueError(
                    f"quiz[{idx}].answer_index={q.answer_index} out of bounds for {len(q.options)} options."
                )
            if not q.explanation.strip():
                raise ValueError(f"quiz[{idx}].explanation cannot be empty.")
            norm_ref = _resolve_ref(q.source_ref)
            if not norm_ref:
                raise ValueError(
                    f"quiz[{idx}].source_ref='{q.source_ref}' does not reference a valid section ID {sorted(valid_ids)}."
                )
            q.source_ref = norm_ref

        if enforce_script:
            _assert_text_matches_helper_lang(
                " ".join(st.purpose for st in res.structure),
                effective_helper_lang,
                "structure.purpose",
            )
            if res.key_terms:
                _assert_text_matches_helper_lang(
                    " ".join(kt.definition for kt in res.key_terms),
                    effective_helper_lang,
                    "key_terms.definition",
                )
            if res.difficult_points:
                _assert_text_matches_helper_lang(
                    " ".join(dp.reason for dp in res.difficult_points),
                    effective_helper_lang,
                    "difficult_points.reason",
                )
            _assert_text_matches_helper_lang(
                " ".join(res.outline.objectives),
                effective_helper_lang,
                "outline.objectives",
            )
            _assert_text_matches_helper_lang(
                " ".join(q.question for q in res.quiz),
                effective_helper_lang,
                "quiz.question",
            )
            _assert_text_matches_helper_lang(
                " ".join(q.explanation for q in res.quiz),
                effective_helper_lang,
                "quiz.explanation",
            )

    # If document is extremely huge (>40k tokens), pass condensed yet complete section excerpts preserving headings & IDs
    total_tokens = sum(estimate_tokens(s.content_md) for s in doc.sections)
    if total_tokens > 40_000:
        per_sec_char_cap = max(1200, int(120_000 / max(1, len(doc.sections))))
        sections_payload = [
            {
                "id": s.id,
                "level": s.level,
                "heading": s.heading,
                "content_md": s.content_md[:per_sec_char_cap],
            }
            for s in doc.sections
        ]
    else:
        sections_payload = [s.model_dump() for s in doc.sections]

    payload = {
        "output_language_requirement": (
            f"Write all purpose, definition, context, difficult_points, suggested_study_order, "
            f"outline, and quiz question/options/explanation fields strictly in {helper_lang_desc} "
            f"(helper_lang='{effective_helper_lang}')."
        ),
        "title": doc.title,
        "source_lang": doc.source_lang,
        "helper_lang": effective_helper_lang,
        "valid_section_ids": [s.id for s in doc.sections],
        "sections": sections_payload,
    }
    sys_prompt, user_json = _render_prompt_input(raw_template, payload)
    lang_override_rule = (
        f"\n\n## ACTIVE LANGUAGE OVERRIDE\n"
        f"You MUST write all explanatory fields, difficult points, outline items, key-term definitions, "
        f"and quiz questions/options/explanations strictly in {helper_lang_desc} "
        f"(helper_lang='{effective_helper_lang}'), retaining key original technical terms in parentheses."
    )

    res = _call_structured(
        system_instruction=sys_prompt + lang_override_rule,
        user_input=user_json,
        schema_cls=Analysis,
        thinking_level="low",
        validator_fn=_validate_analysis,
        client=_client,
    )
    res.helper_lang = effective_helper_lang
    return res
