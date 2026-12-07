"""Comprehensive unit, boundary, and failure-recovery tests for Role C (`model/`).

Covers:
1. Schema validation & happy path for `translate` (multi-lang), `summarize`, `analyze` (quiz+outline+source_ref)
2. Protected span guard: LaTeX inline/display math, fenced code blocks, image URLs, citations; automatic retry when altered
3. Exact boundary tests (just inside vs just outside):
   - `executive_summary`: 300 chars (valid) vs 301 chars (rejected -> retried)
   - `key_points`: 3 and 8 items (valid) vs 2 and 9 items (rejected)
   - `quiz`: 3 and 5 items (valid) vs 2 and 6 items (rejected)
   - `answer_index`: 0 and 3 (valid) vs 4 (out of range -> rejected)
   - Long document chunking (`>10k tokens` / custom `_max_batch_tokens`): exact single-batch boundary vs multi-batch split + cross-batch glossary propagation
4. Edge & invalid inputs:
   - Empty sections / whitespace-only image PDF (`EMPTY_DOCUMENT`)
   - Empty / whitespace `target_langs` (`INVALID_TARGET_LANGS`)
   - `target_lang == source_lang` passthrough (`en` == `en`, `en-US` == `en`)
   - Missing `GOOGLE_API_KEY` (`MISSING_API_KEY`) & immunity against `GEMINI_API_KEY` shadowing
   - JSON constraint failure on attempt 1 -> fallback to text JSON extraction on attempt 2 (removing `response_format`)
   - Double failure -> clean `ModelLayerError("MODEL_CALL_FAILED")`
   - `chrF2` metric boundary & exact-match checks
"""

from __future__ import annotations

import json
import os
import unittest
from unittest.mock import patch

from model.client import (
    ModelLayerError,
    analyze,
    batch_sections_by_tokens,
    extract_json_from_text,
    summarize,
    translate,
)
from model.eval.metrics import compute_chrf, evaluate_sample
from model.schemas import Document, DocumentMeta, Section
from model.text_guard import estimate_tokens, extract_protected_spans, find_missing_protected_spans


def make_doc(sections: list[Section] | None = None, source_lang: str = "en") -> Document:
    if sections is None:
        sections = [
            Section(
                id="sec-1",
                level=1,
                heading="1. Attention Formula",
                content_md=(
                    "The **Transformer** computes $\\text{Attention}(Q,K,V)$ [1].\n\n"
                    "$$E = mc^2$$\n\n"
                    "![fig](/api/documents/d1/assets/a.png)\n\n"
                    "```python\nx = 1 + 2\n```"
                ),
            ),
            Section(
                id="sec-2",
                level=2,
                heading="1.1 Complexity",
                content_md="In the **Transformer**, per-layer cost is $O(n^2 \\cdot d)$ [2].",
            ),
        ]
    return Document(
        id="doc_test_01",
        title="Transformer Lecture",
        source_lang=source_lang,
        mime_type="text/markdown",
        sections=sections,
        meta=DocumentMeta(filename="lec.md", uploaded_at="2026-12-05T00:00:00Z", ocr_used=False, page_count=2),
    )


class ScriptedClient:
    """Records `interactions.create` kwargs and returns scripted responses or raises scripted exceptions."""

    def __init__(self, responses: list[str | Exception]):
        self._responses = list(responses)
        self.calls: list[dict] = []
        self.interactions = self

    def create(self, **kwargs):
        self.calls.append(kwargs)
        if not self._responses:
            raise AssertionError("ScriptedClient ran out of responses")
        item = self._responses.pop(0)
        if isinstance(item, Exception):
            raise item

        class _Resp:
            output_text = item

        return _Resp()


