import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('overdue note text can shrink and wrap while the deadline stays on one line', () => {
  const html = readFileSync('www/index.html', 'utf8');
  const text = html.match(/\.overdue-item \.note-text\s*\{([^}]*)}/)?.[1] ?? '';
  assert.match(text, /min-width:\s*0/);
  assert.match(text, /overflow-wrap:\s*anywhere/);
  const labels = [...html.matchAll(/\.overdue-item \.due-label\s*\{([^}]*)}/g)];
  assert.equal(labels.length, 1);
  assert.match(labels[0][1], /flex-shrink:\s*0/);
  assert.match(labels[0][1], /white-space:\s*nowrap/);
});
