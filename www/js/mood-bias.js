// www/js/mood-bias.js
// Чистые функции для ползунка «Характер листа». Без DOM, без прямого localStorage.

export const MOOD_BIAS_KEY = 'livenotepad.moodBias';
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

export function biasToLabel(value) {
  const v = clampBias(value);
  if (v <= -0.6) return 'Поток';
  if (v >= 0.6) return 'Фокус';
  return 'Авто';
}

export function biasToAriaValueText(value) {
  return `Характер листа: ${biasToLabel(value)}`;
}