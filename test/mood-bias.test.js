import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOOD_BIAS_KEY, clampBias, loadBias, saveBias,
  biasToLabel, biasToAriaValueText,
} from '../www/js/mood-bias.js';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    _map: map,
  };
}

test('clampBias: в диапазоне [-1, 1]', () => {
  assert.equal(clampBias(0), 0);
  assert.equal(clampBias(-2), -1);
  assert.equal(clampBias(2), 1);
  assert.equal(clampBias('0.5'), 0.5);
});

test('clampBias: NaN и нечисла → 0', () => {
  assert.equal(clampBias(NaN), 0);
  assert.equal(clampBias('abc'), 0);
  assert.equal(clampBias(null), 0);
});

test('loadBias: пустое хранилище → 0', () => {
  assert.equal(loadBias(fakeStorage()), 0);
});

test('loadBias: читает сохранённое значение', () => {
  const s = fakeStorage({ [MOOD_BIAS_KEY]: '0.7' });
  assert.equal(loadBias(s), 0.7);
});

test('loadBias: клипует сохранённое', () => {
  const s = fakeStorage({ [MOOD_BIAS_KEY]: '5' });
  assert.equal(loadBias(s), 1);
});

test('loadBias: битое значение → 0', () => {
  const s = fakeStorage({ [MOOD_BIAS_KEY]: 'oops' });
  assert.equal(loadBias(s), 0);
});

test('loadBias: нет storage → 0', () => {
  assert.equal(loadBias(null), 0);
});

test('saveBias: пишет и возвращает клип', () => {
  const s = fakeStorage();
  const v = saveBias(s, 2);
  assert.equal(v, 1);
  assert.equal(s.getItem(MOOD_BIAS_KEY), '1');
});

test('saveBias: без storage не падает', () => {
  assert.equal(saveBias(null, 0.3), 0.3);
});

test('biasToLabel: крайние и середина', () => {
  assert.equal(biasToLabel(-1), 'Поток');
  assert.equal(biasToLabel(-0.5), 'Авто');
  assert.equal(biasToLabel(0), 'Авто');
  assert.equal(biasToLabel(0.8), 'Фокус');
});

test('biasToAriaValueText: содержит метку', () => {
  assert.ok(biasToAriaValueText(0.8).includes('Фокус'));
});