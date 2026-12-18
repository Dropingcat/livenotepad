import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const appPath = join(process.cwd(), 'www', 'js', 'app.js');
const src = readFileSync(appPath, 'utf8').replace(/\r/g, '');
const lines = src.split('\n');

const MOJIBAKE_NEEDLES = [
  'РЎРµРіРѕРґРЅСЏ', 'РІРµС‚РєР°', 'СЃСЂРѕРє', 'РїСЏС‚РЅРёС†Р°', 'С‚РµРєСЃС‚ РёР·РјРµРЅС‘РЅ',
  'Р–РёРІРѕР№', 'РІРєР»', 'РІС‹РєР»', 'РЎРµСЂРІРёСЃРЅС‹Р№', 'РЎРґРµР»Р°РЅРѕ', 'РљРѕСЂР·РёРЅР°',
  'РЎРѕР±С‹С‚РёСЏ', 'Р—Р°РіСЂСѓР·РєР°', 'Р­РєСЃРїРѕСЂС‚', 'РРјРїРѕСЂС‚', 'РЎР±СЂРѕСЃ',
  'РћР±РЅРѕРІРёС‚СЊ', 'РЎРѕР·РґР°С‚СЊ', 'Р—Р°РјРµРЅРёС‚СЊ', 'Р’РѕСЃСЃС‚Р°РЅРѕРІРёС‚СЊ', 'РЈРґР°Р»РёС‚СЊ',
  'РћС‡РёСЃС‚РёС‚СЊ', 'РљРѕРїРёСЂРѕРІР°С‚СЊ', 'РЎРєР°С‡Р°С‚СЊ', 'Р’РµСЂСЃРёСЏ', 'Р‘Р”',
  'Р”РёР°РіРЅРѕСЃС‚РёРєР°', 'Р’СЂРµРјСЏ', 'РќР°СЃС‚СЂРѕР№РєРё', 'РҐР°СЂР°РєС‚РµСЂ', 'РђРІС‚Рѕ',
  'РІС‹РєР»СЋС‡РёС‚СЊ', 'РІРєР»СЋС‡РёС‚СЊ', 'РЎС‘РјРЅР°СЏ', 'РїРѕ СЃРёСЃС‚РµРјРµ', 'РІРєР»СЋС‡РµРЅР°',
  'РЎР±СЂРѕСЃ РѕС‚РјРµРЅС‘РЅ', 'РЎР±СЂРѕСЃ РІС‹РїРѕР»РЅРµРЅ', 'Р­РєСЃРїРѕСЂС‚РёСЂРѕРІР°РЅРѕ',
  'РћР±СѓС‡РµРЅРёРµ СЌРєСЃРїРѕСЂС‚РёСЂРѕРІР°РЅРѕ', 'JSONL СЌРєСЃРїРѕСЂС‚РёСЂРѕРІР°РЅ',
  'Р”Р°РЅРЅС‹Рµ Р·Р°РјРµРЅРµРЅС‹', 'РРјРїРѕСЂС‚ РїСЂРёРјРµРЅС‘РЅ', 'РРјРїРѕСЂС‚ Р·Р°РІРµСЂС€С‘РЅ',
  'РћС€РёР±РєР°', 'РћС‚РјРµРЅРµРЅРѕ', 'РђСѓРґРёС‚', 'Р‘СЌРєР°Рї', 'Р’РІРµРґРёС‚Рµ',
  'РџСЂРѕРґРѕР»Р¶РёС‚СЊ', 'РЎР»РёСЏРЅРёРµ', 'Р·Р°РјРµС‚РєРё', 'Р»РѕРіРѕРІ'
];

const PRIMARY_LINES = [780, 782, 783, 784, 785, 816, 817, 904, 996, 1147, 1152, 1414, 1468, 1469, 1708, 1764, 1767, 1922];

