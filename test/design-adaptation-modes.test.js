// Подстройка дизайна и интерфейса: режимы «рутина» и «хард».
// Покрываются чистые UI-модули www/js: context-mood (хю/настроение листа),
// mood-bias (ползунок характера), capsule-ui (аккордеон капсул),
// sheets/sheet-policy (листы и просачивание), branches (статусы веток),
// render-note-row (разметка строки: свайп-подложка, цвет ветки, экранирование).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  tokenize, computeFeatures, hashString, stableHueShift,
  moodToOKLCH, cssVarsForMood, computeMood
} from '../www/js/context-mood.js';
import {
  MOOD_BIAS_KEY, clampBias, loadBias, saveBias, biasToLabel, biasToAriaValueText
} from '../www/js/mood-bias.js';
import {
  initialCapsuleState, toggleCapsule, closeCapsuleOnSheetChange,
  trackCapsuleAppearance, shouldEmitUndo, shouldEmitIgnore, markIgnoreEmitted
} from '../www/js/capsule-ui.js';
import { computeCollapseThreshold, partitionNotes } from '../www/js/sheet-policy.js';
import {
  computeSheets, overflowKeys, filterBySheet, resolveActiveSheet, shiftSheet,
  sheetBarCountDot, sheetTitle, isActiveNote, countActiveByBranch
} from '../www/js/sheets.js';
import { branchStatuses } from '../www/js/branches.js';
import { escapeHtml, renderNoteRow } from '../www/js/render-note-row.js';
import { computeSalience } from '../www/js/adaptive-state.js';
import { DAY_MS } from '../www/js/time.js';

const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);

function note(over = {}) {
  return { id: 'n' + Math.random().toString(36).slice(2), text: 'купить молоко', branch: 'byt', createdAt: NOW, completedAt: null, deletedAt: null, dueAt: null, ...over };
}

function fakeStorage() {
  return {
    data: {},
    getItem(k) { return Object.prototype.hasOwnProperty.call(this.data, k) ? this.data[k] : null; },
    setItem(k, v) { this.data[k] = String(v); },
  };
}

// ── РУТИНА ───────────────────────────────────────────────────────────────────

