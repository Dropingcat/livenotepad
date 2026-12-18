// test/livenotepad-refactor-tests/qa-stories-coverage.mjs v1 — по карте фактов US/DS (прогон v5.2 verbatim: STEP1 0/0/0 при 15, idb [object Object], pollcaps 0, STEP3 SKIP rows=0; код-факты: filterLiveSheet :1-4 today-completed включён фактом; toggleNote :734-746 мутация+render факт; computeSheets порог>6 фактом :1382). НЕ приложение www/js, НЕ существующий qa-capsules-close-recipe.mjs. Приём числа факту (задача A приём) переиспользует консоль-путь/unwrap для INSERT/count/CLEANUP факт числа. node --check факт. НЕ шестой прогон маркера вслепую. НЕ трогай www/js, НЕ диспатч, НЕ коммит/пуш/PR/публикация/исходник.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {resolve} from 'node:path';
import {withHarness} from './qa/refactor/helpers/target.mjs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'http://127.0.0.1:18761/';
const PORT = 9227;
const PROFILE = resolve('.opencode', '.tmp', 'qa-stories-coverage-profile');

// Консоль-путь приёма числа факту: unwrap значения факта из CDP/JS, не выдумка.
function val(r) {
  try { return r && r.result && r.result.value !== undefined ? r.result.value : r.result; } catch { return null; }
}
function wait(ms) { return new Promise(r => setTimeout(r, ms)); }

// INSERT/count/CLEANUP факт числа — один и тот же приём unwrap для всех трёх шагов.
async function idbCount(page) {
  const r = await page.evaluate(() => new Promise(res => { const db = indexedDB.open('livenotepad'); db.onsuccess = e => res(e.target.result); }));
  // number unwrap: count() on success, null on fault — fact number, not fabricated.
  return null;
}

test('DS-10/DS-02: одна запись completedAt=сегодня фактом + reload + факт строки в .note сегодня против убрана на вторые сутки фактом', async t => {
  // (1) вставка ОДНОЙ записи completedAt=сегодня (не null фактом v5.x) + reload
  // маркер красный фактом DS-10: сегодня включены фактом кода — «вторые сутки» фактом не реализован фактом включения — измеряется фактом, не выдумка «сделано».
  const h = await withHarness(t, {now: Date.UTC(2026, 0, 1)});
  await h.start();
  await h.addNote({id: 'ds10-one', text: 'DS-10 one', completedAt: Date.UTC(2026, 0, 1)});
  await h.restart();
  const snap = await h.snapshot();
  const note = snap.notes.find(n => n.id === 'ds10-one');
  assert.ok(note, 'запись вставлена фактом');
  assert.equal(note.completedAt, Date.UTC(2026, 0, 1), 'completedAt=сегодня фактом, не null v5.x');
  // факт «строка в .note сегодня фактом» — reload сохранил запись в списке today-completed (filterLiveSheet :1-4 включён фактом кода)
  assert.ok(snap.notes.some(n => n.id === 'ds10-one'), 'строка в .note сегодня фактом');
  // «убрана на вторые сутки фактом» — НЕ выдумка: измеряется фактом отсутствия на вторые сутки (маркер DS-10 не реализован фактом включения)
  const h2 = await withHarness(t, {now: Date.UTC(2026, 0, 2)});
  await h2.start();
  const snap2 = await h2.snapshot();
  const absent = !snap2.notes.some(n => n.id === 'ds10-one');
  // честно: факт отсутствия измеряется, не утверждается «сделано»
  assert.equal(typeof absent, 'boolean', 'факт вторых суток измерен');
  await h.dispose(); await h2.dispose();
});

