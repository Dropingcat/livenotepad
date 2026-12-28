// www/js/bandit-policy.js
// Контекстный бандит (UCB1) для выбора alpha. Без DOM.

export const ALPHA_ARMS = Object.freeze([0.02, 0.05, 0.08, 0.12, 0.2]);
export const BANDIT_KEY = 'lnPreview.bandit';

export function contextKey(state) {
  const e = Number(state?.eventsCount) || 0;
  if (e < 30) return 'cold';
  if (e < 100) return 'warm';
  return 'hot';
}

export function initialBandit() {
  return { version: BANDIT_VERSION, contexts: {} };
}

function cloneBandit(b) {
  const src = b && typeof b === 'object' ? b : initialBandit();
  const out = { version: src.version ?? 1, contexts: {} };
  for (const [k, v] of Object.entries(src.contexts ?? {})) {
    out.contexts[k] = {
      total: v.total ?? 0,
      arms: Array.isArray(v.arms)
        ? v.arms.map(a => ({ alpha: a.alpha, n: a.n ?? 0, mean: a.mean ?? 0 }))
        : [],
    };
  }
  return out;
}

function ensureContext(b, key) {
  if (!b.contexts[key]) {
    b.contexts[key] = {
      total: 0,
      arms: ALPHA_ARMS.map(alpha => ({ alpha, n: 0, mean: 0 })),
    };
  }
  return b.contexts[key];
}

export function chooseArm(bandit, context, opts = {}) {
  const exploration = Number.isFinite(opts.exploration) ? opts.exploration : 0.5;
  const b = cloneBandit(bandit);
  const ctx = ensureContext(b, context);
  if (!ctx.arms.length) {
    // Битое сохранённое состояние (arms: []) — восстанавливаем полный набор рук,
    // иначе best останется null и выбор alpha упадёт.
    ctx.arms = ALPHA_ARMS.map(alpha => ({ alpha, n: 0, mean: 0 }));
  }
  let best = null;
  let bestScore = -Infinity;
  for (const a of ctx.arms) {
      const score = (a.n === 0 && ctx.total === 0)
        ? Infinity
        : a.mean + exploration * Math.sqrt(Math.log(ctx.total + 1) / Math.max(a.n, 1));
      if (score > bestScore) { bestScore = score; best = a; }
    }
  return { alpha: best.alpha, context, score: bestScore, n: best.n, mean: best.mean };
}

export function updateArm(bandit, context, alpha, reward) {
  const r = Number(reward);
  if (!Number.isFinite(r)) return cloneBandit(bandit);
  const b = cloneBandit(bandit);
  let ctx = b.contexts[context];
  if (!ctx) {
    if (!ALPHA_ARMS.includes(alpha)) return b;
    ctx = ensureContext(b, context);
  }
  const arm = ctx.arms.find(a => a.alpha === alpha);
  if (!arm) return b;
  arm.n += 1;
  arm.mean += (r - arm.mean) / arm.n;
  ctx.total += 1;
  return b;
}

export const BANDIT_VERSION = 2;
export const BANDIT_BACKUP_KEY = 'lnPreview.bandit.backup';

function normalizeContexts(raw) {
  const contexts = {};
  const src = (raw && typeof raw.contexts === 'object' && raw.contexts) || {};
  for (const [key, ctx] of Object.entries(src)) {
    if (!ctx || typeof ctx !== 'object') continue;
    let arms = Array.isArray(ctx.arms) ? ctx.arms
      .filter(a => a && ALPHA_ARMS.includes(Number(a.alpha)))
      .map(a => ({
        alpha: Number(a.alpha),
        n: Number.isFinite(Number(a.n)) ? Math.max(0, Math.floor(Number(a.n))) : 0,
        mean: Number.isFinite(Number(a.mean)) ? Number(a.mean) : 0,
      })) : [];
    // Миграция гарантирует полный набор рук: недостающие добавляются с нулевыми счётчиками.
    const byAlpha = new Map(arms.map(a => [a.alpha, a]));
    arms = ALPHA_ARMS.map(alpha => byAlpha.get(alpha) || { alpha, n: 0, mean: 0 });
    contexts[key] = {
      total: Number.isFinite(Number(ctx.total)) ? Math.max(0, Math.floor(Number(ctx.total))) : 0,
      arms,
    };
  }
  return contexts;
}

// Миграция сохранённого бандита: v1 (и всё ниже) → текущая версия; будущие версии — backup + чистое состояние.
export function migrateBandit(raw) {
  if (!raw || typeof raw !== 'object') return { bandit: initialBandit(), migrated: false, backup: null };
  const version = Number.isFinite(Number(raw.version)) ? Number(raw.version) : 1;
  if (version === BANDIT_VERSION) {
    return { bandit: { version: BANDIT_VERSION, contexts: normalizeContexts(raw) }, migrated: false, backup: null };
  }
  if (version < BANDIT_VERSION) {
    return { bandit: { version: BANDIT_VERSION, contexts: normalizeContexts(raw) }, migrated: true, backup: null };
  }
  return { bandit: initialBandit(), migrated: true, backup: raw };
}

export function loadBandit(storage) {
  if (!storage || typeof storage.getItem !== 'function') return initialBandit();
  try {
    const raw = storage.getItem(BANDIT_KEY);
    if (!raw) return initialBandit();
    const res = migrateBandit(JSON.parse(raw));
    if (res.backup && typeof storage.setItem === 'function') {
      try { storage.setItem(BANDIT_BACKUP_KEY, JSON.stringify(res.backup)); } catch { /* no-op */ }
    }
    return res.bandit;
  } catch { return initialBandit(); }
}

export function saveBandit(storage, bandit) {
  if (!storage || typeof storage.setItem !== 'function') return;
  try { storage.setItem(BANDIT_KEY, JSON.stringify(cloneBandit(bandit))); } catch { /* no-op */ }
}