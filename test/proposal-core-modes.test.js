// Пакет №1: санитайзер, миграция бандита, причины ML, приоритет и маркеры.
// Режимы: рутина + хард. Соответствие REPORT-0003: M-01…M-07, M-08…M-11, M-13…M-20.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { sanitizeNote, sanitizeNotes, NOTE_TEXT_LIMIT, NOTE_FIELDS } from '../www/js/sanitize.js';
import {
  ALPHA_ARMS, BANDIT_VERSION, BANDIT_BACKUP_KEY, initialBandit, migrateBandit, loadBandit,
} from '../www/js/bandit-policy.js';
import { reasonForBranch } from '../www/js/reason.js';
import {
  IMPORTANCE_LEVELS, priorityScore, comparePriority, urgencyLevel, markerFor,
} from '../www/js/priority.js';

const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);
const BRANCHES = ['rabota', 'ucheba', 'byt', 'ljudi', 'zdorovie'];

describe('Пакет 1 · рутина', () => {
  test('M-01 sanitizeNote: валидная заметка сохраняется как есть', () => {
    const n = sanitizeNote({ id: 'x', text: 'купить молоко', branch: 'byt', createdAt: 1, dueAt: null }, { branchKeys: BRANCHES, now: NOW });
    assert.equal(n.id, 'x');
    assert.equal(n.text, 'купить молоко');
    assert.equal(n.branch, 'byt');
    assert.equal(n.createdAt, 1);
    assert.equal(n.dueAt, null);
    assert.equal(n.completedAt, null);
    assert.equal(n.deletedAt, null);
    assert.equal(n.weight, 0);
    assert.equal(n.pinned, false);
  });

  test('M-02 sanitizeNote: неизвестная ветка → null, текст обрезан, id генерируется', () => {
    const n = sanitizeNote({ text: 'x'.repeat(NOTE_TEXT_LIMIT + 500), branch: 'zzz' }, { branchKeys: BRANCHES, now: NOW });
    assert.equal(n.branch, null);
    assert.equal(n.text.length, NOTE_TEXT_LIMIT);
    assert.ok(n.id.length > 3);
  });

  test('M-03 sanitizeNotes: мусорный вход даёт валидный список', () => {
    const list = sanitizeNotes([null, undefined, 1, 'строка', { text: 5 }], { branchKeys: BRANCHES, now: NOW });
    assert.equal(list.length, 5);
    assert.ok(list.every(n => typeof n.text === 'string' && Number.isFinite(n.createdAt)));
  });

  test('M-04 migrateBandit: v1 → v2 с восстановлением рук', () => {
    const legacy = { version: 1, contexts: { cold: { total: 2, arms: [{ alpha: 0.05, n: 2, mean: 0.5 }] } } };
    const res = migrateBandit(legacy);
    assert.equal(res.migrated, true);
    assert.equal(res.bandit.version, BANDIT_VERSION);
    const arms = res.bandit.contexts.cold.arms;
    assert.equal(arms.length, ALPHA_ARMS.length);
    assert.equal(arms.find(a => a.alpha === 0.05).mean, 0.5);
  });

  test('M-07 loadBandit: битый JSON и пустое хранилище = initialBandit', () => {
    const bad = { getItem: () => '{oops', setItem: () => {} };
    assert.deepEqual(loadBandit(bad), initialBandit());
    assert.deepEqual(loadBandit(null), initialBandit());
  });

  test('M-08 reasonForBranch: сид-биграмма и слово', () => {
    assert.equal(reasonForBranch({ source: 'SEED', confidence: 0.95, matched: 'сдат отчёт' }).text, 'сид: биграмма «сдат отчёт»');
    assert.equal(reasonForBranch({ source: 'SEED', confidence: 1, matched: 'молоко' }).text, 'сид: слово «молоко»');
  });

  test('M-09 reasonForBranch: оверрайд с числом правок', () => {
    assert.equal(reasonForBranch({ source: 'USER_OVERRIDE', confidence: 1 }, { corrections: 2 }).text, 'ты поправил 2 раз');
    assert.equal(reasonForBranch({ source: 'USER_OVERRIDE', confidence: 1 }).text, 'ты сам выбрал ветку');
  });

  test('M-10 reasonForBranch: обученная ветка', () => {
    assert.equal(reasonForBranch({ source: 'LEARNED', confidence: 0.8 }, { learnedNotes: 3 }).text, 'обучено на 3 заметках');
  });

  test('M-11 бейдж низкой уверенности: conf<0.7 → badge, иначе нет', () => {
    assert.equal(reasonForBranch({ source: 'SEED', confidence: 0.65, matched: 'x' }).badge, true);
    assert.equal(reasonForBranch({ source: 'SEED', confidence: 0.85, matched: 'x' }).badge, false);
    assert.equal(reasonForBranch(null).badge, false);
  });

  test('M-13 priorityScore: близкий срок выше далёкого при равной важности', () => {
    const soon = priorityScore({ dueAt: NOW + 2 * 3600000, importance: 1, createdAt: NOW - 3 * 86400000 }, { now: NOW });
    const far = priorityScore({ dueAt: NOW + 5 * 86400000, importance: 1, createdAt: NOW - 3 * 86400000 }, { now: NOW });
    assert.ok(soon > far, `soon=${soon} far=${far}`);
  });

  test('M-16/M-17 markerFor: уровни сегодня…позже и просрочка', () => {
    assert.equal(urgencyLevel(NOW + 3 * 3600000, NOW), 0);
    assert.equal(urgencyLevel(NOW + 3 * 86400000, NOW), 1);
    assert.equal(urgencyLevel(NOW + 20 * 86400000, NOW), 2);
    assert.equal(urgencyLevel(NOW + 40 * 86400000, NOW), 3);
    const overdue = markerFor({ dueAt: NOW - 3600000 }, NOW);
    assert.equal(overdue.overdue, true);
    assert.ok(overdue.cls.includes('overdue'));
    assert.equal(overdue.aria, 'срок: просрочен');
    assert.equal(markerFor({ dueAt: NOW + 3600000 }, NOW).weightPx, 4);
  });

  test('M-15 comparePriority: при полном равенстве порядок не меняется (стабильность)', () => {
    const base = { dueAt: NOW + 3600000, importance: 1, createdAt: NOW - 5000 };
    const a = { ...base, id: 'a' };
    const b = { ...base, id: 'b' };
    assert.equal(comparePriority(a, b, { now: NOW }), 0);
    const ordered = [b, a].sort((x, y) => comparePriority(x, y, { now: NOW }));
    assert.deepEqual(ordered.map(n => n.id), ['b', 'a'], 'равные элементы сохраняют исходный порядок');
  });
});

