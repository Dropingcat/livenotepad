// Пакет №4: ум хранителя (шаблоны/память/сводка) + LLM-клиент (fallback, ключ-файл, PII, кэш).
// Пишутся красными (TDD) до реализации модулей.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

// ── ожидаемые модули (сейчас отсутствуют — тесты красные) ───────────────────
import {
  ROLE_STYLES, TEMPLATES, pluralRu, renderTemplate, timeOfDay, pickPhrase, truncateNote,
} from '../www/js/guardian-templates.js';
import { emptyMemory, recordReaction, addFavorite, loadMemory, saveMemory } from '../www/js/guardian-memory.js';
import { computeDailyDigest, computeGuardianContext } from '../www/js/guardian-digest.js';
import {
  REPLY_LIMIT, TIMEOUT_MS, decodeKey, resolveKey, buildPayload, scrubPII, trimReply, cacheKeyFor,
  fetchGuardianReply, clearCache, systemPromptFor, pickRegister,
} from '../www/js/guardian-llm.js';

const HOUR = 3600000, DAY = 24 * HOUR;
const NOW = new Date(2026, 0, 15, 12, 0, 0).getTime();

function fakeStorage() {
  return { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } };
}
function seededRng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

describe('Хранитель · шаблоны и вариативность', () => {
  test('роли: у каждой 8–12 фраз и свой стиль', () => {
    for (const role of ['listik', 'cat', 'crow', 'dog']) {
      assert.ok(Array.isArray(TEMPLATES[role]), role);
      assert.ok(TEMPLATES[role].length >= 8 && TEMPLATES[role].length <= 12, `${role}: ${TEMPLATES[role].length}`);
      assert.ok(ROLE_STYLES[role] && ROLE_STYLES[role].name);
    }
    const all = new Set(Object.values(TEMPLATES).flat());
    assert.ok(all.size >= 32, 'фразы не дублируются между ролями');
  });

  test('слоты {branch}{count}{time}{note} подставляются, чужих скобок нет', () => {
    const out = renderTemplate('{branch}: {count} {plural}, ближайшая — {note}. {time}', { branch: 'работа', count: 3, plural: 'заметки', time: 'вечер', note: 'сдать отчёт' });
    assert.equal(out, 'работа: 3 заметки, ближайшая — сдать отчёт. вечер');
    assert.ok(!/[{}]/.test(out));
    assert.ok(!/undefined|NaN/.test(out));
  });

  test('неизвестный слот удаляется, пустые данные не дают «undefined»', () => {
    const out = renderTemplate('А {foo} {branch} {count}', { branch: '', count: null });
    assert.ok(!/[{}]/.test(out) && !/undefined|NaN/.test(out));
  });

  test('плюрализация RU: 1/2/4/5/11/21/22/25/0', () => {
    const f = (n) => pluralRu(n);
    assert.equal(f(1), 'заметка');
    assert.equal(f(2), 'заметки');
    assert.equal(f(4), 'заметки');
    assert.equal(f(5), 'заметок');
    assert.equal(f(11), 'заметок');
    assert.equal(f(21), 'заметка');
    assert.equal(f(22), 'заметки');
    assert.equal(f(25), 'заметок');
    assert.equal(f(0), 'заметок');
  });

  test('время суток: границы 5/12/18/23', () => {
    const at = (h, m = 0) => new Date(2026, 0, 15, h, m).getTime();
    assert.equal(timeOfDay(at(5)), 'утро');
    assert.equal(timeOfDay(at(11, 59)), 'утро');
    assert.equal(timeOfDay(at(12)), 'день');
    assert.equal(timeOfDay(at(17, 59)), 'день');
    assert.equal(timeOfDay(at(18)), 'вечер');
    assert.equal(timeOfDay(at(22, 59)), 'вечер');
    assert.equal(timeOfDay(at(23)), 'ночь');
    assert.equal(timeOfDay(at(0)), 'ночь');
    assert.equal(timeOfDay(at(4, 59)), 'ночь');
  });

  test('антиповтор: третья фраза не равна двум предыдущим (seeded RNG)', () => {
    const rng = seededRng(7);
    const pool = TEMPLATES.cat;
    let history = [pool[0], pool[0]];
    for (let i = 0; i < 50; i++) {
      const p = pickPhrase({ role: 'cat', rng, history });
      assert.ok(!(history.length >= 2 && history[history.length - 1] === p && history[history.length - 2] === p), 'три подряд');
      history = [...history, p].slice(-2);
    }
  });

  test('антиповтор: при пуле из 2 фраз и 1 фразы — без падений и undefined', () => {
    const rng = seededRng(1);
    const p2 = pickPhrase({ role: 'cat', rng, history: ['a', 'a'], pool: ['a', 'b'] });
    assert.equal(p2, 'b');
    const p1 = pickPhrase({ role: 'cat', rng, history: ['a', 'a'], pool: ['a'] });
    assert.equal(p1, 'a');
    const p0 = pickPhrase({ role: 'cat', rng, history: [], pool: [] });
    assert.equal(typeof p0, 'string');
    assert.ok(p0.length > 0);
  });

  test('избранное уступает антиповтору', () => {
    const rng = seededRng(3);
    const p = pickPhrase({ role: 'cat', rng, history: ['любимая', 'любимая'], pool: ['любимая', 'другая'], favorites: ['любимая'] });
    assert.equal(p, 'другая');
  });

  test('обрезка заметки в слоте: ≤40, по слову, без разрыва эмодзи', () => {
    const long = 'очень длинная заметка ' + 'слово '.repeat(20);
    const t = truncateNote(long);
    assert.ok(t.length <= 41, `len=${t.length}`);
    assert.ok(!/\s$/.test(t), 'хвостовой пробел');
    const em = truncateNote('а'.repeat(39) + '😀' + 'хвост');
    const last = em.charCodeAt(em.length - 1);
    assert.ok(!(last >= 0xD800 && last <= 0xDBFF), 'одиночный суррогат');
  });
});

