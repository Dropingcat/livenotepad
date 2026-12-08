import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SALIENCE_STATS_MAX, appendSalienceSample, shouldRecalibrate,
  calibrateThetaSurface, calibrateAlpha, computeCalibration,
} from '../www/js/ml-calibration.js';
import { resolveConfig, ML_DEFAULTS } from '../www/js/ml-config.js';

const goodSample = (openCount, surfacedCount, t = 1) => ({ openCount, surfacedCount, t });

test('appendSalienceSample: добавляет валидную', () => {
  const s = appendSalienceSample([], goodSample(10, 3));
  assert.equal(s.length, 1);
  assert.equal(s[0].openCount, 10);
  assert.equal(s[0].surfacedCount, 3);
});

test('appendSalienceSample: режет по max', () => {
  let s = [];
  for (let i = 0; i < 5; i++) s = appendSalienceSample(s, goodSample(10, i), 3);
  assert.equal(s.length, 3);
  assert.equal(s[2].surfacedCount, 4);
});

test('appendSalienceSample: невалидное игнорирует', () => {
  assert.deepEqual(appendSalienceSample([], null), []);
  assert.deepEqual(appendSalienceSample([], goodSample(0, 0)), []);
  assert.deepEqual(appendSalienceSample([], goodSample(5, 6)), []);
  assert.deepEqual(appendSalienceSample([], goodSample(-1, 0)), []);
});

test('shouldRecalibrate: порог', () => {
  assert.equal(shouldRecalibrate(40, 20, 20), true);
  assert.equal(shouldRecalibrate(39, 20, 20), false);
  assert.equal(shouldRecalibrate(40, 20, 0), false);
  assert.equal(shouldRecalibrate(NaN, 20, 20), false);
});

test('calibrateThetaSurface: мало сэмплов → без изменений', () => {
  const r = calibrateThetaSurface([goodSample(10, 3)], 1.5, { minSamples: 20 });
  assert.equal(r.value, 1.5);
  assert.equal(r.reason, 'insufficient-samples');
});

test('calibrateThetaSurface: surfaced > target → theta растёт', () => {
  const stats = Array.from({ length: 25 }, () => goodSample(10, 8)); // ratio 0.8
  const r = calibrateThetaSurface(stats, 1.5, { minSamples: 20, targetRatio: 0.3, step: 0.1 });
  assert.ok(r.value > 1.5, `expected > 1.5, got ${r.value}`);
  assert.equal(r.reason, 'calibrated');
});

test('calibrateThetaSurface: surfaced < target → theta падает', () => {
  const stats = Array.from({ length: 25 }, () => goodSample(10, 1)); // ratio 0.1
  const r = calibrateThetaSurface(stats, 1.5, { minSamples: 20, targetRatio: 0.3, step: 0.1 });
  assert.ok(r.value < 1.5, `expected < 1.5, got ${r.value}`);
});

test('calibrateAlpha: мало данных → без изменений', () => {
  const r = calibrateAlpha([{ S: 0.5 }], 0.08, { minSamples: 20 });
  assert.equal(r.value, 0.08);
  assert.equal(r.reason, 'insufficient-samples');
});

test('calibrateAlpha: высокая волатильность → alpha падает', () => {
  const history = Array.from({ length: 25 }, (_, i) => ({ S: i % 2 ? 0.9 : 0.1 })); // std высокий
  const r = calibrateAlpha(history, 0.08, { minSamples: 20, targetStdDev: 0.03, step: 0.01 });
  assert.ok(r.value < 0.08, `expected < 0.08, got ${r.value}`);
});

test('calibrateAlpha: низкая волатильность → alpha растёт', () => {
  const history = Array.from({ length: 25 }, () => ({ S: 0.5 })); // std = 0
  const r = calibrateAlpha(history, 0.08, { minSamples: 20, targetStdDev: 0.03, step: 0.01 });
  assert.ok(r.value > 0.08, `expected > 0.08, got ${r.value}`);
});

test('computeCalibration: мало данных → config не меняется', () => {
  const cfg = resolveConfig();
  const r = computeCalibration(
    { mlConfig: cfg, salienceStats: [], mlHistory: [] },
    { config: cfg }
  );
  assert.deepEqual(r.config, cfg);
  assert.equal(r.changes.length, 0);
});

test('computeCalibration: клипует в границы', () => {
  const cfg = resolveConfig({ 'salience.thetaSurface': 2.9, 'sStruct.alpha': 0.29 });
  const stats = Array.from({ length: 30 }, () => goodSample(10, 10)); // ratio 1.0
  const history = Array.from({ length: 30 }, (_, i) => ({ S: i % 2 ? 0.9 : 0.1 }));
  const r = computeCalibration(
    { mlConfig: cfg, salienceStats: stats, mlHistory: history },
    { config: cfg }
  );
  // theta не выше 3.0, alpha не ниже 0.01 / не выше 0.3
  assert.ok(r.config['salience.thetaSurface'] <= 3.0);
  assert.ok(r.config['sStruct.alpha'] >= 0.01 && r.config['sStruct.alpha'] <= 0.3);
});

test('computeCalibration: changes содержит ключи', () => {
  const cfg = resolveConfig({ 'salience.thetaSurface': 1.5, 'sStruct.alpha': 0.08 });
  const stats = Array.from({ length: 30 }, () => goodSample(10, 9));
  const history = Array.from({ length: 30 }, () => ({ S: 0.5 }));
  const r = computeCalibration(
    { mlConfig: cfg, salienceStats: stats, mlHistory: history },
    { config: cfg }
  );
  const keys = r.changes.map((c) => c.key);
  assert.ok(keys.includes('salience.thetaSurface'));
  assert.ok(keys.includes('sStruct.alpha'));
});

test('computeCalibration: minSamples из конфига уважается', () => {
  const cfg = resolveConfig({ 'calibration.minSamples': 10 });
  const stats = Array.from({ length: 12 }, () => goodSample(10, 9));
  const history = Array.from({ length: 12 }, () => ({ S: 0.5 }));
  const r = computeCalibration(
    { mlConfig: cfg, salienceStats: stats, mlHistory: history },
    { config: cfg }
  );
  assert.notEqual(r.theta.reason, 'insufficient-samples');
  assert.notEqual(r.alpha.reason, 'insufficient-samples');
});

test('computeCalibration: дефолты при отсутствии state', () => {
  const r = computeCalibration(undefined, {});
  assert.equal(r.config['salience.thetaSurface'], ML_DEFAULTS['salience.thetaSurface']);
  assert.equal(r.config['sStruct.alpha'], ML_DEFAULTS['sStruct.alpha']);
});

test('computeCalibration: не мутирует исходный config', () => {
  const cfg = resolveConfig();
  const before = { ...cfg };
  computeCalibration(
    { mlConfig: cfg, salienceStats: Array.from({ length: 30 }, () => goodSample(10, 9)), mlHistory: Array.from({ length: 30 }, () => ({ S: 0.5 })) },
    { config: cfg }
  );
  assert.deepEqual(cfg, before);
});