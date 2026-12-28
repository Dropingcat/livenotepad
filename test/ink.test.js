import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paint, inkText } from '../www/js/ink.js'
import { applyTextEdit } from '../www/js/note-edit.js'

test('overlapping ink, partial erasure and safe plain text', () => {
  const base = paint([], 0, 5, 'sun')
  const two = paint(base, 1, 4, 'mint')
  assert.deepEqual(paint(two, 2, 5, ''), [[0,1,'sun'],[1,2,'mint']])
  assert.deepEqual(paint(two, 1, 4, 'sun'), base)
  assert.equal(inkText('<&>', [[0,1,'sun'],[1,3,'bad']]), '<mark class="sun">&lt;</mark>&amp;&gt;')
})

test('editing shifts surviving marks and removes deleted words', () => {
  const n = { text: 'мой отчёт', ink: [[4,9,'rose']] }
  assert.deepEqual(applyTextEdit(n,'вот мой отчёт').ink, [[8,13,'rose']])
  assert.deepEqual(applyTextEdit(n,'мой план').ink, [])
  assert.deepEqual(n.ink, [[4,9,'rose']])
})
