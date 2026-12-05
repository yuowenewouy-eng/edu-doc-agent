# Model Layer (`model/`) — Role C Deliverable

Implements the Gemini 4 Carbon (`gemini-4-carbon`) integration, academic translation/summarization/analysis prompts, protected-span integrity guard, and quantitative evaluation suite.

## 1. Public Contract Signatures (`model/__init__.py`)

```python
from model import Document, Translation, Summary, Analysis, translate, summarize, analyze

tr: Translation = translate(doc, target_langs=["zh"], progress_cb=None)
sm: Summary     = summarize(doc)
an: Analysis    = analyze(doc, helper_lang="zh")
```

## 2. Key Engineering Guarantees
- **Verified SDK & Model**: Uses `google-genai >= 3.5.0` GA Interactions API (`client.interactions.create`) with verified model ID `gemini-4-carbon` and explicit `GOOGLE_API_KEY` loading (immune to `GEMINI_API_KEY` shadowing; never passes deprecated `temperature`/`top_p`/`top_k`).
- **Two-Stage Structured Fallback**: Attempt 1 enforces strict JSON Schema via `response_format`; on schema or domain-invariant failure, Attempt 2 degrades gracefully to raw JSON extraction with self-correction diagnostics.
- **Verbatim Formula / Code / Link Guard (`model/text_guard.py`)**: Automatically verifies every `$...$`, `$$...$$`, fenced code block, `/api/documents/...` image URL, and `[1]` citation in translated sections, triggering automatic repair retry if any span is altered.
- **Long Document (`>10k tokens`) Chunking & Glossary Locking**: Splits sections at clean boundaries when token budget exceeds `8,500` tokens per batch and propagates accumulated `glossary` across batches so technical terms translate identically throughout the entire document.

## 3. Running Unit Tests & Quality Evaluation

```powershell
# Run full unit, boundary, and end-to-end tests (zero API cost)
.\.venv\Scripts\python.exe -m pytest model/tests tests -v

# Run deterministic offline evaluation gate (zero API cost)
.\.venv\Scripts\python.exe -m model.eval --offline

# Run live Gemini 4 Carbon evaluation (requires GOOGLE_API_KEY in env or .env)
.\.venv\Scripts\python.exe -m model.eval
```

Evaluation outputs:
- `model/eval/report.md` & `model/eval/report.json` (Protected span rate, Term hit & consistency rate, Fact retention, `chrF2` reference similarity)
- `model/eval/self_check_checklist.md` (Item-by-item R7 quality audit table)
- `model/eval/outputs/*.json` (Full `Translation` / `Summary` / `Analysis` outputs per sample)
