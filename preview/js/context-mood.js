// www/js/context-mood.js
// Чистые функции «настроения» листа. Без DOM, без IndexedDB, без БД.
import { computeCTension } from './adaptive-state.js';

const ACTION_VERBS = new Set([
  'купить', 'позвонить', 'отправить', 'починить', 'сдать', 'сделать',
  'написать', 'проверить', 'оплатить', 'забрать', 'подать', 'записать',
]);

export function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-zа-яё0-9]+/i)
    .filter(Boolean);
}

export function computeFeatures(notes, opts = {}) {
  const { now = Date.now(), horizonHours = 24 } = opts;
  const open = (Array.isArray(notes) ? notes : []).filter(n => n && n.completedAt == null);
  if (open.length === 0) return { f_due: 0, f_action: 0, f_entropy: 0 };

  const horizon = horizonHours * 3600000;
  const dueCount = open.filter(n => n.dueAt && n.dueAt - now <= horizon).length;
  const f_due = dueCount / open.length;

  let tokens = 0;
  let actionTokens = 0;
  let lengthSum = 0;
  for (const n of open) {
    const t = tokenize(n.text);
    tokens += t.length;
    for (const w of t) if (ACTION_VERBS.has(w)) actionTokens++;
    const len = String(n.text || '').trim().length;
    lengthSum += Math.min(1, len / 200);
  }
  const f_action = tokens > 0 ? actionTokens / tokens : 0;
  const f_entropy = lengthSum / open.length;

  return { f_due, f_action, f_entropy };
}

export function hashString(s) {
  let h = 2166136261;
  const str = String(s || '');
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function stableHueShift(branchKey, range = 25) {
  if (!branchKey) return 0;
  const h = hashString(branchKey);
  const normalized = (h % 1000) / 999; // [0,1]
  return (normalized * 2 - 1) * range; // [-range, +range]
}

// Единый источник диапазона настроения: ползунок «Характер листа», градиент и акцент.
export function moodHueRange() {
  return { from: 145, to: 195 };
}

export function moodToOKLCH(C_tension, deltaH = 0) {
  const c = Math.min(1, Math.max(0, Number.isFinite(C_tension) ? C_tension : 0.5));
  const { from, to } = moodHueRange();
  const hue = from + (to - from) * c + deltaH; // поток -> фокус
  const chroma = 0.04 + 0.03 * c;
  const lightness = 0.72;
  return { hue, chroma, lightness, C_tension: c, deltaH };
}

export function cssVarsForMood(mood) {
  return {
    '--accent-h': String(Math.round(mood.hue)),
    '--accent-c': mood.chroma.toFixed(4),
    '--accent-l': mood.lightness.toFixed(4),
  };
}

export function computeMood(notes, opts = {}) {
  const { branchKey = null, bias = 0, weights } = opts;
  const features = computeFeatures(notes, opts);
  const C_tension = computeCTension(features, weights, bias);
  const deltaH = stableHueShift(branchKey);
  return { features, C_tension, deltaH, oklch: moodToOKLCH(C_tension, deltaH) };
}