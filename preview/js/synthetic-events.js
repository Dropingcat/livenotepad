// www/js/synthetic-events.js
// Синтетические распределения наград для тестов и обучения. Без DOM.

import { initialBandit } from './bandit-policy.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function uniformReward(rng) { return rng() * 2 - 1; }

export function normalReward(rng, mean = 0, sd = 1) {
  let u = 0; let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return mean + sd * z;
}

export function bernoulliReward(rng, p = 0.5) { return rng() < p ? 1 : -1; }

export function asymmetricReward(rng, armIndex, bestArmIndex = 2, bonus = 0.6) {
  const noise = uniformReward(rng) * 0.3;
  return (armIndex === bestArmIndex ? bonus : -bonus) + noise;
}

export function rewardForArm(dist, rng, armIndex, opts = {}) {
  switch (dist) {
    case 'uniform': return uniformReward(rng);
    case 'normal': return normalReward(rng, opts.mean ?? 0, opts.sd ?? 1);
    case 'bernoulli': return bernoulliReward(rng, opts.p ?? 0.5);
    case 'asymmetric': return asymmetricReward(rng, armIndex, opts.bestArmIndex ?? 2, opts.bonus ?? 0.6);
    default: return 0;
  }
}

export function runSyntheticBandit({ trials = 200, dist = 'uniform', seed = 1, bestArmIndex = 2, exploration = 0.5, arms, chooseArm, updateArm, cold = false }) {
  const rng = mulberry32(seed);
  // Холодный старт без pre-seed: ctx.total===0 даёт всем рукам Infinity на первом
  // шаге (правило холодной руки UCB, журнал DL-006); порядок рук фиксирован ALPHA_ARMS.
  const context = cold ? 'cold' : 'warm';
  let bandit = cold
    ? initialBandit()
    : {
        version: 1,
        contexts: {
          warm: {
            total: arms.length,
            arms: arms.map(alpha => ({ alpha, n: 1, mean: 0 })),
          },
        },
      };
  const history = [];
  for (let i = 0; i < trials; i++) {
    const choice = chooseArm(bandit, context, { exploration });
    const armIndex = arms.indexOf(choice.alpha);
    const reward = rewardForArm(dist, rng, armIndex, { bestArmIndex });
    bandit = updateArm(bandit, context, choice.alpha, reward);
    history.push({ i, alpha: choice.alpha, armIndex, reward });
  }
  return { bandit, history };
}