// M3-LEARN: тесты override-логики и Tokenizer.tokens

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Tokenizer } from '../www/js/stemmer.js';
import { UserOverrideService } from '../www/js/learning-service.js';

// ── Tokenizer.tokens ─────────────────────────────────────────────────────────

test('Tokenizer.tokens: слово в нижнем регистре даёт w: префикс', () => {
  const t = Tokenizer.tokens('отчёт');
  assert.ok(t.some(x => x.stem === 'w:отчёт'));
});

test('Tokenizer.tokens: аббревиатура даёт a: префикс', () => {
  const t = Tokenizer.tokens('ГОСТ');
  assert.ok(t.some(x => x.stem === 'a:ГОСТ'));
});

test('Tokenizer.tokens: аббревиатура также даёт w: (стем)', () => {
  const t = Tokenizer.tokens('ГОСТ');
  assert.ok(t.some(x => x.stem === 'w:гост'));
});

test('Tokenizer.tokens: слово гости не даёт a: префикс', () => {
  const t = Tokenizer.tokens('гости');
  assert.ok(!t.some(x => x.type === 'abbr'));
  assert.ok(t.some(x => x.stem === 'w:гост'));
});

test('Tokenizer.tokens: ASTM — латинская аббревиатура', () => {
  const t = Tokenizer.tokens('ASTM');
  assert.ok(t.some(x => x.stem === 'a:ASTM'));
});

test('Tokenizer.tokens: не аббревиатура — слово из одной буквы', () => {
  const t = Tokenizer.tokens('A');
  assert.ok(!t.some(x => x.type === 'abbr'));
});

test('Tokenizer.tokens: несколько слов', () => {
  const t = Tokenizer.tokens('проверить ASTM образец');
  const stems = t.map(x => x.stem);
  assert.ok(stems.includes('w:проверит'));
  assert.ok(stems.includes('a:ASTM'));
  assert.ok(stems.includes('w:образец'));
});

test('Tokenizer.tokens: дедупликация стемов', () => {
  const t = Tokenizer.tokens('отчёт отчёта');
  const stems = t.filter(x => x.stem === 'w:отчёт');
  assert.equal(stems.length, 1);
});

test('Tokenizer.tokens: слова короче 2 символов после стема не попадают', () => {
  const t = Tokenizer.tokens('я иду');
  assert.ok(!t.some(x => x.stem === 'w:я'));
  assert.ok(!t.some(x => x.stem === 'w:и'));
});

// ── Существующие методы не сломаны ──────────────────────────────────────────

test('Tokenizer.stems: не сломан', () => {
  const s = Tokenizer.stems('проверить почта');
  assert.ok(s.includes('проверит'));
  assert.ok(s.includes('почт'));
});

test('Tokenizer.bigrams: не сломан', () => {
  const b = Tokenizer.bigrams('проверить почта');
  assert.ok(b.includes('проверит почт'));
});

test('Tokenizer.raw: не сломан', () => {
  const r = Tokenizer.raw('Привет, Мир!');
  assert.ok(r.includes('привет'));
});

// ── UserOverrideService (интеграция с DB-заглушкой) ──────────────────────────

test('UserOverrideService.override: создаёт evidence + meta с userCurated', async () => {
  const store = { evidence: [], meta: [] };
  const fakeDB = {
    async getAllEvidence() { return store.evidence; },
    async getAllMeta() { return store.meta; },
    async putEvidence(e) { const i = store.evidence.findIndex(x => x.stem === e.stem && x.branch === e.branch); if (i >= 0) store.evidence[i] = e; else store.evidence.push(e); },
    async putMeta(m) { const i = store.meta.findIndex(x => x.stem === m.stem); if (i >= 0) store.meta[i] = m; else store.meta.push(m); }
  };

  const stems = await UserOverrideService.override('дочитать отчёт ГОСТ', 'rabota', 'note-1', Date.now(), fakeDB);

  assert.ok(stems.length >= 2);
  // Должен быть a:ГОСТ или w:гост
  const gostEv = store.evidence.find(e => e.stem === 'a:ГОСТ' || e.stem === 'w:гост');
  assert.ok(gostEv, 'должен быть evidence для ГОСТ');
  assert.equal(gostEv.branch, 'rabota');
  const gostMeta = store.meta.find(m => m.stem === 'a:ГОСТ' || m.stem === 'w:гост');
  assert.ok(gostMeta, 'должен быть meta для ГОСТ');
  assert.equal(gostMeta.userCurated, true);
  assert.equal(gostMeta.state, 'CONFIRMED');
});

test('UserOverrideService.findOverride: находит override', () => {
  const meta = [{ stem: 'w:гост', state: 'CONFIRMED', userCurated: true }];
  const evidence = [{ stem: 'w:гост', branch: 'rabota', evidence: 1 }];

  const r = UserOverrideService.findOverride('w:гост', meta, evidence);
  assert.ok(r);
  assert.equal(r.branch, 'rabota');
  assert.equal(r.source, 'USER_OVERRIDE');
  assert.equal(r.confidence, 1.0);
});

test('UserOverrideService.findOverride: без userCurated не находит', () => {
  const meta = [{ stem: 'w:гост', state: 'CONFIRMED', userCurated: false }];
  const evidence = [{ stem: 'w:гост', branch: 'rabota', evidence: 5 }];

  const r = UserOverrideService.findOverride('w:гост', meta, evidence);
  assert.equal(r, null);
});

test('UserOverrideService.findOverride: с evidence=0 не находит', () => {
  const meta = [{ stem: 'w:гост', state: 'CONFIRMED', userCurated: true }];
  const evidence = [{ stem: 'w:гост', branch: 'rabota', evidence: 0 }];

  const r = UserOverrideService.findOverride('w:гост', meta, evidence);
  assert.equal(r, null);
});