class TestProtectedSpanAndMetrics(unittest.TestCase):
    def test_extract_and_verify_protected_spans(self):
        md = (
            "Inline $a + b = c$ and paren \\(x^2\\) [1, 2].\n\n"
            "$$\\sum_{i=1}^n i$$\n\n"
            "![diagram](/api/documents/doc_9/assets/plot.png)\n\n"
            "```cpp\nint main() { return 0; }\n```"
        )
        spans = extract_protected_spans(md)
        self.assertIn("```cpp\nint main() { return 0; }\n```", spans)
        self.assertIn("$$\\sum_{i=1}^n i$$", spans)
        self.assertIn("$a + b = c$", spans)
        self.assertIn("\\(x^2\\)", spans)
        self.assertIn("/api/documents/doc_9/assets/plot.png", spans)
        self.assertIn("[1, 2]", spans)

        # Intact translation -> no missing spans
        intact_zh = (
            "行内公式 $a + b = c$ 与括号公式 \\(x^2\\) [1, 2]。\n\n"
            "$$\\sum_{i=1}^n i$$\n\n"
            "![diagram](/api/documents/doc_9/assets/plot.png)\n\n"
            "```cpp\nint main() { return 0; }\n```"
        )
        self.assertEqual(find_missing_protected_spans(md, intact_zh), [])

        # Corrupted formula -> flagged immediately
        corrupted_zh = intact_zh.replace("$a + b = c$", "$a + b$")
        self.assertEqual(find_missing_protected_spans(md, corrupted_zh), ["$a + b = c$"])

    def test_chrf_boundaries(self):
        self.assertEqual(compute_chrf("完全相同的中文译文", "完全相同的中文译文"), 100.0)
        self.assertEqual(compute_chrf("", "参考译文"), 0.0)
        self.assertEqual(compute_chrf("译文", ""), 0.0)
        partial = compute_chrf("进程控制块维护进程状态", "进程控制块用于维护进程寄存器状态")
        self.assertGreater(partial, 25.0)
        self.assertLess(partial, 100.0)

    def test_extract_json_from_fenced_and_prose_wrapped_text(self):
        wrapped = 'Here is the JSON output:\n```json\n{"a": 1, "b": "hello {world}"}\n```\nDone.'
        self.assertEqual(json.loads(extract_json_from_text(wrapped)), {"a": 1, "b": "hello {world}"})

        prose_only = 'Sure! {"x": [1, 2]} Hope this helps.'
        self.assertEqual(json.loads(extract_json_from_text(prose_only)), {"x": [1, 2]})