describe('Дизайн/интерфейс · рутина', () => {
  test('computeFeatures: срок в пределах горизонта и доля действий', () => {
    const notes = [
      note({ text: 'купить молоко', dueAt: NOW + 3600000 }),
      note({ text: 'погулять' }),
    ];
    const f = computeFeatures(notes, { now: NOW });
    assert.equal(f.f_due, 0.5);
    assert.ok(Math.abs(f.f_action - 1 / 3) < 1e-9, `f_action=${f.f_action}`);
    assert.ok(f.f_entropy > 0 && f.f_entropy < 1);
  });

  test('computeMood: C_tension в (0,1), оттенок в диапазоне поток…фокус', () => {
    const m = computeMood([note({ dueAt: NOW + 1800000, text: 'оплатить счёт' })], { now: NOW, branchKey: 'byt' });
    assert.ok(m.C_tension > 0 && m.C_tension < 1);
    assert.ok(m.oklch.hue >= 145 - 25 && m.oklch.hue <= 195 + 25);
    assert.ok(m.oklch.chroma > 0 && m.oklch.chroma < 0.1);
  });

  test('cssVarsForMood: три переменные с правильным форматом', () => {
    const vars = cssVarsForMood(moodToOKLCH(0.42, 3));
    assert.equal(typeof vars['--accent-h'], 'string');
    assert.ok(/^\d+$/.test(vars['--accent-h']));
    assert.match(vars['--accent-c'], /^0\.\d{4}$/);
    assert.match(vars['--accent-l'], /^0\.\d{4}$/);
  });

  test('stableHueShift: null → 0, детерминизм и границы ±25', () => {
    assert.equal(stableHueShift(null), 0);
    assert.equal(stableHueShift('rabota'), stableHueShift('rabota'));
    const v = stableHueShift('ucheba');
    assert.ok(v >= -25 && v <= 25);
  });

  test('moodToOKLCH: C зажимается в [0,1], NaN → 0.5', () => {
    assert.equal(moodToOKLCH(-5).C_tension, 0);
    assert.equal(moodToOKLCH(5).C_tension, 1);
    assert.equal(moodToOKLCH(NaN).C_tension, 0.5);
  });

  test('mood-bias: зажим, подписи и aria-текст', () => {
    assert.equal(clampBias(-5), -1);
    assert.equal(clampBias('abc'), 0);
    assert.equal(biasToLabel(-1), 'Поток');
    assert.equal(biasToLabel(1), 'Фокус');
    assert.equal(biasToLabel(0), 'Авто');
    assert.equal(biasToLabel(0.6), 'Фокус');
    assert.equal(biasToAriaValueText(0.9), 'Характер листа: Фокус');
  });

  test('mood-bias: save/load рейс через storage, битые данные → 0', () => {
    const s = fakeStorage();
    saveBias(s, 0.4);
    assert.equal(loadBias(s), 0.4);
    assert.equal(s.getItem(MOOD_BIAS_KEY), '0.4');
    const bad = { getItem: () => 'oops', setItem: () => {} };
    assert.equal(loadBias(bad), 0);
  });

  test('capsule-ui: открытие/закрытие аккордеона и смена листа', () => {
    let st = initialCapsuleState();
    assert.equal(st.open, false);
    st = toggleCapsule(st, 'byt', NOW);
    assert.equal(st.open, true);
    assert.equal(st.branchKey, 'byt');
    st = toggleCapsule(st, 'byt', NOW + 100);
    assert.equal(st.open, false);
    st = toggleCapsule(st, 'rabota', NOW + 200);
    st = closeCapsuleOnSheetChange(st, 'ucheba');
    assert.equal(st.open, false);
  });

  test('capsule-ui: появление/исчезновение и окна undo/ignore', () => {
    let st = initialCapsuleState();
    st = trackCapsuleAppearance(st, true, 'byt', NOW);
    assert.equal(st.appearedBranchKey, 'byt');
    assert.equal(shouldEmitUndo(st, NOW + 1000), true);
    assert.equal(shouldEmitIgnore(st, NOW + 1000), false);
    assert.equal(shouldEmitIgnore(st, NOW + 40000), true);
    st = markIgnoreEmitted(st);
    assert.equal(shouldEmitIgnore(st, NOW + 40000), false);
    st = trackCapsuleAppearance(st, false, 'byt', NOW + 50000);
    assert.equal(st.appearedAt, null);
    assert.equal(shouldEmitUndo(st, NOW + 50001), false);
  });

  test('sheets: переполнение ветки уходит в лист, главный считает остальное', () => {
    const notes = [
      ...Array.from({ length: 8 }, () => note({ branch: 'rabota' })),
      note({ branch: 'byt' }),
      note({ branch: null }),
    ];
    const sheets = computeSheets(notes);
    const rabota = sheets.find(s => s.key === 'rabota');
    assert.ok(rabota, 'ветка rabota должна стать отдельным листом');
    assert.equal(rabota.count, 8);
    assert.equal(sheets[0].key, null);
    assert.equal(sheets[0].count, 2);
    const filtered = filterBySheet(notes, 'rabota', new Set(overflowKeys(sheets)));
    assert.equal(filtered.length, 8);
  });

  test('sheets: resolveActiveSheet/shiftSheet — навигация с клампом', () => {
    const sheets = computeSheets([
      ...Array.from({ length: 8 }, () => note({ branch: 'rabota' })),
      ...Array.from({ length: 8 }, () => note({ branch: 'byt' })),
    ]);
    assert.equal(resolveActiveSheet(sheets, 'rabota'), 'rabota');
    assert.equal(resolveActiveSheet(sheets, 'zzz'), null);
    assert.equal(shiftSheet(sheets, 'rabota', 1), 'byt');
    assert.equal(shiftSheet(sheets, 'rabota', -5), null);
  });

  test('sheet-policy: порог капсул 4…12 и просачивание малых списков', () => {
    assert.equal(computeCollapseThreshold(1), 4);
    assert.equal(computeCollapseThreshold(0), 12);
    assert.equal(computeCollapseThreshold(0.5), 8);
    const small = partitionNotes([note(), note()], { S_struct: 0.5, salienceFn: () => 0 });
    assert.equal(small.capsule, null);
    assert.equal(small.surfaced.length, 2);
  });

  test('sheet-policy: все низкие веса — весь список в капсуле', () => {
    const notes = Array.from({ length: 10 }, () => note());
    const r = partitionNotes(notes, { S_struct: 0.5, salienceFn: () => 0 });
    assert.equal(r.surfaced.length, 0);
    assert.equal(r.capsule.count, 10);
  });

  test('branches: спящие ветки по SLEEPING_BRANCH_DAYS', () => {
    const old = note({ branch: 'byt', createdAt: NOW - 20 * DAY_MS, text: 'x' });
    const fresh = note({ branch: 'rabota', createdAt: NOW - DAY_MS, text: 'y' });
    const st = branchStatuses([old, fresh], ['byt', 'rabota', 'ljudi'], NOW);
    const byt = st.find(s => s.key === 'byt');
    const rabota = st.find(s => s.key === 'rabota');
    const ljudi = st.find(s => s.key === 'ljudi');
    assert.equal(byt.sleeping, true);
    assert.equal(rabota.sleeping, false);
    assert.equal(ljudi.lastUsedAt, null);
    assert.equal(ljudi.sleeping, false);
  });

  test('render-note-row: свайп-подложка, цвет ветки и экранирование', () => {
    const open = renderNoteRow(note({ id: 'a', text: '<b>купить молоко</b>' }), { swipeBg: true, branch: true, branchStyleFn: b => `--c:${b}` });
    assert.ok(open.includes('swipe-bg'), 'подложка свайпа должна быть в разметке');
    assert.ok(open.includes('выполнено'), 'подпись открытой задачи — «выполнено»');
    assert.ok(open.includes('--c:byt'), 'стиль ветки должен применяться');
    assert.ok(!open.includes('<b>'), 'текст должен быть экранирован');
    const closed = renderNoteRow(note({ completedAt: NOW }), { swipeBg: true });
    assert.ok(closed.includes('снять'), 'для выполненной подпись — «снять»');
    assert.equal(escapeHtml('<i>&'), '&lt;i&gt;&amp;');
  });
});

