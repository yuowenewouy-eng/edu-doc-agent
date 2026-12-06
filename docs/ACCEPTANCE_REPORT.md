# Full-Stack Acceptance & Self-Check Report (`ACCEPTANCE_REPORT.md`)

> **Project**: Astral Lexicon · 知海星图 (`edu-doc-agent`)  
> **Competition**: ILMUcode : Jom Bina Hackathon (`https://hackathon.ilmu.ai/competitions/2`)  
> **Verified Date**: `2026-12-06`

---

## 1. Shared Contract Field-by-Field Verification
- [x] `Document`: `{ id, title, source_lang, mime_type, sections:[{id, level, heading, content_md}], meta:{filename, uploaded_at, ocr_used, page_count} }` — identical in `model/schemas.py` and `frontend/src/types/contract.ts`.
- [x] `Translation`: `{ target_langs, items:[{lang, sections:[{id, heading, content_md}], glossary:[{src, tgt, lang}]}] }` — 1:1 aligned.
- [x] `Summary`: `{ executive_summary (<=300 chars), key_points (3..8), section_summaries:[{id, heading, summary}] }` — 1:1 aligned.
- [x] `Analysis`: `{ helper_lang, structure, key_terms:[{term, translation, definition, context}], difficult_points, suggested_study_order, outline:{objectives, sections}, quiz:[{question, options, answer_index, explanation, source_ref}] }` — 1:1 aligned.
- [x] REST Endpoints: `POST /api/documents`, `POST /api/documents/{id}/translate|summarize|analyze`, `GET /api/documents/{id}`, `GET /api/documents/{id}/assets/{asset_name}`, `GET /health` — 100% implemented and verified.

---

## 2. Role A Acceptance Checklist (Frontend Cosmic UI & Exports)
- [x] **Visual Identity ("Astral Lexicon · 知海星图")**: Custom 60fps HTML5 Canvas (`CosmicStarfield.tsx`) featuring 3-layer parallax cosmos, diagonal flowing Milky Way ribbon, twinkling star flares, and subtle Antigravity cursor swirl physics.
- [x] **R1 Upload**: Drag-and-drop + file picker supporting `.pdf`, `.docx`, `.md`, `.txt` (`<=50MB`), XHR byte-level progress bar (`0%–100%`), and readable error alerts for empty/oversized/unsupported files.
- [x] **R2 Language Selection**: Multi-select ISO 639-1 language chips (`zh` checked by default + `ms`, `ja`, `ko`, `es`, `fr`, `de`, `ar` + custom ISO 639-1 code adder).
- [x] **R3 Result Tabs**: Accessible WAI-ARIA `tablist` (`星轨精准转译` / `星核凝练总结` / `深空解析 · 大纲与自测`) with keyboard `ArrowLeft` / `ArrowRight` navigation.
- [x] **R4 Translation View**: Multi-language switcher, **Bilingual Side-by-Side (`原文 | 译文`) vs Single-Column** toggle, true KaTeX math rendering (`$...$` / `$$...$$`), code blocks with copy button, Markdown tables, embedded images, citation chips `[1]`, and searchable glossary drawer.
- [x] **R5 Summary View**: Corona executive summary card with character counter, numbered key takeaways, and collapsible section summaries with expand/collapse-all toggle.
- [x] **R6 Analysis View**: Indented chapter structure tree (click to preview source section), difficult points with prerequisites, study pathway, interactive checkable **Lecture Outline**, searchable bilingual key-terms table, and **Interactive Self-Test Quiz** (answers & explanations collapsed by default, click to reveal, `source_ref` modal jump).
- [x] **R7 Multi-Format Exports (`exporters.ts`)**:
  - Translation: `.md` & `.docx`
  - Summary: `.md` & `.docx`
  - Analysis: `.md` & `.docx`
  - Lecture Outline: `.md`
  - Terminology Glossary: UTF-8 BOM `.csv`
  - Self-Test Quiz: `.md` & UTF-8 BOM `.csv` (with answer & explanation columns)
- [x] **R8 Task State & Retry**: Live polling with automatic stop upon completion, stage progress indicator, and `force: true` retry button on failure.
- [x] **R9 Accessibility**: `:focus-visible` high-contrast cyan focus rings, `>14:1` body text contrast (`>=4.5:1`), `prefers-reduced-motion` media query listener + manual starfield motion pause toggle.

---

## 3. Role B Acceptance Checklist (Backend, Parser, OCR & Deployment)
- [x] **R1 Multi-Format Parser (`backend/parser.py`)**: Font-size-aware PDF heading extraction + embedded image extraction, body-order `.docx` paragraph/heading/table/image extraction, Markdown & TXT section splitting, `langdetect` ISO 639-1 detection.
- [x] **R1b Scanned PDF OCR**: Automatic fallback when average visible characters `<30/page` using Apache-2.0 `pytesseract` / Tesseract (`meta.ocr_used=true`), `OCR_MAX_PAGES` guard (`413`), and blank-image detection (`422 EMPTY_DOCUMENT_TEXT`).
- [x] **R2–R5 Orchestration, Idempotency & SQLite Persistence**: Non-duplicate billing on repeated `doc_id + target_langs`, incremental translation merging for newly added languages, `180s` timeout + automatic retry, SQLite persistence across restarts with stale `running` recovery.
- [x] **R6–R8 CI, Single-Container Live Link & Security**: `.github/workflows/ci.yml`, multi-stage `Dockerfile` serving SPA + API on a single port, `scripts/deploy.py`, path-traversal protection, and zero secrets in git history (`22/22` pytest tests passing).

---

## 4. Role C Acceptance Checklist (Gemini 4 Model, Prompts & Live Eval)
- [x] **R1–R5 Client & Guard (`model/client.py`, `model/text_guard.py`)**: Verified `google-genai >= 3.5.0` GA `interactions.create`, multi-tier Free-Tier fallback (`gemini-4-carbon -> gemini-4-hydrogen -> gemini-3.5-flash-lite`), 2-stage JSON validation/fallback, `>10k` token chunking with cross-batch glossary locking, and 100% verbatim formula/code/link verification.
- [x] **R6–R8 Prompts & Live Evaluation**: 3 prompt files with schemas, prohibitions & 2 few-shot examples each; live evaluation report (`model/eval/report.md`) passed with **100% formula preservation**, **100% terminology consistency**, and **`83.92` average `chrF2`**.