describe('Сверка с opencode (принято в набор)', () => {
  test('O-02: пустой импорт → пустой список', () => {
    assert.deepEqual(sanitizeNotes([], { branchKeys: BRANCHES }), []);
    assert.deepEqual(sanitizeNotes(null, { branchKeys: BRANCHES }), []);
  });

  test('O-gap: вложенный объект в text не роняет санитайзер', () => {
    const n = sanitizeNote({ text: { deep: { deeper: 1 } }, branch: 'byt' }, { branchKeys: BRANCHES });
    assert.equal(typeof n.text, 'string');
    assert.ok(n.text.length > 0);
  });

  test('O-02 конфликт решён: неизвестные поля отбрасываются (приватность), а не сохраняются', () => {
    const n = sanitizeNote({ text: 'x', privateNote: 'секрет', extra: 1 }, { branchKeys: BRANCHES });
    assert.equal('privateNote' in n, false);
    assert.equal('extra' in n, false);
  });

  test('O-06 gap: conf null/undefined → бейдж скрыт (не число)', () => {
    assert.equal(reasonForBranch({ source: 'SEED', confidence: null, matched: 'x' }).badge, false);
    assert.equal(reasonForBranch({ source: 'SEED', confidence: undefined, matched: 'x' }).badge, false);
    assert.equal(reasonForBranch({ source: 'SEED', confidence: '0.5', matched: 'x' }).badge, true);
  });

  test('O-gap: дедлайн ровно сейчас → уровень 0, стабилен на границе', () => {
    assert.equal(urgencyLevel(NOW, NOW), 0);
    assert.equal(urgencyLevel(NOW + 24 * 3600000, NOW), 0);
    assert.equal(urgencyLevel(NOW + 24 * 3600000 + 1000, NOW), 1);
  });

  test('O-gap: порядок не скачет после мутации одного элемента', () => {
    const a = { id: 'a', dueAt: NOW + 3600000, importance: 1, createdAt: NOW - 1000 };
    const b = { id: 'b', dueAt: NOW + 7200000, importance: 1, createdAt: NOW - 1000 };
    const list = [a, b];
    list.sort((x, y) => comparePriority(x, y, { now: NOW }));
    const before = list.map(n => n.id);
    a.createdAt = NOW - 2000; // мутация
    list.sort((x, y) => comparePriority(x, y, { now: NOW }));
    const after = list.map(n => n.id);
    assert.deepEqual(after, before, 'смена возраста не ломает порядок при равной срочности');
  });

  test('O-gap: 10k заметок — сортировка укладывается в бюджет 2с', () => {
    const notes = Array.from({ length: 10000 }, (_, i) => ({
      id: 'p' + i, dueAt: i % 2 ? NOW + i * 1000 : null, importance: i % 3, createdAt: NOW - i * 1000,
    }));
    const t0 = performance.now();
    notes.sort((x, y) => comparePriority(x, y, { now: NOW }));
    const dt = performance.now() - t0;
    assert.ok(dt < 2000, `сортировка 10k заняла ${dt.toFixed(1)}мс`);
    assert.equal(notes.length, 10000);
  });
});

