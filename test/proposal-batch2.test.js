// Пакет №2: унификация просрочки, движение (FLIP/reduced-motion), градиент ползунка,
// блок калибровки, счётчики приоритета. Пишутся красными (TDD) до реализации.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../www/index.html', import.meta.url), 'utf8');

describe('Пакет 2 · рутина', () => {
  test('B2-01 renderNoteRow: variant overdue даёт полный контракт строки', async () => {
    const { renderNoteRow } = await import('../www/js/render-note-row.js');
    const out = renderNoteRow(
      { id: 'o1', text: '<img onerror=x>', dueAt: Date.now() - 3600000, completedAt: null, branch: 'byt' },
      { variant: 'overdue', swipeBg: true, formatDue: () => 'вчера 18:00' }
    );
    assert.ok(out.includes('overdue-item'), 'класс overdue-item');
    assert.ok(out.includes('swipe-bg'), 'подложка свайпа');
    assert.ok(out.includes('выполнено'), 'подпись подложки');
    assert.ok(out.includes('note-text'), 'текст');
    assert.ok(out.includes('due-label'), 'срок');
    assert.ok(out.includes('note-hint'), 'подсказка');
    assert.ok(!out.includes('<img'), 'XSS экранирован');
  });

  test('B2-02 motion: FLIP_MS=200 и reduced-motion=0', async () => {
    const { FLIP_MS, resolveFlipDuration } = await import('../www/js/motion.js');
    assert.equal(FLIP_MS, 200);
    assert.equal(resolveFlipDuration(false), 200);
    assert.equal(resolveFlipDuration(true), 0);
  });

  test('B2-03 moodHueRange: единый диапазон 145…195', async () => {
    const { moodHueRange, computeMood } = await import('../www/js/context-mood.js');
    const r = moodHueRange();
    assert.equal(r.from, 145);
    assert.equal(r.to, 195);
    const m = computeMood([{ id: 'a', text: 'оплатить счёт', branch: 'byt', createdAt: Date.now(), dueAt: Date.now() + 3600000 }], { now: Date.now(), branchKey: 'byt' });
    assert.ok(m.oklch.hue >= r.from && m.oklch.hue <= r.to);
  });

  test('B2-04 buildCalibrationText: формат и пустые данные', async () => {
    const { buildCalibrationText } = await import('../www/js/calibration-report.js');
    const s = buildCalibrationText({
      config: { thetaSurface: 1.5, alpha: 0.08 },
      salienceStats: [{ openCount: 10, surfacedCount: 8 }],
      mlHistory: [{ theta: 1.52, alpha: 0.076 }],
    });
    assert.match(s, /theta 1\.5\d*→1\.52/);
    assert.ok(!/NaN|undefined/.test(s));
    const empty = buildCalibrationText({ config: {}, salienceStats: [], mlHistory: [] });
    assert.ok(empty.length > 0);
    assert.ok(!/NaN|undefined/.test(empty));
  });

  test('B2-05 stats-count: латентность, откладывания, застой', async () => {
    const { computeLatency, bumpPostpone, stallDays } = await import('../www/js/stats-count.js');
    assert.equal(computeLatency(1000, 3000), 2000);
    assert.equal(computeLatency(3000, 1000), 0);
    assert.equal(computeLatency(NaN, 5), 0);
    assert.equal(bumpPostpone(2), 3);
    assert.equal(bumpPostpone(NaN), 1);
    assert.equal(stallDays(0, 14 * 86400000), 14);
    assert.equal(stallDays(NaN, Date.now()), 0);
  });
});

describe('Пакет 2 · ревью (принятое)', () => {
  test('B2-07 CSS: единый источник оттенков, sRGB-фолбэк, reduced-motion покрывает всё', () => {
    const sliderRule = html.slice(html.indexOf('#moodBiasSlider {'), html.indexOf('}', html.indexOf('#moodBiasSlider {')));
    assert.ok(sliderRule.includes('var(--mood-from)') && sliderRule.includes('var(--mood-to)'), 'оттенки из токенов');
    assert.ok(!/oklch\(0\.72 0\.08 145\)/.test(sliderRule), 'нет литерала 145 в правиле');
    assert.ok(html.includes('@supports not (color: oklch'), 'sRGB-фолбэк для старых браузеров');
    assert.ok(/prefers-reduced-motion[\s\S]{0,400}transition-duration/.test(html), 'reduced-motion гасит все переходы');
  });

  test('B2-08 moodHueRange: середина 170 и NaN-вход', async () => {
    const { moodToOKLCH } = await import('../www/js/context-mood.js');
    assert.equal(moodToOKLCH(0.5).hue, 170);
    assert.equal(moodToOKLCH(NaN).hue, 170);
    assert.ok(Number.isFinite(moodToOKLCH(NaN).chroma));
  });

  test('B2-09 buildCalibrationText: N=0, инвариантность порядка, доля <= цели', async () => {
    const { buildCalibrationText } = await import('../www/js/calibration-report.js');
    assert.match(buildCalibrationText({ config: {}, salienceStats: [], mlHistory: [] }), /без данных/);
    const stats = [{ openCount: 10, surfacedCount: 2 }, { openCount: 20, surfacedCount: 4 }];
    const a = buildCalibrationText({ config: { thetaSurface: 1.5, alpha: 0.08 }, salienceStats: stats, mlHistory: [] });
    const b = buildCalibrationText({ config: { thetaSurface: 1.5, alpha: 0.08 }, salienceStats: stats.slice().reverse(), mlHistory: [] });
    assert.equal(a, b, 'порядок входа не меняет текст');
    assert.ok(a.includes('<= 30%'), 'низкая доля показывается как <= цели');
  });

  test('B2-10 motion: null/undefined трактуются как обычный режим', async () => {
    const { resolveFlipDuration } = await import('../www/js/motion.js');
    assert.equal(resolveFlipDuration(null), 200);
    assert.equal(resolveFlipDuration(undefined), 200);
    assert.equal(resolveFlipDuration(1), 200);
  });
});

describe('Пакет 2 · статика', () => {
  test('B2-06 CSS: --flip-ms, reduced-motion и градиент ползунка', () => {
    assert.ok(html.includes('--flip-ms'), 'токен длительности');
    assert.ok(html.includes('prefers-reduced-motion'), 'блок reduced-motion');
    assert.ok(/moodBiasSlider[\s\S]{0,400}linear-gradient/.test(html) || html.includes('linear-gradient'), 'градиент ползунка');
  });
});
