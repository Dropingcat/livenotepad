import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const appPath = join(process.cwd(), 'www', 'js', 'app.js');
const bs = String.fromCharCode(92);
const lfGuard = "e.key === 'Enter' || e.key === '" + bs + "n') && !e.shiftKey";

test('app.js: module imports without a DOM', async () => {
  const mod = await import(new URL('www/js/app.js', new URL('..', import.meta.url)).href);
  assert.ok(mod, 'app.js module namespace resolves');
  assert.equal(mod.APP_VERSION, 'v0.51');
});

test('app.js: both keydown guards accept LF as Enter (single spot, no isPlatform)', () => {
  const src = readFileSync(appPath, 'utf8').replace(/\r/g, '');
  const lines = src.split('\n');
  const enterLines = lines.filter(l => l.includes("e.key === 'Enter'"));
  assert.equal(enterLines.length, 2, 'two keydown guards carry the Enter check (#draft + note-edit #ta)');
  assert.ok(enterLines.every(l => l.includes(lfGuard)), 'both guards normalize LF in the same condition');
  assert.ok(!src.includes('isPlatform'), 'core stays platform-branch-free (guardrail)');
});