// www/js/ml-config.js
// Единый источник дефолтов и границ ML-параметров. Без DOM.

export const ML_DEFAULTS = Object.freeze({
  version: 1,
  'moodBias.labelThreshold': 0.6,
  'salience.thetaSurface': 1.5,
  'collapse.base': 4,
  'collapse.range': 8,
  'sStruct.alpha': 0.08,
  'sStruct.prior': 0.5,
  'sStruct.minEvents': 30,
  'sStruct.decay': 1,
  'calibration.minSamples': 20,
  'calibration.intervalEvents': 20,
    'capsule.ignoreWindowMs': 30000,
    'bandit.minEvents': 100,
    'bandit.exploration': 0.5,
    'training.maxRecords': 5000,
  });

export const ML_BOUNDS = Object.freeze({
  'moodBias.labelThreshold': [0.3, 0.9],
  'salience.thetaSurface': [0.5, 3.0],
  'collapse.base': [2, 8],
  'collapse.range': [2, 12],
  'sStruct.alpha': [0.01, 0.3],
  'sStruct.prior': [0.1, 0.9],
  'sStruct.minEvents': [10, 100],
  'sStruct.decay': [0.5, 1],
  'calibration.minSamples': [5, 100],
  'calibration.intervalEvents': [5, 200],
    'capsule.ignoreWindowMs': [5000, 120000],
    'bandit.minEvents': [50, 500],
    'bandit.exploration': [0.1, 2],
    'training.maxRecords': [100, 20000],
  });

const STORAGE_KEY = 'lnPreview.mlConfig';

export function clampConfigValue(key, value) {
  const bounds = ML_BOUNDS[key];
  const fallback = ML_DEFAULTS[key];
  if (!bounds) return Number.isFinite(Number(value)) ? Number(value) : fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(bounds[1], Math.max(bounds[0], n));
}

export function resolveConfig(overrides = {}, opts = {}) {
  const out = { ...ML_DEFAULTS };
  for (const key of Object.keys(ML_DEFAULTS)) {
    if (key === 'version') continue;
    if (overrides && Object.prototype.hasOwnProperty.call(overrides, key)) {
      out[key] = opts.bypassClamp ? Number(overrides[key]) : clampConfigValue(key, overrides[key]);
    }
  }
  return out;
}

export function loadConfig(storage, opts = {}) {
  if (!storage || typeof storage.getItem !== 'function') return resolveConfig({}, opts);
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return resolveConfig({}, opts);
    return resolveConfig(JSON.parse(raw), opts);
  } catch {
    return resolveConfig({}, opts);
  }
}

export function saveConfig(storage, config) {
  if (!storage || typeof storage.setItem !== 'function') return;
  try { storage.setItem(STORAGE_KEY, JSON.stringify(resolveConfig(config))); } catch { /* no-op */ }
}

export function getConfigValue(config, key) {
  const raw = config && Number.isFinite(config[key]) ? config[key] : ML_DEFAULTS[key];
  return clampConfigValue(key, raw);
}