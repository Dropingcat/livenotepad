// Счётчики приоритета: латентность выполнения, откладывания, застой ветки.
// Чистые функции; запись в training_log выполняется вызывающей стороной.

const DAY = 86400000;

export function computeLatency(createdAt, completedAt) {
  const a = Number(createdAt);
  const b = Number(completedAt);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0;
  return Math.round(b - a);
}

export function bumpPostpone(prev) {
  const n = Number(prev);
  return (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0) + 1;
}

export function stallDays(lastUsedAt, now = Date.now()) {
  const last = Number(lastUsedAt);
  const n = Number(now);
  if (!Number.isFinite(last) || !Number.isFinite(n) || n < last) return 0;
  return Math.floor((n - last) / DAY);
}
