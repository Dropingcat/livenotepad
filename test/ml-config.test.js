import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ML_DEFAULTS, ML_BOUNDS, clampConfigValue, resolveConfig,
  loadConfig, saveConfig, getConfigValue,
} from '../www/js/ml-config.js';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
  };
}

test('ML_DEFAULTS: у каждого ключа есть границы', () => {
  for (const key of Object.keys(ML_DEFAULTS)) {
    if (key === 'version') continue;
    assert.ok(Array.isArray(ML_BOUNDS[key]), `no bounds for ${key}`);
    assert.equal(ML_BOUNDS[key].length, 2);
    assert.ok(ML_BOUNDS[key][0] < ML_BOUNDS[key][1]);
  }
});

test('ML_DEFAULTS: дефолт внутри границ', () => {
  for (const key of Object.keys(ML_DEFAULTS)) {
    if (key === 'version') continue;
    const [lo, hi] = ML_BOUNDS[key];
    const v = ML_DEFAULTS[key];
    assert.ok(v >= lo && v <= hi, `${key}=${v} out of [${lo},${hi}]`);
  }
});

test('clampConfigValue: в границах', () => {
  assert.equal(clampConfigValue('sStruct.alpha', 0.08), 0.08);
  assert.equal(clampConfigValue('sStruct.alpha', 5), 0.3);
  assert.equal(clampConfigValue('sStruct.alpha', -1), 0.01);
});

test('clampConfigValue: нечисло → дефолт', () => {
  assert.equal(clampConfigValue('sStruct.alpha', NaN), 0.08);
  assert.equal(clampConfigValue('sStruct.alpha', 'abc'), 0.08);
});

test('clampConfigValue: неизвестный ключ → как есть', () => {
  assert.equal(clampConfigValue('x.y', 42), 42);
});

test('resolveConfig: без оверрайдов = дефолты', () => {
  assert.deepEqual(resolveConfig(), { ...ML_DEFAULTS });
});

test('resolveConfig: оверрайды клипуются', () => {
  const c = resolveConfig({ 'sStruct.alpha': 99, 'salience.thetaSurface': -5 });
  assert.equal(c['sStruct.alpha'], 0.3);
  assert.equal(c['salience.thetaSurface'], 0.5);
});

test('resolveConfig: неизвестные ключи не проходят', () => {
  const c = resolveConfig({ 'x.y': 42 });
  assert.equal(c['x.y'], undefined);
});

test('loadConfig: пусто → дефолты', () => {
  assert.deepEqual(loadConfig(fakeStorage()), resolveConfig());
});

test('loadConfig: читает сохранённое', () => {
  const s = fakeStorage({ 'livenotepad.mlConfig': JSON.stringify({ 'sStruct.alpha': 0.2 }) });
  assert.equal(loadConfig(s)['sStruct.alpha'], 0.2);
});

test('loadConfig: битый JSON → дефолты', () => {
  const s = fakeStorage({ 'livenotepad.mlConfig': 'not-json' });
  assert.deepEqual(loadConfig(s), resolveConfig());
});

test('saveConfig + loadConfig: round-trip', () => {
  const s = fakeStorage();
  saveConfig(s, { 'sStruct.alpha': 0.15, 'salience.thetaSurface': 2.0 });
  const back = loadConfig(s);
  assert.equal(back['sStruct.alpha'], 0.15);
  assert.equal(back['salience.thetaSurface'], 2.0);
});

test('saveConfig: клипует перед записью', () => {
  const s = fakeStorage();
  saveConfig(s, { 'sStruct.alpha': 99 });
  assert.equal(loadConfig(s)['sStruct.alpha'], 0.3);
});

test('getConfigValue: из конфига', () => {
  const c = resolveConfig({ 'sStruct.alpha': 0.15 });
  assert.equal(getConfigValue(c, 'sStruct.alpha'), 0.15);
});

test('getConfigValue: fallback на дефолт', () => {
  assert.equal(getConfigValue({}, 'sStruct.alpha'), 0.08);
  assert.equal(getConfigValue(null, 'sStruct.alpha'), 0.08);
});

test('ML_DEFAULTS и ML_BOUNDS: заморожены', () => {
  assert.ok(Object.isFrozen(ML_DEFAULTS));
  assert.ok(Object.isFrozen(ML_BOUNDS));
});

test('loadConfig: thetaSurface 9.9 клипанется в 3.0 на load', () => {
  const s = fakeStorage({ 'livenotepad.mlConfig': JSON.stringify({ 'salience.thetaSurface': 9.9 }) });
  assert.equal(loadConfig(s)['salience.thetaSurface'], 3.0);
});

test('loadConfig: thetaSurface 0.05 клипанется в 0.5 (нижняя граница)', () => {
  const s = fakeStorage({ 'livenotepad.mlConfig': JSON.stringify({ 'salience.thetaSurface': 0.05 }) });
  assert.equal(loadConfig(s)['salience.thetaSurface'], 0.5);
});

test('loadConfig: bypassClamp возвращает сырое 9.9', () => {
  const s = fakeStorage({ 'livenotepad.mlConfig': JSON.stringify({ 'salience.thetaSurface': 9.9 }) });
  assert.equal(loadConfig(s, { bypassClamp: true })['salience.thetaSurface'], 9.9);
});

test('getConfigValue: thetaSurface 9.9 клипанется в 3.0 на read', () => {
  const c = { 'salience.thetaSurface': 9.9 };
  assert.equal(getConfigValue(c, 'salience.thetaSurface'), 3.0);
});

test('getConfigValue: thetaSurface 0.05 клипанется в 0.5 на read', () => {
  const c = { 'salience.thetaSurface': 0.05 };
  assert.equal(getConfigValue(c, 'salience.thetaSurface'), 0.5);
});

test('resolveConfig: bypassClamp возвращает сырое 9.9', () => {
  const c = resolveConfig({ 'salience.thetaSurface': 9.9 }, { bypassClamp: true });
  assert.equal(c['salience.thetaSurface'], 9.9);
});

test('resolveConfig: без bypassClamp клипанет 9.9 в 3.0', () => {
  const c = resolveConfig({ 'salience.thetaSurface': 9.9 });
  assert.equal(c['salience.thetaSurface'], 3.0);
});

test('loadConfig: bypassClamp по умолчанию OFF', () => {
  const s = fakeStorage({ 'livenotepad.mlConfig': JSON.stringify({ 'salience.thetaSurface': 9.9 }) });
  assert.equal(loadConfig(s)['salience.thetaSurface'], 3.0);
});