import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
export const root = resolve(process.env.LN_ROOT || process.cwd());
export async function mod(relative) {
  return import(pathToFileURL(resolve(root, relative)).href);
}
export async function harness(options = {}) {
  const { createHarness } = await mod(process.env.LN_ADAPTER || 'qa/refactor/adapter.mjs');
  assert.equal(typeof createHarness, 'function', 'Export createHarness(options)');
  return createHarness(options);
}
export async function withHarness(t, options = {}) {
  const h = await harness(options);
  assert.equal(typeof h.dispose, 'function');
  t.after(() => h.dispose());
  return h;
}
export function deferred() {
  let resolve, reject;
  const promise = new Promise((a,b) => {resolve=a; reject=b;});
  return {promise,resolve,reject};
}
export const DAY = 86400000;
export const NOW = Date.UTC(2026, 0, 1);
export function count(events, type) { return events.filter(e => e.type === type).length; }
export function order(events, ...names) {
  let prev = -1;
  for (const n of names) {const i = events.findIndex(e => e.type === n); assert.ok(i > prev, `Missing/out-of-order ${n}: ${JSON.stringify(events)}`); prev=i;}
}
