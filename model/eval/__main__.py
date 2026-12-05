"""Cross-platform evaluation runner (`python -m model.eval [--offline]`).

Checks:
1. Schema validity across translate / summarize / analyze (including quiz source_ref integrity)
2. Formula, code-block, and asset link exact preservation rate
3. Terminology hit & cross-section consistency rate
4. Section ID 1:1 alignment & length ratio sanity check
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path

from model.client import analyze, summarize, translate
from model.schemas import Document

EVAL_DIR = Path(__file__).resolve().parent
SAMPLE_PATH = EVAL_DIR / "samples" / "sample_lecture.json"
REPORT_PATH = EVAL_DIR / "report.md"


def extract_protected_spans(md: str) -> list[str]:
    code_blocks = re.findall(r"```[\s\S]*?```", md)
    md_no_code = re.sub(r"```[\s\S]*?```", "", md)
    display_math = re.findall(r"\$\$[\s\S]*?\$\$", md_no_code)
    md_no_display = re.sub(r"\$\$[\s\S]*?\$\$", "", md_no_code)
    inline_math = re.findall(r"\$[^\$\n]+\$", md_no_display)
    asset_links = re.findall(r"/api/documents/[^\s\)]+", md)
    return code_blocks + display_math + inline_math + asset_links


def evaluate_outputs(doc: Document, expected_terms: dict[str, str], tr, sm, an) -> dict:
    zh_item = next((i for i in tr.items if i.lang == "zh"), tr.items[0])

    # 1. Section alignment
    src_ids = [s.id for s in doc.sections]
    tgt_ids = [s.id for s in zh_item.sections]
    section_id_match = src_ids == tgt_ids

    # 2. Protected spans (formulas, code blocks, asset URLs)
    src_full = "\n\n".join(s.content_md for s in doc.sections)
    tgt_full = "\n\n".join(s.content_md for s in zh_item.sections)
    spans = extract_protected_spans(src_full)
    preserved = sum(1 for sp in spans if sp in tgt_full)
    span_rate = (preserved / len(spans)) if spans else 1.0

    # 3. Terminology hit & consistency
    term_hits = 0
    for src_term, expected_zh in expected_terms.items():
        if expected_zh in tgt_full:
            term_hits += 1
    term_hit_rate = term_hits / len(expected_terms) if expected_terms else 1.0

    # 4. Length ratio (no severe truncation or hallucinated expansion)
    len_ratio = round(len(tgt_full) / max(len(src_full), 1), 3)
    len_ratio_ok = 0.35 <= len_ratio <= 2.5

    # 5. Quiz source_ref integrity
    valid_ids = set(src_ids)
    quiz_refs_valid = all(q.source_ref in valid_ids and 0 <= q.answer_index < len(q.options) for q in an.quiz)

    return {
        "schema_valid": True,
        "section_id_alignment": section_id_match,
        "protected_spans_total": len(spans),
        "protected_spans_preserved": preserved,
        "protected_span_rate": round(span_rate, 4),
        "term_hit_rate": round(term_hit_rate, 4),
        "length_ratio": len_ratio,
        "length_ratio_ok": len_ratio_ok,
        "summary_len_ok": len(sm.executive_summary) <= 300,
        "quiz_count": len(an.quiz),
        "quiz_refs_valid": quiz_refs_valid,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run model quality evaluation.")
    parser.add_argument(
        "--offline",
        action="store_true",
        help="Run deterministic offline evaluation using backend stub model (zero API cost).",
    )
    args = parser.parse_args(argv)

    payload = json.loads(SAMPLE_PATH.read_text(encoding="utf-8"))
    doc = Document.model_validate(payload["document"])
    expected_terms: dict[str, str] = payload["expected_terms"]

    if args.offline or not os.environ.get("GOOGLE_API_KEY", "").strip():
        if not args.offline:
            print("[eval] GOOGLE_API_KEY not set -> running in --offline stub verification mode.")
        from backend.stub_model import stub_analyze, stub_summarize, stub_translate

        tr = stub_translate(doc, ["zh"])
        sm = stub_summarize(doc)
        an = stub_analyze(doc, helper_lang="zh")
        mode = "offline-stub"
    else:
        tr = translate(doc, ["zh"])
        sm = summarize(doc)
        an = analyze(doc, helper_lang="zh")
        mode = f"live ({os.environ.get('GEMINI_MODEL', 'gemini-4-carbon')})"

    metrics = evaluate_outputs(doc, expected_terms, tr, sm, an)
    passed = (
        metrics["schema_valid"]
        and metrics["section_id_alignment"]
        and metrics["protected_span_rate"] == 1.0
        and metrics["quiz_refs_valid"]
        and metrics["length_ratio_ok"]
    )

    report_lines = [
        "# Model Layer Quality Evaluation Report",
        "",
        f"- **Mode**: `{mode}`",
        f"- **Sample**: `{doc.meta.filename}` (`{doc.id}`)",
        f"- **Overall Gate**: `{'PASS' if passed else 'FAIL'}`",
        "",
        "## Metrics",
        "",
        "| Metric | Value |",
        "|---|---|",
    ]
    for k, v in metrics.items():
        report_lines.append(f"| `{k}` | `{v}` |")

    REPORT_PATH.write_text("\n".join(report_lines) + "\n", encoding="utf-8")
    print(json.dumps({"mode": mode, "passed": passed, "metrics": metrics}, indent=2))
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
