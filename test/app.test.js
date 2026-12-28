import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { computeSheets, countHiddenBySheet, sheetBarCountDot } from '../www/js/sheets.js';
import { displayForm } from '../scripts/version-lib.mjs';

const pkgVersion = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).version;

const appPath = join(process.cwd(), 'www', 'js', 'app.js');
test('main sheet toggles undated notes only, including when there are no branch sheets', async () => {
  const { orderAgendaSheet } = await import('../www/js/app.js');
  const src = readFileSync(appPath, 'utf8');
  const controls = {};
  const document = { getElementById: id => controls[id] ??= {setAttribute(){}} };
  const bar = new Function('document', 'state', 'sheetBarCountDot', 'let lastSheetDots; return ' +
    src.slice(src.indexOf('function renderSheetBar('), src.indexOf('const sheetLimits')))(document, {}, sheetBarCountDot);
  const rows = [{dueAt:10,createdAt:5},{dueAt:20,createdAt:1},{createdAt:2},{createdAt:4}];
  for (const newest of [true,false]) {
    const {notes, canOrder} = orderAgendaSheet(rows, newest);
    assert.deepEqual(notes.map(n => n.createdAt), newest ? [5,1,4,2] : [5,1,2,4]);
    bar([{key:null,count:4}], null, new Map(), canOrder);
    assert.equal(controls.sheetBar.hidden, false);
    assert.equal(controls.sheetOrder.hidden, false);
  }
  bar([{key:null,count:3},{key:'byt'}], null, new Map(), orderAgendaSheet(rows.slice(0,3), false).canOrder);
  assert.equal(controls.sheetOrder.hidden, true);
});
const bs = String.fromCharCode(92);
const lfGuard = "e.key === 'Enter' || e.key === '" + bs + "n') && !e.shiftKey";