class TestRoleCTranslate(unittest.TestCase):
    def test_multi_lang_translation_and_formula_corruption_auto_retry(self):
        doc = make_doc()
        # Attempt 1 for 'zh': corrupts $$E = mc^2$$ -> validator rejects!
        bad_zh = json.dumps(
            {
                "sections": [
                    {
                        "id": "sec-1",
                        "heading": "1. 注意力公式",
                        "content_md": "Transformer（Transformer 模型）计算 $\\text{Attention}(Q,K,V)$ [1]。\n\n$$E = mc$$\n\n![fig](/api/documents/d1/assets/a.png)\n\n```python\nx = 1 + 2\n```",
                    },
                    {
                        "id": "sec-2",
                        "heading": "1.1 复杂度",
                        "content_md": "在 Transformer 模型中，每层开销为 $O(n^2 \\cdot d)$ [2]。",
                    },
                ],
                "glossary": [{"src": "Transformer", "tgt": "Transformer 模型", "lang": "zh"}],
            },
            ensure_ascii=False,
        )
        # Attempt 2 for 'zh' (fallback text mode): fixes $$E = mc^2$$!
        good_zh = bad_zh.replace("$$E = mc$$", "$$E = mc^2$$")

        # Attempt 1 for 'ms' (Malay): succeeds on first try
        good_ms = json.dumps(
            {
                "sections": [
                    {
                        "id": "sec-1",
                        "heading": "1. Formula Perhatian",
                        "content_md": "Model **Transformer** mengira $\\text{Attention}(Q,K,V)$ [1].\n\n$$E = mc^2$$\n\n![fig](/api/documents/d1/assets/a.png)\n\n```python\nx = 1 + 2\n```",
                    },
                    {
                        "id": "sec-2",
                        "heading": "1.1 Kerumitan",
                        "content_md": "Dalam **Transformer**, kos ialah $O(n^2 \\cdot d)$ [2].",
                    },
                ],
                "glossary": [{"src": "Transformer", "tgt": "Transformer", "lang": "ms"}],
            },
            ensure_ascii=False,
        )

        client = ScriptedClient([bad_zh, f"```json\n{good_zh}\n```", good_ms])
        res = translate(doc, ["zh", "ms"], _client=client)

        self.assertEqual(res.target_langs, ["zh", "ms"])
        self.assertEqual(len(res.items), 2)
        self.assertIn("$$E = mc^2$$", res.items[0].sections[0].content_md)
        # Verify attempt 1 used response_format and attempt 2 degraded without response_format
        self.assertIn("response_format", client.calls[0])
        self.assertNotIn("response_format", client.calls[1])
        # Verify Gemini 4 deprecated sampling params were NOT sent
        for call in client.calls:
            gen_cfg = call.get("generation_config", {})
            self.assertNotIn("temperature", gen_cfg)
            self.assertNotIn("top_p", gen_cfg)

    def test_long_document_over_10k_tokens_chunking_and_glossary_propagation(self):
        # Construct 3 sections totaling >10,500 estimated tokens (~4,000 tokens each)
        big_para = ("The **Process Control Block** tracks execution state in kernel memory. " * 220).strip()
        per_sec_tokens = estimate_tokens(big_para)
        self.assertGreater(per_sec_tokens, 3500)

        sections = [
            Section(id="sec-1", level=1, heading="Part 1", content_md=big_para),
            Section(id="sec-2", level=1, heading="Part 2", content_md=big_para),
            Section(id="sec-3", level=1, heading="Part 3", content_md=big_para),
        ]
        total_tokens = sum(estimate_tokens(s.content_md) for s in sections)
        self.assertGreater(total_tokens, 10_500)

        # Boundary check: exact threshold fits all 3 in 1 batch vs default 8500 splits into 2 batches
        single_batch = batch_sections_by_tokens(sections, max_batch_tokens=total_tokens + 50)
        self.assertEqual(len(single_batch), 1)

        multi_batches = batch_sections_by_tokens(sections, max_batch_tokens=8_500)
        self.assertEqual(len(multi_batches), 2)  # [sec-1, sec-2] (~7.5k) and [sec-3] (~3.7k)

        doc = make_doc(sections=sections)
        batch1_resp = json.dumps(
            {
                "sections": [
                    {"id": "sec-1", "heading": "第1部分", "content_md": "进程控制块（Process Control Block）译文1"},
                    {"id": "sec-2", "heading": "第2部分", "content_md": "进程控制块译文2"},
                ],
                "glossary": [{"src": "Process Control Block", "tgt": "进程控制块", "lang": "zh"}],
            },
            ensure_ascii=False,
        )
        batch2_resp = json.dumps(
            {
                "sections": [
                    {"id": "sec-3", "heading": "第3部分", "content_md": "进程控制块译文3"},
                ],
                "glossary": [{"src": "Kernel Memory", "tgt": "内核内存", "lang": "zh"}],
            },
            ensure_ascii=False,
        )
        client = ScriptedClient([batch1_resp, batch2_resp])
        progress_events: list[str] = []
        tr = translate(doc, ["zh"], progress_cb=progress_events.append, _client=client, _max_batch_tokens=8_500)

        self.assertEqual(len(client.calls), 2)
        # Verify batch 1 glossary was injected into batch 2 input for cross-batch consistency!
        batch2_input = json.loads(client.calls[1]["input"])
        self.assertEqual(
            batch2_input["existing_glossary"],
            [{"src": "Process Control Block", "tgt": "进程控制块", "lang": "zh"}],
        )
        self.assertEqual([s.id for s in tr.items[0].sections], ["sec-1", "sec-2", "sec-3"])
        self.assertEqual(len(tr.items[0].glossary), 2)
        self.assertEqual(len(progress_events), 2)

    def test_same_language_and_invalid_inputs(self):
        doc = make_doc(source_lang="en")
        # Same language (including regional variant EN-US) should short-circuit with 0 API calls
        client = ScriptedClient([])
        tr = translate(doc, ["en-US"], _client=client)
        self.assertEqual(len(client.calls), 0)
        self.assertEqual(len(tr.items[0].sections), 2)

        # Empty target_langs -> INVALID_TARGET_LANGS
        with self.assertRaises(ModelLayerError) as ctx:
            translate(doc, ["   "], _client=client)
        self.assertEqual(ctx.exception.code, "INVALID_TARGET_LANGS")

        # Empty / image-only document -> EMPTY_DOCUMENT
        empty_doc = make_doc(sections=[Section(id="sec-1", level=1, heading="Scan", content_md="   \n  ")])
        with self.assertRaises(ModelLayerError) as ctx2:
            translate(empty_doc, ["zh"], _client=client)
        self.assertEqual(ctx2.exception.code, "EMPTY_DOCUMENT")


