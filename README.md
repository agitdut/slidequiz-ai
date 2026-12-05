# SlideQuiz AI

**Lecture material in. Practice quiz out.**

SlideQuiz AI turns lecture slides and notes into a practice quiz in seconds: paste text or upload a PDF, get multiple-choice and fill-in-the-blank questions, answer them in the app, and get graded instantly — with an explanation for every question.

Built solo for **SLAY HACKS 2026** (Devpost, students-only hackathon).

## Demo

```bash
npm install
npm start
# open http://localhost:3000
```

No API key needed to try it: click **"Use sample lecture (OSI model)"**, then **Generate quiz**.

| Step | Screenshot |
|---|---|
| 1. Paste text or upload a PDF | ![Input](docs/screenshots/01-input-sample.png) |
| 2. Answer the quiz (questions by Groq) | ![Quiz](docs/screenshots/02-quiz.png) |
| 3. Results with per-question explanations (offline fallback shown here) | ![Results](docs/screenshots/03-results.png) |

Demo shortcuts (also handy for recording the video):
- `http://localhost:3000/?sample=1` — input step with the sample lecture preloaded
- `http://localhost:3000/?demo=quiz` — jumps straight to a generated quiz
- `http://localhost:3000/?demo=results` — jumps straight to graded results (one answer deliberately wrong)

## How it works

1. **Material in.** Paste lecture text, or upload a PDF — text is extracted server-side with `pdf-parse`.
2. **Questions out.** The server asks **Groq `openai/gpt-oss-120b`** (free tier, JSON mode) to write questions grounded *only* in the material: multiple-choice with plausible distractors, and fill-in-the-blank with the key term blanked out. Every question ships with an explanation.
3. **Answer & grade.** Grading is deterministic and local: exact option match for MCQ, case-insensitive match for fill-in. The results screen shows your score and a per-question review with the correct answer and why.
4. **It never fails outright.** If the Groq key is missing, the network fails, or the free-tier quota runs out, the server automatically falls back to a built-in **offline question generator** (`lib/fallback.js`): definition MCQs, cloze MCQs, and fill-in-the-blank, extracted from the material itself — in English and Indonesian. The UI shows which engine produced the questions.

Privacy: nothing you paste is stored on the server. Questions are generated per request and discarded.

## API

| Endpoint | Description |
|---|---|
| `GET /` | The app |
| `GET /api/health` | `{ ok, groq, model, uptimeSec }` — `groq` tells you if an AI key is configured |
| `GET /api/sample.txt` | The bundled sample lecture (OSI model) |
| `POST /api/generate` | `{ text }` or `{ pdfBase64, filename }`, plus `count` (3–12) and `types` (`mixed`/`mcq`/`fill`) → `{ engine, questions, stats }` |

## Configuration

```bash
cp .env.example .env   # then put your free Groq key in GROQ_API_KEY
```

Get a free key at https://console.groq.com. Without a key the app runs fully offline (the badge in the UI says so). The server also reads the key from the Agent Arena agent `.env` on this machine when present — the key is never copied into this repo, never logged, and never sent to the browser.

## Tests

```bash
npm test   # 6 unit tests for the offline generator (EN + ID, determinism)
```

## Project structure

```
server.js            Zero-dependency Node server (except pdf-parse)
lib/groq.js          Groq chat-completions client (JSON mode, validation)
lib/fallback.js      Offline question generator (EN + ID)
lib/sample.js        Bundled sample lecture (OSI model)
public/              Vanilla JS frontend, no build step
tests/               Unit tests for the fallback generator
docs/                Screenshots + demo video script
SUBMISSION.md        Devpost-ready submission text
```

## License

MIT — see [LICENSE](LICENSE).
