import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upgrade, transfer, stackAt } from '../www/js/sticker-model.js';

test('upgrade keeps duplicate keys, adds defaults, preserves explicit id and metadata', () => {
  const input = [
    { key: 'note-1', label: 'A', color: '#ffffff', main: true },
    { key: 'note-1', label: 'B', color: '#000000', main: false },
    { key: 'note-2', label: 'C', color: '#111111', main: true },
    {
      key: 'note-2',
      label: 'D',
      color: '#222222',
      main: false,
      id: 'explicit-1',
      scope: 'flow',
      origin: { key: 'note-0', createdAt: 1000 },
      stackRank: 4,
    },
  ];

  const out = upgrade(input);

  assert.equal(out.length, 4);
  assert.equal(out.filter((x) => x.key === 'note-1').length, 2);
  assert.equal(out.filter((x) => x.key === 'note-2').length, 2);

  const ids = out.map((x) => x.id);
  assert.equal(new Set(ids).size, 4);
  assert.ok(ids.every((id) => typeof id === 'string' && id.length > 0));

  for (const x of out.filter((y) => y.id !== 'explicit-1')) {
    assert.equal(x.scope, 'archive');
    assert.deepEqual(x.origin, { key: x.key, createdAt: null });
    assert.ok(Number.isInteger(x.stackRank) && x.stackRank >= 0);
  }

  const explicit = out.find((x) => x.id === 'explicit-1');
  assert.equal(explicit.scope, 'flow');
  assert.deepEqual(explicit.origin, { key: 'note-0', createdAt: 1000 });
  assert.equal(explicit.stackRank, 4);
  assert.equal(explicit.label, 'D');
  assert.equal(explicit.color, '#222222');

  const top = stackAt(out, 'note-1');
  assert.equal(top[0].label, 'B');
  assert.equal(top[0].stackRank, 1);

  const again = upgrade(JSON.parse(JSON.stringify(input)));
  assert.deepEqual(again.map((x) => x.id), ids);
  assert.deepEqual(again.map((x) => x.stackRank), out.map((x) => x.stackRank));
});

test('upgrade rejects duplicate ids and malformed existing origin, scope, or stackRank', () => {
  assert.throws(
    () => upgrade([
      { key: 'a', label: 'A', color: '#fff', main: true, id: 'dup' },
      { key: 'b', label: 'B', color: '#000', main: false, id: 'dup' },
    ]),
    /duplicate id/,
  );

  assert.throws(
    () => upgrade([{ key: 'a', label: 'A', color: '#fff', main: true, scope: 5 }]),
    /malformed scope/,
  );

  assert.throws(
    () => upgrade([{ key: 'a', label: 'A', color: '#fff', main: true, origin: { createdAt: null } }]),
    /malformed origin/,
  );

  assert.throws(
    () => upgrade([{ key: 'a', label: 'A', color: '#fff', main: true, stackRank: -1 }]),
    /malformed stackRank/,
  );
});

test('transfer moves one sticker to the top of the target stack (3+1 -> 2+2)', () => {
  const items = upgrade([
    { key: 'A', label: 'a1', color: '#000000', main: true },
    { key: 'A', label: 'a2', color: '#111111', main: false },
    { key: 'A', label: 'a3', color: '#222222', main: false },
    { key: 'B', label: 'b1', color: '#333333', main: true },
  ]);

  assert.equal(stackAt(items, 'A').length, 3);
  assert.equal(stackAt(items, 'B').length, 1);

  const movedId = items[0].id;
  const originBefore = { ...items[0].origin };
  assert.throws(()=>upgrade([{...items[0],scope:'unknown'}]),/scope/);
  const scopeBefore = items[0].scope;
  const colorBefore = items[0].color;

  const moved = transfer(items, movedId, 'B');

  assert.equal(moved.id, movedId);
  assert.equal(moved.key, 'B');
  assert.deepEqual(moved.origin, originBefore);
  assert.equal(moved.scope, scopeBefore);
  assert.equal(moved.color, colorBefore);
  assert.equal(items[0].id, movedId);

  assert.equal(stackAt(items, 'A').length, 2);
  assert.equal(stackAt(items, 'B').length, 2);

  const bStack = stackAt(items, 'B');
  assert.equal(bStack[0].id, movedId);
  assert.equal(bStack[0].stackRank, 1);
});

test('снятый стикер хранится отдельно от стопки и снова прикрепляется с тем же ID', () => {
  const items = upgrade([{key:'note:one',id:'base'}, {key:'note:one',id:'top',detached:true}]);
  assert.deepEqual(stackAt(items,'note:one').map(p=>p.id),['base']);
  transfer(items,'top','note:two');
  assert.equal(stackAt(items,'note:two')[0].id,'top');
  assert.equal(items[1].origin.key,'note:one');
});
