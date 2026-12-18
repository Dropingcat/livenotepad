import test from 'node:test';
import assert from 'node:assert/strict';
import {mod,withHarness,deferred,count,order} from '../helpers/target.mjs';

test('2.1 UI-01 last requested render wins even if old result finishes last',async t=>{
  const h=await withHarness(t); await h.start();
  const a=deferred(),b=deferred();
  // The seam replaces only asynchronous model construction; actual renderer commits.
  const commits=await h.captureCommits();
  const r1=h.renderWith(a.promise); const r2=h.renderWith(b.promise);
  b.resolve({token:'NEW'}); await r2;
  a.resolve({token:'OLD'}); await r1;
  assert.deepEqual(await commits(),['NEW']);
});
test('2.2 INIT-01 lifecycle events before readiness cannot render',async t=>{
  const h=await withHarness(t); const blocked=deferred(),entered=deferred();
  await h.holdStorageOpen(blocked.promise,()=>entered.resolve());
  const boot=h.start();
  await entered.promise;
  for(const e of ['focus','pageshow','visibilitychange']) await h.emitLifecycle(e);
  assert.equal(await h.renderCount(),0);
  blocked.resolve(); await boot;
  const events=await h.events();
  order(events,'BOOT_START','STORAGE_READY','FIRST_RENDER','APP_READY');
  assert.equal(count(events,'APP_START'),1);
  assert.equal(events.find(e=>e.type==='APP_START').status,'ok');
  assert.ok(events.findIndex(e=>e.type==='APP_START')>events.findIndex(e=>e.type==='FIRST_RENDER'));
  await h.start(); assert.equal(count(await h.events(),'APP_READY'),1);
});
test('2.2 INIT-02 intentionally empty existing notebook stays empty',async t=>{
  const h=await withHarness(t,{fixture:'empty-existing'}); await h.start();
  assert.equal((await h.snapshot()).notes.length,0);
  await h.restart(); assert.equal((await h.snapshot()).notes.length,0);
});
test('2.2 INIT-02 first launch atomic under failure and concurrent attempts',async t=>{
  const h=await withHarness(t,{fixture:'new'});
  const before=await h.snapshot();
  await assert.rejects(h.seedFirstLaunch({abortAfterWrites:1}));
  assert.deepEqual(await h.snapshot(),before);
  await Promise.all([h.seedFirstLaunch(),h.seedFirstLaunch()]);
  const after=await h.snapshot();
  assert.equal(after.meta.firstLaunchCompleted,true);
  assert.equal(after.notes.length,5);
  assert.equal(new Set(after.notes.map(n=>n.id)).size,5);
  assert.ok(after.notes.every(n=>!n.text.includes('\uFFFD')));
  await h.seedFirstLaunch(); assert.deepEqual(await h.snapshot(),after);
});
test('2.2 INIT-03 failed initial render never reports success',async t=>{
  const h=await withHarness(t,{firstRenderFault:true}); await assert.rejects(h.start());
  const events=await h.events();
  assert.equal(count(events,'APP_READY'),0);
  assert.ok(!events.some(e=>e.type==='APP_START'&&e.status==='ok'));
  assert.equal(count(events,'BOOT_FAILED'),1);
});
test('2.3 UI-02 main identity and boundary navigation',async()=>{
  const {SHEET_MAIN,shiftSheet,resolveActiveSheet,computeSheets,filterBySheet}=await mod('www/js/sheets.js');
  assert.equal(SHEET_MAIN,'main');
  const sheets=[{key:'main'},{key:'rabota'},{key:'other'}];
  assert.equal(shiftSheet(sheets,'rabota',-1),'main');
  assert.equal(shiftSheet(sheets,'main',-1),'main');
  assert.equal(shiftSheet(sheets,'other',1),'other');
  assert.equal(resolveActiveSheet(sheets,'missing'),'main');
  assert.equal(resolveActiveSheet(sheets,null),'main'); // legacy ingress
  assert.equal(computeSheets([])[0].key,'main');
  const notes=[{id:1,branch:null},{id:2,branch:'rabota'}];
  assert.deepEqual(filterBySheet(notes,'main',['rabota']).map(n=>n.id),[1]);
});
