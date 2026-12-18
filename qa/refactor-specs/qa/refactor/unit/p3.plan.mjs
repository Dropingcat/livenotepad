import test from 'node:test';
import assert from 'node:assert/strict';
import {withHarness,mod,NOW} from '../helpers/target.mjs';

test('3.1 ARCH-01 state store patch/reset and independent instances',async()=>{
  const {createStateStore}=await mod('www/js/runtime/state-store.js');
  const a=createStateStore({activeSheet:'main',notes:[]});
  const b=createStateStore({activeSheet:'main',notes:[]});
  a.setState({activeSheet:'rabota'});
  assert.deepEqual(a.getState(),{activeSheet:'rabota',notes:[]});
  assert.equal(b.getState().activeSheet,'main');
  a.reset(); assert.deepEqual(a.getState(),b.getState());
});
test('3.1 ARCH-01 reads never write, maintenance changes eligible records once',async t=>{
  const h=await withHarness(t,{fixture:'maintenance',now:NOW}); await h.start();
  const before=await h.snapshot(), writes=await h.writes();
  for(let i=0;i<10;i++) await h.loadNotes();
  assert.deepEqual(await h.snapshot(),before);
  assert.deepEqual(await h.writes(),writes);
  await h.runMaintenance(NOW);
  const after=await h.snapshot();
  assert.notDeepEqual(after,before,'positive control: fixture must contain eligible expired records');
  assert.deepEqual(after.evidence,before.evidence,'pure decay must not overwrite base evidence');
  await h.runMaintenance(NOW); assert.deepEqual(await h.snapshot(),after);
});
test('3.2 ARCH-02 100 technical renders cannot train model',async t=>{
  const h=await withHarness(t,{now:NOW}); await h.start();
  const before=await h.learningSnapshot();
  for(let i=0;i<100;i++) await h.render();
  assert.deepEqual(await h.learningSnapshot(),before);
});
test('3.2 ARCH-02 identical user history gives identical learning despite render schedule',async t=>{
  const a=await withHarness(t,{now:NOW,randomSeed:42});
  const b=await withHarness(t,{now:NOW,randomSeed:42});
  await a.start(); await b.start();
  const before=await a.learningSnapshot();
  assert.deepEqual(before,await b.learningSnapshot());
  for(const h of [a,b]){
    await h.addNote({id:'n1',text:'alpha'});
    if(h===b) for(let i=0;i<30;i++) await h.render();
    await h.correctBranch('n1','rabota');
    if(h===b) for(let i=0;i<30;i++) await h.render();
    await h.toggleComplete('n1');
  }
  const actual=await a.learningSnapshot();
  assert.notDeepEqual(actual,before,'learning cannot be removed to pass the invariant');
  assert.deepEqual(actual,await b.learningSnapshot());
});