test('mojibake-pins: app.js source has zero mojibake needles (line-by-line on mapped lines)', () => {
  let hits = 0;
  for (const ln of PRIMARY_LINES) {
    const line = lines[ln - 1] || '';
    for (const needle of MOJIBAKE_NEEDLES) {
      if (line.includes(needle)) hits++;
    }
  }
  assert.equal(hits, 0, `expected 0 mojibake needle matches on primary mapped lines, got ${hits}`);
});

test('mojibake-pins: app.js source has zero lines where repairLegacyMojibake(line) !== line', async () => {
  const mod = await import(new URL('www/js/app.js', new URL('..', import.meta.url)).href);
  let damaged = 0;
  for (const line of lines) { if (mod.repairLegacyMojibake(line) !== line) damaged++; }
  assert.equal(damaged, 0, `expected 0 damaged lines by repairLegacyMojibake predicate, got ${damaged}`);
});

test('mojibake-pins: positive UTF-8 forms present in app.js source', () => {
  assert.ok(src.includes('Сегодня'), 'Сегодня present');
  assert.ok(src.includes('пятница'), 'пятница present');
  assert.ok(src.includes('ветка:'), 'ветка: present');
  assert.ok(src.includes('срок:'), 'срок: present');
  assert.ok(src.includes('Текст изменён'), 'Текст изменён present');
});

test('mojibake-pins: repairLegacyMojibake exported + self-consistent predicate + idempotency', async () => {
  const mod = await import(new URL('www/js/app.js', new URL('..', import.meta.url)).href);
  assert.equal(typeof mod.repairLegacyMojibake, 'function', 'repairLegacyMojibake is a function');
  assert.equal(mod.REPAIRED_MARK_KEY, 'livenotepad.repairSeen', 'mark key exported');

  const appLines = src.split('\n');
  let damaged = 0;
  for (const line of appLines) { if (mod.repairLegacyMojibake(line) !== line) damaged++; }
  assert.equal(damaged, 0, `app.js has ${damaged} lines where repairLegacyMojibake(line) !== line`);

  assert.equal(mod.repairLegacyMojibake('купить молока'), 'купить молока', 'idempotent on clean');
  assert.equal(mod.repairLegacyMojibake(''), '', 'empty string unchanged');
  assert.equal(mod.repairLegacyMojibake('Сегодня'), 'Сегодня', 'clean Cyrillic unchanged');
  assert.equal(mod.repairLegacyMojibake('ветка:'), 'ветка:', 'clean label unchanged');
});

test('mojibake-pins: isPlatform count stays 0 in app.js', () => {
  assert.equal((src.match(/isPlatform/g) || []).length, 0, 'no isPlatform in core');
});

test('mojibake-pins: repairLegacyMojibake round-trips the emoji-class damage (index.html line 314 symptom)', async () => {
  const mod = await import(new URL('www/js/app.js', new URL('..', import.meta.url)).href);
  assert.equal(typeof mod.repairLegacyMojibake, 'function', 'repairLegacyMojibake exported');
  assert.equal(mod.repairLegacyMojibake('рџ“Љ'), '📊', 'emoji-class damage round-trips to the emoji');
  assert.equal(mod.repairLegacyMojibake('рџ“Љ'), '📊', 'idempotent after repair');
  assert.equal(mod.repairLegacyMojibake('купить молока'), 'купить молока', 'clean text unchanged');
});

test('mojibake-pins: index.html source has zero lines where repairLegacyMojibake(line) !== line', async () => {
  const mod = await import(new URL('www/js/app.js', new URL('..', import.meta.url)).href);
  const htmlSrc = readFileSync(join(process.cwd(), 'www', 'index.html'), 'utf8').replace(/\r/g, '');
  const htmlLines = htmlSrc.split('\n');
  let damaged = 0;
  for (const line of htmlLines) { if (mod.repairLegacyMojibake(line) !== line) damaged++; }
  assert.equal(damaged, 0, `index.html has ${damaged} lines where repairLegacyMojibake(line) !== line`);
});