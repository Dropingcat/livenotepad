import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFallbackQueue, flushAuditQueue, buildAuditExport } from '../www/js/audit.js';

// R-1 цепь «fallback → экспорт дедуп → flush → training_log» без браузера:
// addLog пишет в массив trainingLog (как DB.addLog → store training_log),
// storage фейковый (может бросать — как отказ квоты localStorage на устройстве).

function arrayAddLog(trainingLog, failFor = null) {
  return async (ev) => {
    if (failFor && ev.eventId === failFor) throw new Error('write failed');
    trainingLog.push(JSON.parse(JSON.stringify(ev)));
  };
}

function storageOk() {
  const data = {};
  return {
    getItem(k) { const v = data[k]; return v === undefined ? null : v; },
    setItem(k, v) { data[k] = v; },
    removeItem(k) { delete data[k]; },
  };
}

function storageQuotaFail() {
  const base = storageOk();
  return { ...base, setItem() { throw new Error('QuotaExceededError'); } };
}

test('R-1: событие из fallback-очереди попадает в экспорт один раз (дедуп по eventId)', () => {
  const queue = createFallbackQueue(storageOk(), 'audit.q', 200);
  const trainingLog = [];
  queue.push({ eventId: 'dup', ts: 100, type: 'CREATE' });
  queue.push({ eventId: 'uniq', ts: 300, type: 'UI' });

  const data = buildAuditExport([{ eventId: 'dup', ts: 100, type: 'CREATE' }], {
    pendingEvents: queue.snapshot(),
    appVersion: 'v0.54',
  });

  assert.deepEqual(data.events.map(e => e.eventId), ['dup', 'uniq']);
  assert.equal(data.counts.events, 2);
  assert.equal(data.pending, 1);
});

test('R-1: flush с падающим addLog оставляет событие в очереди, без инфляции lost, после восстановления всё записано', async () => {
  const queue = createFallbackQueue(storageOk(), 'audit.q', 200);
  const trainingLog = [];
  queue.push({ eventId: 'a', ts: 1, type: 'CREATE' });
  queue.push({ eventId: 'b', ts: 2, type: 'CREATE' });
  queue.push({ eventId: 'c', ts: 3, type: 'CREATE' });

  // первая попытка: b падает (DB write), очередь не теряет b и не раздувает lost
  const r1 = await flushAuditQueue(queue, arrayAddLog(trainingLog, 'b'));
  assert.equal(r1.written, 1);
  assert.equal(r1.failed, 1);
  assert.equal(queue.size(), 2);
  assert.equal(queue.lost(), 0);

  // восстановление: все три доходят до training_log, без дублей по eventId
  const r2 = await flushAuditQueue(queue, arrayAddLog(trainingLog));
  assert.equal(r2.written, 2);
  assert.equal(r2.failed, 0);
  assert.equal(queue.size(), 0);
  const ids = trainingLog.map(e => e.eventId);
  assert.deepEqual(ids, ['a', 'b', 'c']);
  assert.equal(new Set(ids).size, 3);
});

test('R-1: сбой записи в момент push не накручивает lost за вытесненные байты', () => {
  const queue = createFallbackQueue(storageQuotaFail(), 'audit.q', 200);
  assert.equal(queue.push({ eventId: 'x', ts: 1, type: 'CREATE' }), false);
  assert.equal(queue.size(), 0);
  assert.equal(queue.lost(), 1);
});

test('R-1: restore при сбое write не добавляет события в начало и не растит lost', () => {
  const queue = createFallbackQueue(storageQuotaFail(), 'audit.q', 200);
  assert.equal(queue.restore([{ eventId: 'y', ts: 2, type: 'UI' }]), false);
  assert.equal(queue.size(), 0);
  assert.equal(queue.lost(), 0);
});