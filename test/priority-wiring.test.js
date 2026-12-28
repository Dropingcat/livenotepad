import { orderAgendaSheet } from '../www/js/app.js';
// Приёмка T2: приоритет в UI (сортировка, маркер срочности, меню важности).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../www/js/app.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../www/index.html', import.meta.url), 'utf8');

describe('Проводка приоритета (приёмка T2)', () => {
  test('P2-01 app.js импортирует и использует priority.js', () => {
    assert.ok(/from '\.\/priority\.js'/.test(app), 'импорт priority.js');
    assert.match(app, /orderAgendaSheet\(rest, state\.sheetOrderNewest\)/);
    assert.ok(app.includes('markerFor'), 'маркер через markerFor');
  });

  test('P2-02 важные без срока идут после срочных и до обычных при обоих направлениях', () => {
    const rows = [
      { id: 'ordinary', createdAt: 1 },
      { id: 'important', importance: 1, createdAt: 2 },
      { id: 'due', dueAt: 100, createdAt: 3 }
    ];
    for (const newest of [false, true]) {
      assert.deepEqual(orderAgendaSheet(rows, newest).notes.map(n => n.id), ['due','important','ordinary']);
    }
    const hasLegacySort = /\.sort\(\(a,\s*b\)\s*=>\s*\{\s*const sa = DueStateCalculator\.sortKey/.test(app);
    assert.equal(hasLegacySort, false, 'старые sort-блоки должны быть заменены');
  });

  test('P2-03 CSS: .note-marker с 4 уровнями жирности', () => {
    assert.ok(html.includes('.note-marker'), 'класс маркера');
    assert.ok(/\.note-marker\.m0/.test(html) && /\.note-marker\.m3/.test(html), 'уровни m0..m3');
    assert.ok(/\.note-marker\.overdue/.test(html), 'просроченный вариант');
  });

  test('P2-04 меню важности: три уровня через данные', () => {
    assert.ok(app.includes('data-importance'), 'пункты меню важности');
    assert.ok(app.includes('note.importance =') || app.includes('.importance ='), 'запись importance');
  });
});
