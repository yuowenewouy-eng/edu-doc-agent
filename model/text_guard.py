"""Protected-span integrity guard & token estimation utilities for academic documents.

Ensures formulas (LaTeX), fenced code blocks, Markdown image/asset URLs, and numeric
citations remain 100% intact across translation batches, and estimates token counts
for >10k-token document chunking.
"""

from __future__ import annotations

import re

_FENCED_CODE_RE = re.compile(r"```[\s\S]*?```")
_DISPLAY_MATH_DOLLAR_RE = re.compile(r"\$\$[\s\S]*?\$\$")
_DISPLAY_MATH_BRACKET_RE = re.compile(r"\\\[[\s\S]*?\\\]")
_INLINE_MATH_DOLLAR_RE = re.compile(r"(?<!\$)\$(?!\$)([^\$\n]+?)(?<!\$)\$(?!\$)")
_INLINE_MATH_PAREN_RE = re.compile(r"\\\([^\n]+?\\\)")
_IMAGE_URL_RE = re.compile(r"!\[[^\]]*\]\(([^)]+)\)")
_CITATION_RE = re.compile(r"\[(\d+(?:\s*,\s*\d+)*)\]")
_CJK_RE = re.compile(r"[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]")


def extract_protected_spans(markdown_text: str) -> list[str]:
    """Extract ordered list of verbatim spans that must never be altered during translation."""
    spans: list[str] = []

    # 1. Fenced code blocks
    code_blocks = _FENCED_CODE_RE.findall(markdown_text)
    spans.extend(code_blocks)
    working = _FENCED_CODE_RE.sub(" ", markdown_text)

    # 2. Display math ($$...$$ and \[...\])
    disp_dollar = _DISPLAY_MATH_DOLLAR_RE.findall(working)
    spans.extend(disp_dollar)
    working = _DISPLAY_MATH_DOLLAR_RE.sub(" ", working)

    disp_bracket = _DISPLAY_MATH_BRACKET_RE.findall(working)
    spans.extend(disp_bracket)
    working = _DISPLAY_MATH_BRACKET_RE.sub(" ", working)

    # 3. Inline math ($...$ and \(...\))
    for match in _INLINE_MATH_DOLLAR_RE.finditer(working):
        spans.append(match.group(0))
    working = _INLINE_MATH_DOLLAR_RE.sub(" ", working)

    for match in _INLINE_MATH_PAREN_RE.finditer(working):
        spans.append(match.group(0))
    working = _INLINE_MATH_PAREN_RE.sub(" ", working)

    # 4. Image/asset URLs inside ![alt](url)
    for match in _IMAGE_URL_RE.finditer(working):
        spans.append(match.group(1).strip())
    working = _IMAGE_URL_RE.sub(" ", working)

    # 5. Numeric academic citations like [1] or [1, 2]
    for match in _CITATION_RE.finditer(working):
        spans.append(match.group(0))

    return spans


def find_missing_protected_spans(source_md: str, translated_md: str) -> list[str]:
    """Return any protected spans from `source_md` whose occurrence count decreased in `translated_md`."""
    expected = extract_protected_spans(source_md)
    if not expected:
        return []

    missing: list[str] = []
    seen_counts: dict[str, int] = {}
    for span in expected:
        seen_counts[span] = seen_counts.get(span, 0) + 1

    for span, required_count in seen_counts.items():
        actual_count = translated_md.count(span)
        if actual_count < required_count:
            missing.append(span)
    return missing


def estimate_tokens(text: str) -> int:
    """Heuristic token estimator (~4 Latin chars/token, ~1.2 tokens per CJK char)."""
    if not text:
        return 0
    cjk_count = len(_CJK_RE.findall(text))
    non_cjk_len = len(text) - cjk_count
    return int(cjk_count * 1.2 + (non_cjk_len / 3.8)) + 1