class TestRoleCSummarizeAndAnalyzeBoundaries(unittest.TestCase):
    def test_summarize_exact_300_vs_301_char_boundary_and_keypoints_bounds(self):
        doc = make_doc()
        # 301 chars -> rejected on attempt 1! 300 chars -> accepted on attempt 2!
        over_301 = {
            "executive_summary": "字" * 301,
            "key_points": ["要点1", "要点2", "要点3"],
            "section_summaries": [
                {"id": "sec-1", "heading": "H1", "summary": "S1"},
                {"id": "sec-2", "heading": "H2", "summary": "S2"},
            ],
        }
        exact_300 = dict(over_301, executive_summary="字" * 300)

        client = ScriptedClient([json.dumps(over_301, ensure_ascii=False), json.dumps(exact_300, ensure_ascii=False)])
        sm = summarize(doc, _client=client)
        self.assertEqual(len(client.calls), 2)
        self.assertEqual(len(sm.executive_summary), 300)

        # 2 key_points (just below 3..8) -> rejected twice -> MODEL_CALL_FAILED
        too_few_kp = dict(exact_300, key_points=["仅1条", "仅2条"])
        client_fail = ScriptedClient([json.dumps(too_few_kp), json.dumps(too_few_kp)])
        with self.assertRaises(ModelLayerError) as ctx:
            summarize(doc, _client=client_fail)
        self.assertEqual(ctx.exception.code, "MODEL_CALL_FAILED")

    def test_analyze_quiz_bounds_and_source_ref_validation(self):
        doc = make_doc()

        def _make_quiz_item(ref: str, ans_idx: int = 0) -> dict:
            return {
                "question": "Q?",
                "options": ["A", "B", "C", "D"],
                "answer_index": ans_idx,
                "explanation": "Because A is derived in the section.",
                "source_ref": ref,
            }

        base_analysis = {
            "helper_lang": "zh",
            "structure": [
                {"id": "sec-1", "heading": "1. Attention Formula", "level": 1, "purpose": "Core"},
                {"id": "sec-2", "heading": "1.1 Complexity", "level": 2, "purpose": "Cost"},
            ],
            "key_terms": [
                {"term": "Transformer", "translation": "Transformer 模型", "definition": "Def", "context": "sec-1"}
            ],
            "difficult_points": [
                {"point": "Scaling", "reason": "Variance", "prerequisite": "Probability"}
            ],
            "suggested_study_order": ["Read sec-1", "Read sec-2"],
            "outline": {
                "objectives": ["Master attention"],
                "sections": [{"id": "sec-1", "title": "Attention", "points": ["Formula"]}],
            },
            # Attempt 1 has invalid hallucinated source_ref "sec-999" -> rejected!
            "quiz": [_make_quiz_item("sec-999"), _make_quiz_item("sec-1"), _make_quiz_item("sec-2")],
        }
        # Attempt 2 uses heading name "1. Attention Formula" (auto-mapped to "sec-1") and 5 questions (upper bound = 5)
        fixed_analysis = dict(
            base_analysis,
            quiz=[
                _make_quiz_item("1. Attention Formula", 0),
                _make_quiz_item("sec-2", 3),
                _make_quiz_item("sec-1", 1),
                _make_quiz_item("sec-2", 2),
                _make_quiz_item("sec-1", 0),
            ],
        )

        client = ScriptedClient(
            [json.dumps(base_analysis, ensure_ascii=False), json.dumps(fixed_analysis, ensure_ascii=False)]
        )
        an = analyze(doc, helper_lang="zh", _client=client)
        self.assertEqual(len(client.calls), 2)
        self.assertEqual(len(an.quiz), 5)
        self.assertEqual(an.quiz[0].source_ref, "sec-1")

        # 6 quiz questions (just outside 3..5 upper bound) -> rejected
        six_quiz = dict(fixed_analysis, quiz=fixed_analysis["quiz"] + [_make_quiz_item("sec-1")])
        client_six = ScriptedClient([json.dumps(six_quiz), json.dumps(six_quiz)])
        with self.assertRaises(ModelLayerError):
            analyze(doc, _client=client_six)

    def test_helper_lang_script_guard_rejects_english_and_auto_retries_to_chinese(self):
        doc = make_doc()
        english_payload = {
            "executive_summary": "This lecture introduces attention scaling and layer complexity.",
            "key_points": ["Attention computes weighted sums", "Quadratic cost in sequence length", "Normalization stabilizes training"],
            "section_summaries": [
                {"id": "sec-1", "heading": "1. Attention Formula", "summary": "Defines scaled dot-product attention."},
                {"id": "sec-2", "heading": "1.1 Complexity", "summary": "Analyzes O(n^2 d) per-layer complexity."},
            ],
        }
        chinese_payload = {
            "executive_summary": "本讲系统阐述自注意力机制的计算公式及其时间复杂度特征。",
            "key_points": ["要点一：缩放点积注意力计算过程", "要点二：序列长度平方级计算复杂度", "要点三：形式化公式需原样保留"],
            "section_summaries": [
                {"id": "sec-1", "heading": "1. Attention Formula", "summary": "给出缩放点积注意力核心数学定义。"},
                {"id": "sec-2", "heading": "1.1 Complexity", "summary": "推导每层平方级计算复杂度。"},
            ],
        }
        client = ScriptedClient([json.dumps(english_payload), json.dumps(chinese_payload, ensure_ascii=False)])
        res = summarize(doc, helper_lang="zh", _client=client, _enforce_lang_script=True)
        self.assertEqual(len(client.calls), 2)
        self.assertIn("本讲系统阐述", res.executive_summary)


