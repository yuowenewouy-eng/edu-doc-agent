# ILMUcode : Jom Bina Hackathon — Final Submission Kit (`Astral Lexicon · Peta Bintang Ilmu`)

> **Hard Deadline**: **8 Dec 2026, 12:00 PM (Noon)** via `https://hackathon.ilmu.ai/` (`UploadWork`).  
> Recommended submission time: **Tonight (7 Dec)** or **8 Dec before 10:00 AM** (edits remain allowed on the portal until 12:00 PM).

---

## 1. Portal Fields — Ready to Copy & Paste

| Form Field | Exact Value | Limit Check |
|---|---|---|
| **Project Title** *(Required)* | `Astral Lexicon — Peta Bintang Ilmu` | Ready |
| **One-line Summary** *(Required)* | `Bilingual lecture translator, summary & source-traceable quiz for students` | **74 / 80 chars** |
| **Work Link** *(Required URL)* | `https://astral-lexicon.onrender.com/` | Public, zero-login |
| **Banner Image** *(Required)* | Upload `docs/banner_1920x1080.jpg` | `1920×1080` (16:9), ~389 KB (`≤ 1 MB`) |
| **Tags** *(Optional, press Enter each)* | `ILMUcode`, `EdTech`, `Multilingual`, `Agentic Workflow`, `University Students` | Ready |
| **Demo Video** *(Required URL, ≤ 2 min)* | `https://www.youtube.com/watch?v=51o1qzNI73s` | Verified HTTP 200 (`youtu.be/51o1qzNI73s`) |
| **Contact Email** *(Required)* | *(Use your registered Monash student email)* | Ready |

---

## 2. Project Description — Ready to Copy & Paste (Markdown)

Copy everything inside the fenced block below directly into the **Project Description** field on `hackathon.ilmu.ai` (verify `≤ 5,000` chars; current length is checked programmatically):

````markdown
## Who It's For & Real User Proof

**Built for non-native international university students** struggling to read fast-paced English STEM & Computer Science lecture slides, handouts, and problem sets.

