import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { displayForm } from '../scripts/version-lib.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const wwwDir = join(root, 'www');
const iconsDir = join(wwwDir, 'icons');
const jsDir = join(wwwDir, 'js');

const manifest = JSON.parse(readFileSync(join(wwwDir, 'manifest.webmanifest'), 'utf8'));
const swSource = readFileSync(join(wwwDir, 'sw.js'), 'utf8');
const indexSource = readFileSync(join(wwwDir, 'index.html'), 'utf8');
const pkgVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

const SW_ICONS = ['icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png'];

function pngSize(file) {
  const bytes = readFileSync(file);
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  assert.deepEqual([...bytes.subarray(0, 8)], signature, `${file}: не PNG (битая сигнатура)`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function swAssets() {
  const block = swSource.match(/const ASSETS = \[([\s\S]*?)\];/);
  assert.ok(block, 'sw.js: блок ASSETS не найден');
  return [...block[1].matchAll(/'([^']*)'/g)].map(m => m[1]);
}

test('manifest: обязательные поля и значения', () => {
  assert.equal(manifest.name, 'Живой блокнот');
  assert.equal(manifest.short_name, 'Блокнот');
  assert.equal(manifest.id, './');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.orientation, 'portrait');
  assert.equal(manifest.lang, 'ru');
  assert.match(manifest.background_color, /^#[0-9a-f]{6}$/i);
  assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);
});

test('manifest: иконки 192 any, 512 any, 512 maskable', () => {
  const icons = manifest.icons;
  assert.ok(Array.isArray(icons), 'manifest.icons должен быть массивом');
  const pick = (sizes, purpose) => icons.find(i => i.sizes === sizes && i.purpose === purpose);
  const small = pick('192x192', 'any');
  const large = pick('512x512', 'any');
  const maskable = pick('512x512', 'maskable');
  assert.ok(small, 'нет иконки 192x192 purpose=any');
  assert.ok(large, 'нет иконки 512x512 purpose=any');
  assert.ok(maskable, 'нет иконки 512x512 purpose=maskable');
  for (const icon of icons) {
    assert.equal(icon.type, 'image/png');
    assert.ok(icon.src.startsWith('./icons/'), `иконка должна быть относительной: ${icon.src}`);
  }
});

test('иконки: файлы существуют, PNG-размеры совпадают с заявленными', () => {
  for (const icon of manifest.icons) {
    const file = join(wwwDir, icon.src);
    const [w, h] = icon.sizes.split('x').map(Number);
    const actual = pngSize(file);
    assert.equal(actual.width, w, `${icon.src}: ширина ${actual.width} != ${w}`);
    assert.equal(actual.height, h, `${icon.src}: высота ${actual.height} != ${h}`);
  }
  const apple = pngSize(join(iconsDir, 'apple-touch-icon.png'));
  assert.equal(apple.width, 180);
  assert.equal(apple.height, 180);
});

test('sw.js: версионированный кэш равен display-form версии приложения, install/activate/fetch, skipWaiting и clients.claim', () => {
  assert.match(swSource, /const CACHE_PREFIX = 'livenotepad-';/, 'нет CACHE_PREFIX');
  const swCache = (swSource.match(/const CACHE = CACHE_PREFIX \+ '(v[^']+)'/) || [])[1];
  const displayForm = 'v' + pkgVersion.replace(/\.(?=\d+$)/, '');
  assert.equal(swCache, displayForm, `CACHE ${swCache} не равен display-form версии package.json ${displayForm} (свежесть: застывшая версия отдаёт старым клиентам старый app shell)`);
  assert.match(swSource, /addEventListener\('install'/, 'нет обработчика install');
  assert.match(swSource, /addEventListener\('activate'/, 'нет обработчика activate');
  assert.match(swSource, /addEventListener\('fetch'/, 'нет обработчика fetch');
  assert.match(swSource, /cache\.addAll\(ASSETS\)/, 'install не кэширует ASSETS');
  assert.match(swSource, /self\.skipWaiting\(\)/, 'нет skipWaiting');
  assert.match(swSource, /self\.clients\.claim\(\)/, 'нет clients.claim');
  assert.match(swSource, /caches\.delete\(/, 'activate не удаляет старые кэши');
  assert.match(swSource, /key\.startsWith\(CACHE_PREFIX\)/, 'activate не ограничен префиксом');
  assert.doesNotMatch(swSource, /keys\.filter\(key => key !== CACHE\)/, 'activate удаляет чужие кэши origin');
});

test('sw.js: ASSETS покрывает app shell и все js-модули, без абсолютных путей', () => {
  const assets = swAssets();
  assert.ok(assets.includes('./'), 'ASSETS без "./"');
  assert.ok(assets.includes('./index.html'), 'ASSETS без ./index.html');
  assert.ok(assets.includes('./manifest.webmanifest'), 'ASSETS без manifest');

  const jsFiles = readdirSync(jsDir).filter(name => name.endsWith('.js'));
  assert.ok(jsFiles.length > 0, 'www/js пуст');
  for (const name of jsFiles) {
    assert.ok(assets.includes(`./js/${name}`), `ASSETS без ./js/${name}`);
  }

  for (const name of SW_ICONS) {
    assert.ok(assets.includes(`./icons/${name}`), `ASSETS без ./icons/${name}`);
  }

  for (const asset of assets) {
    assert.ok(!asset.startsWith('/'), `абсолютный путь в ASSETS: ${asset}`);
    assert.ok(!/^(https?:)?\/\//i.test(asset), `внешний URL в ASSETS: ${asset}`);
  }
});

test('sw.js: network-first и офлайн-fallback на index.html', () => {
  assert.match(swSource, /request\.method !== 'GET'/, 'нет фильтра GET');
  assert.match(swSource, /request\.mode === 'navigate'/, 'нет определения навигации');
  assert.match(swSource, /caches\.match\('\.\/index\.html'\)/, 'нет fallback на ./index.html');
  assert.match(swSource, /caches\.match\(request\)/, 'нет fallback по request');
  assert.match(swSource, /response\.clone\(\)/, 'успешный ответ не клонируется в кэш');
  assert.match(swSource, /url\.origin !== self\.location\.origin/, 'нет проверки same-origin');
});

test('index.html: nav aria-label, sheets.js импортирован из app.js, футер синхронизирован (без номера версии)', () => {
  assert.match(indexSource, /<nav[^>]*aria-label="Листы"/, 'nav без aria-label="Листы"');
  const appJsSource = readFileSync(join(jsDir, 'app.js'), 'utf8');
  assert.match(appJsSource, /from '\.\/sheets\.js'/, 'app.js не импортирует ./sheets.js (путь относительно www/js/)');
  assert.doesNotMatch(indexSource, /sheets\.js/, 'index.html не должен импортировать sheets.js');
  assert.ok(indexSource.includes('<footer id="footer"></footer>'));
  assert.match(appJsSource, /function renderFooter\([^]*?APP_VERSION/);
});

test('index.html: nav with correct aria-label', () => {
  assert.match(indexSource, /<nav[^>]*class="sheet-bar"[^>]*aria-label="Листы"/, 'nav aria-label не Листы');
});

test('index.html: module entry is boot.js; sheets.js транзитом через app.js', () => {
  assert.match(indexSource, /<script type="module" src="\.\/js\/boot\.js"><\/script>/);
  const boot = readFileSync(join(jsDir, 'boot.js'), 'utf8');
  assert.match(boot, /init = initPrefs[\s\S]*import\('\.\/app\.js'\)[\s\S]*await init\(\)[\s\S]*return launch\(\)/);
  assert.match(readFileSync(join(jsDir, 'app.js'), 'utf8'), /id="prefsStatus"/);
  assert.doesNotMatch(indexSource, /sheets\.js/, 'index.html не должен импортировать sheets.js напрямую');
  const appJsSource = readFileSync(join(jsDir, 'app.js'), 'utf8');
  assert.match(appJsSource, /from '\.\/sheets\.js'/, 'app.js не импортирует ./sheets.js (путь относительно www/js/)');
  assert.doesNotMatch(appJsSource, /from '\.\/js\/sheets\.js'/, 'app.js не должен импортировать ./js/sheets.js (ломает загрузку модуля)');
});

const appJsSource = readFileSync(join(jsDir, 'app.js'), 'utf8');

test('index.html: footer version synced with package.json and APP_VERSION, no test count', () => {
  const constantsSource = readFileSync(join(jsDir, 'constants.js'), 'utf8');
  const appVersionConst = (constantsSource.match(/APP_VERSION = '(v[^']+)'/) || [])[1];
  assert.ok(appVersionConst, 'APP_VERSION не найден в constants.js (единственный источник версии, ML-13)');
  assert.doesNotMatch(appJsSource, /const APP_VERSION = /, 'app.js не должен объявлять свой собственный APP_VERSION (дрейф тройки)');
  assert.match(appJsSource, /import \{[^}]*APP_VERSION[^}]*\} from '\.\/constants\.js'/, 'app.js не импортирует APP_VERSION из constants.js');
  assert.match(appJsSource, /\$\{APP_VERSION\}/, 'шаблоны app.js всё ещё используют APP_VERSION из импорта');
  assert.match(indexSource, new RegExp(`<title>[^<]*${appVersionConst}`), `<title> без ${appVersionConst}`);
  assert.ok(indexSource.includes(`Живой блокнот · ${appVersionConst}`), `футер без версии ${appVersionConst} (ML-13 тройная синхронизация)`);
  assert.equal(appVersionConst, 'v' + pkgVersion.replace(/\.(?=\d+$)/, ''), `APP_VERSION ${appVersionConst} не синхронизирован с package.json ${pkgVersion} (ML-13: display-форма без последней точки)`);
  assert.doesNotMatch(indexSource, /\d+ тестов/, 'index.html не должен содержать счётчик тестов в UI');
});
