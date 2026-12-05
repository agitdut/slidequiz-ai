// Offline (no-LLM) question generator.
//
// Used whenever the Groq path is unavailable: no API key, network error,
// rate limit, or malformed model output. The demo must never fail outright,
// so this generator is a first-class citizen, not an afterthought.
//
// Strategies (all grounded only in the supplied text):
//   1. Definition MCQ — "What is X?" with the correct answer taken from the
//      predicate of X's definitional sentence, and distractors taken from
//      the predicates of three other terms' definitional sentences.
//   2. Cloze MCQ — a sentence with a key term blanked out; options are the
//      term plus three other key terms of similar shape.
//   3. Fill-in-the-blank — a sentence with a key term blanked; the answer
//      is the term itself, the explanation is the original sentence.
//
// Works in English and Indonesian (language is auto-detected).

const EN_STOP = ('the,a,an,and,or,but,of,to,in,on,for,with,by,at,from,as,is,are,was,were,be,been,' +
  'it,its,this,that,these,those,there,here,when,where,which,who,whom,what,how,why,' +
  'not,no,yes,if,then,than,so,such,only,also,can,could,will,would,should,may,might,' +
  'must,shall,do,does,did,have,has,had,each,every,all,any,some,more,most,other,' +
  'into,over,under,between,through,after,before,during,while,per,via,etc,eg,ie,' +
  'layer,layers,model,data,example,used,use,uses,using,common,important,main,most,' +
  'one,two,three,four,five,six,seven,eight,nine,ten,first,second,third').split(',');
const ID_STOP = ('yang,dan,atau,di,ke,dari,adalah,merupakan,ialah,ini,itu,dengan,untuk,pada,sebagai,' +
  'dalam,oleh,tidak,juga,lebih,sangat,dapat,akan,telah,sudah,jika,karena,saat,setiap,antara,' +
  'setelah,sebelum,tetapi,namun,bahwa,para,orang,hal,cara,proses,bagian,jenis,contoh,fungsi,' +
  'secara,atau,serta,hingga,sampai,antara,melalui,tersebut,merupakan,satu,dua,tiga,empat,' +
  'lima,enam,tujuh,delapan,sembilan,sepuluh,pertama,kedua,ketiga').split(',');
const STOPWORDS = new Set([...EN_STOP, ...ID_STOP]);

const ID_MARKERS = ['adalah', 'merupakan', 'yang', 'dengan', 'untuk', 'dalam', 'proses', 'tidak', 'juga', 'ialah'];
const EN_MARKERS = ['the', 'is', 'are', 'of', 'and', 'to', 'in', 'for', 'with', 'that'];

// Definitional verbs, English + Indonesian.
const DEF_VERBS = '(?:is|are|refers to|is responsible for|provides?|handles?|ensures?|is used|is the|adalah|merupakan|ialah|berfungsi(?: untuk)?|bertugas(?: untuk)?|digunakan(?: untuk)?)';

function detectLanguage(text) {
  const lower = ' ' + text.toLowerCase() + ' ';
  const id = ID_MARKERS.reduce((n, w) => n + (lower.split(` ${w} `).length - 1), 0);
  const en = EN_MARKERS.reduce((n, w) => n + (lower.split(` ${w} `).length - 1), 0);
  return id > en ? 'id' : 'en';
}

