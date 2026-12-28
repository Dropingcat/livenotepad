import test from 'node:test'
import assert from 'node:assert/strict'
import { preferences, paperRow } from '../www/js/paper.js'
import { renderNoteRow } from '../www/js/render-note-row.js'

test('paper settings keep the system default and validate saved data', () => {
  assert.deepEqual(preferences({theme:'other',dots:1}), {theme:'auto',dots:false,large:false})
  assert.equal(preferences({theme:'cream',large:true}).large,true)
})

test('all note views retain ink, branch and importance without inserting markup from notes', () => {
  for (const variant of ['sheet','overdue','capsule']) {
    const row = renderNoteRow({text:'<b>',branch:'rabota',importance:1,ink:[[1,2,'sun']]},{variant,paperRow})
    assert.ok(row.includes('&lt;<mark class="sun">b</mark>&gt;'))
    assert.match(row,/branch-label-rabota/)
    assert.match(row,/priority-star/)
  }
})
