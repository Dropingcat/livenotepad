import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sheetPage, computeSheet, orderSheet, pickContinuation, applyDayRollover, computeSheetDigest } from '../www/js/sheet-view.js';
import { filterLiveSheet } from '../www/js/live-sheet.js';

it('agenda keeps ranked deadlines and importance groups when creation order changes', () => {
  const rows = Object.freeze([
    { id:'due', dueAt:100, createdAt:9 }, { id:'next', dueAt:200, createdAt:3 },
    { id:'condition', dueDate:'2026-12-23', dueSource:'CONDITION', createdAt:1 },
    { id:'star', importance:1, createdAt:6 }, { id:'new', createdAt:8 }, { id:'old', createdAt:4 }
  ]);
  const ids = newest => orderSheet(rows, {sort:'agenda', filter:'all', newest}).map(n => n.id);
  assert.deepEqual(ids(false), ['due','next','condition','star','old','new']);
  assert.deepEqual(ids(true), ['due','next','condition','star','new','old']);
});

const FIXTURES = {
  shared: { id: 'shared', text: 'Заказ со склада', completedAt: null, deletedAt: null, createdAt: 1000, branch: 'byt' },
  'no-date': { id: 'no-date', text: 'Идея для сада', completedAt: null, deletedAt: null, createdAt: 2000, branch: 'rabota' },
  done: { id: 'done', text: 'Купить воду', completedAt: 3000, deletedAt: null, createdAt: 3000, branch: 'byt' },
  deleted: { id: 'deleted', text: 'Старый список', completedAt: null, deletedAt: 4000, createdAt: 4000, branch: 'rabota' },
};

