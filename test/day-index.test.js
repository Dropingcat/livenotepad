import test from 'node:test';
import assert from 'node:assert/strict';
import { dayIndex, shiftMonth, periodStats } from '../www/js/day-index.js';

const MID = (y, mo, d, h = 0, mi = 0) => new Date(y, mo, d, h, mi).getTime();

test('dayIndex: DST wall-clock grouping, dedup and newest-first rows', () => {
  const late = new Date(2026, 2, 8, 23, 59).getTime();
  const early = new Date(2026, 2, 9, 0, 1).getTime();
  const day8 = MID(2026, 2, 8);
  const day9 = MID(2026, 2, 9);

  const n = {
    id: 'n',
    createdAt: late,
    completedAt: new Date(2026, 2, 8, 12, 30).getTime(),
    dayEvents: [
      { at: early, kind: 'created' },
      { at: late, kind: 'created' },
    ],
  };
  const b = { id: 'b', createdAt: new Date(2026, 2, 8, 10).getTime() };
  const c = { id: 'c', createdAt: new Date(2026, 2, 8, 12).getTime() };
  const a = { id: 'a', createdAt: new Date(2026, 2, 8, 12).getTime() };

  const idx = dayIndex([n, b, c, a], early);

  assert.ok(idx.history.has(day8));
  assert.ok(idx.history.has(day9));

  const nRow = idx.history.get(day8).find((r) => r.note.id === 'n');
  assert.deepEqual(nRow.events, [
    { at: late, kind: 'created' },
    { at: new Date(2026, 2, 8, 12, 30).getTime(), kind: 'closed' },
  ]);

  assert.deepEqual(idx.history.get(day8).map((r) => r.note.id), ['n', 'a', 'c', 'b']);
  assert.deepEqual(idx.history.get(day9), [{ note: n, events: [{ at: early, kind: 'created' }] }]);
});

test('dayIndex: reopened events, flow/overdue/undated and deleted exclusion', () => {
  const today = MID(2026, 5, 15);
  const now = MID(2026, 5, 15, 12);

  const reopened = {
    id: 'r1',
    createdAt: MID(2026, 5, 1),
    completedAt: MID(2026, 5, 10),
    dayEvents: [{ at: MID(2026, 5, 12), kind: 'reopened' }],
  };
  const flowToday = { id: 'f1', createdAt: MID(2026, 5, 1), dueAt: MID(2026, 5, 15, 8) };
  const flowFuture = { id: 'f2', createdAt: MID(2026, 5, 2), dueAt: MID(2026, 5, 20) };
  const past = { id: 'p1', createdAt: MID(2026, 5, 3), dueAt: MID(2026, 5, 14) };
  const undated = { id: 'u1', createdAt: MID(2026, 5, 4), dueAt: null };
  const bad = { id: 'u2', createdAt: MID(2026, 5, 5), dueAt: NaN };
  const hardDeleted = { id: 'd1', createdAt: MID(2026, 5, 6), dueAt: MID(2026, 5, 15), deleted: true };
  const softDeleted = { id: 'd2', createdAt: MID(2026, 5, 7), dueAt: MID(2026, 5, 15), deletedAt: MID(2026, 5, 8) };
  const closedPast = { id: 'c1', createdAt: MID(2026, 5, 9), completedAt: MID(2026, 5, 10), dueAt: MID(2026, 5, 14) };

  const idx = dayIndex(
    [reopened, flowToday, flowFuture, past, undated, bad, hardDeleted, softDeleted, closedPast],
    now,
  );

  assert.equal(idx.history.get(MID(2026, 5, 12))[0].events[0].kind, 'reopened');
  assert.ok(idx.history.has(MID(2026, 5, 1)));
  assert.ok(idx.history.has(MID(2026, 5, 10)));

  assert.deepEqual(idx.flow.get(today), [flowToday]);
  assert.deepEqual(idx.flow.get(MID(2026, 5, 20)), [flowFuture]);

  assert.deepEqual(idx.overdue, [past]);
  assert.deepEqual(idx.undated, [undated, bad]);

  assert.equal(idx.flow.get(today).length, 1);
  assert.equal(idx.flow.get(today)[0].id, 'f1');
  assert.ok(!idx.overdue.some((x) => x.id === 'c1'));
});

test('shiftMonth clamps across leap years; periodStats aggregates distinct sets', () => {
  assert.equal(shiftMonth(MID(2024, 1, 29), 12), MID(2025, 1, 28));
  assert.equal(shiftMonth(MID(2026, 0, 31), 1), MID(2026, 1, 28));
  assert.equal(shiftMonth(MID(2026, 0, 15), 1), MID(2026, 1, 15));
  assert.equal(shiftMonth(MID(2026, 0, 31), -1), MID(2025, 11, 31));

  const notes = [
    { id: 'n1', createdAt: MID(2026, 0, 5), completedAt: MID(2026, 0, 20), dueAt: MID(2026, 0, 10), branch: 'main' },
    { id: 'n2', createdAt: MID(2026, 0, 15), dueAt: MID(2026, 0, 25), branch: 'main' },
    { id: 'n3', createdAt: MID(2026, 1, 1), dueAt: MID(2026, 0, 18), branch: 'feat' },
    { id: 'n4', createdAt: MID(2026, 0, 31), dueAt: MID(2026, 0, 31), branch: 'feat' },
  ];
  const idx = dayIndex(notes, MID(2026, 0, 31));
  const stats = periodStats(idx, MID(2026, 0, 1), MID(2026, 0, 31));

  assert.deepEqual(stats, {
    unique: 4,
    created: 3,
    closed: 1,
    planned: 4,
    branches: { main: 2, feat: 2 },
  });
});

test('D2 closing and reopening preserves the last local day including 23:59',()=>{
 const day=MID(2026,11,28), late=new Date(2026,11,28,23,59).getTime();
 const idx=dayIndex([{id:'a',createdAt:late,dayEvents:[{kind:'closed',at:late},{kind:'reopened',at:late}]},
 {id:'b',createdAt:day,dueAt:late,completedAt:late}],day);
 const stat=periodStats(idx,day,day,{openOnly:true});
 assert.equal(stat.closed,2);
 assert.equal(stat.planned,0);
 assert.equal(stat.created,2);
});
