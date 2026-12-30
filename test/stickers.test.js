import test from 'node:test';
import assert from 'node:assert/strict';
import { moveMain, dateKey, parseStickers, noteSlip, pageAfterSwipe } from '../www/js/stickers.js';

test('главные стикеры переставляются без изменения остальных позиций', () => {
  const list = ['a','b','c','d'].map(key=>({key,main:key!=='b'}));
  const moved = moveMain(list,'a','d');
  assert.deepEqual(moved.map(x=>x.key),['c','b','d','a']);
  assert.deepEqual(moveMain(moved,'a','c'),list);
  assert.deepEqual(moveMain(list,'b','a'),list);
  assert.deepEqual(moveMain(list,'missing','a'),list);
  assert.equal(list[0].key,'a');
});

test('ключи дат включают местный год и не зависят от часа', () => {
  const ms = new Date(2026,0,1,0,5).getTime();
  assert.equal(dateKey(ms),'day:2026-01-01');
  assert.equal(dateKey(ms,true),'month:2026-01');
  assert.equal(dateKey(ms-600000,true),'month:2025-12');
});

test('повреждённая память, повтор цели и HTML в подписи', () => {
  const s={key:'note:a',label:'<img src=x>',color:0,main:true};
  assert.deepEqual(parseStickers('{'),[]);
  assert.deepEqual(parseStickers('{}'),[]);
  assert.deepEqual(parseStickers(JSON.stringify([null,s,s,{...s,color:9,key:'note:b'}])),[s]);
  assert.doesNotMatch(noteSlip(s),/<img/);
  assert.match(noteSlip(s),/&lt;img/);
});

test('Стопка листается строго на одну позицию, не зацикливается и игнорирует дрожание', () => {
  assert.equal(pageAfterSwipe(0,4,-180,3),1)
  assert.equal(pageAfterSwipe(2,4,44,10),1)
  assert.equal(pageAfterSwipe(0,4,80,0),0)
  assert.equal(pageAfterSwipe(3,4,-80,2),3)
  assert.equal(pageAfterSwipe(1,4,43,0),1)
  assert.equal(pageAfterSwipe(1,4,64,50),1)
  assert.equal(pageAfterSwipe(0,1,-100,0),0)
})
