import { DueParser } from './due-parser.js';
import { shiftInk } from './ink.js';

// Правка текста меняет только текст и срок.
// Ветка, её источник и уверенность остаются прежними — правит человек, не классификатор.
export function applyTextEdit(note, text, now = Date.now(), override) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed || (trimmed === note.text && override === undefined)) return null;
  const manual = override === null || Number.isFinite(override) ||
    (override === undefined && note.dueSource === 'USER');
  const due = manual ? {dueAt:override === undefined ? note.dueAt : override,source:'USER',confidence:1}
    : DueParser.parse(trimmed, now);
  return {
    ...note,
    ...(note.ink && trimmed !== note.text ? { ink: shiftInk(note, trimmed) } : {}),
    text: trimmed,
    dueAt: due ? due.dueAt : null,
    dueSource: due ? due.source : 'NONE',
    dueConfidence: due ? due.confidence : 0,
    editedAt: now
  };
}
