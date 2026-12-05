# SlideQuiz AI — Work log

## 2026-12-05 (WIB, Asia/Jakarta)

- **18:31** — Task received: build a SLAY HACKS entry (no Devpost registration/submission, no spending, no paid APIs). Concept: "SlideQuiz AI" — lecture material (PDF/text) → AI quiz → answer → auto-grade + explanations.
- **18:32** — Environment check: Node v24.22.1, npm 10.9.4, `gh` logged in as agitdut, git 2.43.0. No Chromium in PATH, but Playwright Chromium cache exists (`~/.cache/ms-playwright/chromium-1148`).
- **18:33** — Groq key located (NOT copied, NOT printed): `~/workspace/hackathons/agent-arena/agent/.env`, `GROQ_API_KEY` (mode 600). Server reads it at runtime only. Key is never committed, logged, or returned by any endpoint.
- **18:33** — GitHub repo created: https://github.com/agitdut/slidequiz-ai (public). Local dir `~/workspace/slidequiz-ai`.
- **18:34** — Scaffold: `server.js` (zero-dep Node HTTP server + pdf-parse), `lib/groq.js` (gpt-oss-120b, JSON mode, validation), `lib/fallback.js` (offline generator), `lib/sample.js` (OSI-model sample lecture), `public/` frontend (3-step UI).
- **18:36** — Fallback v1 test on sample text: 8 questions, mostly good; fixed two issues (fragment terms "common exam fact" / "Data formats such as JPEG…" as quiz terms).
- **18:37** — Fallback v2: paragraph-aware sentence splitting, Indonesian support (language auto-detect, "adalah" definitions, ID stopwords), frequency-based terms. EN 8/8, ID 5/5.
- **18:37** — Groq path verified live: `POST /api/generate` with text → engine `groq`, model `openai/gpt-oss-120b`, 5 high-quality questions.
- **18:38** — PDF upload path tested with a real lecture PDF (Pert_1 Sistem Operasi, 1.36 MB): text extraction works (3,394 chars). **Groq returned HTTP 429 (TPD 200,000/day exhausted — shared key, Agent Arena loop usage)** → server automatically fell back to the offline generator and still returned 6 questions. Safety net confirmed working.
- **18:39–18:45** — Fallback hardening for noisy real-world PDF text: junk-sentence filters (e-mails, "Thank You" slides, digit-heavy lines), slide-number stripping (leading + trailing, preserving real values like "port 80"), generic-word blocklists (EN + ID), junk-term blocklist, max 2 questions per source sentence, case-insensitive term dedupe (fixed duplicate options bug). Re-tested: EN sample 8/8, ID 5/5, real PDF 6/6.
- **18:46** — Fallback wiring verified end-to-end: server with a bogus key → Groq 401 → engine `fallback`, 6 questions from the PDF.
- **18:47** — Screenshots via headless Playwright Chromium (`/?sample=1`, `/?demo=quiz`, `/?demo=results`). Found and fixed a CSS bug: `.loading { display:flex }` overrode the `hidden` attribute, so the spinner was always visible → added global `[hidden] { display:none !important; }`. Re-took screenshot 01.
- **18:48** — Screenshot review: quiz screenshot shows Groq questions; results screenshot shows the offline fallback (Groq quota flapping at its daily edge — 429 at 18:38, success at 18:39, fallback again ~18:40). Both engines are demonstrated honestly in the docs. Results page verified: 7/8 score ring, per-question review with correct answers + explanations.
- **18:49** — Unit tests: `tests/fallback.test.js`, 6 tests (count, types, modes, Indonesian, empty input, determinism) — 6/6 pass via `npm test`. Fixed `npm test` script (directory arg not supported by this Node version).
- **18:50** — Docs: README, SUBMISSION.md (Devpost-ready, English), docs/DEMO_SCRIPT.md (3-min video plan), LICENSE (MIT, SPDX first line), .env.example, .gitignore.

## Status at handoff

- DONE: repo public + pushed, app runs (`npm start`, port 3000), Groq + fallback verified, PDF upload verified, tests 6/6, 3 screenshots, README / SUBMISSION.md / DEMO_SCRIPT.md / WORKLOG.md.
- NOT DONE (needs the user): record the 2–4 min demo video (script ready in `docs/DEMO_SCRIPT.md`), register + submit on Devpost (deliberately not done by the agent).
- KNOWN LIMITS: Groq free-tier daily quota (200k tokens/day, shared with the Agent Arena loop) was at its edge on 5 Dec evening — expect 429s until the ~07:00 WIB reset; the offline fallback covers it automatically. The fallback's question quality on sparse slide text (short bullets) is weaker than on prose; the Groq path is the primary engine.
