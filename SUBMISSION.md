# SLAY HACKS 2026 — Submission Draft (do not submit from here; submit via Devpost)

## Project name

**SlideQuiz AI** — Lecture material in. Practice quiz out.

## Tagline

Turn lecture slides and notes into a practice quiz in seconds — with instant grading and an explanation for every question.

## Overview

Students study from piles of slides and PDFs, then discover gaps in their understanding only during the exam. SlideQuiz AI closes that loop: paste lecture text or upload a PDF, and the app writes a practice quiz (multiple-choice + fill-in-the-blank), lets you answer it, and grades you instantly with a per-question explanation. It works in English and Indonesian, and it never fails outright — if the AI service is unavailable, a built-in offline generator still produces a real quiz from the material.

## Problem

- Lecture material is passive: re-reading slides feels like studying but rarely tests recall.
- Writing good practice questions by hand is slow, so most students never do it.
- Existing quiz tools either need a paid plan, upload your notes to a cloud, or break the moment an API quota runs out.

## Solution

A free, fast, privacy-respecting web app:

1. **Material in** — paste text or drop a PDF (text extracted server-side).
2. **Questions out** — AI writes questions grounded *only* in the material, with plausible distractors and explanations.
3. **Answer & learn** — instant grading, score ring, and a review screen that shows the correct answer and *why* for every question.

## AI implementation

- **Primary engine: Groq `openai/gpt-oss-120b`** (free tier), called through its OpenAI-compatible endpoint with `response_format: json_object`. The prompt constrains the model to the supplied material only, requests a strict question schema (MCQ with 4 distinct options + answer + explanation; fill-in with a blanked key term), and matches the material's language (English/Indonesian). Every response is validated server-side (schema, option count, answer ∈ options) before it reaches the user.
- **Offline fallback (no LLM):** a deterministic generator (`lib/fallback.js`) extracts key terms (acronyms, defined concepts, frequent content words), then builds definition MCQs ("What is X?" with the answer taken from the term's definitional sentence), cloze MCQs, and fill-in-the-blank questions — in English and Indonesian, with junk filtering (footers, e-mails, slide numbers, "Thank You" slides). It is also what makes the demo bulletproof: the app works with no key, no network, and no quota.
- **Grading** is deterministic and local: exact option match for MCQ, normalized case-insensitive match for fill-in.

## Tech stack

Node 22 (zero-dependency HTTP server), `pdf-parse` for PDF text extraction, vanilla JS frontend (no build step), Groq free tier. No database, nothing stored server-side.

## How to run the demo

```bash
npm install
npm start
# open http://localhost:3000
```

Click **"Use sample lecture (OSI model)"** → **Generate quiz** → answer → **Check my answers**. No API key is needed for the demo (offline fallback). With a free Groq key in `.env` (`GROQ_API_KEY`), questions come from `gpt-oss-120b` instead; the UI badge shows which engine was used.

Demo shortcuts: `/?sample=1` (sample preloaded), `/?demo=quiz` (straight to a quiz), `/?demo=results` (straight to graded results).

## Screenshots

See `docs/screenshots/`:
- `01-input-sample.png` — paste text or upload a PDF
- `02-quiz.png` — answering Groq-generated questions
- `03-results.png` — score + per-question review (offline fallback)

## Video demo

Script and scene plan: `docs/DEMO_SCRIPT.md` (2–4 minutes).

## What's next

- Spaced-repetition mode (re-quiz only the questions you missed)
- Export a quiz as a printable worksheet / Anki deck
- Multi-document quizzes (whole course module at once)
- Difficulty control and more question types (true/false, matching)

## Links

- Repository: https://github.com/agitdut/slidequiz-ai
- Built solo by Agit Dut (Informatics Engineering student) for SLAY HACKS 2026.
