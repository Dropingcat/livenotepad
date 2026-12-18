import test from 'node:test';
import assert from 'node:assert/strict';
import {mod,withHarness,DAY,NOW,count,order} from '../helpers/target.mjs';

test('1.1 BOOT-01 storage getter throws SecurityError', async () => {
  const {getSafeStorage} = await mod('www/js/storage/safe-storage.js');
  const host = {get localStorage(){throw new DOMException('denied','SecurityError');}};
  const storage = getSafeStorage(host);
  // Contract: null denotes unavailable storage; consumers use defaults.
  assert.equal(storage,null);
  const available = {getItem:()=>null};
  assert.equal(getSafeStorage({localStorage:available}),available);
});
test('1.1 BOOT-01 failing storage operations do not stop durable notes', async t => {
  const h=await withHarness(t,{storageFault:'operations'});
  await h.start();
  assert.equal(await h.status(),'DEGRADED');
  await h.addNote({id:'durable',text:'durable note'});
  assert.ok((await h.snapshot()).notes.some(n=>n.text==='durable note'));
  order(await h.events(),'BOOT_START','STORAGE_READY','FIRST_RENDER');
});
test('1.1 BOOT-02 import rejection reaches early diagnostics', async t=>{
  const h=await withHarness(t,{importFault:true});
  await assert.rejects(h.start());
  const events=await h.events();
  order(events,'BOOT_START','BOOT_FAILED');
  assert.equal(count(events,'APP_READY'),0);
  assert.equal(await h.status(),'FAILED');
});
test('1.2 DB-02 decay: boundaries, repeatability, non-mutation, monotonicity', async()=>{
  const {getEffectiveEvidence}=await mod('www/js/idb.js');
  const {TUNING}=await mod('www/js/constants.js');
  const T=TUNING.DECAY_DAYS*DAY, A=TUNING.DECAY_AMOUNT;
  assert.ok(T>0 && A>0);
  const r=Object.freeze({evidence:10,baseEvidence:10,lastSeenAt:NOW});
  for(const [delta,want] of [[-1,10],[0,10],[T-1,10],[T,Math.max(0,10-A)],[2*T,Math.max(0,10-2*A)],[100*T,Math.max(0,10-100*A)]]){
    const a=getEffectiveEvidence(r,NOW+delta);
    assert.equal(a,want,`delta=${delta}`);
    for(let i=0;i<10;i++) assert.equal(getEffectiveEvidence(r,NOW+delta),a);
  }
  assert.equal(r.evidence,10); assert.equal(r.baseEvidence,10);
  for(let base=0;base<=30;base++){
    const row=Object.freeze({...r,evidence:base,baseEvidence:base});
    let prev=base;
    for(let i=0;i<40;i++){
      const val=getEffectiveEvidence(row,NOW+i*T);
      assert.ok(Number.isFinite(val)&&val>=0&&val<=prev); prev=val;
    }
  }
});
test('1.2 DB-02 legacy evidence and timestamp zero',async()=>{
  const {getEffectiveEvidence}=await mod('www/js/idb.js');
  const {TUNING}=await mod('www/js/constants.js');
  assert.equal(getEffectiveEvidence({evidence:10,lastSeenAt:0},TUNING.DECAY_DAYS*DAY),Math.max(0,10-TUNING.DECAY_AMOUNT));
});
test('1.2 DB-02 ten reads preserve persistent evidence; correction changes it', async t=>{
  const h=await withHarness(t,{now:NOW});
  await h.start(); await h.seedEvidence({word:'alpha',branch:'rabota',evidence:10,baseEvidence:10,lastSeenAt:NOW-65*DAY});
  const before=await h.snapshot(); const writes=await h.writes();
  for(let i=0;i<10;i++) await h.loadNotes();
  assert.deepEqual((await h.snapshot()).evidence,before.evidence);
  assert.deepEqual(await h.writes(),writes,'read path wrote to storage');
  await h.correctEvidence('alpha','rabota');
  assert.notDeepEqual((await h.snapshot()).evidence,before.evidence,'positive control: correction must update evidence');
});
test('1.3 DB-03 aborted migration rolls back records AND marker; retry succeeds',async t=>{
  const h=await withHarness(t,{fixture:'mojibake'});
  const before=await h.snapshot();
  await assert.rejects(h.repair({abortAfterWrites:1}));
  assert.deepEqual(await h.snapshot(),before);
  assert.equal(count(await h.events(),'MIGRATION_COMPLETE'),0);
  await h.repair();
  const after=await h.snapshot();
  assert.equal(after.meta.repairSeen,true);
  assert.equal(after.notes.find(n=>n.id==='broken-1').text,'Привет');
  assert.equal(after.notes.find(n=>n.id==='clean-1').text,'Нормальный текст');
  assert.deepEqual(await h.ramNotes(),after.notes);
  await h.repair(); assert.deepEqual(await h.snapshot(),after);
  assert.equal(count(await h.events(),'MIGRATION_COMPLETE'),1);
});
test('1.3 DB-04 repaired note cannot be overwritten by stale RAM',async t=>{
  const h=await withHarness(t,{fixture:'mojibake'});
  await h.start();
  await h.patchNote('broken-1',{completedAt:NOW});
  const note=(await h.snapshot()).notes.find(n=>n.id==='broken-1');
  assert.equal(note.text,'Привет'); assert.equal(note.completedAt,NOW);
});