describe('Хранитель · память и дайджест', () => {
  test('память: реакции копятся, лимит 50 вытесняет старые', () => {
    let m = emptyMemory();
    for (let i = 0; i < 60; i++) m = recordReaction(m, { type: i % 2 ? 'accepted' : 'dismissed', phraseId: 'p' + i, ts: i });
    assert.ok(m.reactions.length <= 50);
    assert.equal(m.reactions[m.reactions.length - 1].phraseId, 'p59');
    const counts = recordReaction(m, { type: 'shown', phraseId: 'x', ts: 61 });
    assert.equal(counts.reactions.filter(r => r.type === 'shown').length, 1);
  });

  test('избранное: trim, дедуп, лимит 10, персист', () => {
    let m = emptyMemory();
    for (let i = 0; i < 12; i++) m = addFavorite(m, `  фраза ${i}  `);
    const again = addFavorite(m, 'фраза 0');
    assert.equal(again.favorites.length, 10);
    assert.ok(again.favorites.includes('фраза 0'));
    const s = fakeStorage();
    saveMemory(s, m);
    assert.equal(loadMemory(s).favorites.length, 10);
    assert.deepEqual(loadMemory({ getItem: () => '{битый json', setItem() {} }), emptyMemory());
  });

  test('computeDailyDigest: счётчики дня и ветки', () => {
    const notes = [
      { id: '1', branch: 'rabota', createdAt: NOW - HOUR, completedAt: null, deletedAt: null, dueAt: null },
      { id: '2', branch: 'rabota', createdAt: NOW - 2 * DAY, completedAt: NOW - HOUR, deletedAt: null, dueAt: null },
      { id: '3', branch: 'byt', createdAt: NOW - 3 * DAY, completedAt: null, deletedAt: null, dueAt: NOW - HOUR },
      { id: '4', branch: 'byt', createdAt: NOW - HOUR, completedAt: null, deletedAt: NOW - 100, dueAt: null },
      { id: '5', branch: null, createdAt: NOW - HOUR, completedAt: null, deletedAt: null, dueAt: null },
    ];
    const d = computeDailyDigest(notes, { now: NOW });
    assert.equal(d.added, 2, 'созданы сегодня (1 и 5), удалённая не в счёт');
    assert.equal(d.completed, 1);
    assert.equal(d.overdue, 1);
    assert.equal(d.byBranch.rabota, 1);
    assert.equal(d.byBranch.byt, 1);
    assert.equal(d.topBranch, 'byt', 'ничья 1:1 — лексикографически меньшая ветка');
    assert.ok(d.dateKey);
  });

  test('дайджест: пустой день и ничья детерминированы', () => {
    const e = computeDailyDigest([], { now: NOW });
    assert.equal(e.added, 0); assert.equal(e.overdue, 0); assert.equal(e.topBranch, null);
    const tie = computeDailyDigest([
      { id: 'a', branch: 'rabota', createdAt: NOW - HOUR, completedAt: null, deletedAt: null },
      { id: 'b', branch: 'byt', createdAt: NOW - HOUR, completedAt: null, deletedAt: null },
    ], { now: NOW });
    assert.equal(tie.topBranch, 'byt', 'ничья — лексикографически');
  });
});

