// Приоритет и маркеры дедлайна: чистые функции, без DOM.
// Политика важности — три уровня (↑↑ срочно / ↑ важно / обычное), согласована с заказчиком.

export const IMPORTANCE_LEVELS = Object.freeze({
  urgent: { value: 2, label: 'Срочно', mark: '↑↑' },
  important: { value: 1, label: 'Важно', mark: '↑' },
  normal: { value: 0, label: 'Обычное', mark: '' },
});

export const PRIORITY_WEIGHTS = Object.freeze({
  urgency: 0.45, importance: 0.25, age: 0.15, stall: 0.10, postpone: 0.05,
});

const DAY = 86400000;

function clamp01(v) { return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0; }

// Уровень срочности 0..3: 0 — в пределах суток, 1 — неделя, 2 — месяц, 3 — позже/без срока.
export function urgencyLevel(dueAt, now = Date.now()) {
  const d = Number(dueAt);
  if (!dueAt || !Number.isFinite(d)) return 3;
  const hours = (d - now) / 3600000;
  if (hours <= 24) return 0;
  if (hours <= 24 * 7) return 1;
  if (hours <= 24 * 30) return 2;
  return 3;
}

// Маркер слева: уровень (жирность 1..4), класс и aria-текст.
export function markerFor(note, now = Date.now()) {
  const level = urgencyLevel(note && note.dueAt, now);
  const overdue = !!(note && note.dueAt && Number(note.dueAt) < now);
  const weightPx = [4, 3, 2, 1][level];
  const aria = overdue ? 'срок: просрочен'
    : level === 0 ? 'срок: сегодня' : level === 1 ? 'срок: на этой неделе'
      : level === 2 ? 'срок: в этом месяце' : 'срок: позже';
  return { level, cls: `marker m${level}${overdue ? ' overdue' : ''}`, weightPx, overdue, aria };
}

export function priorityScore(note, ctx = {}) {
  const now = Number.isFinite(ctx.now) ? ctx.now : Date.now();
  const n = note || {};
  const importance = clamp01(Number(n.importance ?? n.weight) / 2);
  const ageDays = Number.isFinite(Number(n.createdAt)) ? Math.max(0, (now - Number(n.createdAt)) / DAY) : 0;
  const age = clamp01(ageDays / 30);
  const stall = ctx.stalledBranch ? 1 : 0;
  const postpone = clamp01(Number(ctx.postponements ?? 0) / 5);
  const urgency = 1 - urgencyLevel(n.dueAt, now) / 3;

  return clamp01(
    PRIORITY_WEIGHTS.urgency * urgency
    + PRIORITY_WEIGHTS.importance * importance
    + PRIORITY_WEIGHTS.age * age
    + PRIORITY_WEIGHTS.stall * stall
    - PRIORITY_WEIGHTS.postpone * postpone
  );
}

// Компаратор: score desc; tie-break — срок раньше, затем новее сверху. Стабилен.
export function comparePriority(a, b, ctx = {}) {
  const sa = priorityScore(a, ctx);
  const sb = priorityScore(b, ctx);
  if (sb !== sa) return sb - sa;
  const da = Number.isFinite(Number(a && a.dueAt)) ? Number(a.dueAt) : Infinity;
  const db = Number.isFinite(Number(b && b.dueAt)) ? Number(b.dueAt) : Infinity;
  if (da !== db) return da - db;
  return (Number(b && b.createdAt) || 0) - (Number(a && a.createdAt) || 0);
}
