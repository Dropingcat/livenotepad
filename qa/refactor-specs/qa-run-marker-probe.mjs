import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'http://127.0.0.1:18761/';
const PROFILE = resolve('E:/repo_code/projects/livenotepad/.opencode', '.tmp', 'qa-run-marker-profile');
const PORT = 9228;
let chrome = null, ws = null;
const handlers = new Map();
function cdp(method, params) { return new Promise((res, rej) => { const id = Math.floor(Math.random() * 1e9); const t = setTimeout(() => { handlers.delete(id); console.error('ERR_CDP|' + method + '|timeout'); rej(new Error('CDP ' + method)); }, 20000); handlers.set(id, { res, rej, t, method }); try { ws.send(JSON.stringify({ id, method, params: params || {} })); } catch (e) { clearTimeout(t); handlers.delete(id); console.error('ERR_CDP|' + method + '|send ' + e.message); rej(e); } }); }
function js(expr) { return cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); }
function val(r) { try { return r && r.result && r.result.value !== undefined ? r.result.value : r.result; } catch { return null; } }
function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
const step = async (label, method, params) => { try { return await cdp(method, params); } catch (e) { console.error('ERR_STEP|' + label + '|' + method + '|' + e.message); throw e; } };
async function main() {
  await mkdir(PROFILE, { recursive: true });
  chrome = spawn(CHROME, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--remote-debugging-port=' + PORT, '--user-data-dir=' + PROFILE, '--no-sandbox', '--disable-gpu', '--window-size=1280,800'], { detached: true });
  chrome.on('error', e => console.error('chrome-spawn', e.message));
  let bug = null;
  for (let i = 0; i < 60 && !bug; i++) { try { const r = await fetch('http://127.0.0.1:' + PORT + '/json/version'); const d = await r.json(); if (d.webSocketDebuggerUrl) bug = d.webSocketDebuggerUrl; } catch {} if (!bug) await wait(500); }
  if (!bug) { console.error('CDP_NA'); process.exit(2); }
  const listRes = await fetch('http://127.0.0.1:' + PORT + '/json/list');
  const listJson = await listRes.json();
  const page = listJson.find(x => x.type === 'page') || listJson[0];
  const bws = page && page.webSocketDebuggerUrl ? page.webSocketDebuggerUrl : bug;
  ws = new WebSocket(bws);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws')); });
  ws.onmessage = ev => { try { const m = JSON.parse(ev.data); const h = handlers.get(m.id); if (!h) return; clearTimeout(h.t); handlers.delete(m.id); if (m.error) { console.error('ERR_CDP|' + (h.method || '?') + '|' + (m.error.message || 'err')); h.rej(new Error(m.error.message)); } else h.res(m.result); } catch {} };
  await step('page-enable', 'Page.enable', {});
  await step('navigate', 'Page.navigate', { url: URL });
  await wait(1400);
  const leafFacts = async () => val(await js("JSON.stringify([document.querySelectorAll('#list .capsule').length,document.querySelectorAll('#list .note[data-id]').length,document.querySelector('#list .empty')?.textContent||'',location.pathname])"));
  console.log('STEP0|' + val(await js("JSON.stringify([document.querySelector('#draft')?.value.length,document.querySelectorAll('#list .note[data-id]').length])")) + '|' + (await leafFacts()));
  const ins = val(await js("(async()=>{const db=await new Promise(r=>indexedDB.open('livenotepad').onsuccess=e=>r(e.target.result)));const tx=db.transaction('notes','readwrite'),st=tx.objectStore('notes');const put=(b,n)=>{for(let i=0;i<n;i++)st.put({id:'lnV7'+b+i,branch:b,text:'LN-V7 '+b+' '+i,createdAt:Date.now()+i,completedAt:null,deletedAt:null,dueAt:null,weight:0})};put('rabota',7);put('byt',7);put('',1);await new Promise(r=>tx.oncomplete=r);db.close();return 15})()"));
  console.log('INSERT|type=' + (typeof ins) + '|val=' + JSON.stringify(ins));
  await step('reload', 'Page.reload', { ignoreCache: true }); await wait(1400);
  const capFacts = async () => val(await js("(async()=>{const cs=[...document.querySelectorAll('#list .capsule')];return JSON.stringify([cs.length,cs.map(e=>e.dataset.branch),document.querySelectorAll('#list .capsule-body .capsule-note[data-id]').length,document.querySelector('#list .capsule:nth-child(1) .capsule-toggle')?(document.querySelector('#list .capsule:nth-child(1) .capsule-toggle').getAttribute('aria-expanded')||''):'',document.querySelector('#list .empty')?.textContent||''])})()"));
  const idbCount = async () => { const r = await js("(async()=>{const db=await new Promise(r=>indexedDB.open('livenotepad').onsuccess=e=>r(e.target.result)));const c=await new Promise(r=>db.transaction('notes').objectStore('notes').count().onsuccess=e=>r(e.target.result));db.close();return c})()"); return val(r); };
  let seen = 0;
  for (let i = 0; i < 6 && !(seen > 0); i++) { await wait(500); const c = val(await js("document.querySelectorAll('#list .capsule').length")); if (typeof c === 'number') seen = c; }
  const idbVal = await idbCount();
  console.log('STEP1|' + (await leafFacts()) + '|' + (await capFacts()) + '|idb=' + JSON.stringify(idbVal) + '|idbType=' + (typeof idbVal) + '|pollcaps=' + seen);
  const rows = val(await js("document.querySelectorAll('#list .capsule-body .capsule-note[data-id]').length"));
  if (rows > 0 && seen > 0) {
    await js("document.querySelector('#list .capsule .capsule-toggle').click()"); await wait(700);
    await js("document.querySelector('#list .capsule-body .capsule-note[data-id]').click()"); await wait(1300);
    const afterClose = val(await js("(async()=>{return JSON.stringify([document.querySelectorAll('#list .capsule').length,document.querySelectorAll('#list .capsule-body .capsule-note[data-id]').length,document.querySelector('#list .capsule:nth-child(1) .capsule-toggle')?(document.querySelector('#list .capsule:nth-child(1) .capsule-toggle').getAttribute('aria-expanded')||''):'',document.querySelector('#list .empty')?.textContent||''])})()"));
    console.log('STEP3|' + (await leafFacts()) + '|' + afterClose);
  } else {
    console.log('STEP3|SKIP rows=' + rows + ' seen=' + seen + '|' + (await leafFacts()) + '|' + (await capFacts()));
  }
  const cl = val(await js("(async()=>{const db=await new Promise(r=>indexedDB.open('livenotepad').onsuccess=e=>r(e.target.result)));const tx=db.transaction('notes','readwrite'),st=tx.objectStore('notes');const all=await new Promise(r=>st.getAll().onsuccess=e=>r(e.target.result));const mine=all.filter(n=>n.id&&String(n.id).startsWith('lnV7'));mine.forEach(n=>st.delete(n.id));await new Promise(r=>tx.oncomplete=r);const after=await new Promise(r=>db.transaction('notes').objectStore('notes').count().onsuccess=e=>r(e.target.result));db.close();return mine.length+' my-rows removed, '+after+' remain'})()"));
  console.log('CLEANUP|' + cl);
  if (chrome && !chrome.killed) chrome.kill();
  console.log('QA_RECIPE_DONE');
}
main().catch(e => { console.error('QA_RECIPE_FAIL', e.message); try { if (chrome && !chrome.killed) chrome.kill(); } catch {} process.exit(1); });