# Model Layer Quality Evaluation Report (`report.md`)

- **Execution Mode**: `offline-reference`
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
| Reference Translation Similarity (`chrF2`) | `100.0` | Informational |

## 2. Per-Sample Breakdown

| Sample ID | Span Integrity | Term Hit | Term Consistency | Bilingual 1st-Mention | Length Ratio | Fact Retention | chrF2 | Quiz Valid |
|---|---|---|---|---|---|---|---|---|
| `eval_os_01` | `100.0%` (9/9) | `100.0%` | `100.0%` | `100.0%` | `0.744` | `100.0%` | `100.0` | `True` (3 Qs) |
| `eval_dl_02` | `100.0%` (11/11) | `100.0%` | `100.0%` | `100.0%` | `0.746` | `100.0%` | `100.0` | `True` (3 Qs) |
