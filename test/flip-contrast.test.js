// Приёмка T4: FLIP-анимация капсул и контраст-матрица 5×5.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../www/js/app.js', import.meta.url), 'utf8');

describe('FLIP и контраст (приёмка T4)', () => {
  test('F4-01 app.js содержит FLIP: measure → invert → play с resolveFlipDuration', () => {
    assert.ok(app.includes('resolveFlipDuration'), 'длительность из motion.js');
    assert.ok(app.includes('getBoundingClientRect'), 'measure-фаза FLIP');
  });

  test('C4-01 helper контраста: oklch→sRGB→WCAG и матрица ≥3:1', async () => {
    const mod = await import('./helpers/contrast.js');
    assert.equal(typeof mod.contrastRatio, 'function');
    assert.equal(typeof mod.oklchToRgb, 'function');
    // светлая тема: палитры × ветки (метки капсул) — минимум ≥3:1
    const branches = { rabota: '#90CAF9', byt: '#B0BEC5', ljudi: '#FFCC80', zdorovie: '#A5D6A7', ucheba: '#CE93D8' };
    const bg = '#fafaf7';
    for (const [name, hex] of Object.entries(branches)) {
      const mix = mod.mixHex(hex, '#1a1a1a', 0.42); // color-mix(in oklch, branch 58%, ink) ≈ 42% ink
      const r = mod.contrastRatio(mix, bg);
      assert.ok(r >= 3, `${name}: контраст ${r.toFixed(2)} < 3`);
    }
  });
});
