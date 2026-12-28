// www/js/service-monitor.js
// Чистые функции монитора обучения. Без DOM.

import { getConfigValue } from './ml-config.js';

export const HISTORY_MAX = 120;

export function pushHistory(history, point, maxPoints = HISTORY_MAX) {
  const arr = Array.isArray(history) ? history.slice() : [];
  if (!point || typeof point !== 'object') return arr;
  arr.push(point);
  if (arr.length > maxPoints) return arr.slice(arr.length - maxPoints);
  return arr;
}

export function buildMonitorData(state, opts = {}) {
  const { now = Date.now(), history, features, mood, capsuleCount, mlConfig } = opts;
  const s = Number.isFinite(state?.S_struct) ? state.S_struct : 0.5;
  const e = Number.isFinite(state?.eventsCount) ? state.eventsCount : 0;
  const r = Number.isFinite(state?.lastReward) ? state.lastReward : 0;
  const b = Number.isFinite(state?.moodBias) ? state.moodBias : 0;

  const bandit = state?.bandit && typeof state.bandit === 'object' && !Array.isArray(state.bandit) ? state.bandit : null;
  const banditContexts = bandit?.contexts ?? {};
  const banditTotal = Object.values(banditContexts).reduce((sum, c) => sum + (Number(c?.total) || 0), 0);
  const banditMinEvents = Number.isFinite(opts.banditMinEvents) ? opts.banditMinEvents : 0;
  const banditEngaged = bandit !== null && banditTotal >= banditMinEvents;
  const banditEventsRemaining = Math.max(0, banditMinEvents - banditTotal);

  return {
    S_struct: s,
    eventsCount: e,
    lastReward: r,
    moodBias: b,
    C_tension: Number.isFinite(mood?.C_tension) ? mood.C_tension : null,
    features: features ?? null,
    deltaH: Number.isFinite(mood?.deltaH) ? mood.deltaH : 0,
    capsuleCount: Number.isFinite(capsuleCount)
      ? capsuleCount
      : (Number.isFinite(state?.capsuleCount) ? state.capsuleCount : 0),
    history: Array.isArray(history) ? history.slice() : [],
    banditEngaged,
    banditEventsRemaining,
        config: {
          thetaSurface: getConfigValue(mlConfig, 'salience.thetaSurface'),
          collapseBase: getConfigValue(mlConfig, 'collapse.base'),
          collapseRange: getConfigValue(mlConfig, 'collapse.range'),
          alpha: getConfigValue(mlConfig, 'sStruct.alpha'),
        },
        now,
  };
}

export function buildSparklinePath(values, width, height, opts = {}) {
  const arr = Array.isArray(values) ? values.filter((v) => Number.isFinite(v)) : [];
  if (arr.length === 0) return '';
  if (arr.length === 1) {
    const y = height / 2;
    return `M 0 ${y.toFixed(2)} L ${width} ${y.toFixed(2)}`;
  }
  const min = Number.isFinite(opts.min) ? opts.min : 0;
  const max = Number.isFinite(opts.max) ? opts.max : 1;
  const range = max - min || 1;
  const stepX = width / (arr.length - 1);
  return arr.map((v, i) => {
    const x = i * stepX;
    const y = height - ((v - min) / range) * height;
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(' ');
}