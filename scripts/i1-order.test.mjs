import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { now, notes, expected } from './i0-fixture.mjs';
import { computeSheet, orderSheet } from '../www/js/sheet-view.js';
import { rankAgenda } from '../www/js/agenda-order.js';

const isOverdue = n => n.dueAt != null && n.dueAt < now;

describe('I1 order characterization', () => {
  it('distinguishes chronological sheet order from ranking the chronological input', () => {
    const before = structuredClone(notes);
    const rows = orderSheet(notes, { now });
    const visible = rows.filter(n => n.completedAt === null && !isOverdue(n));
    assert.deepEqual(visible.map(n => n.id),
      ['a-undated', 'g-shared-today', 'd-marked', 'f-separate-today']);
    const input = structuredClone(visible);
    assert.deepEqual(rankAgenda(visible, now).order,
      expected.sheet);
    assert.deepEqual(visible, input);
    assert.deepEqual(notes, before);
  });

  it('reproduces the I0 agenda from IndexedDB key order without mutating notes', () => {
    const notesBefore = structuredClone(notes);

    const sorted = notes.slice().sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const sheet = computeSheet(sorted, { now });
    const open = sheet.filter(n => n.completedAt === null);
    const openBefore = structuredClone(open);

    const agenda = rankAgenda(open, now);
    const overdueIds = new Set(open.filter(n => isOverdue(n)).map(n => n.id));
    const actual = agenda.order.filter(id => !overdueIds.has(id));

    assert.deepEqual(actual, expected.sheet, 'computed UI sheet order: f,g,d,a');
    assert.deepEqual(notes, notesBefore, 'source notes not mutated');
    assert.deepEqual(open, openBefore, 'rankAgenda input not mutated');
  });
});
