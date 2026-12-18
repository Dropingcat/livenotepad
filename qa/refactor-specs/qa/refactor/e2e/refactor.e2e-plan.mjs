import {test,expect} from '@playwright/test';
const phase=Number(process.env.LN_PHASE||4);
const url=process.env.LN_URL||'http://127.0.0.1:4173/';
const ready=async page=>{
  await expect.poll(()=>page.evaluate(()=>window.__LN_TEST__?.status()),{timeout:15000}).toMatch(/^(READY|DEGRADED)$/);
};
const invoke=(page,method,...args)=>page.evaluate(async ({method,args})=>{
  const bridge=window.__LN_TEST__; if(!bridge||typeof bridge[method]!=='function') throw Error(`Missing real test bridge method: ${method}`);
  return bridge[method](...args);
},{method,args});
const errors=page=>{const out=[];page.on('pageerror',e=>out.push(e.message));return out;};
test('P1 cold boot + durable note after reload',async({page})=>{
  const err=errors(page);await page.goto(url);await ready(page);
  await invoke(page,'addNote',{id:'e2e-note',text:'E2E durable note'});
  await expect(page.getByText('E2E durable note',{exact:true})).toBeVisible();
  await page.reload();await ready(page);await expect(page.getByText('E2E durable note',{exact:true})).toBeVisible();
  expect(err).toEqual([]);
});
test('P1 localStorage getter denial leaves real UI usable',async({page})=>{
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{configurable:true,get(){throw new DOMException('test denied','SecurityError');}}));
  await page.goto(url);await ready(page);expect(await invoke(page,'status')).toBe('DEGRADED');
  await invoke(page,'addNote',{id:'denied',text:'Stored without localStorage'});
  await page.reload();await ready(page);await expect(page.getByText('Stored without localStorage',{exact:true})).toBeVisible();
});
test('P1 migration repair on reload persists and is visible',async({page})=>{
  await page.goto(url);await ready(page);await invoke(page,'prepareMojibakeFixture');
  await page.reload();await ready(page);
  await expect(page.getByText('Привет',{exact:true})).toBeVisible();
  expect((await invoke(page,'snapshot')).notes.find(n=>n.id==='broken-1').text).toBe('Привет');
  expect((await invoke(page,'events')).filter(e=>e.type==='MIGRATION_COMPLETE')).toHaveLength(1);
});
test('P2 early lifecycle storm / slow CPU / return to main',async({page})=>{
  test.skip(phase<2,'future phase');
  const err=errors(page);const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:6});
  await page.addInitScript(()=>{for(let i=0;i<20;i++)setTimeout(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('pageshow'));document.dispatchEvent(new Event('visibilitychange'));},i*20);});
  await page.goto(url);await ready(page);await invoke(page,'prepareBranchFixture');
  for(let i=0;i<8;i++){await invoke(page,'switchSheet','rabota');await invoke(page,'switchSheet','main');}
  await invoke(page,'switchSheet','rabota');await invoke(page,'shiftSheet',-1);
  await expect.poll(()=>invoke(page,'activeSheet')).toBe('main');
  await expect(page.getByText('MAIN_SENTINEL',{exact:true})).toBeVisible();
  await expect(page.getByText('BRANCH_SENTINEL',{exact:true})).toHaveCount(0);
  expect((await invoke(page,'events')).filter(e=>e.type==='APP_START')).toHaveLength(1);expect(err).toEqual([]);
});
test('P3 technical rendering does not train; 1000-note timing sample',async({page},info)=>{
  test.skip(phase<3,'future phase');await page.goto(url);await ready(page);
  await invoke(page,'prepareLargeFixture',1000);const before=await invoke(page,'learningSnapshot');
  const times=[];for(let i=0;i<10;i++)times.push(await invoke(page,'measureLoadAndRenderMs'));
  expect(await invoke(page,'learningSnapshot')).toEqual(before);
  await info.attach('timings.json',{body:JSON.stringify({notes:1000,samplesMs:times}),contentType:'application/json'});
});
test('P4 installed offline warm boot uses coherent release',async({page,context})=>{
  test.skip(phase<4,'future phase');await page.goto(url);await ready(page);
  await page.evaluate(()=>navigator.serviceWorker.ready);
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
  await invoke(page,'addNote',{id:'offline',text:'Offline durable note'});
  const build=await invoke(page,'buildId');await context.setOffline(true);
  await page.reload();await ready(page);expect(await invoke(page,'buildId')).toBe(build);
  await expect(page.getByText('Offline durable note',{exact:true})).toBeVisible();
});
test('P4 update with live old client and interrupted new release',async({page,context,request})=>{
  test.skip(phase<4,'future phase');
  // Controller must switch real A/B served artifacts on same origin, not mock bridge answers.
  const control=process.env.LN_RELEASE_CONTROL;
  expect(control,'Set LN_RELEASE_CONTROL to upgrade fixture controller URL').toBeTruthy();
  const set=async state=>{const r=await request.post(control,{data:{state}});expect(r.ok()).toBe(true);};
  await set('A');await page.goto(url);await ready(page);await page.evaluate(()=>navigator.serviceWorker.ready);
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
  const a=await invoke(page,'buildId');await invoke(page,'addNote',{id:'upgrade',text:'Upgrade survives'});
  await set('B-broken');await invoke(page,'checkForUpdate');
  const second=await context.newPage();await second.goto(url);await ready(second);expect(await invoke(second,'buildId')).toBe(a);
  await set('B');await invoke(second,'checkForUpdate');await invoke(second,'acceptUpdate');
  await expect.poll(async()=>{try{return await invoke(second,'buildId');}catch{return a;}},{timeout:20000}).not.toBe(a);
  await expect(second.getByText('Upgrade survives',{exact:true})).toBeVisible();
  // Old client may remain on A or be deliberately reloaded onto B, but may not mix assets.
  for(const p of [page,second]){await ready(p);expect(await invoke(p,'loadedBuildIds')).toEqual([await invoke(p,'buildId')]);}
});