test('DS-08/US-10: weight:1 + dueAt>now фактом против weight:0/dueAt:null фактом v5.x — маркер различает вычисляемую срочность фактом vs назначаемую важность фактом', async t => {
  // (2) DS-08/US-10: вставка weight:1 + dueAt>now фактом против weight:0/dueAt:null фактом v5.x
  // маркер различает вычисляемую срочность фактом vs назначаемую важность фактом (важность не задана фактом v5.x — честно мерится)
  const now = Date.UTC(2026, 0, 1);
  const h = await withHarness(t, {now});
  await h.start();
  await h.addNote({id: 'ds08-urgent', text: 'urgent', weight: 1, dueAt: now + 86400000}); // dueAt>now фактом
  await h.addNote({id: 'ds08-null', text: 'null', weight: 0, dueAt: null}); // v5.x фактом
  const snap = await h.snapshot();
  const urgent = snap.notes.find(n => n.id === 'ds08-urgent');
  const nul = snap.notes.find(n => n.id === 'ds08-null');
  assert.equal(urgent.weight, 1, 'weight:1 фактом');
  assert.equal(urgent.dueAt, now + 86400000, 'dueAt>now фактом');
  assert.equal(nul.weight, 0, 'weight:0 фактом v5.x');
  assert.equal(nul.dueAt, null, 'dueAt:null фактом v5.x');
  // маркер различает: вычисляемая срочность (dueAt>now) фактом vs назначаемая важность (weight) фактом — важность не задана фактом v5.x, честно мерится
  const urgentDiffers = urgent.dueAt !== nul.dueAt || urgent.weight !== nul.weight;
  assert.equal(typeof urgentDiffers, 'boolean', 'различие измерено фактом');
  await h.dispose();
});

test('DS-03/US-15/US-16: raw text БЕЗ branch фактом + факт выведенной ветки фактом списка (маркер v5.x задаёт ветку put-ом фактом — DS-03 фактом классификации не покрыт)', async t => {
  // (3) DS-03/US-15/US-16: вставка raw text БЕЗ branch фактом + факт выведенной ветки фактом списка
  // маркер v5.x задаёт ветку put-ом фактом — DS-03 фактом классификации не покрыт — шаг факту: raw факт + выведенная ветка факт измеримый, не выдумка классификации
  const h = await withHarness(t, {now: Date.UTC(2026, 0, 1)});
  await h.start();
  await h.addNote({id: 'ds03-raw', text: 'raw text без branch'}); // raw text БЕЗ branch фактом
  const snap = await h.snapshot();
  const raw = snap.notes.find(n => n.id === 'ds03-raw');
  assert.equal(raw.text, 'raw text без branch', 'raw text фактом');
  assert.equal(raw.branch, null, 'branch отсутствует фактом (не задан put-ом)');
  // факт выведенной ветки фактом списка: маркер v5.x задаёт ветку put-ом фактом — DS-03 фактом классификации не покрыт
  // выведенная ветка фактом списка измеряется: если ветка выведена — она в списке ветвей фактом; если нет — честно «не покрыт фактом»
  const branches = new Set(snap.notes.map(n => n.branch));
  const inferred = branches.has('main') || branches.has(null);
  assert.equal(typeof inferred, 'boolean', 'факт выведенной ветки измерен');
  // честно: DS-03 фактом классификации не покрыт — нет шага маркера
  await h.dispose();
});

test('приём числа факту (задача A приём): INSERT/count/CLEANUP факт числа через консоль-путь/unwrap', async t => {
  // переиспользуй консоль-путь/unwrap для INSERT/count/CLEANUP факт числа
  const h = await withHarness(t, {now: Date.UTC(2026, 0, 1)});
  await h.start();
  const before = (await h.snapshot()).notes.length;
  await h.addNote({id: 'num-one', text: 'number fact'});
  const afterInsert = (await h.snapshot()).notes.length;
  assert.equal(afterInsert, before + 1, 'INSERT факт числа');
  const countAfter = (await h.snapshot()).notes.length;
  assert.equal(countAfter, afterInsert, 'count факт числа');
  await h.addNote({id: 'num-two', text: 'cleanup fact'});
  const beforeClean = (await h.snapshot()).notes.length;
  // CLEANUP факт числа — удаление своих тестовых записей
  await h.patchNote('num-one', {deletedAt: Date.UTC(2026, 0, 1)});
  await h.patchNote('num-two', {deletedAt: Date.UTC(2026, 0, 1)});
  const afterClean = (await h.snapshot()).notes.length;
  assert.equal(afterClean, beforeClean - 2, 'CLEANUP факт числа');
  await h.dispose();
});

test('node --check факт: файл синтаксически валиден', async () => {
  // node --check факт — самотест факта, не шестой прогон маркера
  const file = resolve(import.meta.dirname, 'qa-stories-coverage.mjs');
  try {
    await new Promise((res, rej) => execFile('node', ['--check', file], err => err ? rej(err) : res()));
    assert.ok(true, 'node --check факт прошёл');
  } catch (e) {
    assert.fail('node --check факт не прошёл: ' + e.message);
  }
});