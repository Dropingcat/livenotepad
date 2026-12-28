// www/js/mood-bias.js
// Чистые функции для ползунка «Характер листа». Без DOM, без прямого localStorage.

import { ML_DEFAULTS } from './ml-config.js';

export const MOOD_BIAS_KEY = 'lnPreview.moodBias';
export const MOOD_BIAS_MIN = -1;
export const MOOD_BIAS_MAX = 1;

export function clampBias(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(MOOD_BIAS_MAX, Math.max(MOOD_BIAS_MIN, n));
}

// storage — объект с getItem/setItem (в проде window.localStorage, в тестах фейк).
export function loadBias(storage) {
  if (!storage || typeof storage.getItem !== 'function') return 0;
  try {
    const raw = storage.getItem(MOOD_BIAS_KEY);
    if (raw == null) return 0;
    return clampBias(parseFloat(raw));
  } catch {
    return 0;
  }
}

export function saveBias(storage, value) {
  const v = clampBias(value);
  if (storage && typeof storage.setItem === 'function') {
    try { storage.setItem(MOOD_BIAS_KEY, String(v)); } catch { /* no-op */ }
  }
  return v;
}

export function biasToLabel(value, threshold = ML_DEFAULTS['moodBias.labelThreshold']) {
  const v = clampBias(value);
  if (v <= -threshold) return 'Поток';
  if (v >= threshold) return 'Фокус';
  return 'Авто';
}

export function biasToAriaValueText(value, threshold = ML_DEFAULTS['moodBias.labelThreshold']) {
  return `Характер листа: ${biasToLabel(value, threshold)}`;
}