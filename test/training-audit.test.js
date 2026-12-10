import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRAINING_LOG_KEY, readTrainingLog, appendTrainingRecord,
  clearTrainingLog, summarizeTraining, exportTrainingLog,
} from '../www/js/training-audit.js';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); } };
}

test('readTrainingLog: пусто → []', () => {
  assert.deepEqual(readTrainingLog(fakeStorage()), []);
});

test('appendTrainingRecord: добавляет ts', () => {
  const s = fakeStorage();
  const log = appendTrainingRecord(s, { type: 'OPEN_BRANCH_SHEET', reward: 0.4 });
  assert.equal(log.length, 1);
  assert.ok(Number.isFinite(log[0].ts));
});

test('appendTrainingRecord: режет по max', () => {
  const s = fakeStorage();
  for (let i = 0; i < 5; i++) appendTrainingRecord(s, { type: 'X', i }, 3);
  const log = readTrainingLog(s);
  assert.equal(log.length, 3);
  assert.equal(log[2].i, 4);
});

test('appendTrainingRecord: невалидное игнорирует', () => {
  const s = fakeStorage();
  assert.deepEqual(appendTrainingRecord(s, null), []);
  assert.deepEqual(appendTrainingRecord(s, 'x'), []);
});

test('summarizeTraining: byType и byContext', () => {
  const log = [
    { type: 'A', context: 'warm', reward: 1, alpha: 0.08 },
    { type: 'A', context: 'warm', reward: -1, alpha: 0.12 },
    { type: 'B', context: 'hot', reward: 0.5, alpha: 0.05 },
  ];
  const s = summarizeTraining(log);
  assert.equal(s.total, 3);
  assert.equal(s.byType.A, 2);
  assert.equal(s.byType.B, 1);
  assert.equal(s.byContext.warm, 2);
});

test('summarizeTraining: avgReward', () => {
  const s = summarizeTraining([{ reward: 1 }, { reward: 0 }, { reward: -1 }]);
  assert.equal(s.avgReward, 0);
});

test('summarizeTraining: avgAlpha', () => {
  const s = summarizeTraining([{ alpha: 0.1 }, { alpha: 0.3 }]);
  assert.equal(s.avgAlpha, 0.2);
});

test('exportTrainingLog: валидный JSON', () => {
  const s = fakeStorage();
  appendTrainingRecord(s, { type: 'A' });
  const json = exportTrainingLog(s);
  assert.doesNotThrow(() => JSON.parse(json));
});

test('clearTrainingLog: очищает', () => {
  const s = fakeStorage();
  appendTrainingRecord(s, { type: 'A' });
  clearTrainingLog(s);
  assert.deepEqual(readTrainingLog(s), []);
});

test('без storage не падает', () => {
  assert.deepEqual(readTrainingLog(null), []);
  assert.doesNotThrow(() => appendTrainingRecord(null, { type: 'A' }));
  assert.deepEqual(summarizeTraining(null).total, 0);
});

test('appendTrainingRecord: не мутирует record', () => {
  const rec = { type: 'A', reward: 0.4 };
  const before = JSON.stringify(rec);
  const s = fakeStorage();
  appendTrainingRecord(s, rec);
  assert.equal(JSON.stringify(rec), before);
});

test('readTrainingLog: возвращает свежий массив', () => {
  const s = fakeStorage();
  appendTrainingRecord(s, { type: 'A' });
  const log = readTrainingLog(s);
  log.push({ type: 'B' });
  assert.equal(readTrainingLog(s).length, 1);
});