import test from 'node:test';
import assert from 'node:assert/strict';
import { PhraseBook } from '../www/js/phrase-book.js';

const KEY = 'livenotepad.phrases.v1';

function storage(initial) {
  const data = new Map(initial === undefined ? [] : [[KEY, initial]]);
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, v); },
    removeItem: (k) => { data.delete(k); },
    get value() { return data.get(KEY) ?? null; },
  };
}

test('match normalizes text and returns the exact branch', () => {
  const pb = new PhraseBook(storage());
  pb.remember('  Tomorrow   Physician  ', 'phys');
  assert.equal(pb.match('tomorrow physician'), 'phys');
  assert.deepEqual(pb.list(), [['tomorrow physician', 'phys']]);
  pb.forget('tomorrow physician');
  assert.equal(pb.match('tomorrow physician'), null);
});

test('distinct phrases never collide and no substring matches', () => {
  const pb = new PhraseBook(storage());
  pb.remember('tomorrow physician', 'phys');
  pb.remember('tomorrow report', 'rep');
  assert.equal(pb.match('tomorrow report'), 'rep');
  assert.equal(pb.match('tomorrow physician'), 'phys');
  assert.equal(pb.match('tomorrow'), null);
});

test('malformed storage is never overwritten and writes throw', () => {
  const s = storage('{broken');
  const pb = new PhraseBook(s);
  assert.throws(() => pb.remember('x', 'y'), /malformed/);
  assert.equal(s.value, '{broken');
});
