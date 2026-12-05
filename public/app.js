// SlideQuiz AI — frontend.
// Steps: 1) material in -> 2) answer the quiz -> 3) results + explanations.
// Grading is deterministic and local: MCQ = exact option match, fill-in =
// case-insensitive match after trimming whitespace and punctuation.
// Demo modes (used for screenshots / video capture):
//   ?demo=quiz    -> loads the sample lecture, generates questions, shows step 2
//   ?demo=results -> same, then answers everything (one deliberately wrong)
//                    and shows step 3

const $ = (id) => document.getElementById(id);
const state = { questions: [], engine: null, pdfBase64: null, pdfName: null };

function setStep(n) {
  [1, 2, 3].forEach((i) => {
    $('step' + i).hidden = i !== n;
    const li = document.querySelector(`#stepsBar li[data-step="${i}"]`);
    li.classList.toggle('active', i === n);
    li.classList.toggle('done', i < n);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showError(el, msg) {
  el.textContent = msg;
  el.hidden = !msg;
}

async function checkHealth() {
  try {
    const r = await fetch('/api/health');
    const d = await r.json();
    $('healthBadge').textContent = d.groq
      ? '● AI engine ready (Groq gpt-oss-120b)'
      : '● Offline mode (no AI key — template questions)';
  } catch {
    $('healthBadge').textContent = '● engine status unknown';
  }
}

function updateCount() {
  $('charCount').textContent = `${$('materialText').value.length.toLocaleString()} characters`;
}

function readPdfAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read the PDF file'));
    reader.readAsDataURL(file);
  });
}

async function generate() {
  const text = $('materialText').value.trim();
  showError($('step1Error'), '');
  if (!state.pdfBase64 && text.length < 200) {
    showError($('step1Error'), 'Please paste at least ~200 characters of material, or upload a PDF.');
    return;
  }
  $('generateBtn').disabled = true;
  $('generating').hidden = false;
  try {
    const payload = {
      count: Number($('countSelect').value),
      types: $('typeSelect').value,
    };
    if (state.pdfBase64) {
      payload.pdfBase64 = state.pdfBase64;
      payload.filename = state.pdfName;
    } else {
      payload.text = text;
    }
    const r = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || `Server error (HTTP ${r.status})`);
    state.questions = d.questions;
    state.engine = d.engine;
    renderQuiz(d);
    setStep(2);
  } catch (e) {
    showError($('step1Error'), e.message);
  } finally {
    $('generateBtn').disabled = false;
    $('generating').hidden = true;
  }
}

function renderQuiz(d) {
  const badge = $('engineBadge');
  if (d.engine === 'groq') {
    badge.textContent = '✦ Questions by Groq gpt-oss-120b';
    badge.classList.remove('fallback');
  } else {
    badge.textContent = '○ Offline mode — template-based questions';
    badge.classList.add('fallback');
    if (d.groqError) badge.title = 'Groq unavailable: ' + d.groqError;
  }
  const wrap = $('questions');
  wrap.innerHTML = '';
  d.questions.forEach((q, i) => {
    const div = document.createElement('div');
    div.className = 'q';
    div.dataset.index = i;
    const num = document.createElement('span');
    num.className = 'qnum';
    num.textContent = `Question ${i + 1} · ${q.type === 'mcq' ? 'Multiple choice' : 'Fill in the blank'}`;
    const h = document.createElement('h3');
    h.textContent = q.question;
    div.append(num, h);
    if (q.type === 'mcq') {
      q.options.forEach((opt) => {
        const label = document.createElement('label');
        label.className = 'opt';
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'q' + i;
        input.value = opt;
        input.addEventListener('change', updateProgress);
        label.append(input, document.createTextNode(opt));
        div.appendChild(label);
      });
    } else {
      const input = document.createElement('input');
      input.type = 'text';
      input.placeholder = 'Type the missing term…';
      input.setAttribute('data-q', i);
      input.addEventListener('input', updateProgress);
      div.appendChild(input);
    }
    wrap.appendChild(div);
  });
  updateProgress();
}

function getAnswers() {
  return state.questions.map((q, i) => {
    if (q.type === 'mcq') {
      const sel = document.querySelector(`input[name="q${i}"]:checked`);
      return sel ? sel.value : '';
    }
    const input = document.querySelector(`input[data-q="${i}"]`);
    return input ? input.value.trim() : '';
  });
}

function updateProgress() {
  const answers = getAnswers();
  const done = answers.filter((a) => a !== '').length;
  $('progressFill').style.width = `${(done / state.questions.length) * 100}%`;
  $('progressText').textContent = `${done} of ${state.questions.length} answered`;
}

function norm(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
}

