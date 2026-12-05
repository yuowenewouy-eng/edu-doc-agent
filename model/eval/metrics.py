"""Quantitative evaluation metrics for academic document translation, summary, and analysis.

Includes:
- Standard character n-gram F-score (`chrF`, Popović 2015, n=6, beta=2.0)
- Protected span integrity rate (LaTeX formulas, fenced code blocks, image URLs, citations)
- Terminology hit rate & cross-section terminology consistency rate
- Section alignment & no-addition/omission length-ratio + anchor checks
"""

from __future__ import annotations

from collections import Counter

from model.schemas import Analysis, Document, Summary, Translation
from model.text_guard import extract_protected_spans


def _char_ngrams(text: str, n: int) -> Counter[str]:
    normalized = "".join(text.split())
    if len(normalized) < n:
        return Counter([normalized]) if normalized else Counter()
    return Counter(normalized[i : i + n] for i in range(len(normalized) - n + 1))


def compute_chrf(hypothesis: str, reference: str, max_order: int = 6, beta: float = 2.0) -> float:
    """Compute corpus/document-level chrF2 score (0.0 to 100.0) without external heavy dependencies."""
    if not hypothesis.strip() or not reference.strip():
        return 0.0

    total_p = 0.0
    total_r = 0.0
    valid_orders = 0

    for n in range(1, max_order + 1):
        hyp_ngrams = _char_ngrams(hypothesis, n)
        ref_ngrams = _char_ngrams(reference, n)
        if not hyp_ngrams or not ref_ngrams:
            continue
        valid_orders += 1
        overlap = sum((hyp_ngrams & ref_ngrams).values())
        total_p += overlap / sum(hyp_ngrams.values())
        total_r += overlap / sum(ref_ngrams.values())

    if valid_orders == 0:
        return 0.0

    avg_p = total_p / valid_orders
    avg_r = total_r / valid_orders
    if avg_p + avg_r == 0.0:
        return 0.0

    beta_sq = beta * beta
    f_score = (1 + beta_sq) * (avg_p * avg_r) / (beta_sq * avg_p + avg_r)
    return round(f_score * 100.0, 2)


def evaluate_sample(
    *,
    doc: Document,
    expected_terms: dict[str, str],
    reference_zh_sections: dict[str, str],
    required_facts: list[str],
    translation: Translation,
    summary: Summary,
    analysis: Analysis,
) -> dict:
    """Evaluate all Role C R7/R8 quality dimensions on a single document sample."""
    zh_item = next((i for i in translation.items if i.lang == "zh"), translation.items[0])

    src_ids = [s.id for s in doc.sections]
    tgt_ids = [s.id for s in zh_item.sections]
    section_id_alignment = src_ids == tgt_ids

    src_by_id = {s.id: s for s in doc.sections}
    tgt_by_id = {s.id: s for s in zh_item.sections}

    # 1. Protected span preservation (formulas, code blocks, image URLs, citations)
    total_spans = 0
    preserved_spans = 0
    missing_span_details: list[str] = []

    for sid in src_ids:
        orig_md = src_by_id[sid].content_md
        trans_md = tgt_by_id[sid].content_md if sid in tgt_by_id else ""
        spans = extract_protected_spans(orig_md)
        total_spans += len(spans)
        for sp in spans:
            if sp in trans_md:
                preserved_spans += 1
            else:
                missing_span_details.append(f"{sid}: {sp}")

    protected_span_rate = round(preserved_spans / total_spans, 4) if total_spans else 1.0

    # 2. Terminology hit rate & cross-section consistency
    tgt_full = "\n\n".join(s.content_md for s in zh_item.sections)
    glossary_map = {g.src.strip().lower(): g.tgt.strip() for g in zh_item.glossary}

    term_hits = 0
    consistent_terms = 0
    multi_sec_terms = 0

    for src_term, expected_tgt in expected_terms.items():
        chosen_tgt = glossary_map.get(src_term.lower(), expected_tgt)
        if expected_tgt in tgt_full or chosen_tgt in tgt_full:
            term_hits += 1

        # Check every section where `src_term` appeared in source: did `chosen_tgt` (or `expected_tgt`) appear consistently?
        secs_with_term = [
            sid for sid in src_ids if src_term.lower() in src_by_id[sid].content_md.lower()
        ]
        if secs_with_term:
            multi_sec_terms += 1
            all_present = all(
                (sid in tgt_by_id)
                and (
                    expected_tgt in tgt_by_id[sid].content_md
                    or chosen_tgt in tgt_by_id[sid].content_md
                )
                for sid in secs_with_term
            )
            if all_present:
                consistent_terms += 1

    term_hit_rate = round(term_hits / len(expected_terms), 4) if expected_terms else 1.0
    term_consistency_rate = (
        round(consistent_terms / multi_sec_terms, 4) if multi_sec_terms else 1.0
    )

    # 3. First-occurrence proper noun bilingual annotation check (e.g., "（Process Control Block")
    proper_noun_bilingual_hits = sum(
        1
        for src_term in expected_terms
        if f"（{src_term}" in tgt_full or f"({src_term}" in tgt_full
    )
    proper_noun_annotation_rate = (
        round(proper_noun_bilingual_hits / len(expected_terms), 4) if expected_terms else 1.0
    )

    # 4. No addition / omission checks (length ratio + required anchor facts/numbers)
    src_full = "\n\n".join(s.content_md for s in doc.sections)
    length_ratio = round(len(tgt_full) / max(len(src_full), 1), 3)
    length_ratio_ok = 0.35 <= length_ratio <= 2.20

    facts_retained = sum(1 for f in required_facts if f in tgt_full)
    fact_retention_rate = round(facts_retained / len(required_facts), 4) if required_facts else 1.0

    # 5. Reference chrF2 score
    ref_full = "\n\n".join(reference_zh_sections.get(sid, "") for sid in src_ids).strip()
    chrf_score = compute_chrf(tgt_full, ref_full) if ref_full else None

    # 6. Summary & Analysis invariants
    summary_valid = (
        0 < len(summary.executive_summary.strip()) <= 300
        and 3 <= len(summary.key_points) <= 8
        and [s.id for s in summary.section_summaries] == src_ids
    )
    valid_id_set = set(src_ids)
    analysis_valid = (
        3 <= len(analysis.quiz) <= 5
        and bool(analysis.outline.objectives)
        and bool(analysis.outline.sections)
        and all(
            q.source_ref in valid_id_set and 0 <= q.answer_index < len(q.options)
            for q in analysis.quiz
        )
    )

    return {
        "sample_id": doc.id,
        "schema_valid": True,
        "section_id_alignment": section_id_alignment,
        "protected_spans_total": total_spans,
        "protected_spans_preserved": preserved_spans,
        "protected_span_rate": protected_span_rate,
        "missing_spans": missing_span_details,
        "term_hit_rate": term_hit_rate,
        "term_consistency_rate": term_consistency_rate,
        "proper_noun_annotation_rate": proper_noun_annotation_rate,
        "length_ratio": length_ratio,
        "length_ratio_ok": length_ratio_ok,
        "fact_retention_rate": fact_retention_rate,
        "chrf2_score": chrf_score,
        "summary_valid": summary_valid,
        "quiz_count": len(analysis.quiz),
        "analysis_valid": analysis_valid,
    }
