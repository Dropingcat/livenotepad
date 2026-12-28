import test from 'node:test';
import assert from 'node:assert/strict';
import { profile, scopeCache } from '../www/js/cloud-profile.js';

test('profile sanitizes to model and temperature only', () => {
  assert.deepEqual(
    profile({ model: 'gpt-4o-mini', temperature: 0.7, apiKey: 'sekret' }),
    { model: 'gpt-4o-mini', temperature: 0.7 }
  );
  assert.deepEqual(profile({ model: 'a_1/b-c.d', temperature: 0 }), { model: 'a_1/b-c.d', temperature: 0 });
  assert.deepEqual(profile({ model: 'x', temperature: 2 }), { model: 'x', temperature: 2 });
});

test('profile rejects invalid model and temperature', () => {
  for (const model of ['', '..', '../x', '/abs', 'a b', 'x'.repeat(121), null, undefined]) {
    assert.throws(() => profile({ model, temperature: 0.5 }), TypeError);
  }
  for (const temperature of [null, undefined, '', '0.5', NaN, Infinity, -0.1, 2.1]) {
    assert.throws(() => profile({ model: 'ok', temperature }), TypeError);
  }
});

test('scopeCache namespaces by model, temperature and role', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  const same = scopeCache(storage, { model: 'm', temperature: 0.5 }, 'user');
  const otherRole = scopeCache(storage, { model: 'm', temperature: 0.5 }, 'assistant');
  const otherModel = scopeCache(storage, { model: 'n', temperature: 0.5 }, 'user');
  same.setItem('k', 'v');
  assert.equal(same.getItem('k'), 'v');
  assert.equal(otherRole.getItem('k'), null);
  assert.equal(otherModel.getItem('k'), null);
  same.removeItem('k');
  assert.equal(same.getItem('k'), null);
});
