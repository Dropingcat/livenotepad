import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALPHA_ARMS, BANDIT_VERSION, contextKey, initialBandit, chooseArm, updateArm,
  loadBandit, saveBandit,
} from '../www/js/bandit-policy.js';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); } };
}

test('initialBandit: пустые contexts', () => {
  assert.deepEqual(initialBandit(), { version: BANDIT_VERSION, contexts: {} });
});

test('contextKey: cold/warm/hot', () => {
  assert.equal(contextKey({ eventsCount: 0 }), 'cold');
  assert.equal(contextKey({ eventsCount: 50 }), 'warm');
  assert.equal(contextKey({ eventsCount: 150 }), 'hot');
});

test('chooseArm: холодный старт → первый arm', () => {
  const r = chooseArm(initialBandit(), 'warm');
  assert.equal(r.alpha, ALPHA_ARMS[0]);
  assert.equal(r.n, 0);
});

test('updateArm: n и mean растут', () => {
  let b = updateArm(initialBandit(), 'warm', 0.08, 1);
  b = updateArm(b, 'warm', 0.08, 0);
  const arm = b.contexts.warm.arms.find(a => a.alpha === 0.08);
  assert.equal(arm.n, 2);
  assert.equal(arm.mean, 0.5);
  assert.equal(b.contexts.warm.total, 2);
});

test('updateArm: неизвестный arm не меняет', () => {
  const b = updateArm(initialBandit(), 'warm', 0.99, 1);
  assert.equal(b.contexts.warm, undefined);
});

test('chooseArm: после обучения выбирает лучший', () => {
  let b = initialBandit();
  for (let i = 0; i < 10; i++) b = updateArm(b, 'warm', 0.12, 1);
  for (let i = 0; i < 10; i++) b = updateArm(b, 'warm', 0.02, -1);
  const r = chooseArm(b, 'warm', { exploration: 0.1 });
  assert.equal(r.alpha, 0.12);
});

test('chooseArm: n=0 даёт Infinity score', () => {
  const r = chooseArm(initialBandit(), 'cold');
  assert.equal(r.score, Infinity);
});

test('chooseArm: после updateArm на cold-руке score конечный, не sentinel', () => {
  // updateArm один раз на cold-контексте/руке: ctx.total>=1, сентинел
  // (Infinity при n=0 && total=0) не срабатывает. chooseArm обязан вернуть
  // конечный UCB-счёт, а не NaN/Infinity/0, когда рука несёт награду.
  const bandit = updateArm(initialBandit(), 'cold', 0.02, 1);
  const r = chooseArm(bandit, 'cold');
  assert.equal(Number.isFinite(r.score), true, `score конечный, получено ${r.score}`);
  assert.notEqual(r.score, Infinity);
  assert.ok(r.score > 0, `score не нулевой sentinel при награде 1, получено ${r.score}`);
});

test('chooseArm: не мутирует исходный bandit', () => {
  const b = initialBandit();
  chooseArm(b, 'warm');
  assert.deepEqual(b, initialBandit());
});

test('loadBandit: пусто → initial', () => {
  assert.deepEqual(loadBandit(fakeStorage()), initialBandit());
});

test('saveBandit + loadBandit: round-trip', () => {
  const s = fakeStorage();
  let b = updateArm(initialBandit(), 'warm', 0.08, 1);
  saveBandit(s, b);
  const back = loadBandit(s);
  assert.equal(back.contexts.warm.arms.find(a => a.alpha === 0.08).n, 1);
});

test('loadBandit: битый JSON → initial', () => {
  assert.deepEqual(loadBandit(fakeStorage({ 'livenotepad.bandit': 'bad' })), initialBandit());
});

test('saveBandit: без storage не падает', () => {
  assert.doesNotThrow(() => saveBandit(null, initialBandit()));
});

test('chooseArm: холодная рука (n=0) в warm-контексте с данными исследуется конечным UCB', () => {
  // Контекст с данными (total>0), руки: плохая обученная 0.02 (mean -1, n=5),
  // холодная 0.08 (n=0). При exploration 0.5 счёт холодной 0.08:
  // 0 + 0.5*sqrt(ln(6)/1) ≈ 0.66 > счёта обученной 0.02: -1+0.5*sqrt(ln(6)/5) ≈ -0.70.
  // До фикса (sentinel -Infinity при ctx.total>0) выбиралась 0.02 — холодная не исследовалась.
  const bandit = { version: 1, contexts: { warm: {
    total: 6,
    arms: [
      { alpha: 0.02, n: 5, mean: -1 },
      { alpha: 0.08, n: 0, mean: 0 },
    ],
  } } };
  const r = chooseArm(bandit, 'warm', { exploration: 0.5 });
  assert.equal(r.alpha, 0.08, `холодная 0.08 обязана быть исследуемой, получено ${r.alpha}`);
});

test('updateArm: не мутирует исходный bandit', () => {
  const b = initialBandit();
  const ctx = b.contexts;
  const before = JSON.stringify(b);
  updateArm(b, 'warm', 0.08, 1);
  assert.deepEqual(b, initialBandit());
  assert.equal(JSON.stringify(b), before);
  assert.equal(b.contexts, ctx);
});

test('updateArm: неизвестный arm и неконечный reward не мутируют исходный bandit', () => {
  const b = updateArm(initialBandit(), 'warm', 0.08, 1);
  const id = b.contexts.warm.arms[0];
  const before = JSON.stringify(b);
  updateArm(b, 'warm', 0.99, 1);
  updateArm(b, 'warm', 0.08, NaN);
  assert.deepEqual(b, JSON.parse(before));
  assert.equal(b.contexts.warm.arms[0], id);
});