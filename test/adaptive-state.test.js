import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULTS, clip01, sigmoid, updateSStruct, computeCTension, computeSalience,
} from '../www/js/adaptive-state.js';

test('clip01 держит границы', () => {
  assert.equal(clip01(-1), 0);
  assert.equal(clip01(2), 1);
  assert.equal(clip01(NaN), 0.5);
});

test('sigmoid(0) = 0.5', () => {
  assert.equal(sigmoid(0), 0.5);
});

test('холодный старт держит prior', () => {
  assert.equal(updateSStruct(0.9, 0.4, { eventsCount: 10 }), 0.5);
});

test('после minEvents награда повышает S', () => {
  const s = updateSStruct(0.5, 1, { eventsCount: 31 });
  assert.ok(s > 0.5);
});

test('серия негативных фидбэков снижает S', () => {
  let s = 0.5;
  for (let i = 0; i < 5; i++) s = updateSStruct(s, -0.5, { eventsCount: 31 });
  assert.ok(s < 0.5);
});

test('S не выходит за [0,1]', () => {
  let s = 0.5;
  for (let i = 0; i < 100; i++) s = updateSStruct(s, 1, { eventsCount: 31 });
  assert.ok(s <= 1);
});

test('C_tension при нулевых признаках = 0.5', () => {
  assert.equal(computeCTension({ due: 0, action: 0, entropy: 0 }), 0.5);
});

test('C_tension растёт от срочности', () => {
  assert.ok(computeCTension({ due: 1, action: 0, entropy: 0 }) > 0.5);
});

test('C_tension падает от длинных мыслей', () => {
  assert.ok(computeCTension({ due: 0, action: 0, entropy: 1 }) < 0.5);
});

test('salience высока у задачи с дедлайном сейчас', () => {
  const now = Date.now();
  const s = computeSalience({ dueDate: now, createdAt: now }, { now });
  assert.ok(s > 1.5);
});

test('pin повышает salience', () => {
  const base = computeSalience({ createdAt: 0 }, { now: 0 });
  const pinned = computeSalience({ createdAt: 0, isPinned: true }, { now: 0 });
  assert.ok(pinned > base);
});

test('DEFAULTS: личность и форма не меняются после вызовов', () => {
  const id = DEFAULTS;
  const wT = DEFAULTS.cTensionWeights;
  const wS = DEFAULTS.salienceWeights;
  const shape = JSON.stringify(DEFAULTS);
  updateSStruct(0.4, 0.2, { eventsCount: 5 });
  computeCTension({ due: 1, action: 0, entropy: 0 });
  computeCTension({ due: 0, action: 0, entropy: 0 }, { due: 1.5, action: 1.0, entropy: -1.0 });
  computeSalience({ dueDate: Date.now(), createdAt: 0 }, { now: 0 });
  computeSalience({ createdAt: 0 }, { now: 0, w: { due: 3, recency: 1, pin: 2, lambdaPerDay: 0.2 } });
  assert.equal(DEFAULTS, id);
  assert.equal(DEFAULTS.cTensionWeights, wT);
  assert.equal(DEFAULTS.salienceWeights, wS);
  assert.equal(JSON.stringify(DEFAULTS), shape);
});

test('computeCTension: не мутирует weights аргумент', () => {
  const w = { due: 1.5, action: 1.0, entropy: -1.0 };
  const before = JSON.stringify(w);
  computeCTension({ due: 1, action: 1, entropy: 1 }, w, 0.3);
  assert.equal(JSON.stringify(w), before);
});

test('computeSalience: не мутирует opts.w аргумент', () => {
  const w = { due: 3, recency: 1, pin: 2, lambdaPerDay: 0.2 };
  const before = JSON.stringify(w);
  computeSalience({ dueDate: Date.now(), createdAt: 0 }, { now: 0, w });
  computeSalience({ createdAt: 0 }, { now: 0, w });
  assert.equal(JSON.stringify(w), before);
});