function grade() {
  const answers = getAnswers();
  if (answers.some((a) => a === '')) {
    showError($('step2Error'), 'Please answer every question before checking.');
    return;
  }
  showError($('step2Error'), '');
  let correct = 0;
  const review = $('review');
  review.innerHTML = '';
  state.questions.forEach((q, i) => {
    const user = answers[i];
    const ok = q.type === 'mcq' ? user === q.answer : norm(user) === norm(q.answer);
    if (ok) correct++;
    const card = document.querySelector(`.q[data-index="${i}"]`);
    const clone = card.cloneNode(true);
    clone.classList.add(ok ? 'correct' : 'wrong');
    clone.querySelectorAll('input').forEach((el) => { el.disabled = true; });
    const verdict = document.createElement('div');
    verdict.className = 'verdict ' + (ok ? 'good' : 'bad');
    verdict.textContent = ok ? '✓ Correct' : `✗ Not quite — correct answer: ${q.answer}`;
    const explain = document.createElement('div');
    explain.className = 'explain';
    explain.innerHTML = `<b>Why:</b> ${escapeHtml(q.explanation)}`;
    clone.append(verdict, explain);
    review.appendChild(clone);
  });
  $('scoreText').textContent = `${correct}/${state.questions.length}`;
  const pct = Math.round((correct / state.questions.length) * 100);
  $('scoreLine').textContent =
    pct === 100 ? 'Perfect score! 🎉' :
    pct >= 70 ? 'Great work — you know this material well.' :
    pct >= 40 ? 'Decent start — review the explanations below.' :
    'Tough round — read the explanations and try again.';
  $('scoreSub').textContent = `${pct}% correct · ${state.engine === 'groq' ? 'questions by Groq gpt-oss-120b' : 'offline template questions'}`;
  setStep(3);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---- events ----
$('materialText').addEventListener('input', updateCount);
$('generateBtn').addEventListener('click', generate);
$('submitBtn').addEventListener('click', grade);
$('backBtn').addEventListener('click', () => setStep(1));
$('retryBtn').addEventListener('click', () => {
  document.querySelectorAll('#questions input').forEach((el) => {
    el.disabled = false;
    if (el.type === 'radio') el.checked = false;
    if (el.type === 'text') el.value = '';
  });
  renderQuiz({ engine: state.engine, questions: state.questions });
  setStep(2);
});
$('newBtn').addEventListener('click', () => {
  state.pdfBase64 = null;
  state.pdfName = null;
  $('pdfName').textContent = '';
  $('dropLabel').textContent = 'Drop a PDF here or click to browse';
  setStep(1);
});
$('sampleBtn').addEventListener('click', async () => {
  try {
    const r = await fetch('/api/sample.txt');
    $('materialText').value = await r.text();
    state.pdfBase64 = null;
    state.pdfName = null;
    $('pdfName').textContent = '';
    updateCount();
    $('materialText').focus();
  } catch {
    showError($('step1Error'), 'Could not load the sample lecture.');
  }
});
$('clearBtn').addEventListener('click', () => {
  $('materialText').value = '';
  state.pdfBase64 = null;
  state.pdfName = null;
  $('pdfName').textContent = '';
  $('dropLabel').textContent = 'Drop a PDF here or click to browse';
  updateCount();
});
$('pdfInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    showError($('step1Error'), 'Please choose a PDF file.');
    return;
  }
  try {
    state.pdfBase64 = await readPdfAsBase64(file);
    state.pdfName = file.name;
    $('pdfName').textContent = file.name;
    $('dropLabel').textContent = 'PDF attached — text will be extracted on generate';
  } catch (err) {
    showError($('step1Error'), err.message);
  }
});
const dz = $('dropzone');
['dragover', 'dragenter'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); }));
dz.addEventListener('drop', (e) => {
  const file = e.dataTransfer.files[0];
  if (file) {
    const dt = new DataTransfer();
    dt.items.add(file);
    $('pdfInput').files = dt.files;
    $('pdfInput').dispatchEvent(new Event('change'));
  }
});

// ---- demo modes for screenshots / video capture ----
async function demo(mode) {
  const r = await fetch('/api/sample.txt');
  $('materialText').value = await r.text();
  updateCount();
  await generate();
  if (mode === 'results') {
    state.questions.forEach((q, i) => {
      if (q.type === 'mcq') {
        // Answer everything right except question 2, on purpose.
        const want = i === 1 ? q.options.find((o) => o !== q.answer) : q.answer;
        const input = [...document.querySelectorAll(`input[name="q${i}"]`)].find((el) => el.value === want);
        if (input) input.checked = true;
      } else {
        const input = document.querySelector(`input[data-q="${i}"]`);
        if (input) input.value = i === 1 ? 'not the answer' : q.answer;
      }
    });
    updateProgress();
    grade();
  }
}

checkHealth();
updateCount();
const params = new URLSearchParams(location.search);
if (params.get('sample') === '1') {
  fetch('/api/sample.txt').then((r) => r.text()).then((t) => {
    $('materialText').value = t;
    updateCount();
  });
}
if (params.get('demo') === 'quiz' || params.get('demo') === 'results') {
  demo(params.get('demo'));
}