// Split into sentences, paragraph-aware: titles/headers (lines without
// terminal punctuation) are dropped instead of being glued to the next line.
function splitSentences(text) {
  const out = [];
  for (const para of text.split(/\n\s*\n/)) {
    const cleaned = para.replace(/\s+/g, ' ').trim();
    if (!/[.!?]$/.test(cleaned)) continue; // header / fragment, not a sentence
    const parts = cleaned.split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/);
    for (let s of parts) {
      s = s.trim();
      // Strip slide-number prefixes ("3. Memilih ..." -> "Memilih ...").
      s = s.replace(/^\d{1,2}[.)]\s+/, '');
      // Strip a trailing slide number ("... komputer 4." -> "... komputer."),
      // but keep real values ("... on port 80.").
      const trailing = s.match(/^(.*\S)\s+(\d{1,2})\.?$/);
      if (trailing && !/(port|layer|chapter|page|bits?|bytes?|ms|seconds?|minutes?|percent|%|level|version|step|part|model|type|class|grade|rank|number|no\.?|#)$/i.test(trailing[1])) {
        s = trailing[1] + '.';
      }
      if (s.length < 40 || s.length > 260 || !/[a-zA-Z]{3}/.test(s)) continue;
      if (s.includes('@')) continue; // e-mail / footer junk
      if (/thank you|terima kasih/i.test(s)) continue; // closing slides
      const digits = (s.match(/\d/g) || []).length;
      if (digits / s.length > 0.4) continue; // mostly numbers
      out.push(s);
    }
  }
  return out;
}

// Candidate key terms. Returns [{term, count}] sorted by score.
function extractTerms(text, sentences) {
  const freq = new Map();
  const add = (t, bonus = 0) => {
    const term = t.replace(/\s+/g, ' ').trim();
    if (!term || term.length < 2 || term.length > 42) return;
    if (STOPWORDS.has(term.toLowerCase())) return;
    if (/^[0-9]+$/.test(term)) return;
    if (/such as/i.test(term) || /,/.test(term)) return; // fragments, not terms
    if (/^(thank you|terima kasih|questions?|daftar pustaka|references)$/i.test(term)) return;
    freq.set(term, (freq.get(term) || 0) + 1 + bonus);
  };

  for (const m of text.matchAll(/\b[A-Z]{2,}(?:-[A-Z]+)?\b/g)) add(m[0]);
  for (const m of text.matchAll(/\b[A-Z][a-z]{2,}(?: [A-Z][a-z]{2,}){1,3}\b/g)) add(m[0]);
  for (const m of text.matchAll(/"([^"]{2,40})"/g)) add(m[1]);
  for (const m of text.matchAll(/\b\d+(?:\.\d+)?\s(?:bits|bytes|ms|seconds|minutes|layers|ports?|percent|%)\b/gi)) add(m[0]);

  // Frequent content words (any language): a word seen 2+ times is usually
  // a key concept of the material. Generic adjectives/verbs make weak quiz
  // answers, so they are excluded here.
  const WEAK_WORDS = new Set([
    'reliable', 'important', 'common', 'different', 'specific', 'direct', 'directly',
    'secure', 'fast', 'faster', 'local', 'logical', 'raw', 'ordered', 'multiple',
    'single', 'various', 'certain', 'major', 'basic', 'general', 'similar',
    'available', 'necessary', 'possible', 'entire', 'whole', 'following', 'previous',
    'next', 'menghasilkan', 'memengaruhi', 'membutuhkan', 'terjadi', 'menjadi',
    'memiliki', 'menggunakan', 'dilakukan', 'diberikan', 'disebut', 'terdapat',
    'sesuai', 'berikut', 'tersebut', 'serta', 'harus', 'perlu', 'sangat', 'yaitu',
    'yakni', 'agar', 'supaya', 'ketika', 'dimana', 'bagaimana', 'mengapa', 'berapa', 'kapan',
    'meningkatkan', 'meningkat', 'membuat', 'membantu', 'memberikan', 'menyebabkan',
    'address', 'addresses', 'sistem', 'operasi', 'sistems', 'jaringan', 'perangkat',
  ]);
  const words = text.toLowerCase().match(/[a-z\u00c0-\u024f]{4,}/g) || [];
  const wfreq = new Map();
  for (const w of words) {
    if (STOPWORDS.has(w) || WEAK_WORDS.has(w)) continue;
    wfreq.set(w, (wfreq.get(w) || 0) + 1);
  }
  for (const [w, c] of wfreq) {
    if (c >= 2) add(w, c - 1);
  }

  // Terms from "X is ..." / "X adalah ..." definitional openings are gold.
  for (const s of sentences) {
    const dm = s.match(new RegExp(`^(.{2,42}?)\\s+${DEF_VERBS}\\b`, 'i'));
    if (dm) {
      const head = dm[1].replace(/^(the|a|an)\s+/i, '').trim();
      if (!head || STOPWORDS.has(head.toLowerCase())) continue;
      if (/such as/i.test(head) || /,/.test(head)) continue;
      if (/^common\b/i.test(head)) continue;
      if (/^(it|they|this|that|these|those|he|she|we|you|there|here)\b/i.test(head)) continue;
      freq.set(head, (freq.get(head) || 0) + 2);
    }
  }

  // Dedupe case-insensitively ("Fotosintesis" vs "fotosintesis" are one term;
  // keep the capitalised form).
  const byLower = new Map();
  for (const [term, count] of freq) {
    const key = term.toLowerCase();
    const prev = byLower.get(key);
    if (!prev) {
      byLower.set(key, { term, count });
    } else {
      const better = /[A-Z]/.test(term) && !/[A-Z]/.test(prev.term) ? term : prev.term;
      byLower.set(key, { term: better, count: prev.count + count });
    }
  }

  return [...byLower.values()]
    .map(({ term, count }) => ({ term, count, score: count * 2 + Math.min(term.length, 20) / 10 }))
    .sort((a, b) => b.score - a.score || b.term.length - a.term.length);
}

