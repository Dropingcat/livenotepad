import { filterLiveSheet } from './live-sheet.js';
import { hasAgendaDue } from './agenda-order.js';

export function computeSheet(notes, opts = {}) {
  if (!Array.isArray(notes)) return [];
  return filterLiveSheet(notes, opts.now ?? Date.now());
}

export function orderSheet(notes, opts = {}) {
  const { sort = 'createdAt', filter = 'live', rollover = false } = opts;
  let rows = Array.isArray(notes) ? notes.slice() : [];
  if (filter === 'live') rows = filterLiveSheet(rows.filter(n => n), opts.now ?? Date.now());
  if (sort === 'createdAt') rows.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  if (sort === 'agenda') {
    const direction = opts.newest ? -1 : 1;
    rows.sort((a, b) => {
      if (hasAgendaDue(a) || hasAgendaDue(b)) return Number(hasAgendaDue(b)) - Number(hasAgendaDue(a));
      return Number(b.importance > 0) - Number(a.importance > 0)
        || direction * ((a.createdAt || 0) - (b.createdAt || 0));
    });
  }
  return rows;
}

export function pickContinuation(sheet, opts = {}) {
  const maxRows = opts.maxRows ?? 1;
  if (!Array.isArray(sheet)) return [];
  return sheet.slice(maxRows);
}

export const PAGE_SIZE = 5;

export function sheetPage(sheet, limit = PAGE_SIZE, target = null) {
  const index = target === null ? -1 : sheet.findIndex(n => n.id === target);
  const maxRows = Math.max(limit, PAGE_SIZE, Math.ceil((index + 1) / PAGE_SIZE) * PAGE_SIZE);
  const remaining = pickContinuation(sheet, { maxRows }).length;
  return { rows: sheet.slice(0, sheet.length - remaining), remaining, maxRows };
}

export function applyDayRollover(notes, opts = {}) {
  const now = opts.now ?? Date.now();
  const dayStart = new Date(now);
  dayStart.setHours(0, 0, 0, 0);
  const todayMs = dayStart.getTime();
  if (!Array.isArray(notes)) return [];
  return notes.filter(n => {
    if (!n) return false;
    if (n.completedAt != null && n.completedAt < todayMs) return false;
    return true;
  }).map(n => ({ ...n }));
}

export function computeSheetDigest(notes) {
  const fragments = (Array.isArray(notes) ? notes : [])
    .filter(n => n && n.text != null && String(n.text).length > 0)
    .map(n => String(n.text));
  return { fragments };
}