![Real User Testing Astral Lexicon](https://astral-lexicon.onrender.com/real_user_proof.jpg)  
*([Direct photo link on GitHub](https://github.com/yuowenewouy-eng/edu-doc-agent/blob/main/docs/real_user_proof.jpg))*

> *"Reading 50-page CS slides full of hardware diagrams and formulas in a second language used to take me hours. Dragging the PDF straight into Astral Lexicon gave me side-by-side Chinese notes with every diagram and LaTeX formula intact—plus a self-quiz to check what I actually understood."*  
> — **International Computer Science Student, Monash University Malaysia** (tested live on real FIT1047 hardware slides & FIT1058 discrete math handouts)

---

## Live Links

- **Live Working Product (`Work Link`)**: https://astral-lexicon.onrender.com/ *(Zero login required — upload any `.pdf`, `.pptx`, `.docx`, `.md`, or `.txt`, or click **"载入星河示范讲义 / Load Sample"** for instant preview)*
- **Demo Video**: https://www.youtube.com/watch?v=51o1qzNI73s *(short link: https://youtu.be/51o1qzNI73s)*
- **GitHub Repository**: https://github.com/yuowenewouy-eng/edu-doc-agent *(Public repo; active build commits Dec 5–7, 2026)*

> **Note for Judges**: Hosted on Render free tier — if idle, the very first request may take ~30 seconds to wake up the container. Once awake, all uploads and analyses respond smoothly with no login barrier.

---

## Problem & Solution

Generic translators break inline/display math (`$...$`, `$$...$$`), mangle source code blocks, drop embedded lecture diagrams, misclassify photo-heavy lecture slides as scanned PDFs, and translate technical terms inconsistently across sections.

**Astral Lexicon (`Peta Bintang Ilmu`)** is a full-stack academic study copilot engineered to preserve 100% of formal academic structure while breaking down language and prerequisite barriers:

1. **Formula-, Code- & Figure-Safe Bilingual Reader**: Side-by-side source and translated sections with a protected-span guard verifying every LaTeX expression, fenced code block, citation (`[1]`), and extracted slide diagram remains intact across chunks.
2. **Locked Per-Language Terminology Glossary**: Extracts canonical term pairs on batch 1 and locks them across subsequent chunks (`Export .md`, `.docx`, `.csv`).
3. **Smart Slide & OCR Document Pipeline**: Supports `.pdf` (smart detection between sparse-text born-digital slide decks with embedded figures vs. scanned documents via Tesseract OCR + texture-noise sanitization), native `.pptx` (including tables, nested bullets, speaker notes, and slide images), `.docx`, `.md`, and `.txt` up to 50 MB.
4. **Executive Summary & Traceable Study Copilot**: Generates a `≤300`-char executive summary, 3–8 key takeaways, per-section digests, prerequisite concept breakdowns, a checkable review outline, and an MCQ self-quiz where every question links back to its exact source section modal.
5. **Adaptive 5-Locale Interface (`zh`, `en`, `ms`, `ja`, `ko`)**: Auto-matches browser language, includes a Bahasa Melayu UI accented with Dewan Bahasa dan Pustaka *Peribahasa* and *Bintang Pari* navigation telemetry, and enforces helper-language output matching the user's chosen UI locale.

---

## Technical Architecture

- **Frontend (`frontend/`)**: React 19 + TypeScript + Vite SPA, KaTeX math rendering, dual/single-column reader, HTML5 Canvas celestial backdrop (`prefers-reduced-motion` compliant), `.docx`/`.md`/`.csv` client-side exporters.
- **Backend (`backend/`)**: FastAPI + SQLite + PyMuPDF + python-docx + stdlib OpenXML `.pptx` parser + Tesseract OCR fallback (`26` unit & boundary tests passing).
- **AI Layer (`model/`)**: Google Gemini Interactions API with Pydantic JSON schema validation, protected-span & helper-language script verification, and automatic retry/fallback.

---

## Team — Monash University Malaysia

- **MINGYANG YU** (Team Lead)
- **CHENG JIANG**
- **ZHENGWEI ZHANG**
````

---

## 3. 90-Second Demo Video Recording Script (`≤ 2:00` YouTube URL)

Record your screen at `1080p` (`~90 seconds`, stay comfortably under `2:00` max). Upload to **YouTube** as **Unlisted** or **Public** (never Private!).

1. **0:00 – 0:15 · Hook & Real Problem**:
   - Open `https://astral-lexicon.onrender.com/` (wait once beforehand so the Render container is already warm!). Show the eye-opening intro animation landing on the homepage.
   - Voiceover/Caption: *"International students spend hours decoding English CS/STEM slides full of formulas, diagrams, and jargon. Meet Astral Lexicon — built for students we know at Monash Malaysia."*
2. **0:15 – 0:45 · Live Drag & Drop (`Computer Deconstruction.pdf` or `.pptx`)**:
   - Select `简体中文 (zh)` (or show switching `Bahasa Melayu` / `简体中文`) and drag a real lecture PDF directly into the dropzone.
   - Show the telemetry bar (`Computer Deconstruction` · `6 sections` · `7 pages`) and side-by-side bilingual cards with embedded hardware photos + clean terminology glossary at the bottom.
3. **0:45 – 1:15 · Summary, Prerequisite Breakdown & Traceable Quiz**:
   - Click tab 2 (**星核凝练总结 / Summary**) to show the executive summary, key takeaways, and collapsible section digests.
   - Click tab 3 (**深空解析 · 大纲与自测 / Analysis & Quiz**) to show the section tree, prerequisite breakdown, answer 1 quiz question, and click `[溯源 / Source]` to open the original section modal!
   - Briefly highlight the **Export `.md` / `.docx` / `.csv`** buttons.
4. **1:15 – 1:30 · Real User Proof & Wrap-up**:
   - Switch briefly to the live GitHub repo / real user test photo.
   - Voiceover/Caption: *"Tested live with real university coursework and fellow students — ready right now with zero login at `astral-lexicon.onrender.com`."*
