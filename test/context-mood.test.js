import test from 'node:test';
import assert from 'node:assert/strict';
import {
  tokenize, computeFeatures, hashString, stableHueShift,
  moodToOKLCH, cssVarsForMood, computeMood,
} from '../www/js/context-mood.js';

test('tokenize: разбивает и нижний регистр', () => {
  assert.deepEqual(tokenize('Купить Хлеб, позвонить!'), ['купить', 'хлеб', 'позвонить']);
});

test('features: пусто -> нули', () => {
  assert.deepEqual(computeFeatures([]), { f_due: 0, f_action: 0, f_entropy: 0 });
});

test('features: f_due при дедлайне в горизонте', () => {
  const now = Date.now();
  const notes = [
    { text: 'a', dueAt: now + 3600000, completedAt: null },
    { text: 'b', dueAt: null, completedAt: null },
  ];
  assert.equal(computeFeatures(notes, { now }).f_due, 0.5);
});

test('features: f_action по глаголу', () => {
  const now = Date.now();
  const notes = [{ text: 'купить хлеб', completedAt: null }];
  assert.ok(computeFeatures(notes, { now }).f_action > 0);
});

test('hashString: детерминирован', () => {
  assert.equal(hashString('Работа'), hashString('Работа'));
  assert.notEqual(hashString('Работа'), hashString('Дом'));
});

test('stableHueShift: в пределах range', () => {
  for (const k of ['Работа', 'Дом', 'Идеи', '']) {
    const d = stableHueShift(k, 25);
    assert.ok(d >= -25 && d <= 25);
  }
  assert.equal(stableHueShift('', 25), 0);
});

test('moodToOKLCH: фокус сдвигает тон и хрому', () => {
  const flow = moodToOKLCH(0);
  const focus = moodToOKLCH(1);
  assert.ok(focus.hue > flow.hue);
  assert.ok(focus.chroma > flow.chroma);
  assert.equal(flow.lightness, focus.lightness);
});

test('moodToOKLCH: clips C_tension', () => {
  assert.equal(moodToOKLCH(-1).C_tension, 0);
  assert.equal(moodToOKLCH(2).C_tension, 1);
});

test('cssVarsForMood: строки для CSS', () => {
  const v = cssVarsForMood(moodToOKLCH(0.5, 10));
  assert.equal(typeof v['--accent-h'], 'string');
  assert.equal(typeof v['--accent-c'], 'string');
  assert.equal(typeof v['--accent-l'], 'string');
});

test('computeMood: стабилен по branchKey', () => {
  const notes = [{ text: 'купить хлеб', completedAt: null, dueAt: Date.now() }];
  const a = computeMood(notes, { branchKey: 'Работа' });
  const b = computeMood(notes, { branchKey: 'Работа' });
  assert.equal(a.deltaH, b.deltaH);
  assert.equal(a.C_tension, b.C_tension);
});

test('computeFeatures/computeMood: не мутируют notes', () => {
  const now = Date.now();
  const notes = [{ text: 'купить хлеб', completedAt: null, dueAt: now + 3600000 }];
  const before = JSON.stringify(notes);
  computeFeatures(notes, { now });
  computeMood(notes, { branchKey: 'Работа' });
  assert.equal(JSON.stringify(notes), before);
});