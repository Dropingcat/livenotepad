// Приёмка docs-refresh: документация и версии соответствуют коду.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const read = (p) => readFileSync(path.join(root, p), 'utf8');
const pkg = JSON.parse(read('package.json'));
const constants = read('www/js/constants.js');
const sw = read('www/sw.js');
const arch = read('ARCHITECTURE.md');
const design = read('DESIGN.md');
const changelog = read('docs/CHANGELOG.md');

function displayForm(v) {
  const [maj, min, pat] = String(v).split('.');
  return `v${maj}.${min}${pat}`;
}

describe('docs-refresh · версии', () => {
  test('версия 0.6.0 и все три места согласованы', () => {
    assert.equal(pkg.version, '0.6.0');
    assert.ok(constants.includes(`APP_VERSION = '${displayForm(pkg.version)}'`));
    assert.ok(sw.includes(`CACHE = CACHE_PREFIX + '${displayForm(pkg.version)}'`));
  });
});

describe('docs-refresh · документация', () => {
  test('ARCHITECTURE: новая структура и LLM-канал, без устаревшего «no network API»', () => {
    assert.match(arch, /52|50 модул/i, 'актуальное число модулей');
    assert.match(arch, /guardian|хранит/i, 'раздел хранителя');
    assert.ok(/text\/plain/.test(arch), 'CORS-правило задокументировано');
    assert.ok(!/no backend, no accounts, no network API/.test(arch), 'устаревшее утверждение убрано');
  });

  test('docs/ARCHITECTURE.md — указатель на корневой источник', () => {
    const doc = read('docs/ARCHITECTURE.md');
    assert.ok(doc.length < 1200, 'короткий указатель');
    assert.ok(/ARCHITECTURE\.md/.test(doc), 'ссылка на корневой файл');
  });

  test('DESIGN: токены и правила интерфейса', () => {
    for (const token of ['--surface', '--mood-from', '--flip-ms', '.note-marker']) {
      assert.ok(design.includes(token), `токен ${token}`);
    }
  });

  test('CHANGELOG: запись 2026-12-16 и версия 0.60', () => {
    assert.ok(changelog.includes('2026-12-16'));
    assert.ok(/0\.6\.0|v0\.60/.test(changelog));
  });

  test('RELEASE.md: runbook и политика ключа', () => {
    assert.ok(existsSync(path.join(root, 'docs/RELEASE.md')), 'файл существует');
    const rel = read('docs/RELEASE.md');
    assert.ok(/gh-pages/.test(rel) && /guardian-key/.test(rel), 'выкладка и ключ');
    assert.ok(/ротация|rotate/i.test(rel), 'политика ротации');
  });

  test('openspec change имеет proposal и design', () => {
    assert.ok(existsSync(path.join(root, 'openspec/changes/guardian-ml-finish/proposal.md')));
    assert.ok(existsSync(path.join(root, 'openspec/changes/guardian-ml-finish/design.md')));
  });
});
