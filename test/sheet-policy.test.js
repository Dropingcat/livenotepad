import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCollapseThreshold, partitionNotes } from '../www/js/sheet-policy.js';

const notes = (n) => Array.from({ length: n }, (_, i) => ({ id: `n${i}` }));

test('threshold: 0 -> 12', () => assert.equal(computeCollapseThreshold(0), 12));
test('threshold: 0.5 -> 8', () => assert.equal(computeCollapseThreshold(0.5), 8));
test('threshold: 1 -> 4', () => assert.equal(computeCollapseThreshold(1), 4));
test('threshold: NaN -> 8 (default 0.5)', () => assert.equal(computeCollapseThreshold(NaN), 8));
test('threshold: clips out of range', () => {
  assert.equal(computeCollapseThreshold(-5), 12);
  assert.equal(computeCollapseThreshold(5), 4);
});

test('partition: empty notes', () => {
  const r = partitionNotes([], { S_struct: 0.5 });
  assert.equal(r.surfaced.length, 0);
  assert.equal(r.hidden.length, 0);
  assert.equal(r.capsule, null);
});

test('partition: below threshold returns independent surfaced copy', () => {
  const list = notes(5);
  const r = partitionNotes(list, { S_struct: 0.5 });
  assert.equal(r.threshold, 8);
  assert.equal(r.surfaced.length, 5);
  assert.notEqual(r.surfaced, list);
  r.surfaced.push({ id: 'mutated' });
  assert.equal(list.length, 5);
  assert.equal(r.capsule, null);
});

test('partition: above threshold, all low salience -> capsule with all', () => {
  const r = partitionNotes(notes(10), { S_struct: 0.5, salienceFn: () => 0 });
  assert.equal(r.surfaced.length, 0);
  assert.equal(r.hidden.length, 10);
  assert.equal(r.capsule.count, 10);
});

test('partition: above threshold, all high salience -> no capsule', () => {
  const r = partitionNotes(notes(10), {
    S_struct: 0.5, thetaSurface: 1.5, salienceFn: () => 2,
  });
  assert.equal(r.surfaced.length, 10);
  assert.equal(r.capsule, null);
});

test('partition: mixed salience -> urgent surfaces', () => {
  const list = notes(10);
  const urgent = list[3];
  const r = partitionNotes(list, {
    S_struct: 0.5, thetaSurface: 1.5,
    salienceFn: (n) => (n === urgent ? 2 : 0),
  });
  assert.equal(r.surfaced.length, 1);
  assert.equal(r.surfaced[0], urgent);
  assert.equal(r.hidden.length, 9);
  assert.equal(r.capsule.count, 9);
});

test('partition: exactly at threshold triggers capsule logic', () => {
  const r = partitionNotes(notes(8), { S_struct: 0.5, salienceFn: () => 0 });
  assert.equal(r.threshold, 8);
  assert.equal(r.capsule.count, 8);
});

test('partition: preserves order of surfaced', () => {
  const list = notes(10);
  const r = partitionNotes(list, {
    S_struct: 0.5, thetaSurface: 1.5,
    salienceFn: (n) => (list.indexOf(n) % 2 === 0 ? 2 : 0),
  });
  const expected = list.filter((_, i) => i % 2 === 0);
  assert.deepEqual(r.surfaced, expected);
});