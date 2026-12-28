// Единый источник версии + полнота SW ASSETS (найдено суб-агентами: D-01/D-02/D-03/D-04).
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { displayForm } from '../scripts/version-lib.mjs';

const root = path.resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const constants = readFileSync(path.join(root, 'www/js/constants.js'), 'utf8');
const sw = readFileSync(path.join(root, 'www/sw.js'), 'utf8');

const jsFiles = readdirSync(path.join(root, 'www/js')).filter(f => f.endsWith('.js')).sort();
const assets = [...sw.matchAll(/'\.\/js\/([^']+)'/g)].map(m => m[1]).sort();

describe('Версии · единый источник', () => {
  test('D-01: display-форма из package.json', () => {
    assert.equal(displayForm('0.5.4'), 'v0.54');
    assert.equal(displayForm('1.12.3'), 'v1.123');
  });

  test('D-04: неоднозначный патч отвергается', () => {
    assert.throws(() => displayForm('0.5.10'), /неоднозначна/);
    // Коллизия документирована: 0.5.10 и 0.51.0 дали бы одну строку 'v0.510';
    // первая форма падает при генерации, вторая просто не используется в схеме проекта.
    assert.equal(displayForm('0.51.0'), 'v0.510');
  });

  test('D-03: constants APP_VERSION = display(package.version)', () => {
    const m = constants.match(/APP_VERSION\s*=\s*'([^']+)'/);
    assert.ok(m, 'APP_VERSION в constants.js');
    assert.equal(m[1], displayForm(pkg.version));
  });

  test('D-01: sw CACHE = display(package.version)', () => {
    const m = sw.match(/const CACHE = CACHE_PREFIX \+ '([^']+)'/);
    assert.ok(m, 'CACHE в sw.js');
    assert.equal(m[1], displayForm(pkg.version));
  });

  test('D-02: ASSETS покрывает все модули www/js и только их', () => {
    assert.deepEqual(assets, jsFiles, 'состав ASSETS должен совпадать с www/js');
  });

  test('D-05: title синхронизирован, футер берёт APP_VERSION', () => {
    const html = readFileSync(path.join(root, 'www/index.html'), 'utf8');
    const disp = displayForm(pkg.version);
    assert.match(html, new RegExp(`<title>[^<]*·\\s*${disp}</title>`), 'title');
    const app = readFileSync(path.join(root, "www/js/app.js"), "utf8");
    assert.match(html, /<footer id="footer"><\/footer>/);
    assert.doesNotMatch(app, /\bv0\.(?:4|67)\b/);
    assert.match(app, /function renderFooter\([^)]*\)\s*\{[^]*?\$\{APP_VERSION\}/);
    assert.equal(app.match(/getElementById\('footer'\)\.textContent\s*=/g)?.length, 1);
  });
});
