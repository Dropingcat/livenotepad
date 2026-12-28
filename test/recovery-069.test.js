import test from 'node:test';
import assert from 'node:assert/strict';
import { installMirror } from '../www/js/prefs-store.js';
import * as drafts from '../www/js/draft-store.js';

test('B1 native commits preserve the last acknowledged value', async () => {
  const saved=[];
  const native={async set({value}) { if(value==='first') await new Promise(r=>setTimeout(r,20)); saved.push(value); }};
  const mirror=installMirror({local:{setItem(){}},native});
  await Promise.all(['first','last'].map(v=>mirror.setItem('livenotepad.paper',v)));
  assert.deepEqual(saved,['first','last']);
});
test('B1 stale draft writer does not replace newer text',()=>{
  let value=null;
  const store={getItem:()=>value,setItem:(k,v)=>{value=v},removeItem:()=>{value=null}};
  const first=drafts.draftWriter(store), second=drafts.draftWriter(store);
  assert.equal(first('new'),true);
  assert.equal(second('stale'),false);
  assert.equal(second(''),false);
  assert.equal(drafts.loadDraft(store),'new');
});