describe('LLM-клиент · ключ, fallback, приватность', () => {
  test('ключ: файл base64, приоритет runtime > файл, пусто → null', () => {
    assert.equal(decodeKey(btoa('sk-test-1')), 'sk-test-1');
    assert.equal(decodeKey(''), '');
    assert.equal(decodeKey('%не base64'), '');
    assert.equal(resolveKey('runtime', 'ZmlsZQ=='), 'runtime');
    assert.equal(resolveKey('', 'ZmlsZQ=='), 'file');
    assert.equal(resolveKey('', ''), null);
    assert.equal(resolveKey(null, null), null);
  });

  test('payload: только агрегаты, без текстов заметок', () => {
    const p = buildPayload({ role: 'cat', digest: { added: 2, completed: 1, overdue: 1, byBranch: { rabota: 1 }, topBranch: 'rabota' }, time: 'вечер' });
    const s = JSON.stringify(p);
    assert.ok(!/note|text|заметк/i.test(s), 'никаких заметок в payload');
    assert.equal(p.counts.added, 2);
    assert.ok(p.role === 'cat' && p.locale === 'ru');
  });

  test('PII-фильтр: почта/телефон/карта маскируются, агрегаты целы', () => {
    const s = scrubPII('работа: 5 заметок, 2 просрочено, срок 18:00, почта ivan@example.com, тел +7 916 123-45-67, карта 4276 3800 1234 5678');
    assert.ok(!s.includes('ivan@example.com'));
    assert.ok(!s.includes('4276 3800'));
    assert.ok(s.includes('5 заметок') && s.includes('18:00'));
  });

  test('обрезка ответа ≤120 символов по границе слова', () => {
    assert.equal(REPLY_LIMIT, 120);
    const long = 'слово '.repeat(60);
    const t = trimReply(long);
    assert.ok(t.length <= 120);
    assert.ok(!/\s$/.test(t));
    assert.equal(trimReply('коротко'), 'коротко');
  });

  test('fetchGuardianReply: пустой ключ → ничего не вызывает; offline → null', async () => {
    let calls = 0;
    const f = async () => { calls++; return { ok: true, json: async () => ({ text: 'x' }) }; };
    assert.equal(await fetchGuardianReply({ payload: { a: 1 }, key: null, fetchImpl: f, storage: fakeStorage(), now: NOW }), null);
    assert.equal(await fetchGuardianReply({ payload: { a: 1 }, key: 'k', fetchImpl: f, storage: fakeStorage(), now: NOW, offline: true }), null);
    assert.equal(calls, 0);
  });

  test('таймаут 6500мс (контракт 0.69) → null; кэш-хит без сети', async () => {
    assert.equal(TIMEOUT_MS, 6500);
    const storage = fakeStorage();
    const payload = { role: 'cat', counts: { added: 1 } };
    let calls = 0;
    const ok = async () => { calls++; return { ok: true, json: async () => ({ choices: [{ message: { content: 'мур-мур' } }] }) }; };
    const r1 = await fetchGuardianReply({ payload, key: 'k', fetchImpl: ok, storage, now: NOW });
    assert.equal(r1, 'мур-мур');
    const r2 = await fetchGuardianReply({ payload, key: 'k', fetchImpl: ok, storage, now: NOW + 1000 });
    assert.equal(r2, 'мур-мур');
    assert.equal(calls, 1, 'повтор из кэша');
    const hang = () => new Promise(() => {});
    const t = await fetchGuardianReply({ payload: { b: 2 }, key: 'k', fetchImpl: hang, storage: fakeStorage(), now: NOW, timeoutMs: 25 });
    assert.equal(t, null);
    assert.equal(typeof cacheKeyFor(payload), 'string');
  });

  test('proxy-режим: endpoint "/" → x-guardian-key и {text}', async () => {
    let seen = null;
    const proxy = async (url, init) => { seen = { url, init }; return { ok: true, json: async () => ({ text: 'прокси-мур' }) }; };
    const r = await fetchGuardianReply({ payload: { role: 'cat' }, key: 'k', fetchImpl: proxy, storage: fakeStorage(), now: NOW, endpoint: '/api/guardian/reply' });
    assert.equal(r, 'прокси-мур');
    assert.equal(seen.init.headers['x-guardian-key'], 'k');
  });


  test('R-LAT: ответ через 3 с при дефолтном таймауте принимается и кэшируется', async () => {
    const storage = fakeStorage();
    const payload = { role: 'dog', counts: { added: 2 } };
    const slow = () => new Promise((res) => setTimeout(() => res({
      ok: true, json: async () => ({ choices: [{ message: { content: 'медленный ответ' } }] }),
    }), 3000));
    const t0 = Date.now();
    const r = await fetchGuardianReply({ payload, key: 'k', fetchImpl: slow, storage, now: NOW });
    assert.equal(r, 'медленный ответ', 'медленный ответ не отброшен таймаутом');
    assert.ok(Date.now() - t0 >= 2500, 'ответ действительно медленный');
    const cache = JSON.parse(storage.getItem('livenotepad.guardianLlmCache') || '{}');
    assert.ok(cache[cacheKeyFor(payload)], 'ответ закэширован');
  });

  test('ошибки 500/битый JSON → null (fallback на шаблоны); clearCache чистит', async () => {
    const s = fakeStorage();
    const bad = async () => ({ ok: false, status: 500, json: async () => ({}) });
    assert.equal(await fetchGuardianReply({ payload: { c: 3 }, key: 'k', fetchImpl: bad, storage: s, now: NOW }), null);
    const junk = async () => ({ ok: true, json: async () => { throw new Error('bad'); } });
    assert.equal(await fetchGuardianReply({ payload: { c: 4 }, key: 'k', fetchImpl: junk, storage: s, now: NOW }), null);
    let calls = 0;
    const ok = async () => { calls++; return { ok: true, json: async () => ({ choices: [{ message: { content: 'привет' } }] }) }; };
    await fetchGuardianReply({ payload: { c: 5 }, key: 'k', fetchImpl: ok, storage: s, now: NOW });
    clearCache(s);
    await fetchGuardianReply({ payload: { c: 5 }, key: 'k', fetchImpl: ok, storage: s, now: NOW });
    assert.equal(calls, 2, 'после clearCache кэш пуст');
  });
});

