// Unit tests for the offline question generator (no network, no API key).
const test = require('node:test');
const assert = require('node:assert/strict');
const { generateOffline, detectLanguage } = require('../lib/fallback');
const { SAMPLE_TEXT } = require('../lib/sample');

test('generates the requested number of questions from the sample lecture', () => {
  const qs = generateOffline(SAMPLE_TEXT, { count: 8, types: 'mixed' });
  assert.equal(qs.length, 8);
  for (const q of qs) {
    assert.ok(['mcq', 'fill'].includes(q.type));
    assert.equal(typeof q.question, 'string');
    assert.equal(typeof q.answer, 'string');
    assert.equal(typeof q.explanation, 'string');
    assert.ok(q.answer.length > 0);
    if (q.type === 'mcq') {
      assert.equal(q.options.length, 4);
      assert.equal(new Set(q.options).size, 4, 'options must be distinct');
      assert.ok(q.options.includes(q.answer), 'answer must be one of the options');
    } else {
      assert.ok(q.question.includes('______'), 'fill-in must contain a blank');
    }
  }
});

test('mixed output contains both question types', () => {
  const qs = generateOffline(SAMPLE_TEXT, { count: 8, types: 'mixed' });
  assert.ok(qs.some((q) => q.type === 'mcq'));
  assert.ok(qs.some((q) => q.type === 'fill'));
});

test('mcq-only and fill-only modes are respected', () => {
  const mcq = generateOffline(SAMPLE_TEXT, { count: 5, types: 'mcq' });
  assert.ok(mcq.length > 0 && mcq.every((q) => q.type === 'mcq'));
  const fill = generateOffline(SAMPLE_TEXT, { count: 3, types: 'fill' });
  assert.ok(fill.length > 0 && fill.every((q) => q.type === 'fill'));
});

test('works on Indonesian material and asks in Indonesian', () => {
  const idText = 'Fotosintesis adalah proses tumbuhan mengubah cahaya matahari, air, dan karbon dioksida menjadi glukosa dan oksigen. Proses ini terjadi di dalam kloroplas, tepatnya di tilakoid dan stroma. Klorofil adalah pigmen hijau yang menyerap cahaya. Reaksi terang membutuhkan cahaya dan menghasilkan ATP serta NADPH. Siklus Calvin tidak membutuhkan cahaya secara langsung dan menghasilkan glukosa. Faktor yang memengaruhi fotosintesis adalah intensitas cahaya, konsentrasi karbon dioksida, dan suhu.';
  assert.equal(detectLanguage(idText), 'id');
  const qs = generateOffline(idText, { count: 5, types: 'mixed' });
  assert.ok(qs.length >= 3);
  assert.ok(qs.some((q) => q.question.includes('Menurut materi') || q.question.includes('Istilah apa')));
});

test('returns no questions for tiny or empty material', () => {
  assert.deepEqual(generateOffline('', { count: 5 }), []);
  assert.deepEqual(generateOffline('Too short.', { count: 5 }), []);
});

test('generation is deterministic for the same input', () => {
  const a = generateOffline(SAMPLE_TEXT, { count: 8, types: 'mixed' });
  const b = generateOffline(SAMPLE_TEXT, { count: 8, types: 'mixed' });
  assert.deepEqual(a, b);
});
