// Пакет №3: матрица resolveFlipDuration, edges moodHueRange, abuse renderNoteRow,
// границы stats-count, TZ-границы суток (spawn) — принято из ревью G2/G3.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import { FLIP_MS, resolveFlipDuration, flipCssDuration, applyReducedMotionToken, createMotionWatcher } from '../www/js/motion.js';
import { renderNoteRow } from '../www/js/render-note-row.js';
import { moodHueRange, moodToOKLCH } from '../www/js/context-mood.js';
import { computeLatency, bumpPostpone, stallDays } from '../www/js/stats-count.js';

const DAY = 86400000;

function fakeEnv(matches = false) {
  const listeners = new Set();
  const mql = {
    matches,
    addEventListener: (t, fn) => { if (t === 'change') listeners.add(fn); },
    removeEventListener: (t, fn) => { if (t === 'change') listeners.delete(fn); },
    fire(m) { this.matches = m; for (const fn of [...listeners]) fn({ matches: m }); },
    get count() { return listeners.size; },
  };
  const doc = { documentElement: { dataset: {} } };
  return { target: { matchMedia: () => mql }, doc, mql };
}

describe('Пакет 3 · матрица и границы', () => {
  test('G3-1 resolveFlipDuration: полная матрица и приоритет reduce', () => {
    assert.equal(FLIP_MS, 200);
    assert.equal(resolveFlipDuration(true), 0);
    for (const v of [false, 0, 1, -5, 999, Infinity, '200', {}, null, undefined]) {
      assert.equal(resolveFlipDuration(v), 200, `для ${String(v)}`);
    }
    assert.equal(flipCssDuration(true), '0ms');
    assert.equal(flipCssDuration(false), '200ms');
  });

  test('G2-1/2 motion watcher: смена токена и длительности', () => {
    const { target, doc, mql } = fakeEnv(false);
    const w = createMotionWatcher(target, { document: doc });
    w.init();
    assert.equal(doc.documentElement.dataset.reducedMotion, 'false');
    mql.fire(true);
    assert.equal(w.isReduced(), true);
    assert.equal(doc.documentElement.dataset.reducedMotion, 'true');
    mql.fire(false);
    assert.equal(w.isReduced(), false);
    assert.equal(doc.documentElement.dataset.reducedMotion, 'false');
  });

  test('G2-3/4 watcher: идемпотентный init и dispose без утечки', () => {
    const { target, doc, mql } = fakeEnv(false);
    const w = createMotionWatcher(target, { document: doc });
    w.init(); w.init();
    assert.equal(mql.count, 1, 'один слушатель на два init');
    w.dispose();
    assert.equal(mql.count, 0, 'dispose снимает слушатель');
    let fired = 0;
    w.onChange = () => { fired += 1; };
    mql.fire(true);
    assert.equal(w.isReduced(), false, 'поздние события после dispose игнорируются');
  });

  test('G3-2 moodHueRange: клампы и монотонность', () => {
    const r = moodHueRange();
    assert.equal(moodToOKLCH(0).hue, r.from);
    assert.equal(moodToOKLCH(1).hue, r.to);
    assert.equal(moodToOKLCH(-1).hue, r.from);
    assert.equal(moodToOKLCH(1.5).hue, r.to);
    const a = moodToOKLCH(0.25).hue, b = moodToOKLCH(0.5).hue, c = moodToOKLCH(0.75).hue;
    assert.ok(a < b && b < c, 'монотонность');
    assert.ok(Number.isFinite(moodToOKLCH(0.5).chroma));
  });

  test('G3-3 renderNoteRow: abuse-входы и мультивекторный XSS', () => {
    assert.equal(renderNoteRow(null), '');
    assert.equal(renderNoteRow(undefined), '');
    const nasty = renderNoteRow({ id: 'x" onclick="alert(1)', text: '"><svg onload=alert(2)><script>x</script>&', createdAt: Date.now() }, { swipeBg: true, formatDue: () => '"><img src=x onerror=1>' });
    assert.ok(!nasty.includes('<svg'), 'svg-вектор экранирован');
    assert.ok(!nasty.includes('<script'), 'script-вектор экранирован');
    assert.ok(!nasty.includes('<img'), 'img-вектор экранирован');
    assert.ok(nasty.includes('&quot;'), 'кавычки экранированы');
    assert.ok(nasty.includes('data-id="x&quot;'), 'id экранирован в атрибуте');
  });

  test('G3-5 stats: happy path и границы 13/14/15', () => {
    assert.equal(computeLatency(0, 60000), 60000);
    assert.equal(bumpPostpone(0), 1);
    assert.equal(bumpPostpone(-5), 1);
    assert.equal(bumpPostpone(null), 1);
    const now = 100 * DAY;
    assert.equal(stallDays(now - 13 * DAY, now), 13);
    assert.equal(stallDays(now - 14 * DAY, now), 14);
    assert.equal(stallDays(now - 15 * DAY, now), 15);
  });
});

describe('Пакет 3 · TZ (spawn)', () => {
  const runInTZ = (tz, code) => spawnSync(process.execPath, ['-e', code], {
    env: { ...process.env, TZ: tz }, encoding: 'utf8', timeout: 20000,
  });

  test('TZ: 23:59:59.999 — ещё «сегодня» по локальной дате', () => {
    const code = "const d=new Date(2026,0,15,23,59,59,999); console.log(d.getDate()); console.log(d.toISOString().slice(0,10));";
    const r = runInTZ('America/New_York', code);
    assert.equal(r.status, 0, r.stderr);
    const [day, iso] = r.stdout.trim().split(/\s+/);
    assert.equal(Number(day), 15, 'локальная дата 15-е');
    assert.equal(iso, '2026-01-16', 'UTC уже 16-е — проверка смысла');
  });

  test('TZ: 00:00:00.000 — начало того же дня', () => {
    const code = "const d=new Date(2026,0,15,0,0,0,0); console.log(d.getDate());";
    const r = runInTZ('America/New_York', code);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(Number(r.stdout.trim()), 15);
  });

  test('TZ DST: день перехода на летнее время короче на час', () => {
    const code = "const a=new Date(2026,2,8,0,0,0); const b=new Date(2026,2,9,0,0,0); console.log((b-a)/3600000);";
    const r = runInTZ('America/New_York', code);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(Number(r.stdout.trim()), 23, '8 марта 2026 — 23 часа в NY');
  });

  test('TZ DST: обратный переход — день длиннее', () => {
    const code = "const a=new Date(2026,10,1,0,0,0); const b=new Date(2026,10,2,0,0,0); console.log((b-a)/3600000);";
    const r = runInTZ('America/New_York', code);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(Number(r.stdout.trim()), 25, '1 ноября 2026 — 25 часов в NY');
  });
});
