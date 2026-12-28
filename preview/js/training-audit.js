// www/js/training-audit.js
// Append-only журнал обучения. Без DOM.

export const TRAINING_LOG_KEY = 'lnPreview.trainingLog';
export const TRAINING_LOG_MAX = 5000;

export function readTrainingLog(storage) {
  if (!storage || typeof storage.getItem !== 'function') return [];
  try {
    const raw = storage.getItem(TRAINING_LOG_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

export function writeTrainingLog(storage, log) {
  if (!storage || typeof storage.setItem !== 'function') return;
  try { storage.setItem(TRAINING_LOG_KEY, JSON.stringify(Array.isArray(log) ? log : [])); } catch { /* no-op */ }
}

export function appendTrainingRecord(storage, record, max = TRAINING_LOG_MAX) {
  const log = readTrainingLog(storage);
  if (!record || typeof record !== 'object') return log;
  const arr = log.slice();
  arr.push({ ts: Number.isFinite(record.ts) ? record.ts : Date.now(), ...record });
  const trimmed = arr.length > max ? arr.slice(arr.length - max) : arr;
  writeTrainingLog(storage, trimmed);
  return trimmed;
}

export function clearTrainingLog(storage) { writeTrainingLog(storage, []); }

export function summarizeTraining(log) {
  const arr = Array.isArray(log) ? log : [];
  const byType = {}; const byContext = {};
  let rewardSum = 0; let rewardCount = 0;
  let alphaSum = 0; let alphaCount = 0;
  for (const r of arr) {
    if (!r || typeof r !== 'object') continue;
    if (r.type) byType[r.type] = (byType[r.type] || 0) + 1;
    if (r.context) byContext[r.context] = (byContext[r.context] || 0) + 1;
    if (Number.isFinite(r.reward)) { rewardSum += r.reward; rewardCount++; }
    if (Number.isFinite(r.alpha)) { alphaSum += r.alpha; alphaCount++; }
  }
  return {
    total: arr.length, byType, byContext,
    avgReward: rewardCount ? rewardSum / rewardCount : 0,
    avgAlpha: alphaCount ? alphaSum / alphaCount : 0,
  };
}

export function exportTrainingLog(storage) {
  return JSON.stringify(readTrainingLog(storage), null, 2);
}