// Groq (free tier) question generation via the OpenAI-compatible endpoint.
// Model: openai/gpt-oss-120b. The API key is NEVER logged or returned; this
// module only reports success/failure to the caller.
//
// Key resolution is done by the caller (server.js): process.env, the repo's
// own .env, or the Agent Arena agent .env already on this machine.
const GROQ_API_BASE = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'openai/gpt-oss-120b';

function buildPrompt(text, count, types) {
  const mcqCount = types === 'fill' ? 0 : types === 'mcq' ? count : Math.ceil(count * 0.6);
  const fillCount = count - mcqCount;
  return [
    'You are an expert teacher creating practice quiz questions from lecture material.',
    'Return ONLY valid JSON, no markdown, no extra text, in exactly this shape:',
    '{"questions":[{"type":"mcq","question":"...","options":["...","...","...","..."],"answer":"...","explanation":"..."}]}',
    `Create exactly ${count} questions: ${mcqCount} of type "mcq" and ${fillCount} of type "fill".`,
    '- "mcq": question is a clear question about the material; options has exactly 4 distinct, plausible options; answer must equal one option exactly.',
    '- "fill": question is a sentence from the material with the key term replaced by "______"; answer is the missing term (short); explanation is the original sentence.',
    '- explanation (1-2 sentences) must be grounded in the material.',
    '- Match the language of the material: Indonesian material -> Indonesian questions, English material -> English questions.',
    '- Every question must be answerable from the material only. No outside knowledge.',
    '- Distractors must be plausible but clearly wrong according to the material.',
    '- Focus on key concepts, definitions, functions, numbers, and comparisons.',
    '',
    'LECTURE MATERIAL:',
    text,
  ].join('\n');
}

function validateQuestions(data, count) {
  if (!data || !Array.isArray(data.questions) || data.questions.length === 0) {
    throw new Error('Groq returned no questions array');
  }
  const out = [];
  for (const q of data.questions) {
    if (!q || typeof q.question !== 'string' || typeof q.answer !== 'string' || typeof q.explanation !== 'string') continue;
    if (q.type === 'mcq') {
      if (!Array.isArray(q.options) || q.options.length !== 4) continue;
      if (!q.options.includes(q.answer)) continue;
      if (new Set(q.options).size !== 4) continue;
      out.push({ type: 'mcq', question: q.question, options: q.options, answer: q.answer, explanation: q.explanation });
    } else if (q.type === 'fill') {
      if (!q.question.includes('______')) continue;
      out.push({ type: 'fill', question: q.question, answer: q.answer, explanation: q.explanation });
    }
    if (out.length >= count) break;
  }
  if (out.length < Math.min(3, count)) {
    throw new Error(`Groq returned only ${out.length} valid questions`);
  }
  return out;
}

async function generateWithGroq(apiKey, text, { count = 8, types = 'mixed' } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const res = await fetch(GROQ_API_BASE, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: 'system', content: 'You output only valid JSON matching the requested schema.' },
          { role: 'user', content: buildPrompt(text, count, types) },
        ],
        temperature: 0.3,
        max_tokens: 4000,
        reasoning_effort: 'low',
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`Groq HTTP ${res.status}: ${detail.slice(0, 200)}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error('Groq returned an empty completion');
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new Error('Groq output was not valid JSON');
    }
    return validateQuestions(parsed, count);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { generateWithGroq, GROQ_MODEL };
