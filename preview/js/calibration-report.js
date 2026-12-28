// Детерминированная строка калибровки для монитора: «theta 1.50→1.52 (62% > 30%) · alpha …».
// Без DOM: на вход — конфиг/статистика/история, на выход — одна строка для UI.

const TARGET_RATIO = 0.3; // целевая доля surfaced (из ml-config salience.targetSurfacedRatio)

function fmt(v, digits = 2) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(digits) : '—';
}

export function buildCalibrationText({ config = {}, salienceStats = [], mlHistory = [] } = {}) {
  const theta = Number(config.thetaSurface);
  const alpha = Number(config.alpha);
  const stats = Array.isArray(salienceStats) ? salienceStats.filter(s => s && Number(s.openCount) > 0) : [];
  const last = Array.isArray(mlHistory) && mlHistory.length ? mlHistory[mlHistory.length - 1] : null;

  if (!stats.length && !last) return 'калибровка: — без данных (нужно ≥20 событий)';

  const open = stats.reduce((s, x) => s + Number(x.openCount), 0);
  const surfaced = stats.reduce((s, x) => s + Number(x.surfacedCount || 0), 0);
  const ratio = open > 0 ? surfaced / open : null;

  const parts = [];
  const nextTheta = last && Number.isFinite(Number(last.theta)) ? last.theta : theta;
  const nextAlpha = last && Number.isFinite(Number(last.alpha)) ? last.alpha : alpha;
  parts.push(`theta ${fmt(theta)}→${fmt(nextTheta)}`);
  if (ratio != null) parts.push(`${Math.round(ratio * 100)}% ${ratio > TARGET_RATIO ? '>' : '<='} ${Math.round(TARGET_RATIO * 100)}%`);
  parts.push(`alpha ${fmt(alpha, 3)}→${fmt(nextAlpha, 3)}`);
  parts.push(`${stats.length} событий`);
  return `калибровка: ${parts.join(' · ')}`;
}
