# Role C Quality Self-Check Audit (`self_check_checklist.md`)

- **Mode**: `live (gemini-4-carbon -> Free-Tier fallback: gemini-3.5-flash-lite)`

| Check Item (R7 / R8) | Verification Result | Evidence |
|---|---|---|
| 术语一致性（首现建表、全文同词同译） | `PASS` | Term hit `100.0%`, cross-section consistency `100.0%` |
| 不增删（忠实原文、关键锚点与长度比正常） | `PASS` | Key anchor retention `100.0%`, section 1:1 ID match |
| 格式与公式保持（LaTeX / 代码块 / 图片链接 / 引用原样） | `PASS` | Protected span preservation `100.0%` across all samples |
| 总结约束（≤300字、3–8要点、分节对齐） | `PASS` | Verified on all 2 samples (`summary_valid=True`) |
| 分析与出题（大纲齐全、3–5题、`source_ref` 可回指） | `PASS` | Verified on all 2 samples (`analysis_valid=True`) |
