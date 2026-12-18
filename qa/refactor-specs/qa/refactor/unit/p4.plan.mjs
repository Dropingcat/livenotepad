import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {root,withHarness} from '../helpers/target.mjs';
import {swHarness} from '../helpers/sw-vm.mjs';
import {verifyRelease} from '../../../scripts/refactor/check-release.mjs';
const source=()=>readFile(resolve(root,'www/sw.js'),'utf8');
for(const status of [404,503]) test(`4.1 SW-03 HTTP ${status}: no cache poison, valid cached response`,async()=>{
  const sw=swHarness(await source(),{network:async()=>new Response('bad',{status}),cached:new Response('old release')});
  const {value}=await sw.fetch(); assert.equal(value.status,200); assert.equal(await value.text(),'old release'); assert.equal(sw.puts.length,0);
});
test('4.1 SW-04 offline and cache miss returns explicit response',async()=>{
  const sw=swHarness(await source(),{network:async()=>{throw new Error('offline');}});
  const {value}=await sw.fetch(); assert.ok(value.status>=400); assert.equal(sw.puts.length,0);
});
test('4.1 SW-04 writes, if any, are lifetime-bound',async()=>{
  const sw=swHarness(await source(),{network:async()=>new Response('valid')});
  const {value,waitCount}=await sw.fetch(); assert.equal(value.status,200);
  // Immutable release assets may deliberately bypass runtime cache writes.
  if(sw.puts.length) assert.ok(waitCount>0,'unbound async cache write');
});
test('4.1 SW-02 one registration despite concurrent callers',async t=>{
  const h=await withHarness(t,{serviceWorkerMock:true});
  await Promise.all([h.registerSW(),h.registerSW(),h.registerSW()]);
  assert.equal(await h.registrationCount(),1);
});
test('4.2 ARCH-03 published manifest hashes and coverage',async()=>{
  await verifyRelease(resolve(root,'www'));
});