function definitionalSentence(term, sentences) {
  const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b${esc}\\b`, 'i');
  const verb = new RegExp(`\\b${DEF_VERBS}\\b`, 'i');
  return sentences.find((s) => re.test(s) && verb.test(s)) || null;
}

// Extract a short answer phrase from a definitional sentence: the predicate
// after the definitional verb, cleaned up.
function predicateOf(term, sentence) {
  const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = sentence.match(
    new RegExp(`\\b${esc}\\b\\s+${DEF_VERBS}\\s+(.{10,120})`, 'i')
  );
  if (!m) return null;
  let p = m[1].replace(/[.;:]\s*$/, '').trim();
  if (p.length < 8 || p.length > 140) return null;
  return p.charAt(0).toLowerCase() + p.slice(1);
}

function shuffle(arr, rand) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function blankTerm(sentence, term) {
  const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return sentence.replace(new RegExp(`\\b${esc}\\b`, 'i'), '______');
}

const T = {
  en: {
    whatIs: (term) => `According to the material, what is ${term}?`,
    cloze: (blanked) => `Which term best completes the sentence?\n"${blanked}"`,
  },
  id: {
    whatIs: (term) => `Menurut materi, apa itu ${term}?`,
    cloze: (blanked) => `Istilah apa yang paling tepat melengkapi kalimat berikut?\n"${blanked}"`,
  },
};

function makeDefinitionMcq(term, defSent, otherPredicates, rand, lang) {
  const correct = predicateOf(term, defSent);
  if (!correct) return null;
  const unique = [...new Set(otherPredicates.filter((p) => p !== correct))];
  const distractors = shuffle(unique, rand).slice(0, 3);
  if (distractors.length < 3) return null;
  const options = shuffle([correct, ...distractors], rand);
  return {
    type: 'mcq',
    question: T[lang].whatIs(term),
    options,
    answer: correct,
    explanation: defSent,
  };
}

function makeClozeMcq(term, sentence, otherTerms, rand, lang) {
  const isStrong = (t) => /[A-Z]/.test(t) || /\s/.test(t) || /\d/.test(t);
  const pool = otherTerms.filter((t) => t !== term);
  // Prefer strong terms as distractors; fall back to any term.
  const others = shuffle(
    [...pool.filter(isStrong), ...pool.filter((t) => !isStrong(t))].slice(0, 8),
    rand
  ).slice(0, 3);
  if (others.length < 3) return null;
  const options = shuffle([term, ...others], rand);
  return {
    type: 'mcq',
    question: T[lang].cloze(blankTerm(sentence, term)),
    options,
    answer: term,
    explanation: sentence,
  };
}

function makeFill(term, sentence) {
  return {
    type: 'fill',
    question: blankTerm(sentence, term),
    answer: term,
    explanation: sentence,
  };
}

// Main entry: generate up to `count` questions.
// types: 'mixed' (default), 'mcq', 'fill'.
function generateOffline(text, { count = 8, types = 'mixed' } = {}) {
  const lang = detectLanguage(text);
  const sentences = splitSentences(text);
  if (sentences.length < 3) return [];
  const terms = extractTerms(text, sentences);
  if (terms.length < 4) return [];
  const rand = mulberry32(42 + text.length);
  const termList = terms.map((t) => t.term);

  const defs = [];
  for (const { term } of terms) {
    const s = definitionalSentence(term, sentences);
    if (s) {
      const p = predicateOf(term, s);
      if (p) defs.push({ term, sentence: s, predicate: p });
    }
    if (defs.length >= 20) break;
  }
  const allPredicates = defs.map((d) => d.predicate);

  // Strong terms (acronyms, capitalised phrases, multi-word) make better
  // cloze/fill-in questions than plain lowercase words — try them first.
  const isStrong = (t) => /[A-Z]/.test(t) || /\s/.test(t) || /\d/.test(t);
  const orderedTerms = [
    ...shuffle(termList.filter(isStrong), rand),
    ...shuffle(termList.filter((t) => !isStrong(t)), rand),
  ];

  const questions = [];
  const usedTerms = new Set();
  // Sparse slide text has few good sentences: allow at most 2 questions per
  // source sentence (different terms), so short material can still fill a quiz.
  const usedSentences = new Map();
  const claimSentence = (s) => {
    const n = usedSentences.get(s) || 0;
    if (n >= 2) return false;
    usedSentences.set(s, n + 1);
    return true;
  };

  // 1) Definition MCQs — the strongest offline question type.
  for (const d of shuffle(defs, rand)) {
    if (questions.filter((q) => q.type === 'mcq').length >= Math.ceil(count * 0.6)) break;
    if (usedTerms.has(d.term) || (usedSentences.get(d.sentence) || 0) >= 2) continue;
    const q = makeDefinitionMcq(d.term, d.sentence, allPredicates, rand, lang);
    if (q) {
      questions.push(q);
      usedTerms.add(d.term);
      claimSentence(d.sentence);
    }
  }

  // 2) Cloze MCQs for remaining terms.
  for (const term of orderedTerms) {
    if (questions.filter((q) => q.type === 'mcq').length >= Math.ceil(count * 0.7)) break;
    if (usedTerms.has(term)) continue;
    const sent = sentences.find(
      (s) => (usedSentences.get(s) || 0) < 2 && new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(s) && s.length > 50
    );
    if (!sent) continue;
    const q = makeClozeMcq(term, sent, termList, rand, lang);
    if (q) {
      questions.push(q);
      usedTerms.add(term);
      claimSentence(sent);
    }
  }

  // 3) Fill-in-the-blank questions.
  for (const term of orderedTerms) {
    if (types === 'mcq') break;
    if (questions.filter((q) => q.type === 'fill').length >= Math.max(2, count - questions.length)) break;
    if (usedTerms.has(term)) continue;
    const sent = sentences.find(
      (s) => (usedSentences.get(s) || 0) < 2 && new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(s) && s.length > 50 && s.length < 200
    );
    if (!sent) continue;
    questions.push(makeFill(term, sent));
    usedTerms.add(term);
    claimSentence(sent);
  }

  let out = questions;
  if (types === 'mcq') out = questions.filter((q) => q.type === 'mcq');
  if (types === 'fill') out = questions.filter((q) => q.type === 'fill');
  return shuffle(out, rand).slice(0, count);
}

module.exports = { generateOffline, splitSentences, extractTerms, detectLanguage };
