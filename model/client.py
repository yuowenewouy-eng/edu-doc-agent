"""Gemini 4 Carbon client & structured-output wrappers (Role C — v2.1 contract).

Uses `google-genai >= 3.5.0` GA Interactions API (`client.interactions.create`)
and explicitly reads `GOOGLE_API_KEY` to prevent `GEMINI_API_KEY` shadowing.
"""

from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Callable, Optional, Type, TypeVar

from pydantic import BaseModel, ValidationError

from .schemas import (
    Analysis,
    Document,
    GlossaryItem,
    Section,
    Summary,
    TranslatedSection,
    Translation,
    TranslationItem,
)

T = TypeVar("T", bound=BaseModel)

PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"
DEFAULT_MODEL_ID = "gemini-4-carbon"
MAX_BATCH_CHARS = 80_000  # ~20k-25k tokens per batch to stay well within 65k output cap


class ModelLayerError(RuntimeError):
    """Raised when configuration, API call, or schema validation fails."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


class _SingleLangTranslationPayload(BaseModel):
    sections: list[TranslatedSection]
    glossary: list[GlossaryItem]


def _get_client():
    api_key = os.environ.get("GOOGLE_API_KEY", "").strip()
    if not api_key:
        raise ModelLayerError(
            "MISSING_API_KEY",
            "Environment variable GOOGLE_API_KEY is not set.",
        )
    try:
        from google import genai  # type: ignore
    except ImportError as exc:
        raise ModelLayerError(
            "MISSING_SDK",
            "google-genai SDK is not installed. Run `pip install -U google-genai`.",
        ) from exc
    return genai.Client(api_key=api_key)


def _load_prompt(filename: str) -> str:
    path = PROMPTS_DIR / filename
    if not path.exists():
        raise ModelLayerError("MISSING_PROMPT_FILE", f"Prompt file not found: {path}")
    return path.read_text(encoding="utf-8")


def _extract_json_fallback(raw_text: str) -> str:
    text = raw_text.strip()
    fenced = re.search(r"```(?:json)?\s*(\{.*\}|\[.*\])\s*```", text, flags=re.DOTALL)
    if fenced:
        return fenced.group(1).strip()
    brace_start = text.find("{")
    brace_end = text.rfind("}")
    if brace_start != -1 and brace_end != -1 and brace_end > brace_start:
        return text[brace_start : brace_end + 1]
    return text


def _call_structured(
    *,
    system_instruction: str,
    user_input: str,
    schema_cls: Type[T],
    client=None,
) -> T:
    if client is None:
        client = _get_client()
    model_id = os.environ.get("GEMINI_MODEL", DEFAULT_MODEL_ID).strip() or DEFAULT_MODEL_ID
    json_schema = schema_cls.model_json_schema()

    last_err: Optional[Exception] = None
    prompt_input = user_input

    for attempt in range(2):
        try:
            interaction = client.interactions.create(
                model=model_id,
                system_instruction=system_instruction,
                input=prompt_input,
                response_format={
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": json_schema,
                },
            )
            raw_output = getattr(interaction, "output_text", None) or ""
            if not raw_output.strip():
                raise ValueError("Model returned empty output_text.")
            try:
                return schema_cls.model_validate_json(raw_output)
            except ValidationError:
                cleaned = _extract_json_fallback(raw_output)
                return schema_cls.model_validate_json(cleaned)
        except Exception as exc:
            last_err = exc
            if attempt == 0:
                prompt_input = (
                    f"{user_input}\n\n[RETRY NOTICE] Previous response failed JSON schema validation "
                    f"({exc}). Return ONLY valid JSON strictly matching the required schema."
                )

    raise ModelLayerError(
        "MODEL_CALL_FAILED",
        f"Failed to obtain valid {schema_cls.__name__} from {model_id} after retry: {last_err}",
    )


def _validate_non_empty_doc(doc: Document) -> None:
    if not doc.sections or all(not s.content_md.strip() for s in doc.sections):
        raise ModelLayerError(
            "EMPTY_DOCUMENT",
            "Document contains no readable text sections to process.",
        )


def _batch_sections(sections: list[Section], max_chars: int = MAX_BATCH_CHARS) -> list[list[Section]]:
    batches: list[list[Section]] = []
    current: list[Section] = []
    current_len = 0
    for sec in sections:
        sec_len = len(sec.heading) + len(sec.content_md)
        if current and current_len + sec_len > max_chars:
            batches.append(current)
            current = [sec]
            current_len = sec_len
        else:
            current.append(sec)
            current_len += sec_len
    if current:
        batches.append(current)
    return batches


def translate(
    doc: Document,
    target_langs: list[str],
    progress_cb: Optional[Callable[[str], None]] = None,
    *,
    _client=None,
) -> Translation:
    """Translate document sections into each target language while preserving formulas, code, and glossary consistency."""
    _validate_non_empty_doc(doc)
    if not target_langs:
        raise ModelLayerError("INVALID_TARGET_LANGS", "At least one target language is required.")

    system_prompt = _load_prompt("translate.md")
    batches = _batch_sections(doc.sections)
    items: list[TranslationItem] = []

    for lang in target_langs:
        lang_norm = lang.strip().lower()
        if lang_norm == doc.source_lang.strip().lower():
            items.append(
                TranslationItem(
                    lang=lang_norm,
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

        for idx, batch in enumerate(batches, start=1):
            if progress_cb:
                progress_cb(f"{lang_norm}: batch {idx}/{len(batches)}")

            glossary_hint = [g.model_dump() for g in accumulated_glossary.values()]
            payload = {
                "source_lang": doc.source_lang,
                "target_lang": lang_norm,
                "existing_glossary": glossary_hint,
                "sections": [s.model_dump() for s in batch],
            }
            res = _call_structured(
                system_instruction=system_prompt,
                user_input=json.dumps(payload, ensure_ascii=False, indent=2),
                schema_cls=_SingleLangTranslationPayload,
                client=_client,
            )

            by_id = {s.id: s for s in res.sections}
            for orig_sec in batch:
                if orig_sec.id in by_id:
                    translated_sections.append(by_id[orig_sec.id])
                else:
                    raise ModelLayerError(
                        "SECTION_ID_MISMATCH",
                        f"Translated output missed required section id '{orig_sec.id}'.",
                    )

            for g in res.glossary:
                key = g.src.strip().lower()
                if key and key not in accumulated_glossary:
                    accumulated_glossary[key] = GlossaryItem(src=g.src, tgt=g.tgt, lang=lang_norm)

        items.append(
            TranslationItem(
                lang=lang_norm,
                sections=translated_sections,
                glossary=list(accumulated_glossary.values()),
            )
        )

    return Translation(target_langs=[l.strip().lower() for l in target_langs], items=items)


def summarize(doc: Document, *, _client=None) -> Summary:
    """Generate executive summary, key points, and per-section summaries faithful to source text."""
    _validate_non_empty_doc(doc)
    system_prompt = _load_prompt("summarize.md")
    payload = {
        "title": doc.title,
        "source_lang": doc.source_lang,
        "sections": [s.model_dump() for s in doc.sections],
    }
    return _call_structured(
        system_instruction=system_prompt,
        user_input=json.dumps(payload, ensure_ascii=False, indent=2),
        schema_cls=Summary,
        client=_client,
    )


def analyze(doc: Document, helper_lang: str = "zh", *, _client=None) -> Analysis:
    """Analyze pedagogical structure, bilingual key terms, difficult points, study outline, and traceable quiz."""
    _validate_non_empty_doc(doc)
    system_prompt = _load_prompt("analyze.md")
    valid_ids = {s.id for s in doc.sections}
    heading_to_id = {s.heading.strip().lower(): s.id for s in doc.sections}

    payload = {
        "title": doc.title,
        "source_lang": doc.source_lang,
        "helper_lang": helper_lang,
        "valid_section_ids": [s.id for s in doc.sections],
        "sections": [s.model_dump() for s in doc.sections],
    }
    res = _call_structured(
        system_instruction=system_prompt,
        user_input=json.dumps(payload, ensure_ascii=False, indent=2),
        schema_cls=Analysis,
        client=_client,
    )

    for idx, q in enumerate(res.quiz):
        if not (0 <= q.answer_index < len(q.options)):
            raise ModelLayerError(
                "INVALID_QUIZ_ANSWER_INDEX",
                f"Quiz item {idx} answer_index={q.answer_index} out of range for {len(q.options)} options.",
            )
        if q.source_ref not in valid_ids:
            mapped = heading_to_id.get(q.source_ref.strip().lower())
            if mapped:
                q.source_ref = mapped
            else:
                raise ModelLayerError(
                    "INVALID_QUIZ_SOURCE_REF",
                    f"Quiz item {idx} source_ref '{q.source_ref}' is not in valid section IDs {sorted(valid_ids)}.",
                )
    return res
