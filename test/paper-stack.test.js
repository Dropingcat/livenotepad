import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedStickers,parseStickers,withStickers,stickerSnapshot} from '../www/js/stickers.js';
const v1={key:'note:n',label:'a',main:false,color:1};
const two=['a','b'].map((id,stackRank)=>({...v1,id,stackRank,scope:'flow',origin:{key:v1.key,createdAt:1}}));
test('B3 restore same target and reject conflicting id',()=>{
  assert.deepEqual(checkedStickers(two,[{id:'n'}]),two);
  assert.throws(()=>checkedStickers([two[0],{...two[1],id:'a'}],[{id:'n'}]));
  assert.equal(parseStickers(JSON.stringify(two)).length,2);
});
test('B3 legacy migration, independent merge, rollback', async()=>{
  const data=new Map([['livenotepad.stickers.v1',JSON.stringify([v1])]]);
  globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const snapshot=()=>stickerSnapshot([{id:'n'}]);
  const first=snapshot();
  assert.ok(first[0].id);
  await assert.rejects(withStickers(two,()=>Promise.reject(Error('stop')),true));
  assert.deepEqual(snapshot(),first);
  await withStickers(two,()=>{},true);
  await withStickers(two,()=>{},true);
  assert.equal(snapshot().length,3);
  await assert.rejects(withStickers([{...two[0],label:'conflict'}],()=>{},true));
  assert.equal(data.get('livenotepad.stickers.v1'),JSON.stringify([v1]));
});
