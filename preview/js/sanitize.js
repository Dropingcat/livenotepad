// Санитайзер заметок на входе (импорт/восстановление/вставка извне).
// Гарантирует типы, границы и отсутствие NaN-путей дальше по конвейеру.

export const NOTE_TEXT_LIMIT = 10000;
export const NOTE_FIELDS = Object.freeze([
  'id', 'text', 'branch', 'createdAt', 'completedAt', 'deletedAt', 'dueAt', 'weight', 'pinned', 'importance'
]);

function toStr(v) { return typeof v === 'string' ? v : (v == null ? '' : String(v)); }
function numOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
// Обрезка по code points: slice(0, N) рвёт суррогатную пару эмодзи на границе.
function truncateByCodePoints(text, limit) {
  if (text.length <= limit) return text;
  let out = '';
  let units = 0;
  for (const ch of text) {
    if (units + ch.length > limit) break;
    out += ch;
    units += ch.length;
  }
  return out;
}

export function sanitizeNote(raw, opts = {}) {
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  const branchKeys = Array.isArray(opts.branchKeys) ? opts.branchKeys : [];
  const src = (raw && typeof raw === 'object') ? raw : {};

  const text = truncateByCodePoints(toStr(src.text), NOTE_TEXT_LIMIT);
  const id = toStr(src.id) || `n${now.toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const branch = (typeof src.branch === 'string' && branchKeys.includes(src.branch)) ? src.branch : null;
  const createdAt = numOrNull(src.createdAt) ?? now;
  const completedAt = numOrNull(src.completedAt);
  const deletedAt = numOrNull(src.deletedAt);
  const dueAt = numOrNull(src.dueAt);
  // weight: только настоящее число (Number(true)=1 повышал важность булевым флагом).
  let weight = typeof src.weight === 'number' ? src.weight : 0;
  weight = Number.isFinite(weight) ? Math.min(1, Math.max(0, weight)) : 0;
  const pinned = src.pinned === true;
  const impRaw = Number(src.importance);
  const importance = Number.isFinite(impRaw) ? Math.min(2, Math.max(0, Math.round(impRaw))) : 0;

  return { id, text, branch, createdAt, completedAt, deletedAt, dueAt, weight, pinned, importance };
}

export function sanitizeNotes(list, opts = {}) {
  return (Array.isArray(list) ? list : []).map((n) => sanitizeNote(n, opts));
}
