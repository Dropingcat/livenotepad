import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HISTORY_MAX, pushHistory, buildMonitorData, buildSparklinePath,
} from '../www/js/service-monitor.js';
import { resolveConfig } from '../www/js/ml-config.js';

test('pushHistory: добавляет точку', () => {
  const h = pushHistory([], { t: 1, S: 0.5 });
  assert.equal(h.length, 1);
  assert.deepEqual(h[0], { t: 1, S: 0.5 });
});

test('pushHistory: не мутирует исходный', () => {
  const src = [{ t: 1 }];
  const out = pushHistory(src, { t: 2 });
  assert.equal(src.length, 1);
  assert.equal(out.length, 2);
});

test('pushHistory: режет по maxPoints', () => {
  let h = [];
  for (let i = 0; i < 5; i++) h = pushHistory(h, { t: i }, 3);
  assert.equal(h.length, 3);
  assert.equal(h[0].t, 2);
  assert.equal(h[2].t, 4);
});

test('pushHistory: игнорирует не-объекты', () => {
  assert.deepEqual(pushHistory([], null), []);
  assert.deepEqual(pushHistory([], 'x'), []);
});

test('pushHistory: не-массив → пустой', () => {
  assert.deepEqual(pushHistory(undefined, { t: 1 }), [{ t: 1 }]);
});

test('buildMonitorData: пустой state → дефолты', () => {
  const d = buildMonitorData({});
  assert.equal(d.S_struct, 0.5);
  assert.equal(d.eventsCount, 0);
  assert.equal(d.lastReward, 0);
  assert.equal(d.moodBias, 0);
  assert.equal(d.C_tension, null);
  assert.equal(d.capsuleCount, 0);
    assert.deepEqual(d.history, []);
    assert.equal(d.config.alpha, 0.08);
  });

test('buildMonitorData: полный state + mood + config', () => {
  const cfg = resolveConfig({ 'salience.thetaSurface': 2.0, 'sStruct.alpha': 0.15 });
  const d = buildMonitorData(
    { S_struct: 0.7, eventsCount: 40, lastReward: 0.4, moodBias: -0.3, capsuleCount: 9 },
    { mood: { C_tension: 0.6, deltaH: 12 }, features: { f_due: 0.3 }, history: [{ t: 1 }], mlConfig: cfg }
  );
  assert.equal(d.S_struct, 0.7);
  assert.equal(d.eventsCount, 40);
  assert.equal(d.lastReward, 0.4);
  assert.equal(d.moodBias, -0.3);
  assert.equal(d.C_tension, 0.6);
  assert.equal(d.deltaH, 12);
  assert.equal(d.capsuleCount, 9);
  assert.equal(d.config.thetaSurface, 2.0);
  assert.equal(d.config.alpha, 0.15);
});

test('buildMonitorData: opts.capsuleCount приоритетнее state', () => {
  const d = buildMonitorData({ capsuleCount: 2 }, { capsuleCount: 5 });
  assert.equal(d.capsuleCount, 5);
});

test('sparkline: пусто → пустая строка', () => {
  assert.equal(buildSparklinePath([], 100, 20), '');
});

test('sparkline: одна точка → горизонталь по центру', () => {
  assert.equal(buildSparklinePath([0.5], 100, 20), 'M 0 10.00 L 100 10.00');
});

test('sparkline: несколько точек — начинается с M', () => {
  const p = buildSparklinePath([0, 1, 0.5], 100, 20);
  assert.ok(p.startsWith('M 0'));
  assert.ok(p.includes('L 50.00'));
  assert.ok(p.includes('L 100.00'));
});

test('sparkline: кастомный min/max', () => {
  const p = buildSparklinePath([-1, 1], 100, 20, { min: -1, max: 1 });
  assert.ok(p.startsWith('M 0.00 20.00'));
  assert.ok(p.includes('L 100.00 0.00'));
});

test('buildMonitorData: bandit absent → banditEngaged false, banditEventsRemaining 0', () => {
  const d = buildMonitorData({});
  assert.equal(d.banditEngaged, false);
  assert.equal(d.banditEventsRemaining, 0);
});

test('buildMonitorData: bandit cold (below minEvents) → banditEngaged false, remaining positive', () => {
  const d = buildMonitorData({ bandit: { version: 1, contexts: { cold: { total: 10, arms: [] } } } }, { banditMinEvents: 100 });
  assert.equal(d.banditEngaged, false);
  assert.equal(d.banditEventsRemaining, 90);
});

test('buildMonitorData: bandit warm (at minEvents) → banditEngaged true, remaining 0', () => {
  const d = buildMonitorData({ bandit: { version: 1, contexts: { warm: { total: 100, arms: [] } } } }, { banditMinEvents: 100 });
  assert.equal(d.banditEngaged, true);
  assert.equal(d.banditEventsRemaining, 0);
});

test('buildMonitorData: bandit total across contexts sums for engagement', () => {
  const d = buildMonitorData({ bandit: { version: 1, contexts: { cold: { total: 40, arms: [] }, warm: { total: 60, arms: [] } } } }, { banditMinEvents: 100 });
  assert.equal(d.banditEngaged, true);
  assert.equal(d.banditEventsRemaining, 0);
});

test('buildMonitorData: bandit malformed → banditEngaged false, remaining 0', () => {
  const d = buildMonitorData({ bandit: 'corrupt' });
  assert.equal(d.banditEngaged, false);
  assert.equal(d.banditEventsRemaining, 0);
});

test('buildMonitorData: не мутирует state и opts.history', () => {
  const state = { S_struct: 0.7, eventsCount: 40, lastReward: 0.4, moodBias: -0.3, capsuleCount: 9 };
  const stateBefore = JSON.stringify(state);
  const history = [{ t: 1 }];
  const historyBefore = JSON.stringify(history);
  buildMonitorData(state, { history });
  buildMonitorData(state, { history, capsuleCount: 5 });
  assert.equal(JSON.stringify(state), stateBefore);
  assert.equal(JSON.stringify(history), historyBefore);
  assert.equal(history.length, 1);
});