import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { computeSheets, countHiddenBySheet, sheetBarCountDot } from '../www/js/sheets.js';
import { displayForm } from '../scripts/sync-version.mjs';

const pkgVersion = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).version;

const appPath = join(process.cwd(), 'www', 'js', 'app.js');
const bs = String.fromCharCode(92);
const lfGuard = "e.key === 'Enter' || e.key === '" + bs + "n') && !e.shiftKey";

test('app.js: module imports without a DOM', async () => {
  const mod = await import(new URL('www/js/app.js', new URL('..', import.meta.url)).href);
  assert.ok(mod, 'app.js module namespace resolves');
  assert.equal(mod.APP_VERSION, displayForm(pkgVersion));
});

test('app.js: both keydown guards accept LF as Enter (single spot, no isPlatform)', () => {
  const src = readFileSync(appPath, 'utf8').replace(/\r/g, '');
  const lines = src.split('\n');
  const enterLines = lines.filter(l => l.includes("e.key === 'Enter'"));
  assert.equal(enterLines.length, 2, 'two keydown guards carry the Enter check (#draft + note-edit #ta)');
  assert.ok(enterLines.every(l => l.includes(lfGuard)), 'both guards normalize LF in the same condition');
  assert.ok(!src.includes('isPlatform'), 'core stays platform-branch-free (guardrail)');
});

const capsuleSelector = '.note:not(.deleted), .capsule-note:not(.deleted)';
const focusSelector = '.note[data-id], .capsule-note[data-id]';

test('app.js: attachNoteHandlers matches capsule rows (capsule-note base class, not .note)', () => {
  const src = readFileSync(appPath, 'utf8').replace(/\r/g, '');
  assert.ok(src.includes("function attachNoteHandlers()"), 'attachNoteHandlers exists');
  const body = src.slice(src.indexOf("function attachNoteHandlers()"));
  assert.ok(body.includes(capsuleSelector), 'attachNoteHandlers selector now matches .capsule-note rows');
  assert.ok(!body.slice(0, body.indexOf('const id = el.dataset.id;')).includes("addEventListener('click'"), 'attachNoteHandlers binds no per-element click (mouseup/touchend toggle stays single-path)');
});

test('app.js: capsule-move binding exists once and calls openBranchMenu', () => {
  const src = readFileSync(appPath, 'utf8').replace(/\r/g, '');
  const i = src.indexOf("list.querySelectorAll('.capsule-toggle')");
  assert.ok(i >= 0, 'capsule-toggle loop found');
  const block = src.slice(i, src.indexOf("list.querySelectorAll('[data-restore]')", i));
  const moveCount = block.split('[data-action="capsule-move"]').length - 1;
  assert.ok(moveCount === 1, 'capsule-move binding appears once next to the toggle loop');
  assert.ok(block.includes('openBranchMenu'), 'capsule-move handler calls openBranchMenu');
});

test('app.js: focusNoteByDelta reaches capsule rows', () => {
  const src = readFileSync(appPath, 'utf8').replace(/\r/g, '');
  const i = src.indexOf('function focusNoteByDelta');
  assert.ok(i >= 0, 'focusNoteByDelta exists');
  const body = src.slice(i, src.indexOf('}', src.indexOf('scrollIntoView', i)));
  assert.ok(body.includes(focusSelector), 'keyboard nav selector includes .capsule-note[data-id]');
});

test('app.js: classify is exported and resolves without ReferenceError', async () => {
  const mod = await import(new URL('www/js/app.js', new URL('..', import.meta.url)).href);
  assert.equal(typeof mod.classify, 'function', 'classify is exported from app.js');
  let caught = null;
  let result = null;
  try {
    result = await mod.classify('настроить в приложении кодировку', { bootMs: 0, wordCount: 4, hour: 12, isWeekend: false });
  } catch (e) {
    caught = e;
  }
  assert.ok(!caught, 'classify must not throw (effectiveBranch ReferenceError regression)');
  assert.ok(result && typeof result === 'object', 'classify returns an object');
});

test('app.js: classify SEED path survives the effectiveBranch fix', async () => {
  const mod = await import(new URL('www/js/app.js', new URL('..', import.meta.url)).href);
  let caught = null;
  let result = null;
  try {
    result = await mod.classify('купить молоко', { bootMs: 0, wordCount: 2, hour: 12, isWeekend: false });
  } catch (e) {
    caught = e;
  }
  assert.ok(!caught, 'SEED-path classify must not throw');
  assert.ok(result && typeof result === 'object', 'SEED-path classify returns an object');
  assert.ok(result.branch !== '' || ['SEED', 'NONE', 'LEARNED_CONFIRMED', 'LEARNED_PROVISIONAL', 'TIME_FALLBACK'].includes(result.source), 'branch non-empty or source in known set');
});

