import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'http://127.0.0.1:18761/';
const PROFILE = resolve('E:/repo_code/projects/livenotepad/.opencode', '.tmp', 'qa-probe2-profile');
const PORT = 9229;
let chrome = null, ws = null;
const handlers = new Map();
function cdp(method, params) { return new Promise((res, rej) => { const id = Math.floor(Math.random() * 1e9); const t = setTimeout(() => { handlers.delete(id); rej(new Error('CDP ' + method)); }, 20000); handlers.set(id, { res, rej, t, method }); try { ws.send(JSON.stringify({ id, method, params: params || {} })); } catch (e) { clearTimeout(t); handlers.delete(id); rej(e); } }); }
function js(expr) { return cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); }
function val(r) { try { return r && r.result && r.result.value !== undefined ? r.result.value : r.result; } catch { return null; } }
function wait(ms) { return new Promise(r => setTimeout(r, ms)); }
async function main() {
  await mkdir(PROFILE, { recursive: true });
  chrome = spawn(CHROME, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--remote-debugging-port=' + PORT, '--user-data-dir=' + PROFILE, '--no-sandbox', '--disable-gpu', '--window-size=1280,800'], { detached: true });
  let bug = null;
  for (let i = 0; i < 60 && !bug; i++) { try { const r = await fetch('http://127.0.0.1:' + PORT + '/json/version'); const d = await r.json(); if (d.webSocketDebuggerUrl) bug = d.webSocketDebuggerUrl; } catch {} if (!bug) await wait(500); }
  if (!bug) { console.error('CDP_NA'); process.exit(2); }
  const listRes = await fetch('http://127.0.0.1:' + PORT + '/json/list');
  const listJson = await listRes.json();
  const page = listJson.find(x => x.type === 'page') || listJson[0];
  ws = new WebSocket(page.webSocketDebuggerUrl || bug);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws')); });
  ws.onmessage = ev => { try { const m = JSON.parse(ev.data); const h = handlers.get(m.id); if (!h) return; clearTimeout(h.t); handlers.delete(m.id); if (m.error) h.rej(new Error(m.error.message)); else h.res(m.result); } catch {} };
  await cdp('Page.enable', {});
  await cdp('Page.navigate', { url: URL });
  await wait(1400);
  console.log('URL|' + val(await js("location.href")) + '|loaded|' + val(await js("document.readyState")));
  const r1 = await js("JSON.stringify({draft:document.querySelector('#draft')?.value.length,notes:document.querySelectorAll('#list .note[data-id]').length,capsules:document.querySelectorAll('#list .capsule').length})");
  console.log('STATE0|' + JSON.stringify(val(r1)));
  const insExpr = "(async()=>{const db=await new Promise(r=>indexedDB.open('livenotepad').onsuccess=e=>r(e.target.result)));const tx=db.transaction('notes','readwrite'),st=tx.objectStore('notes');const put=(b,n)=>{for(let i=0;i<n;i++)st.put({id:'lnV7'+b+i,branch:b,text:'LN-V7 '+b+' '+i,createdAt:Date.now()+i,completedAt:null,deletedAt:null,dueAt:null,weight:0})};put('rabota',7);put('byt',7);put('',1);await new Promise(r=>tx.oncomplete=r);db.close();return 'inserted 15'})()";
  const ins = val(await js(insExpr));
  console.log('INSERT|type=' + (typeof ins) + '|val=' + JSON.stringify(ins));
  await cdp('Page.reload', { ignoreCache: true }); await wait(1400);
  const r2 = await js("JSON.stringify({notes:document.querySelectorAll('#list .note[data-id]').length,capsules:document.querySelectorAll('#list .capsule').length,empty:document.querySelector('#list .empty')?.textContent||''})");
  console.log('AFTER_RELOAD|' + JSON.stringify(val(r2)));
  const idbExpr = "(async()=>{const db=await new Promise(r=>indexedDB.open('livenotepad').onsuccess=e=>r(e.target.result)));const c=await new Promise(r=>db.transaction('notes').objectStore('notes').count().onsuccess=e=>r(e.target.result));db.close();return c})()";
  const idb = val(await js(idbExpr));
  console.log('IDB_COUNT|type=' + (typeof idb) + '|val=' + JSON.stringify(idb));
  let seen = 0;
  for (let i = 0; i < 6 && !(seen > 0); i++) { await wait(500); const c = val(await js("document.querySelectorAll('#list .capsule').length")); if (typeof c === 'number') seen = c; }
  console.log('POLL_CAPS|seen=' + seen);
  const clExpr = "(async()=>{const db=await new Promise(r=>indexedDB.open('livenotepad').onsuccess=e=>r(e.target.result)));const tx=db.transaction('notes','readwrite'),st=tx.objectStore('notes');const all=await new Promise(r=>st.getAll().onsuccess=e=>r(e.target.result));const mine=all.filter(n=>n.id&&String(n.id).startsWith('lnV7'));mine.forEach(n=>st.delete(n.id));await new Promise(r=>tx.oncomplete=r);const after=await new Promise(r=>db.transaction('notes').objectStore('notes').count().onsuccess=e=>r(e.target.result));db.close();return mine.length+' my-rows removed, '+after+' remain'})()";
  const cl = val(await js(clExpr));
  console.log('CLEANUP|type=' + (typeof cl) + '|val=' + JSON.stringify(cl));
  if (chrome && !chrome.killed) chrome.kill();
  console.log('QA_PROBE2_DONE');
}
main().catch(e => { console.error('QA_PROBE2_FAIL', e.message); try { if (chrome && !chrome.killed) chrome.kill(); } catch {} process.exit(1); });
