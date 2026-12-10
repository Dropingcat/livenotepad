import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mulberry32, uniformReward, normalReward, bernoulliReward,
  asymmetricReward, rewardForArm, runSyntheticBandit,
} from '../www/js/synthetic-events.js';
import { ALPHA_ARMS, chooseArm, updateArm } from '../www/js/bandit-policy.js';

test('mulberry32: детерминирован', () => {
  const a = mulberry32(42); const b = mulberry32(42);
  assert.equal(a(), b());
  assert.equal(a(), b());
});

test('uniformReward: в [-1, 1]', () => {
  const rng = mulberry32(1);
  for (let i = 0; i < 100; i++) {
    const v = uniformReward(rng);
    assert.ok(v >= -1 && v <= 1);
  }
});

test('normalReward: конечные числа', () => {
  const rng = mulberry32(2);
  for (let i = 0; i < 50; i++) assert.ok(Number.isFinite(normalReward(rng)));
});

test('bernoulliReward: только ±1', () => {
  const rng = mulberry32(3);
  for (let i = 0; i < 50; i++) assert.ok([-1, 1].includes(bernoulliReward(rng, 0.5)));
});

test('asymmetricReward: лучший arm выше', () => {
  const rng = mulberry32(4);
  const best = asymmetricReward(rng, 2, 2);
  const other = asymmetricReward(rng, 0, 2);
  assert.ok(best > other);
});

test('runSyntheticBandit: длина history', () => {
  const r = runSyntheticBandit({ trials: 50, arms: ALPHA_ARMS, chooseArm, updateArm });
  assert.equal(r.history.length, 50);
});

test('runSyntheticBandit: asymmetric сходится к лучшему', () => {
  const r = runSyntheticBandit({
    trials: 500, dist: 'asymmetric', seed: 7, bestArmIndex: 2,
    arms: ALPHA_ARMS, chooseArm, updateArm, exploration: 0.2,
  });
  const counts = [0, 0, 0, 0, 0];
  for (const h of r.history) counts[h.armIndex]++;
  assert.ok(counts[2] > counts[0]);
  assert.ok(counts[2] > counts[1]);
  assert.ok(counts[2] > counts[3]);
});

test('runSyntheticBandit: одинаковый seed → одинаковый history', () => {
  const a = runSyntheticBandit({ trials: 30, seed: 9, arms: ALPHA_ARMS, chooseArm, updateArm });
  const b = runSyntheticBandit({ trials: 30, seed: 9, arms: ALPHA_ARMS, chooseArm, updateArm });
  assert.deepEqual(a.history, b.history);
});

test('runSyntheticBandit: разный seed → разный history', () => {
  const a = runSyntheticBandit({ trials: 30, seed: 1, arms: ALPHA_ARMS, chooseArm, updateArm });
  const b = runSyntheticBandit({ trials: 30, seed: 2, arms: ALPHA_ARMS, chooseArm, updateArm });
  assert.notDeepEqual(a.history, b.history);
});

test('rewardForArm: неизвестный dist → 0', () => {
  assert.equal(rewardForArm('x', mulberry32(1), 0), 0);
});

test('runSyntheticBandit: не мутирует arms', () => {
  const arms = ALPHA_ARMS.slice();
  const before = JSON.stringify(arms);
  runSyntheticBandit({ trials: 20, arms, chooseArm, updateArm });
  assert.equal(JSON.stringify(arms), before);
});

test('runSyntheticBandit: cold no-preseed asymmetric — сходимость выше пола', () => {
  const r = runSyntheticBandit({
    trials: 400, dist: 'asymmetric', seed: 7, bestArmIndex: 2,
    arms: ALPHA_ARMS, chooseArm, updateArm, exploration: 0.5, cold: true,
  });
  const counts = [0, 0, 0, 0, 0];
  let totalReward = 0;
  for (const h of r.history) {
    counts[h.armIndex]++;
    totalReward += h.reward;
  }
  const means = r.bandit.contexts['cold'].arms.map(a => a.mean);
  const bestMean = Math.max(...means);
  assert.ok(Number.isFinite(bestMean), 'best-arm mean must not be sentinel/NaN/Infinity');
  assert.ok(Number.isFinite(totalReward), 'total reward must be finite');
  assert.ok(bestMean > 0, 'best-arm mean must stay above the convergence floor');
  assert.ok(totalReward > 0, 'run must converge, not collapse to 0');
  assert.ok(counts.some(c => c > 0), 'at least one arm must actually be pulled');
});