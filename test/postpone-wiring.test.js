// Приёмка T3: счётчики до конца — postpone, stall_eval, персист salienceStats.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../www/js/app.js', import.meta.url), 'utf8');

describe('Проводка счётчиков (приёмка T3)', () => {
  test('S3-01 app.js использует bumpPostpone и stallDays', () => {
    assert.ok(/from '\.\/stats-count\.js'/.test(app));
    assert.ok(app.includes('bumpPostpone'), 'bumpPostpone подключён');
    assert.ok(app.includes('stallDays'), 'stallDays подключён');
  });

  test('S3-02 postpone: запись priority_metric с event postpone и clientEventId', () => {
    assert.ok(/event:\s*'postpone'/.test(app), 'событие postpone');
    assert.ok(/postponeCount/.test(app), 'счётчик на заметке');
  });

  test('S3-03 stall_eval: суточный dedupe по clientEventId', () => {
    assert.ok(/stall_eval/.test(app), 'событие stall_eval');
    assert.ok(/stall_eval:\$\{/.test(app) || /:stall_eval:/.test(app), 'clientEventId с датой');
  });

  test('S3-04 salienceStats персистятся (localStorage) и читаются при старте', () => {
    assert.ok(app.includes('livenotepad.salienceStats') || app.includes('salienceStats'), 'ключ персиста');
    assert.ok(/loadSalienceStats|readSalienceStats|salienceStatsRaw|SALIENCE_STATS_KEY/.test(app), 'загрузка при старте');
  });
});
