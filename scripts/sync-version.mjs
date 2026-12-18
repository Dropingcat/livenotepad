// Синхронизация версии: единый источник — package.json.
// Пишет display-форму в www/js/constants.js (APP_VERSION) и www/sw.js (CACHE),
// и пересобирает ASSETS в sw.js из фактического списка www/js/*.js.
import fs from 'node:fs';
import path from 'node:path';

export function displayForm(version) {
  const parts = String(version).trim().split('.');
  if (parts.length !== 3 || parts.some(p => !/^\d+$/.test(p))) {
    throw new Error(`Неверная semver-версия: ${version}`);
  }
  const [maj, min, pat] = parts;
  if (pat.length > 1) {
    throw new Error(`display-форма неоднозначна для патча «${pat}» (0.5.10 столкнётся с 0.51.0) — используйте однозначный патч`);
  }
  return `v${maj}.${min}${pat}`;
}

const root = path.resolve(process.argv[2] || '.');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const display = displayForm(pkg.version);

const constantsPath = path.join(root, 'www', 'js', 'constants.js');
let constants = fs.readFileSync(constantsPath, 'utf8');
if (!/APP_VERSION\s*=\s*'v[^']*'/.test(constants)) throw new Error('APP_VERSION не найден в constants.js');
const nextConstants = constants.replace(/APP_VERSION\s*=\s*'v[^']*'/, `APP_VERSION = '${display}'`);
fs.writeFileSync(constantsPath, nextConstants);

const swPath = path.join(root, 'www', 'sw.js');
let sw = fs.readFileSync(swPath, 'utf8');
const jsDir = path.join(root, 'www', 'js');
const jsFiles = fs.readdirSync(jsDir).filter(f => f.endsWith('.js')).sort();

sw = sw.replace(/const CACHE = CACHE_PREFIX \+ '[^']*';/, `const CACHE = CACHE_PREFIX + '${display}';`);

const assetsMatch = sw.match(/const ASSETS = \[[\s\S]*?\];/);
if (!assetsMatch) throw new Error('ASSETS не найден в sw.js');
const existing = [...assetsMatch[0].matchAll(/'([^']+)'/g)].map(m => m[1]);
const nonJs = existing.filter(p => !p.startsWith('./js/') && p !== './js/');
const nextAssets = ['./', './index.html', './manifest.webmanifest',
  ...nonJs.filter(p => p !== './' && p !== './index.html' && p !== './manifest.webmanifest'),
  ...jsFiles.map(f => `./js/${f}`)];
const dedup = [...new Set(nextAssets)];
const block = `const ASSETS = [\n${dedup.map(p => `  '${p}',`).join('\n')}\n];`;
sw = sw.replace(assetsMatch[0], block);
fs.writeFileSync(swPath, sw);

// index.html: <title> и футер держат display-форму (иначе дрейфуют: v0.54 при v0.61).
const indexPath = path.join(root, 'www', 'index.html');
if (fs.existsSync(indexPath)) {
  let html = fs.readFileSync(indexPath, 'utf8');
  html = html.replace(/(<title>[^<]*?·\s*)v\d+\.\d+/, `$1${display}`);
  html = html.replace(/(<footer id="footer">[^<]*?·\s*)v\d+\.\d+/, `$1${display}`);
  fs.writeFileSync(indexPath, html);
}

console.log(`SYNC_OK|version=${pkg.version}|display=${display}|js=${jsFiles.length}`);
