# Model Layer Quality Evaluation Report (`report.md`)

- **Execution Mode**: `live (gemini-4-carbon -> Free-Tier fallback: gemini-3.5-flash-lite)`
- **Samples Evaluated**: `2`
- **Overall Quality Gate**: **`PASS`**

## 1. Aggregate Metrics

| Metric | Value | Gate Threshold |
|---|---|---|
| Schema & Invariant Pass Rate | `100%` | `100%` |
| Protected Span Integrity (Formulas / Code / Links / Citations) | `100.0%` | `100.0%` |
| Terminology Hit Rate | `100.0%` | `>= 80.0%` |
| Cross-Section Terminology Consistency | `100.0%` | `>= 80.0%` |
| Key Fact / Anchor Retention (No Omission) | `100.0%` | `100.0%` |
| Reference Translation Similarity (`chrF2`) | `83.92` | Informational |

## 2. Per-Sample Breakdown

| Sample ID | Span Integrity | Term Hit | Term Consistency | Bilingual 1st-Mention | Length Ratio | Fact Retention | chrF2 | Quiz Valid |
|---|---|---|---|---|---|---|---|---|
| `eval_os_01` | `100.0%` (9/9) | `100.0%` | `100.0%` | `0.0%` | `0.675` | `100.0%` | `87.11` | `True` (4 Qs) |
| `eval_dl_02` | `100.0%` (11/11) | `100.0%` | `100.0%` | `66.7%` | `0.802` | `100.0%` | `80.74` | `True` (3 Qs) |
