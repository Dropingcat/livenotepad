// www/js/adaptive-state.js
// Чистые функции. Без DOM, без IndexedDB, без UI-импортов.

export const DEFAULTS = {
  alpha: 0.08,
  minEvents: 30,
  prior: 0.5,
  decay: 1, // 1 = без забывания; <1 = забывание к prior
  cTensionWeights: { due: 1.2, action: 1.0, entropy: -0.8 },
  salienceWeights: { due: 2.0, recency: 1.0, pin: 1.5, lambdaPerDay: 0.1 },
};

export function clip01(x) {
  if (Number.isNaN(x)) return DEFAULTS.prior;
  return Math.min(1, Math.max(0, x));
}

export function sigmoid(z) {
  return 1 / (1 + Math.exp(-z));
}

// S_struct: EMA с холодным стартом и опциональным затуханием.
export function updateSStruct(currentS, reward, opts = {}) {
  const { alpha, minEvents, prior, decay } = { ...DEFAULTS, ...opts };
  const eventsCount = opts.eventsCount ?? 0;

  const s = clip01(currentS);
  const decayed = prior + (s - prior) * decay;

  if (eventsCount < minEvents) {
    return clip01(prior); // пока событий мало — держим ровно на prior (текущее S ненадёжно)
  }
  return clip01(decayed + alpha * reward);
}

// C_tension: сигмоида от взвешенных признаков.
export function computeCTension(features, weights = DEFAULTS.cTensionWeights, bias = 0) {
  const { due = 0, action = 0, entropy = 0 } = features || {};
  const z = weights.due * due + weights.action * action + weights.entropy * entropy + bias;
  return sigmoid(z);
}

// W_i: вес заметки для «просачивания».
export function computeSalience(note, opts = {}) {
  const { now = Date.now(), w = DEFAULTS.salienceWeights } = opts;
  const { dueDate = null, createdAt = now, isPinned = false } = note || {};

  let urgency = 0;
  const dueNum = Number(dueDate);
  if (dueDate && Number.isFinite(dueNum)) {
    const hours = Math.max(0, (dueNum - now) / 3600000);
    urgency = 1 / (1 + hours);
  }

  const createdNum = Number(createdAt);
  const days = Number.isFinite(createdNum) ? Math.max(0, (now - createdNum) / 86400000) : 0;
  const recency = Math.exp(-w.lambdaPerDay * days);
  const pin = isPinned ? 1 : 0;

  return w.due * urgency + w.recency * recency + w.pin * pin;
}