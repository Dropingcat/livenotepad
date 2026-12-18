// UI-аффорансы: свайп-подложка просрочки, ⋮-подсказка (первые 3 сессии), палитра/хранитель — статические проверки.
// Соответствие REPORT-0003: M-24 (подложка), M-26 (аффорданс меню), M-18 (маркеры CSS), M-21/M-22 (палитры).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { renderNoteRow } from '../www/js/render-note-row.js';

const html = readFileSync(new URL('../www/index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../www/js/app.js', import.meta.url), 'utf8');

describe('UI-аффорансы · статика', () => {
  test('M-24: просрочка рендерится общим renderNoteRow (variant overdue) с подложкой', () => {
    assert.ok(app.includes("variant: 'overdue'"), 'app использует variant overdue');
    const rr = readFileSync(new URL('../www/js/render-note-row.js', import.meta.url), 'utf8');
    assert.ok(rr.includes("overdue-item"), 'базовый класс строки просрочки');
    assert.ok(rr.includes('swipe-bg'), 'подложка свайпа');
    assert.ok(html.includes('.overdue-item.swiping .swipe-bg'), 'CSS показывает подложку при свайпе');
  });

  test('M-26: ⋮-подсказка и лимит 3 сессий', () => {
    assert.ok(html.includes('.note-hint'), 'стиль подсказки');
    assert.ok(html.includes('body.show-hints .note-hint'), 'подсказка включается классом body');
    assert.ok(app.includes('bumpSessionHints'), 'счётчик сессий');
    assert.ok(app.includes("'livenotepad.sessions'"), 'ключ счётчика сессий');
    assert.ok(app.includes("n <= 3"), 'лимит трёх сессий');
  });

  test('M-29ish: хранитель — четыре роли и выключение в исходнике', () => {
    for (const k of ['listik', 'cat', 'crow', 'dog']) assert.ok(app.includes(`${k}: {`), `роль ${k}`);
    assert.ok(app.includes("'livenotepad.guardian'"), 'ключ хранителя');
  });

  test('M-21ish: палитры — пять значений и ключ персиста', () => {
    for (const k of ['mood', 'cool', 'warm', 'neutral', 'vivid']) assert.ok(app.includes(`${k}: {`), `палитра ${k}`);
    assert.ok(app.includes("'livenotepad.palette'"), 'ключ палитры');
    assert.ok(app.includes('applyPalette'), 'применение палитры');
  });

  test('renderNoteRow: подсказка ⋮ присутствует в строке', () => {
    const out = renderNoteRow({ id: 'x', text: 'тест', branch: 'byt', createdAt: Date.now() }, { swipeBg: true });
    assert.ok(out.includes('note-hint'), 'подсказка в разметке строки');
    assert.ok(out.includes('⋮'), 'символ подсказки');
  });
});