test('app.js: module imports without a DOM', async () => {
  const mod = await import(new URL('www/js/app.js', new URL('..', import.meta.url)).href);
  assert.ok(mod, 'app.js module namespace resolves');
  assert.equal(mod.APP_VERSION, displayForm(pkgVersion));
  const src = readFileSync(appPath, 'utf8').replace(/\r/g, '');
  const liveSheetRe = /(?:^|\n)\s*import\s*{([^}]*)}\s*from\s*['"]\.\/live-sheet\.js['"]/;
  const m = src.match(liveSheetRe);
  assert.ok(m, 'app.js has a named import from ./live-sheet.js');
  const names = m[1].split(',').map(n => n.trim().replace(/\s+as\s+\w+$/, '')).filter(Boolean);
  assert.ok(names.includes('filterDeletedToday'), 'filterDeletedToday is imported from ./live-sheet.js');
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

test('app.js replace-all segment: only a verified full manifest reaches plan (RED: write admission)', async () => {
  const appSrc = readFileSync(appPath, 'utf8').replace(/\r/g, '');
  const start = appSrc.indexOf('let importContent, importCounts;');
  assert.ok(start >= 0, 'replace-all validation segment start found');
  const end = appSrc.indexOf('const plan = {', start);
  assert.ok(end >= 0, 'replace-all validation segment end found');
  const body = appSrc.slice(start, end) + '\n  return true;';
  const mod = await import(new URL('www/js/export-format.js', new URL('..', import.meta.url)).href);
  const imp = await import(new URL('www/js/import.js', new URL('..', import.meta.url)).href);
  const buildFull = () => mod.buildExport({ mode: 'full', dbSnapshot: { notes: [] } });
  const run = (data) => {
    const toastCalls = [];
    const fn = new Function('data', 'validateExport', 'validateImport', 'toast', body);
    let admitted = false;
    try { admitted = Boolean(fn(data, mod.validateExport, imp.validateImport, (msg) => toastCalls.push(String(msg)))); } catch (e) { admitted = 'THROW:' + e.message; }
    return { admitted, toastCalls };
  };
  const full = buildFull();
  const cases = [
    { name: 'full valid manifest', input: full, expectAdmitted: true },
    { name: 'schemaVersion 99', input: { ...full, schemaVersion: 99 }, expectAdmitted: false },
    { name: 'formatVersion 99', input: { ...full, formatVersion: 99 }, expectAdmitted: false },
    { name: 'notes-only sections', input: mod.buildExport({ mode: 'notes', dbSnapshot: { notes: [] } }), expectAdmitted: false },
    { name: 'counts.notes 5 mismatch', input: { ...full, counts: { ...full.counts, notes: 5 } }, expectAdmitted: false },
    { name: 'bad checksum', input: { ...full, checksum: 'sha256:bad' }, expectAdmitted: false, expectToast: true },
    { name: 'missing checksum', input: ((m) => { const c = { ...m }; delete c.checksum; return c; })(full), expectAdmitted: false, expectToast: true },
    { name: 'counts missing', input: ((m) => { const c = { ...m }; delete c.counts; return c; })(full), expectAdmitted: false, expectToast: true },
    { name: 'bad checksum in string', input: { ...full, checksum: 'sha256:bad', manifest: { ...full.manifest, checksum: 'sha256:bad' } }, expectAdmitted: false, expectToast: true }
  ];
  const results = cases.map(c => {
    const r = run(c.input);
    return { name: c.name, admitted: r.admitted, toast: r.toastCalls.join(' | ') };
  });
  const positive = results.find(r => r.name === 'full valid manifest');
  assert.equal(positive && positive.admitted, true, 'positive control: full buildExport must reach plan (harness check)');
  const expected = cases.map(c => c.expectAdmitted);
  const actual = results.map(r => r.admitted === true);
  assert.deepEqual(actual, expected, 'replace-all admission results: ' + results.map(r => r.name + '=' + String(r.admitted) + (r.toast ? ' toast:[' + r.toast + ']' : '')).join('; '));
  for (const c of cases) {
    if (c.expectAdmitted) continue;
    const r = results.find(x => x.name === c.name);
    assert.equal(r.admitted, false, r.name + ' must be refused');
    assert.ok(r.toast, r.name + ' must show toast');
  }
});

test('app.js render agenda segment: rankAgenda order preserves original objects (RED: cross-branch agenda)', async () => {
  const appSrc = readFileSync(appPath, 'utf8').replace(/\r/g, '');
  const start = appSrc.indexOf('const agenda = rankAgenda(');
  assert.ok(start >= 0, 'agenda segment start found');
  const end = appSrc.indexOf('closed.sort(', start);
  assert.ok(end >= 0, 'agenda segment end found');
  const body = appSrc.slice(start, end) + '\n  return open;';
  const mod = await import(new URL('www/js/agenda-order.js', new URL('..', import.meta.url)).href);
  const run = (open, now) => {
    const fn = new Function('open', 'now', 'rankAgenda', body);
    return fn(open, now, mod.rankAgenda);
  };
  const normal = { id: 'n1', text: 'normal', completedAt: null, deletedAt: null, dueAt: null, sheetId: null, branch: null };
  const due = { id: 'n2', text: 'due', completedAt: null, deletedAt: null, dueAt: 1, sheetId: null, branch: null };
  const out = run([normal, due], Date.now());
  assert.equal(out.length, 2, 'agenda keeps both');
  assert.equal(out[0], due, 'due first, same reference');
  assert.equal(out[1], normal, 'normal second, same reference');
  assert.ok(out.every(n => n !== undefined), 'no undefined entries');
  const empty = run([], Date.now());
  assert.deepEqual(empty, [], 'empty stays empty');
});

test('draft input persists before leaving and protects the next line across queued saves', async () => {
  const store = await import('../www/js/draft-store.js');
  const src = readFileSync(appPath, 'utf8');
  const events = {}, queue = [], timers = new Map(), data = new Map();
  const localStorage = {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const addEventListener = (name,fn)=>{events[name]=fn};
  const draft = {value:'',style:{},scrollHeight:73,addEventListener};
  const document = {hidden:true,addEventListener};
  let reject = false;
  const scope = {
    ...store, draft, document, window:{localStorage,addEventListener},
    inputDebounce:null, accepted:null, hint:{}, resetCheck(){},
    addQueue:{enqueue:fn=>queue.push(fn)}, async addNote(){ if (reject) throw Error('write') },
    Audit:{error(){}}, console:{error(){}}, toast(){},
    setTimeout(fn,ms){timers.set(ms,fn);return ms}, clearTimeout(ms){timers.delete(ms)}
  };
  store.saveDraft(localStorage,'раз\nдва');
  new Function(...Object.keys(scope),src.slice(src.indexOf('let draftStorage'),src.indexOf('function renderFooter(')))(...Object.values(scope));
  const type = value=>{draft.value=value;events.input()};
  const submit = ()=>events.keydown({key:'Enter',preventDefault(){}});
  const saved = ()=>store.loadDraft(localStorage);
  assert.equal(draft.value,'раз\nдва');
  assert.equal(draft.style.height,'73px');
  type('1');
  assert.equal(saved(),'раз\nдва');
  timers.get(300)();
  assert.equal(saved(),'1');
  type('2');
  events.visibilitychange();
  assert.equal(saved(),'2');
  type('3');
  events.pagehide();
  assert.equal(saved(),'3');
  submit();
  events.pagehide();
  assert.equal(saved(),'3');
  type('4');
  await queue.shift()();
  assert.equal(saved(),'4');
  submit();
  await queue.shift()();
  assert.equal(data.size,0);
  reject = true;
  type('5');
  submit();
  type('6');
  await queue.shift()();
  assert.equal(draft.value,'5\n6');
  assert.equal(saved(),draft.value);
  type('  ');
  assert.equal(data.size,0);
});

test('startup does not focus a restored draft', () => {
  const src = readFileSync(appPath,'utf8');
  const startup = src.slice(src.indexOf('[INIT] Render complete'));
  assert.doesNotMatch(startup,/setTimeout\(\(\) => draft\.focus\(\), 100\)/);
});
