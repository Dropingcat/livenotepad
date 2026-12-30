import test from 'node:test';
import assert from 'node:assert/strict';
import { branchLabel } from '../www/js/branch-label.js';
import { BRANCHES } from '../www/js/constants.js';

const KNOWN = Object.keys(BRANCHES);

test('known keys render safe label spans', () => {
  for (const key of KNOWN) {
    const html = branchLabel({ branch: key, importance: 0 });
    assert.ok(html.includes(`branch-label-${key}`), key);
    const name = BRANCHES[key].name;
    assert.ok(html.includes(`</svg>${name[0].toUpperCase() + name.slice(1)}</span>`), key);
    assert.ok(!html.includes('<script'), key);
  }
});

test('unknown key returns no branch label', () => {
  const html = branchLabel({ branch: 'hacker', importance: 0 });
  assert.ok(!html.includes('branch-label'));
});

test('priority star appends when importance > 0', () => {
  const html = branchLabel({ branch: 'rabota', importance: 1 });
  assert.ok(html.includes('<span class="priority-star" aria-label="Важно">★</span>'));
});

test('priority star appends even for unknown branch', () => {
  const html = branchLabel({ branch: 'nope', importance: 2 });
  assert.ok(html.includes('priority-star'));
  assert.ok(!html.includes('branch-label'));
});

test('never interpolates user text', () => {
  const html = branchLabel({ branch: '<img src=x onerror=alert(1)>', importance: 0 });
  assert.ok(!html.includes('<img'));
});
