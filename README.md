---
title: Astral Lexicon
emoji: 🌌
colorFrom: indigo
colorTo: cyan
sdk: docker
app_port: 7860
pinned: false
short_description: Precision Lecture Translation, Summary & Traceable Quiz
---

# Edu-Doc-Agent — 智能教学文档精准转译·总结·分析智能体

> **Competition**: [ILMUcode : Jom Bina Hackathon (`competitions/2`)](https://hackathon.ilmu.ai/competitions/2)  
> **Team (Monash University Malaysia)**: MINGYANG YU · CHENG JIANG · ZHENGWEI ZHANG  
> **Target User**: Non-native international university students reading English STEM/CS lecture slides, handouts, and problem sets.  
> **Core Model**: Google `gemini-4-carbon` via `google-genai >= 3.5.0` Interactions API.

## 1. Project Architecture & Contract-First Split

```text
edu-doc-agent/
├── frontend/               # Role A: React + TypeScript + Vite SPA (Bilingual view, Outline, Quiz, Exports)
├── backend/                # Role B: FastAPI + Parser (PDF/Word/PPTX/MD/TXT + Tesseract OCR) + Async Orchestrator + SQLite
├── model/                  # Role C: Gemini 4 Carbon client + 3 Structured Prompts + Evaluation Harness
│   ├── prompts/            # translate.md | summarize.md | analyze.md (with prohibitions & few-shot examples)
│   └── eval/               # Sample lecture + `python -m model.eval` quality gate
├── docs/
│   ├── COMPETITION_RULES.md # Verbatim traceable competition rules & submission checklist
│   └── PROMPTS_V2_1.md      # Full v2.1 multi-agent specification & field-by-field contract
├── scripts/
│   ├── deploy.py           # Cross-platform test gate + git push helper
│   └── deploy.sh
├── tests/                  # Contract, parser, retry & end-to-end stub pipeline tests
└── Dockerfile              # Single-container full-stack build for instant Hackathon Live Link deployment
```

## 2. Parallel Team Workflow (3 Roles)

`main` holds the verified **v2.1 Shared Contract** (`model/schemas.py` & `frontend/src/types/contract.ts`). Each teammate works in an isolated directory/branch without blocking others:

| Role | Branch | Directory | Standalone Startup Mode |
|---|---|---|---|
| **Role A (Frontend)** | `feat/role-a-frontend` | `frontend/` | `VITE_USE_MOCK=true npm run dev` (or click "加载示例讲义" button) |
| **Role B (Backend)** | `feat/role-b-backend` | `backend/`, `scripts/` | `USE_STUB_MODEL=1 uvicorn backend.app:app --reload --port 8000` |
| **Role C (Model & Eval)** | `feat/role-c-model` | `model/` | `python -m model.eval --offline` (offline) / `python -m model.eval` (live with `GOOGLE_API_KEY`) |

## 3. Environment Variables

Copy `.env.example` to `.env` locally (never commit `.env`):

| Variable | Default | Description |
|---|---|---|
| `GOOGLE_API_KEY` | *(Required in prod)* | Google AI Studio API Key (read explicitly by `model/client.py`) |
| `GEMINI_MODEL` | `gemini-4-carbon` | Verified stable Gemini 4 Carbon model ID |
| `USE_STUB_MODEL` | `0` | Set `1` to use deterministic stub model without API charges |
| `OCR_MAX_PAGES` | `30` | Maximum pages processed via OCR for scanned PDFs |
| `MODEL_TIMEOUT_SEC` | `180` | Per-call timeout (with 1 automatic retry) |
| `STORAGE_DIR` | `./data` | Local SQLite & extracted document image assets directory |
| `VITE_API_BASE` | `http://localhost:8000` | Frontend API base URL (`""` in single-container Docker production) |

## 4. Quick Start (Local Development)

### Backend + Model Layer
> **Windows Environment Note**: Use standard Windows CPython (`python.org` / `uv` Python 3.11–3.13, `win_amd64`), not MSYS2 MinGW Python (`mingw_x86_64_ucrt_gnu`), so `pydantic-core` and `PyMuPDF` install prebuilt binary wheels without requiring a Rust compiler.

```bash
pip install -r backend/requirements.txt

# Option A: Run with Stub Model (no API cost)
USE_STUB_MODEL=1 uvicorn backend.app:app --reload --port 8000

# Option B: Run with Live Gemini 4 Carbon
export GOOGLE_API_KEY="your_api_key"   # PowerShell: $env:GOOGLE_API_KEY="your_api_key"
uvicorn backend.app:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Run Tests & Evaluation
```bash
# Unit & end-to-end contract tests
python -m unittest discover -s tests -v

# Offline quality gate
python -m model.eval --offline

# Live Gemini 4 Carbon evaluation report (writes model/eval/report.md)
python -m model.eval
```

## 5. Single-Container Deployment (Hackathon Mandatory `Work Link`)

The competition requires a live, publicly accessible URL (`Work Link`) and commits between **1–7 Dec 2026** (final submission due **8 Dec 2026, 12:00 PM**):

```bash
docker build -t edu-doc-agent .
docker run -p 8000:8000 -e GOOGLE_API_KEY="your_api_key" edu-doc-agent
```
Deploy this `Dockerfile` directly to **Google Cloud Run**, **Railway**, **Render**, or **Fly.io** with `GOOGLE_API_KEY` set in platform secrets to get an HTTPS Live Link with zero CORS configuration.

## 6. REST API Summary

- `POST /api/documents` (`multipart/form-data`, `file` ≤ 50MB) → `201 { id, document }`
- `POST /api/documents/{id}/translate` (`{ target_langs: ["zh"], force: false }`) → `202`
- `POST /api/documents/{id}/summarize` (`{ force: false }`) → `202`
- `POST /api/documents/{id}/analyze` (`{ helper_lang: "zh", force: false }`) → `202`
- `GET  /api/documents/{id}` → `200 { document, tasks: { translation, summary, analysis } }`
- `GET  /api/documents/{id}/assets/{asset_name}` → `200` (extracted image binary)
- `GET  /health` → `200 { status: "ok" }`

## 7. OCR Dependency & Open-Source License Notice

Scanned PDF fallback uses **Tesseract OCR** (`tesseract-ocr` system binary + `pytesseract` wrapper):
- **Tesseract OCR** is licensed under the **Apache License 2.0** (`https://github.com/tesseract-ocr/tesseract`).
- Windows local install (optional for scanned PDFs): `winget install UB-Mannheim.TesseractOCR`
- Ubuntu/Debian install: `sudo apt-get install -y tesseract-ocr tesseract-ocr-eng tesseract-ocr-chi-sim`
