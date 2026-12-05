// SlideQuiz AI — zero-dependency Node server (except pdf-parse for PDF text).
//
// Endpoints:
//   GET  /               -> the app (public/index.html)
//   GET  /app.js, /style.css, /sample.txt -> static assets
//   GET  /api/health     -> { ok, groq: true|false, model, uptimeSec }
//   POST /api/generate   -> { text } or { pdfBase64, filename }
//                          -> { engine: "groq"|"fallback", questions: [...], stats }
//
// Groq API key resolution (never logged, never returned):
//   1. process.env.GROQ_API_KEY
//   2. ./.env in this repo (gitignored)
//   3. the Agent Arena agent .env already on this machine
//      (~/workspace/hackathons/agent-arena/agent/.env) — read-only, no copy.
const http = require('http');
const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const { generateOffline } = require('./lib/fallback');
const { generateWithGroq, GROQ_MODEL } = require('./lib/groq');
const { SAMPLE_TEXT } = require('./lib/sample');

const PORT = Number(process.env.PORT || 3000);
const MAX_BODY_BYTES = 8 * 1024 * 1024;
const MAX_TEXT_CHARS = 60000; // for the fallback path
const MAX_LLM_CHARS = 12000; // prompt budget for the LLM path

function readKeyFromDotEnv(file) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const m = raw.match(/^GROQ_API_KEY=(.+)$/m);
    if (!m) return null;
    return m[1].trim().replace(/^["']|["']$/g, '');
  } catch {
    return null;
  }
}

function resolveGroqKey() {
  if (process.env.GROQ_API_KEY) return process.env.GROQ_API_KEY;
  const repoEnv = readKeyFromDotEnv(path.join(__dirname, '.env'));
  if (repoEnv) return repoEnv;
  const arenaEnv = readKeyFromDotEnv(
    path.join(process.env.HOME || '~', 'workspace/hackathons/agent-arena/agent/.env')
  );
  if (arenaEnv) return arenaEnv;
  return null;
}

const GROQ_KEY = resolveGroqKey();
const startedAt = Date.now();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
};

function serveStatic(req, res) {
  let urlPath = req.url.split('?')[0];
  if (urlPath === '/') urlPath = '/index.html';
  const file = path.join(__dirname, 'public', decodeURIComponent(urlPath));
  if (!file.startsWith(path.join(__dirname, 'public'))) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large (max 8 MB)'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function handleGenerate(req, res) {
  let body;
  try {
    body = JSON.parse(await readBody(req));
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid JSON body' }));
    return;
  }

  const count = Math.min(12, Math.max(3, Number(body.count) || 8));
  const types = ['mixed', 'mcq', 'fill'].includes(body.types) ? body.types : 'mixed';

  let text = '';
  let source = 'text';
  try {
    if (body.pdfBase64) {
      const buf = Buffer.from(body.pdfBase64, 'base64');
      if (buf.length === 0 || buf.length > MAX_BODY_BYTES) throw new Error('Empty or oversized PDF');
      const parsed = await pdfParse(buf);
      text = (parsed.text || '').replace(/\s+/g, ' ').trim();
      source = 'pdf';
    } else if (typeof body.text === 'string') {
      text = body.text.replace(/\s+/g, ' ').trim();
    }
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: `Could not read the material: ${e.message}` }));
    return;
  }

  if (text.length < 200) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Material too short — paste at least a few paragraphs or a longer PDF (min ~200 characters).' }));
    return;
  }

  const fullText = text.slice(0, MAX_TEXT_CHARS);
  let questions = null;
  let engine = 'fallback';
  let groqError = null;

  if (GROQ_KEY) {
    try {
      questions = await generateWithGroq(GROQ_KEY, fullText.slice(0, MAX_LLM_CHARS), { count, types });
      engine = 'groq';
    } catch (e) {
      groqError = e.message;
    }
  }
  if (!questions) {
    questions = generateOffline(fullText, { count, types });
    engine = 'fallback';
  }

  if (!questions || questions.length === 0) {
    res.writeHead(422, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      error: 'Could not generate questions from this material. Try a longer text with clear definitions and facts.',
      engine,
      groqError: groqError ? String(groqError).slice(0, 200) : null,
    }));
    return;
  }

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    engine,
    groqModel: engine === 'groq' ? GROQ_MODEL : null,
    groqError: engine === 'fallback' && groqError ? String(groqError).slice(0, 200) : null,
    questions,
    stats: { source, chars: fullText.length, count: questions.length },
  }));
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.url.startsWith('/api/health') && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      groq: Boolean(GROQ_KEY),
      model: GROQ_MODEL,
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
    }));
    return;
  }
  if (req.url === '/api/sample.txt' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(SAMPLE_TEXT);
    return;
  }
  if (req.url === '/api/generate' && req.method === 'POST') {
    handleGenerate(req, res).catch((e) => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: `Server error: ${e.message}` }));
    });
    return;
  }
  if (req.method === 'GET') {
    serveStatic(req, res);
    return;
  }
  res.writeHead(405);
  res.end('Method not allowed');
});

server.listen(PORT, () => {
  console.log(`SlideQuiz AI running at http://localhost:${PORT} (Groq ${GROQ_KEY ? 'enabled' : 'not configured — offline fallback only'})`);
});