describe('Найдено суб-агентами · исправлено', () => {
  test('A-05: обрезка 10000 не рвёт суррогатную пару', () => {
    const text = 'a'.repeat(9999) + '😀' + 'b'.repeat(100);
    const n = sanitizeNote({ text }, { branchKeys: BRANCHES });
    assert.ok(n.text.length <= 10000);
    const last = n.text.charCodeAt(n.text.length - 1);
    assert.ok(!(last >= 0xD800 && last <= 0xDBFF), 'последний unit — не одиночный суррогат');
    assert.ok(!n.text.includes('\uFFFD'));
  });

  test('A-07: importance выживает при импорте (иначе уровни важности теряются)', () => {
    const n = sanitizeNote({ text: 'x', importance: 2, weight: 0.5 }, { branchKeys: BRANCHES });
    assert.equal(n.importance, 2);
    assert.ok(NOTE_FIELDS.includes('importance'));
    assert.equal(sanitizeNote({ importance: 99 }, { branchKeys: BRANCHES }).importance, 2);
    assert.equal(sanitizeNote({ importance: -5 }, { branchKeys: BRANCHES }).importance, 0);
  });

  test('A-10: булев/объектный weight не повышает важность', () => {
    assert.equal(sanitizeNote({ weight: true }, { branchKeys: BRANCHES }).weight, 0);
    assert.equal(sanitizeNote({ weight: {} }, { branchKeys: BRANCHES }).weight, 0);
    assert.equal(sanitizeNote({ weight: 0.42 }, { branchKeys: BRANCHES }).weight, 0.42);
  });
});

