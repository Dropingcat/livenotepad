import { test } from 'node:test';
import assert from 'node:assert/strict';

const rootUrl = new URL('..', import.meta.url);

test('app.js: module imports without a DOM', async () => {
  const mod = await import(new URL('www/js/app.js', rootUrl).href);
  assert.ok(mod, 'app.js module namespace resolves');
  assert.equal(mod.APP_VERSION, 'v0.51');
});