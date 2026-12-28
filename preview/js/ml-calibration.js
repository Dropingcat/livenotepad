// www/js/ml-calibration.js
// Чистые функции калибровки ML-параметров по накопленной статистике.
// Без DOM, без прямого localStorage.

import { ML_DEFAULTS, resolveConfig, getConfigValue } from './ml-config.js';

export const SALIENCE_STATS_MAX = 200;

export function appendSalienceSample(stats, sample, max = SALIENCE_STATS_MAX) {
  const arr = Array.isArray(stats) ? stats.slice() : [];
  if (!sample || typeof sample !== 'object') return arr;
  const openCount = Number(sample.openCount);
  const surfacedCount = Number(sample.surfacedCount);
  if (!Number.isFinite(openCount) || !Number.isFinite(surfacedCount)) return arr;
  if (openCount <= 0 || surfacedCount < 0 || surfacedCount > openCount) return arr;
  arr.push({
    openCount,
    surfacedCount,
    t: Number.isFinite(sample.t) ? sample.t : Date.now(),
  });
  if (arr.length > max) return arr.slice(arr.length - max);
  return arr;
}

export function shouldRecalibrate(eventsCount, lastCalibrationAtEvents, interval) {
  const e = Number(eventsCount);
  const last = Number(lastCalibrationAtEvents);
  const i = Number(interval);
  if (!Number.isFinite(e) || !Number.isFinite(last) || !Number.isFinite(i) || i <= 0) return false;
  return e - last >= i;
}

export function calibrateThetaSurface(stats, current, opts = {}) {
  const {
    targetRatio = 0.3,
    step = 0.1,
    minSamples = ML_DEFAULTS['calibration.minSamples'],
  } = opts;
  const samples = Array.isArray(stats) ? stats : [];
  if (samples.length < minSamples) {
    return { value: current, confidence: 0, reason: 'insufficient-samples', sampleCount: samples.length };
  }
  let totalOpen = 0;
  let totalSurfaced = 0;
  for (const s of samples) {
    totalOpen += s.openCount || 0;
    totalSurfaced += s.surfacedCount || 0;
  }
  if (totalOpen === 0) {
    return { value: current, confidence: 0, reason: 'no-data', sampleCount: samples.length };
  }
  const actualRatio = totalSurfaced / totalOpen;
  // surfaced слишком много → поднимаем theta, чтобы прятать больше.
  const value = current + step * (actualRatio - targetRatio);
  const confidence = Math.min(1, samples.length / 100);
  return { value, confidence, reason: 'calibrated', actualRatio, targetRatio, sampleCount: samples.length };
}

export function calibrateAlpha(history, current, opts = {}) {
  const {
    targetStdDev = 0.03,
    step = 0.01,
    minSamples = ML_DEFAULTS['calibration.minSamples'],
  } = opts;
  const arr = Array.isArray(history)
    ? history.map((p) => Number(p?.S)).filter(Number.isFinite)
    : [];
  if (arr.length < minSamples) {
    return { value: current, confidence: 0, reason: 'insufficient-samples', sampleCount: arr.length };
  }
  const mean = arr.reduce((s, x) => s + x, 0) / arr.length;
  const variance = arr.reduce((s, x) => s + (x - mean) ** 2, 0) / arr.length;
  const stdDev = Math.sqrt(variance);
  // Слишком волатильно → уменьшаем alpha; слишком стабильно → увеличиваем.
  const value = current + step * (targetStdDev - stdDev);
  return {
    value,
    confidence: Math.min(1, arr.length / 100),
    reason: 'calibrated',
    stdDev,
    targetStdDev,
    sampleCount: arr.length,
  };
}

export function computeCalibration(state, opts = {}) {
  const config = resolveConfig(opts.config ?? state?.mlConfig ?? {});
  const stats = Array.isArray(opts.salienceStats)
    ? opts.salienceStats
    : (state?.salienceStats ?? []);
  const history = Array.isArray(opts.history)
    ? opts.history
    : (state?.mlHistory ?? []);
  const minSamples = getConfigValue(config, 'calibration.minSamples');

  const theta = calibrateThetaSurface(
    stats, getConfigValue(config, 'salience.thetaSurface'), { minSamples }
  );
  const alpha = calibrateAlpha(
    history, getConfigValue(config, 'sStruct.alpha'), { minSamples }
  );

  const nextConfig = resolveConfig({
    ...config,
    'salience.thetaSurface': theta.value,
    'sStruct.alpha': alpha.value,
  });

  const changes = [];
  if (nextConfig['salience.thetaSurface'] !== config['salience.thetaSurface']) {
    changes.push({
      key: 'salience.thetaSurface',
      from: config['salience.thetaSurface'],
      to: nextConfig['salience.thetaSurface'],
      reason: theta.reason,
      actualRatio: theta.actualRatio,
      targetRatio: theta.targetRatio,
    });
  }
  if (nextConfig['sStruct.alpha'] !== config['sStruct.alpha']) {
    changes.push({
      key: 'sStruct.alpha',
      from: config['sStruct.alpha'],
      to: nextConfig['sStruct.alpha'],
      reason: alpha.reason,
      stdDev: alpha.stdDev,
      targetStdDev: alpha.targetStdDev,
    });
  }
  return { config: nextConfig, changes, theta, alpha };
}