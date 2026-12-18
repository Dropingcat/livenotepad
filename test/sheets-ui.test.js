import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { displayForm } from '../scripts/sync-version.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const wwwDir = join(root, 'www');
const indexSource = readFileSync(join(wwwDir, 'index.html'), 'utf8');
const swSource = readFileSync(join(wwwDir, 'sw.js'), 'utf8');
const appJsSource = readFileSync(join(wwwDir, 'js', 'app.js'), 'utf8');
const pkgVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

test('index.html: sheet-bar elements exist', () => {
  assert.match(indexSource, /id="sheetBar"/, 'missing #sheetBar');
  assert.match(indexSource, /id="sheetDots"/, 'missing #sheetDots');
  assert.match(indexSource, /id="sheetPrev"/, 'missing #sheetPrev');
  assert.match(indexSource, /id="sheetNext"/, 'missing #sheetNext');
  assert.match(indexSource, /id="sheetTitle"/, 'missing #sheetTitle');
});

test('index.html: nav with correct aria-label', () => {
  assert.match(indexSource, /aria-label="Листы"/, 'missing aria-label on sheet bar');
});

test('index.html: module entry is app.js; sheets.js транзитом через app.js', () => {
  assert.match(indexSource, /<script type="module" src="\.\/js\/app\.js"><\/script>/, 'missing module tag ./js/app.js');
  assert.doesNotMatch(indexSource, /sheets\.js/, 'index.html imports sheets.js directly');
  const appJsSource = readFileSync(join(root, 'www', 'js', 'app.js'), 'utf8');
  assert.match(appJsSource, /from '\.\/sheets\.js'/, 'app.js does not import ./sheets.js (www/js-relative)');
  assert.doesNotMatch(appJsSource, /from '\.\/js\/sheets\.js'/, 'app.js must not import ./js/sheets.js (breaks module load)');
});

test('index.html: footer version synced with package.json, no test count', () => {
  const pkgVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  assert.match(indexSource, new RegExp(`<footer id="footer">[^<]*v${pkgVersion.replace(/\./g, '\\.?')}`), 'footer version not derived from package.json');
  assert.doesNotMatch(indexSource, /\d+ тестов/, 'footer still contains test count');
  assert.ok(!indexSource.includes('тестов'), 'footer still contains test count word');
});

test('sw.js: cache version tracks package display-form, includes sheets.js', () => {
  assert.match(swSource, new RegExp(`'${displayForm(pkgVersion)}'`), `SW cache not the ${displayForm(pkgVersion)} display-form of package.json ${pkgVersion}`);
  assert.match(swSource, /sheets\.js/, 'SW ASSETS missing sheets.js');
});