// ── Регресс по независимому ревью (2026-12-18) ──────────────────────────────
describe('Регресс по ревью: LLM-клиент и шаблоны', () => {
  test('R-A1 поздний ответ после таймаута не пишет кэш', async () => {
    const storage = fakeStorage();
    const payload = { role: 'cat', counts: { added: 9 } };
    let resolveFetch;
    const late = () => new Promise((res) => { resolveFetch = res; });
    const p = fetchGuardianReply({ payload, key: 'k', fetchImpl: late, storage, now: NOW, timeoutMs: 10 });
    await new Promise(r => setTimeout(r, 25));
    resolveFetch({ ok: true, json: async () => ({ choices: [{ message: { content: 'поздний' } }] }) });
    assert.equal(await p, null, 'таймаут вернул null');
    await new Promise(r => setTimeout(r, 10));
    const cache = JSON.parse(storage.getItem('livenotepad.guardianLlmCache') || '{}');
    assert.ok(!cache[cacheKeyFor(payload)], 'кэш не записан после таймаута');
  });

  test('R-B1 truncateNote: многоточие внутри лимита 40', () => {
    const t = truncateNote('a'.repeat(80));
    assert.ok(t.length <= 40, `len=${t.length}`);
    assert.ok(t.endsWith('…'), 'многоточие на месте');
  });

  test('R-B3 renderTemplate: NaN и Infinity не попадают в вывод', () => {
    const out = renderTemplate('{count} заметок, {x}', { count: NaN, x: Infinity });
    assert.ok(!/NaN|Infinity/.test(out), out);
  });

  test('R-B4 recordReaction не отдаёт ссылку на favorites', () => {
    const m0 = addFavorite(emptyMemory(), 'фраза');
    const m1 = recordReaction(m0, { type: 'shown', phraseId: 'p', ts: 1 });
    m1.favorites.push('внешняя мутация');
    assert.equal(m0.favorites.length, 1, 'исходная память не изменилась');
  });

  test('R-B5 loadMemory: JSON-массив → пустая память', () => {
    const s = { getItem: () => '[]', setItem() {} };
    assert.deepEqual(loadMemory(s), emptyMemory());
  });
});

