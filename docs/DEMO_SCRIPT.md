# SlideQuiz AI — Demo video script (2–4 minutes)

Target length: ~3 minutes. Record in English, 1080p, browser at 1280×800.
Use the demo shortcuts so every take starts from a known state. Narration is
spoken over screen recording; keep the cursor slow and deliberate.

## Scene 1 — Hook (0:00–0:15)

**On screen:** landing page (`http://localhost:3000/`).
**Narration:**
> "It's the night before the exam. You have forty slides — and no idea what you actually remember. What if those slides could quiz you instead?"

## Scene 2 — Material in (0:15–0:50)

**On screen:** click **"Use sample lecture (OSI model)"** — the textarea fills with the lecture. Then click **"Generate quiz"**. The loading state appears briefly.
**Narration:**
> "SlideQuiz AI takes lecture material — pasted text or a PDF of your slides — and turns it into a practice quiz. Here I'm using the built-in sample lecture about the OSI model. One click, and the AI writes the questions."

## Scene 3 — Answering (0:50–1:45)

**On screen:** the quiz (`/?demo=quiz` also works for a clean take). Answer 2–3 questions on camera: one multiple-choice, one fill-in-the-blank. Point at the progress bar moving.
**Narration:**
> "Eight questions: multiple choice and fill-in-the-blank, all written from the material — nothing from outside it. Notice the badge: these were written by Groq's open-source 120-billion-parameter model, free tier. Answer at your own pace; the progress bar tracks you."

## Scene 4 — Results (1:45–2:30)

**On screen:** click **"Check my answers"**. Score ring (7/8 in the scripted take), then scroll the review: a green "Correct" card and the one red card with the correct answer and the "Why" explanation.
**Narration:**
> "Instant grading — and this is the part that matters: every question comes with an explanation, so a wrong answer becomes a lesson, not just a red mark. I got seven out of eight. The one I missed? Now I know why."

## Scene 5 — How it works + the safety net (2:30–3:00)

**On screen:** back to the input page; briefly show the README architecture section, or the `/?demo=results` page with the "Offline mode" badge.
**Narration:**
> "Under the hood it's a small Node server: Groq writes the questions, a PDF parser reads your slides, and grading runs locally. And if the AI service is ever down or out of quota, a built-in offline generator still writes a real quiz from your material — the demo never fails. Your notes are never stored. It works in English and Indonesian."

## Scene 6 — Close (3:00–3:15)

**On screen:** repo page (github.com/agitdut/slidequiz-ai).
**Narration:**
> "SlideQuiz AI — lecture material in, practice quiz out. Built solo for SLAY HACKS. Try it yourself — the link is in the submission."

## Recording notes

- Do a dry run first with `/?demo=quiz` and `/?demo=results` so you know exactly which questions appear.
- The scripted results take (`?demo=results`) answers everything correctly except question 2, giving a 7/8 score — use it for Scene 4.
- If Groq is rate-limited during recording, the app falls back automatically; the badge will say "Offline mode" — that's fine, mention the fallback in Scene 5 and keep recording.
- Keep the browser zoom at 100% and hide bookmarks bar for a clean frame.