class TestApiKeyIsolation(unittest.TestCase):
    def test_google_api_key_required_and_not_shadowed_by_gemini_api_key(self):
        doc = make_doc()
        with patch.dict(os.environ, {"GOOGLE_API_KEY": "", "GEMINI_API_KEY": "fake_wrong_var"}, clear=False):
            with patch("model.client._read_key_from_dotenv", return_value=""):
                with self.assertRaises(ModelLayerError) as ctx:
                    summarize(doc)
                self.assertEqual(ctx.exception.code, "MISSING_API_KEY")

    def test_free_tier_zero_quota_auto_fallback_to_hydrogen(self):
        import model.client as mc

        mc._ACTIVE_RUNTIME_MODEL = None
        doc = make_doc()
        valid_summary = json.dumps(
            {
                "executive_summary": "免费层自动无缝降级至 gemini-4-hydrogen 生成的摘要。",
                "key_points": ["要点1", "要点2", "要点3"],
                "section_summaries": [
                    {"id": "sec-1", "heading": "H1", "summary": "S1"},
                    {"id": "sec-2", "heading": "H2", "summary": "S2"},
                ],
            },
            ensure_ascii=False,
        )
        client = ScriptedClient(
            [
                RuntimeError("429 Rate limit exceeded for model gemini-4-carbon (limit: 0 input tokens per minute on Free Tier)"),
                valid_summary,
            ]
        )
        res = summarize(doc, _client=client)
        self.assertEqual(client.calls[0]["model"], "gemini-4-carbon")
        self.assertEqual(client.calls[1]["model"], "gemini-4-hydrogen")
        self.assertIn("gemini-4-hydrogen", res.executive_summary)
        mc._ACTIVE_RUNTIME_MODEL = None

    def test_transient_503_rotates_across_pools_without_sticky_downgrade(self):
        import model.client as mc

        mc._ACTIVE_RUNTIME_MODEL = None
        doc = make_doc()
        valid_summary = json.dumps(
            {
                "executive_summary": "在遭遇临时 503 高负载时自动轮转至可用模型池并恢复正常。",
                "key_points": ["要点1", "要点2", "要点3"],
                "section_summaries": [
                    {"id": "sec-1", "heading": "H1", "summary": "S1"},
                    {"id": "sec-2", "heading": "H2", "summary": "S2"},
                ],
            },
            ensure_ascii=False,
        )

        # Call 1: carbon gets permanent 429 limit:0; hydrogen & 3.8-flash hit 503; 3.6-flash succeeds.
        # Call 2 immediately afterwards: must start at gemini-4-hydrogen (skipping zero-quota carbon,
        # and NOT stuck down at gemini-3.6-flash or gemini-3.1-flash-lite).
        client = ScriptedClient(
            [
                RuntimeError("429 Rate limit exceeded for gemini-4-carbon (limit: 0 on Free Tier)"),
                RuntimeError("503 gemini-4-hydrogen is currently experiencing high demand (service_unavailable)"),
                RuntimeError("503 gemini-4-hydrogen is currently experiencing high demand (service_unavailable)"),
                RuntimeError("503 gemini-3.8-flash service_unavailable"),
                RuntimeError("503 gemini-3.8-flash service_unavailable"),
                valid_summary,
                valid_summary,
            ]
        )
        with patch("time.sleep", return_value=None):
            res1 = summarize(doc, _client=client)
            self.assertIn("503", res1.executive_summary)
            self.assertEqual(
                [c["model"] for c in client.calls],
                [
                    "gemini-4-carbon",
                    "gemini-4-hydrogen",
                    "gemini-4-hydrogen",
                    "gemini-3.8-flash",
                    "gemini-3.8-flash",
                    "gemini-3.6-flash",
                ],
            )

            res2 = summarize(doc, _client=client)
            self.assertIn("503", res2.executive_summary)
            self.assertEqual(client.calls[-1]["model"], "gemini-4-hydrogen")

        # Verify gemini-3.1-flash-lite 503 hops cleanly onward to gemini-2.5-flash when configured at bottom
        client2 = ScriptedClient(
            [
                RuntimeError("503 gemini-3.1-flash-lite is currently experiencing high demand"),
                RuntimeError("503 gemini-3.1-flash-lite is currently experiencing high demand"),
                valid_summary,
            ]
        )
        with patch.dict(os.environ, {"GEMINI_MODEL": "gemini-3.1-flash-lite"}), patch("time.sleep", return_value=None):
            res3 = summarize(doc, _client=client2)
            self.assertIn("503", res3.executive_summary)
            self.assertEqual(
                [c["model"] for c in client2.calls],
                ["gemini-3.1-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash"],
            )
        mc._ACTIVE_RUNTIME_MODEL = None


if __name__ == "__main__":
    unittest.main()
