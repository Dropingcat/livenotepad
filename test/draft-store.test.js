import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DRAFT_KEY, loadDraft, saveDraft, clearDraft } from '../www/js/draft-store.js'

function storage() {
  const map = new Map()
  return {getItem:key=>map.get(key),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
}

test('draft preserves spaces and newlines, clearing removes the key',()=>{
  const local=storage()
  assert.equal(DRAFT_KEY,'livenotepad.draft.v1')
  assert.equal(loadDraft(local),'')
  assert.equal(saveDraft(local,'  текст\nлист  '),true)
  assert.equal(loadDraft(local),'  текст\nлист  ')
  assert.equal(saveDraft(local,' \n  '),true)
  assert.equal(local.getItem(DRAFT_KEY),undefined)
  saveDraft(local,'ещё')
  assert.equal(clearDraft(local),true)
  assert.equal(loadDraft(local),'')
})

test('draft ignores corrupt, non-string and excessively long data',()=>{
  const local=storage()
  for (const value of ['broken','{}','null','123','"   "']) {
    local.setItem(DRAFT_KEY,value)
    assert.equal(loadDraft(local),'')
  }
  local.setItem(DRAFT_KEY,JSON.stringify('Я'.repeat(100001)))
  assert.ok(loadDraft(local).length<=100000)
})

test('draft storage failures are non-fatal',()=>{
  const denied=()=>{throw Error('denied')}
  const local={getItem:denied,setItem:denied,removeItem:denied}
  assert.equal(loadDraft(local),'')
  assert.equal(saveDraft(local,'текст'),false)
  assert.equal(clearDraft(local),false)
})