describe('Хранитель · голос, регистры и контекст', () => {
  const NOON = new Date(2026, 0, 15, 12, 0, 0).getTime();
  const EVENING = new Date(2026, 0, 15, 20, 0, 0).getTime();

  test('регистр выбирается по времени и тревоге', () => {
    assert.equal(pickRegister({ now: new Date(2026,0,15,8).getTime() }), 'morning');
    assert.equal(pickRegister({ now: NOON }), 'day');
    assert.equal(pickRegister({ now: EVENING }), 'evening');
    assert.equal(pickRegister({ now: new Date(2026,0,15,2).getTime() }), 'evening', 'ночь → вечерний регистр');
    assert.equal(pickRegister({ now: NOON, overdue: 1, maxOverdueDays: 3 }), 'concern');
    assert.equal(pickRegister({ now: NOON, overdue: 1, maxOverdueDays: 1 }), 'day', 'просрочка 1 день — не тревога');
  });

  test('промпт: у каждого регистра своя подача, правила неизменны', () => {
    const listikDay = systemPromptFor('listik', { now: NOON });
    assert.match(listikDay, /спокойный и собранный/);
    assert.match(systemPromptFor('listik', { now: new Date(2026,0,15,8).getTime() }), /бодрый и светлый/);
    assert.match(systemPromptFor('cat', { now: NOON }), /лениво-мурлыкающий/);
    assert.match(systemPromptFor('cat', { now: NOON, overdue: 1, maxOverdueDays: 4 }), /заботливо-ворчливый/);
    for (const r of ['listik', 'cat', 'crow', 'dog', 'unknown']) {
      for (const now of [NOON, EVENING]) {
        const p = systemPromptFor(r, { now });
        assert.match(p, /ОДНОЙ живой фразой/, r);
        assert.match(p, /не перечисляй цифры/i, r);
        assert.match(p, /без рассуждений/i, r);
        assert.match(p, /90 символов/, r);
      }
    }
  });

  test('контекст в промпте: серия, любимая ветка, старая просрочка', () => {
    const p = systemPromptFor('dog', { now: NOON, streakDays: 4, favoriteBranch: 'работа', maxOverdueDays: 5, overdue: 1 });
    assert.match(p, /серия из 4 дней/);
    assert.match(p, /любимая ветка недели — работа/);
    assert.match(p, /просрочка тянется 5 дн/);
    const plain = systemPromptFor('dog', { now: NOON });
    assert.ok(!/серия из/.test(plain), 'без данных — без выдумки');
  });

  test('computeGuardianContext: серия, неделя, любимая ветка, возраст просрочки', () => {
    const DAY = 86400000;
    const now = new Date(2026, 0, 15, 12).getTime();
    const notes = [
      { id: 'a', branch: 'rabota', createdAt: now - 3*DAY, completedAt: now - 2*DAY, deletedAt: null, dueAt: null },
      { id: 'b', branch: 'rabota', createdAt: now - 3*DAY, completedAt: now - 1*DAY, deletedAt: null, dueAt: null },
      { id: 'c', branch: 'byt', createdAt: now - 3*DAY, completedAt: now - 3600000, deletedAt: null, dueAt: null },
      { id: 'd', branch: 'byt', createdAt: now - 5*DAY, completedAt: null, deletedAt: null, dueAt: now - 3*DAY },
      { id: 'e', branch: 'byt', createdAt: now - 5*DAY, completedAt: null, deletedAt: now - 1000, dueAt: now - 9*DAY },
    ];
    const c = computeGuardianContext(notes, { now });
    assert.equal(c.streakDays, 3, 'три дня подряд с завершёнными');
    assert.equal(c.weekCompleted, 3);
    assert.equal(c.favoriteBranch, 'rabota', 'ничья 2:1 в пользу работы');
    assert.equal(c.maxOverdueDays, 3, 'удалённая заметка не в счёте');
    assert.equal(c.overdue, 1);
  });

  test('payload несёт контекст, но не тексты заметок', () => {
    const payload = buildPayload({ role: 'cat', digest: {
      added: 2, completed: 0, overdue: 1, byBranch: { 'быт': 1 }, topBranch: 'быт',
      streakDays: 3, maxOverdueDays: 4, weekCompleted: 5, favoriteBranch: 'работа',
    }, time: 'вечер' });
    assert.equal(payload.streakDays, 3);
    assert.equal(payload.maxOverdueDays, 4);
    assert.equal(payload.weekCompleted, 5);
    assert.equal(payload.favoriteBranch, 'работа');
    assert.ok(!/note|text|заметк/i.test(JSON.stringify(payload)), 'никаких текстов');
  });

  test('кэш различает роли (ключ включает role)', () => {
    const base = { counts: { added: 2, completed: 0, overdue: 1 }, branches: ['быт'], topBranch: 'быт', time: 'вечер', locale: 'ru' };
    assert.notEqual(cacheKeyFor({ ...base, role: 'cat' }), cacheKeyFor({ ...base, role: 'dog' }));
  });
});