// ── ХАРД ─────────────────────────────────────────────────────────────────────

describe('Дизайн/интерфейс · хард', () => {
  test('computeMood: 2000 заметок — без NaN в настроении', () => {
    const notes = Array.from({ length: 2000 }, (_, i) => note({
      text: i % 2 ? 'оплатить счёт' : 'просто заметка',
      dueAt: i % 3 ? NOW + i * 1000 : null,
    }));
    const m = computeMood(notes, { now: NOW, branchKey: 'rabota', bias: 0.5 });
    assert.ok(Number.isFinite(m.C_tension));
    assert.ok(Number.isFinite(m.oklch.hue));
    assert.ok(m.oklch.chroma <= 0.1);
  });

  test('computeFeatures: null-записи и пустой текст не роняют фичи', () => {
    const f = computeFeatures([null, note({ text: '' }), note({ text: undefined }), undefined], { now: NOW });
    assert.ok(Number.isFinite(f.f_due) && Number.isFinite(f.f_action) && Number.isFinite(f.f_entropy));
    assert.deepEqual(computeFeatures([], { now: NOW }), { f_due: 0, f_action: 0, f_entropy: 0 });
  });

  test('computeSalience: битые createdAt/dueAt дают конечное число', () => {
    const w1 = computeSalience({ dueDate: NaN, createdAt: 'xxx' }, { now: NOW });
    const w2 = computeSalience({ dueDate: NOW - 1000, createdAt: NOW - DAY_MS }, { now: NOW });
    assert.ok(Number.isFinite(w1), `NaN-салиенс: ${w1}`);
    assert.ok(Number.isFinite(w2) && w2 > 0);
  });

  test('partitionNotes: NaN-вес не теряет заметку (lossless)', () => {
    const notes = Array.from({ length: 10 }, (_, i) => note({ id: 'h' + i }));
    const r = partitionNotes(notes, { S_struct: 0.5, salienceFn: (n, o) => (n.id === 'h3' ? NaN : 0) });
    assert.equal(r.surfaced.length + (r.capsule ? r.capsule.notes.length : 0), notes.length);
    assert.ok(r.capsule && r.capsule.notes.some(n => n.id === 'h3'), 'NaN-заметка должна попасть в капсулу');
  });

  test('partitionNotes: экстремальные theta — всё surfaced / всё hidden', () => {
    const notes = Array.from({ length: 10 }, () => note());
    const allSurf = partitionNotes(notes, { S_struct: 0.5, salienceFn: () => 0.5, thetaSurface: -Infinity });
    assert.equal(allSurf.surfaced.length, 10);
    const allHidden = partitionNotes(notes, { S_struct: 0.5, salienceFn: () => 0.5, thetaSurface: Infinity });
    assert.equal(allHidden.capsule.count, 10);
  });

  test('computeCollapseThreshold: NaN/Infinity/огромные значения', () => {
    assert.equal(computeCollapseThreshold(NaN), 8);
    assert.equal(computeCollapseThreshold(Infinity), 8);   // не-finite → S=0.5 → 8
    assert.equal(computeCollapseThreshold(-Infinity), 8);
    assert.equal(computeCollapseThreshold(1e9), 4);        // finite → S=1 → 4
  });

  test('stableHueShift: 200 веток — детерминизм, границы и разнообразие', () => {
    const vals = [];
    for (let i = 0; i < 200; i++) {
      const k = 'branch' + i;
      const a = stableHueShift(k);
      const b = stableHueShift(k);
      assert.equal(a, b);
      assert.ok(a >= -25 && a <= 25);
      vals.push(a);
    }
    assert.ok(new Set(vals.map(v => v.toFixed(3))).size > 10, 'сдвиги не должны схлопываться в одно значение');
  });

  test('sheets: 3000 заметок — согласованность счётчиков и overflow', () => {
    const notes = [];
    for (let i = 0; i < 3000; i++) {
      const b = i % 4 === 0 ? 'rabota' : i % 4 === 1 ? 'byt' : i % 4 === 2 ? 'ljudi' : null;
      notes.push(note({ branch: b, id: 'm' + i, completedAt: i % 7 === 0 ? NOW : null }));
    }
    const sheets = computeSheets(notes);
    const active = notes.filter(isActiveNote).length;
    const counts = countActiveByBranch(notes);
    const main = sheets[0].count;
    const overflowSum = sheets.slice(1).reduce((s, x) => s + x.count, 0);
    assert.equal(main + overflowSum, active, 'главный + переполнения должны покрывать все активные');
    const overflowSum2 = [...counts.entries()].filter(([k]) => overflowKeys(sheets).includes(k)).reduce((s, [, c]) => s + c, 0);
    assert.equal(overflowSum, overflowSum2);
  });

  test('branchStatuses: неизвестные ветки и границы DAY', () => {
    const notes = [note({ branch: 'byt', createdAt: NOW - 14 * DAY_MS + 1, text: 'z' })];
    const st = branchStatuses(notes, ['byt', 'nope'], NOW);
    assert.equal(st.find(s => s.key === 'byt').sleeping, false, 'чуть менее SLEEPING_BRANCH_DAYS — не спит');
    assert.deepEqual(st.find(s => s.key === 'nope'), { key: 'nope', lastUsedAt: null, sleeping: false });
  });

  test('render-note-row: экранирование XSS-нагрузки', () => {
    const html = renderNoteRow(note({ id: 'x', text: '<img src=x onerror=alert(1)>"&<script>' }), { swipeBg: true });
    assert.ok(!html.includes('<img'));
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('&lt;img'));
  });

  test('sheetBarCountDot: только положительный скрытый счётчик', () => {
    assert.equal(sheetBarCountDot(0), '');
    assert.equal(sheetBarCountDot(NaN), '');
    assert.ok(sheetBarCountDot(3).includes('count-dot'));
    assert.ok(sheetBarCountDot(3).includes('>3<'));
  });

  test('tokenize: пунктуация, регистр и юникод', () => {
    assert.deepEqual(tokenize('Купить, МОЛОКО!'), ['купить', 'молоко']);
    assert.deepEqual(tokenize(''), []);
    assert.deepEqual(tokenize(null), []);
    assert.deepEqual(tokenize('купить🔥молоко'), ['купить', 'молоко']);
  });

  test('hashString: детерминизм и ограничение 32 битами', () => {
    const a = hashString('livenotepad');
    assert.equal(a, hashString('livenotepad'));
    assert.ok(a >= 0 && a <= 0xFFFFFFFF);
  });
});
