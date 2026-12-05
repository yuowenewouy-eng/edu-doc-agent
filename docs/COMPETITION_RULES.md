# Official Competition Rules & Traceability (`COMPETITION_RULES.md`)

> **Source of Truth**: Extracted verbatim from `https://hackathon.ilmu.ai/competitions/2` and its official submission portal schema on `2026-12-05`. Every requirement below is traceable to the official event page.

## 1. Event Identity & Theme
- **Competition Title**: `ILMUcode : Jom Bina Hackathon`
- **Organizer**: YTL AI Labs (`© 2026 YTL AI Labs Sdn Bhd`, Contact: `hackathon@ytlailabs.com`)
- **Track**: `ILMUcode`
- **Format**: Offline and Online (University students across Malaysia)
- **Tagline / Core Brief**:
  > *"Build Something Useful for Someone You Know — Ship a working product in 1 week, for someone you actually know... You don't need a big idea or a perfect pitch. You need something that works, and one real person who used it."*

## 2. Official Schedule & Hard Deadlines
| Stage | Official Window | Project Action / Gate |
|---|---|---|
| **Registration** | Nov 13, 12:00 PM – Nov 27, 2026, 10:00 PM | Closed (All teammates must be registered from the same university with student emails) |
| **Building Window** | Dec 1, 12:00 AM – Dec 8, 2026, 12:00 PM | **GitHub commits requirement**: *"Your GitHub repo, with commits made between 1 and 7 Dec"* — ensure core commits are pushed by **Dec 7, 2026** |
| **Submission Window** | Dec 1, 11:00 PM – **Dec 8, 2026, 12:00 PM** | **Hard Deadline**: Dec 8, 2026 at 12:00 PM (Noon) |
| **Judging** | Dec 9, 10:00 AM – Dec 14, 2026, 10:00 PM | Live link (`Work Link`) must remain online and reachable throughout this window |
| **Top 10 Results** | Dec 15, 2026, 5:00 PM | Top 10 advance to live demo Finals Day in January 2027 |

## 3. Team Eligibility Rules
- Teams of **1–4 members** (solo builders welcome).
- All team members must belong to the **same university** and register with their **student email**.
- Each participant may join **only one team**.

## 4. Mandatory Deliverables Checklist
Per the official competition brief and portal upload specification (`UploadWork` form):
- [ ] **Live Working Product Link (`Work Link`, Required URL)**: Publicly accessible URL judges can open and test directly in a browser (include test credentials in description if login is used; zero-login demo preferred).
- [ ] **GitHub Repository Link**: Included in Project Description, containing commits made between **1 Dec and 7 Dec 2026** (must be accessible to judges — `Public` recommended).
- [ ] **Demo Video (`Demo Video`, Required URL)**: Up to **2 minutes** (e.g., YouTube URL).
- [ ] **Real User Proof**: *"One line on who it's for, plus proof they used it (a screenshot, quote or photo)"* included in the submission description.
- [ ] **Portal Form Assets**:
  - **Project Title** (Required)
  - **One-line Summary** (Required, **≤ 80 characters**)
  - **Project Description** (Required, Markdown, **≤ 5,000 characters**)
  - **Banner Image** (Required, `PNG` / `JPG` / `WEBP`, **16:9 aspect ratio** e.g. `1920×1080`, **≤ 1 MB**)
  - **Contact Email** (Required)

## 5. Model, API & Licensing Compliance
- **Public Page Statement**: Every registered builder receives free access to `ILMUcode` (AI coding platform). No clause on the public competition page prohibits calling external runtime AI APIs (such as Google Gemini API `gemini-4-carbon`).
- **Pending Team Verification Item**: The registration-stage Terms PDF (`termsUrl` hosted on S3) requires signed registration session access and is not publicly viewable post-registration. Team lead should verify onboarding email / official Discord announcements to confirm whether any additional runtime API or attribution rule applies.
- **Open-Source & Secrets Hygiene**:
  - OCR engine (`Tesseract` / `pytesseract`) uses **Apache-2.0** license (declared in `README.md`).
  - API keys (`GOOGLE_API_KEY`) are read strictly from environment variables and never committed to git history.

## 6. Alignment Record with Project Architecture (v2.1)
1. Added root multi-stage `Dockerfile` + FastAPI static SPA hosting (`frontend/dist`) so the team can deploy a single container and obtain the mandatory **Live Link** without CORS breakage.
2. Enforced `1–7 Dec` commit window awareness in `README.md` and `scripts/deploy.py`.
3. Aligned product UX (bilingual side-by-side lecture view, glossary, prerequisite breakdown, traceable self-quiz) directly with a real target user: non-native international university students studying English lecture materials.