test('sheets: countHiddenBySheet derives per-sheet hidden from partitionNotes', () => {
  const notes = [];
  for (let i = 0; i < 8; i++) notes.push({ id: 'b' + i, branch: 'byt', completedAt: null, deletedAt: null });
  for (let i = 0; i < 3; i++) notes.push({ id: 'm' + i, branch: null, completedAt: null, deletedAt: null });
  const sheets = computeSheets(notes);
  const counts = countHiddenBySheet(notes, sheets, { S_struct: 0.5, salienceFn: () => 0 });
  assert.equal(counts.get('byt'), 8);
  assert.equal(counts.get(null), 0);
});

test('sheets: sheetBarCountDot renders only when hidden > 0', () => {
  assert.equal(sheetBarCountDot(0), '');
  assert.equal(sheetBarCountDot(null), '');
  assert.match(sheetBarCountDot(4), /class="count-dot"[^>]*>4</);
});

import { partitionNotes } from '../www/js/sheet-policy.js';
import { initialCapsuleState, toggleCapsule, closeCapsuleOnSheetChange } from '../www/js/capsule-ui.js';

test('sheet-policy: partitionNotes 7 -> surf7 hidden0 capsule null; 8 salience0 -> capsule.count8 surf0 hidden8; 8 -> 6 -> capsule null surf6 hidden0', () => {
  const mk = n => Array.from({ length: n }, (_, i) => ({ id: 's' + i, branch: 'byt', completedAt: null, deletedAt: null }));
  const r7 = partitionNotes(mk(7), { S_struct: 0.5, salienceFn: () => 0 });
  assert.equal(r7.threshold, 8); assert.equal(r7.surfaced.length, 7); assert.equal(r7.hidden.length, 0); assert.equal(r7.capsule, null);
  const r8 = partitionNotes(mk(8), { S_struct: 0.5, salienceFn: () => 0 });
  assert.equal(r8.capsule && r8.capsule.count, 8); assert.equal(r8.surfaced.length, 0); assert.equal(r8.hidden.length, 8);
  const r6 = partitionNotes(mk(6), { S_struct: 0.5, salienceFn: () => 0 });
  assert.equal(r6.capsule, null); assert.equal(r6.surfaced.length, 6); assert.equal(r6.hidden.length, 0);
});

test('capsule-ui single source + app.js capsule render path + sheets count-dot hidden>0 only', () => {
  const appSrc = readFileSync(appPath, 'utf8').replace(/\r/g, '');
  const capsuleUiSrc = readFileSync(appPath.replace('app.js', 'capsule-ui.js'), 'utf8');
  const s0 = initialCapsuleState();
  const opened = toggleCapsule(s0, 'byt', 1000);
  assert.equal(opened.open, true); assert.equal(opened.branchKey, 'byt');
  const closed = toggleCapsule(opened, 'byt', 2000);
  assert.equal(closed.open, false); assert.equal(closed.branchKey, null); assert.deepEqual(closed, s0);
  const via = closeCapsuleOnSheetChange(closed, 'other');
  assert.equal(via.open, false); assert.deepEqual(closeCapsuleOnSheetChange(via, 'other'), via);
  assert.equal(capsuleUiSrc.includes('capsuleUi'), false);
  const assigns = appSrc.split('\n').filter(l => l.includes('state.capsuleUi ='));
  assert.ok(assigns.length > 0);
  assert.ok(assigns.every(l => l.includes('toggleCapsule') || l.includes('closeCapsuleOnSheetChange') || l.includes('trackCapsuleAppearance') || l.includes('markIgnoreEmitted')));
  assert.ok(!appSrc.includes('state.capsuleUi = {'));
  const lines = appSrc.split('\n');
  const toggleLine = lines.find(l => l.includes('data-action="toggle-capsule"'));
  assert.ok(toggleLine && toggleLine.includes('aria-expanded'));
  const labelLine = lines.find(l => l.includes('свёрнутых'));
  assert.ok(labelLine && labelLine.includes('показать') && labelLine.includes('capsule.count'));
  assert.ok(appSrc.lastIndexOf('if (capsule) {') < appSrc.indexOf('data-action="toggle-capsule"'));
  const notes = [];
  for (let i = 0; i < 8; i++) notes.push({ id: 'b' + i, branch: 'byt', completedAt: null, deletedAt: null });
  for (let i = 0; i < 3; i++) notes.push({ id: 'm' + i, branch: null, completedAt: null, deletedAt: null });
  const counts = countHiddenBySheet(notes, computeSheets(notes), { S_struct: 0.5, salienceFn: () => 0 });
  assert.equal(sheetBarCountDot(counts.get(null)), '');
  assert.match(sheetBarCountDot(counts.get('byt')), /class="count-dot"[^>]*>8</);
});