describe('sheet-view contract (RED before extraction)', () => {
  it('computeSheet matches filterLiveSheet at fixed now (same ids and references)', () => {
    const now = new Date(2026, 11, 19, 12, 0, 0).getTime();
    const input = [FIXTURES.shared, FIXTURES['no-date'], FIXTURES.done, FIXTURES.deleted];
    const rows = computeSheet(input, { now });
    const expected = filterLiveSheet(input, now);
    assert.deepEqual(rows.map(r => r.id), expected.map(r => r.id));
    assert.ok(rows.every(r => r === expected.find(e => e.id === r.id)), 'computeSheet returns the same note references as filterLiveSheet');
  });
  it('orderSheet sorts deliberately unsorted input by createdAt and does not mutate caller array', () => {
    const input = [{ id: 'c', createdAt: 3000, completedAt: null, deletedAt: null }, { id: 'a', createdAt: 1000, completedAt: null, deletedAt: null }, { id: 'b', createdAt: 2000, completedAt: null, deletedAt: null }];
    const snapshot = input.map(r => r.id);
    const ordered = orderSheet(input, { sort: 'createdAt', filter: 'live', rollover: false });
    assert.deepEqual(ordered.map(r => r.id), ['a', 'b', 'c']);
    assert.deepEqual(input.map(r => r.id), snapshot, 'orderSheet does not mutate the caller array');
    const d0 = { id: 'd0', text: 'deletedAt zero', completedAt: null, deletedAt: 0, createdAt: 500, branch: 'byt' };
    const liveIds = computeSheet([d0], { now: Date.now() }).map(r => r.id);
    const orderedIds = orderSheet([d0], { sort: 'createdAt', filter: 'live', rollover: false }).map(r => r.id);
    assert.deepEqual(orderedIds, liveIds, 'orderSheet live filter must match computeSheet for deletedAt=0');
    assert.deepEqual(orderedIds, ['d0'], 'orderSheet keeps deletedAt=0 rows like the live filter does');
  });
  it('computeSheet/orderSheet/pickContinuation/applyDayRollover/computeSheetDigest на фикстурах матрицы', () => {
    const rows = computeSheet([FIXTURES.shared, FIXTURES['no-date'], FIXTURES.done, FIXTURES.deleted]);
    assert.deepEqual(rows.map(r => r.id), ['shared', 'no-date']);
    assert.ok(!rows.some(r => r.id === 'done' || r.id === 'deleted'));

    const ordered = orderSheet([FIXTURES.shared, FIXTURES['no-date']], { sort: 'createdAt', filter: 'live', rollover: false });
    assert.deepEqual(ordered.map(r => r.id), ['shared', 'no-date']);

    const cont = pickContinuation([FIXTURES.shared, FIXTURES['no-date']], { maxRows: 1 });
    assert.deepEqual(cont.map(r => r.id), ['no-date']);

    const yesterday = Date.now() - 86400000;
    const res = applyDayRollover([
      { ...FIXTURES.done, completedAt: yesterday },
      { ...FIXTURES.shared, completedAt: null },
      { ...FIXTURES['no-date'], completedAt: null, draft: true },
    ], { now: Date.now() });
    assert.ok(!res.some(n => n.id === 'done'));
    assert.ok(res.some(n => n.id === 'shared'));
    assert.ok(res.some(n => n.id === 'no-date'));

    const d = computeSheetDigest([FIXTURES.shared, FIXTURES['no-date']]);
    assert.deepEqual(d.fragments, [FIXTURES.shared.text, FIXTURES['no-date'].text]);
    assert.ok(Array.isArray(d.fragments));
    assert.ok(d.fragments.every(f => typeof f === 'string' && f.length > 0));

    const appSrc = readFileSync(new URL('../www/js/app.js', import.meta.url), 'utf8').replace(/\r/g, '');
    const segStart = appSrc.indexOf('const allUrgent = overdue.concat(');
    const segEnd = appSrc.indexOf('} catch (e) {', segStart);
    const digestSegment = appSrc.slice(segStart, segEnd);
    assert.ok(digestSegment.includes('computeSheetDigest'), 'app.js digest rendering segment calls computeSheetDigest');
    assert.ok(digestSegment.includes('?? n.text') || digestSegment.includes('n.text ??'), 'app.js digest rendering fallback retains n.text before escapeHtml for non-string values');

    const nonStringNote = { ...FIXTURES.shared, text: 42 };
    const fallbackFragments = computeSheetDigest([nonStringNote]).fragments;
    assert.deepEqual(fallbackFragments, ['42'], 'computeSheetDigest stringifies non-string text like pre-extraction escapeHtml(String(42))');
    assert.strictEqual(String(nonStringNote.text), '42', 'old escapeHtml path rendered 42 as "42"; new path must preserve it via fallback');

    const now = new Date(2026, 11, 19, 12, 0, 0).getTime();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();
    const yesterdayMs = todayMs - 86400000;
    const active = { id: 'active', text: 'a', completedAt: null, deletedAt: null, createdAt: 1000 };
    const r1Rows = computeSheet([
      active,
      { id: 'done-today', text: 'b', completedAt: todayMs + 3600000, deletedAt: null, createdAt: 2000 },
      { id: 'done-yesterday', text: 'c', completedAt: yesterdayMs + 3600000, deletedAt: null, createdAt: 3000 },
      { id: 'deleted', text: 'd', completedAt: null, deletedAt: todayMs + 7200000, createdAt: 4000 },
    ], { now });
    assert.ok(r1Rows.some(r => r.id === 'active'));
    assert.ok(r1Rows.some(r => r.id === 'done-today'));
    assert.ok(!r1Rows.some(r => r.id === 'done-yesterday'));
    assert.ok(!r1Rows.some(r => r.id === 'deleted'));
    const activeRow = r1Rows.find(r => r.id === 'active');
    assert.strictEqual(activeRow, active, 'computeSheet preserves original object identity for active notes');
  });
});

it('branch continuation preserves ordered IDs and reveals a targeted row', () => {
  const rows = Object.freeze(Array.from({length:12}, (_,id) => ({id:String(id)})));
  const first = sheetPage(rows);
  assert.deepEqual(first.rows, rows.slice(0,5));
  assert.equal(first.remaining,7);
  assert.equal(sheetPage(rows,10).remaining,2);
  assert.deepEqual(sheetPage(rows,5,'11').rows,rows);
  assert.equal(sheetPage(rows,5,'7').rows.length,10);
  assert.deepEqual(sheetPage(rows,Infinity).rows,rows);
});