describe('Пакет 1 · хард', () => {
  test('M-02h sanitizeNote: NaN/Infinity/строки в датах → null, без NaN на выходе', () => {
    const n = sanitizeNote({ id: 5, text: 42, branch: 'rabota', createdAt: NaN, dueAt: Infinity, completedAt: '2026-01-01', deletedAt: -Infinity, weight: 99, createdAt2: 1 }, { branchKeys: BRANCHES });
    assert.equal(n.branch, 'rabota');
    assert.equal(n.text, '42');
    assert.ok(Number.isFinite(n.createdAt));
    assert.equal(n.dueAt, null);
    assert.equal(n.completedAt, null);
    assert.equal(n.deletedAt, null);
    assert.equal(n.weight, 1);
    assert.equal('createdAt2' in n, false);
  });

  test('M-03h round-trip: sanitize(sanitize(x)) идемпотентен', () => {
    const raw = { id: 'r', text: 'ёжик 🦔', branch: 'ljudi', createdAt: NOW, dueAt: NOW + 1000, weight: 0.4 };
    const once = sanitizeNote(raw, { branchKeys: BRANCHES, now: NOW });
    const twice = sanitizeNote(once, { branchKeys: BRANCHES, now: NOW + 9999 });
    assert.deepEqual(twice, once);
  });

  test('M-05 migrateBandit: будущая версия → backup + чистое состояние', () => {
    const future = { version: 999, contexts: { x: { total: 1, arms: [] } } };
    const res = migrateBandit(future);
    assert.deepEqual(res.bandit, initialBandit());
    assert.deepEqual(res.backup, future);
  });

  test('M-06 migrateBandit: двойная миграция идемпотентна', () => {
    const legacy = { version: 1, contexts: { warm: { total: 3, arms: [{ alpha: 0.08, n: 3, mean: -0.2 }] } } };
    const first = migrateBandit(legacy).bandit;
    const second = migrateBandit(first).bandit;
    assert.deepEqual(second, first);
    assert.equal(migrateBandit(first).migrated, false);
  });

  test('M-05b loadBandit: будущая версия сохраняет backup в storage', () => {
    const store = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); } };
    store.data['livenotepad.bandit'] = JSON.stringify({ version: 777, contexts: {} });
    const b = loadBandit(store);
    assert.deepEqual(b, initialBandit());
    assert.ok(store.data[BANDIT_BACKUP_KEY].includes('777'));
  });

  test('M-14 priorityScore: битые входы → конечный score в [0,1]', () => {
    for (const note of [
      { dueAt: NaN, importance: NaN, createdAt: 'x' },
      { dueAt: Infinity, importance: -5, createdAt: Infinity },
      null,
    ]) {
      const s = priorityScore(note, { now: NOW, postponements: NaN, stalledBranch: 'yes' });
      assert.ok(Number.isFinite(s) && s >= 0 && s <= 1, `score=${s}`);
    }
  });

  test('M-20 postpone: 5 и более откладываний режут score (не ниже 0)', () => {
    const base = { dueAt: NOW + 3600000, importance: 2, createdAt: NOW - 5 * 86400000 };
    const s0 = priorityScore(base, { now: NOW, postponements: 0 });
    const s5 = priorityScore(base, { now: NOW, postponements: 5 });
    assert.ok(s5 < s0);
    assert.ok(s5 >= 0);
  });

  test('M-18h markerFor: без срока → уровень 3, жирность 1', () => {
    const m = markerFor({ dueAt: null }, NOW);
    assert.equal(m.level, 3);
    assert.equal(m.weightPx, 1);
    assert.equal(m.aria, 'срок: позже');
  });

  test('M-13h сортировка 300 заметок: детерминированный порядок, без падений', () => {
    const notes = Array.from({ length: 300 }, (_, i) => ({
      id: 'n' + i,
      dueAt: i % 3 === 0 ? NOW + (i % 10) * 3600000 : null,
      importance: i % 3,
      createdAt: NOW - i * 60000,
    }));
    const one = notes.slice().sort((a, b) => comparePriority(a, b, { now: NOW })).map(n => n.id);
    const two = notes.slice().reverse().sort((a, b) => comparePriority(a, b, { now: NOW })).map(n => n.id);
    assert.deepEqual(two, one);
  });
});
