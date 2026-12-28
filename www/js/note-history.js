import { startOfDay } from './time.js';

import { hasInk } from './ink.js';

export function archiveMonth(groups, year, month) {
  const counts = new Map(groups.map(g => [g.day, g.notes.length]));
  const pad = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = Array(pad).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const day = new Date(year, month, d).getTime();
    cells.push({ day, count: counts.get(day) ?? 0 });
  }
  return cells;
}

export function historyDays(notes, now, query = '', {branch = '', filter = ''} = {}) {
  const today = startOfDay(now);
  const q = query.trim().toLowerCase();

  const stamp = n => n.completedAt != null && n.completedAt < today ? n.completedAt : n.createdAt;
  const eligible = notes.filter(note => note.deletedAt == null && !note.deleted &&
    (!branch || note.branch === branch) &&
    (filter !== 'star' || note.importance > 0) &&
    (filter !== 'ink' || hasInk(note)) &&
    Number.isFinite(stamp(note)) && stamp(note) < today &&
    (!q || String(note.text ?? '').toLowerCase().includes(q)));

  const groups = new Map();
  for (const note of eligible.sort((a,b) => stamp(b)-stamp(a))) {
    const day = startOfDay(stamp(note));
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(note);
  }

  return Array.from(groups.entries())
    .map(([day, dayNotes]) => ({ day, notes: dayNotes }))
    .sort((a, b) => b.day - a.day);
}
