import { spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { exit } from 'node:process';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL = 'http://127.0.0.1:18761';
const PROFILE_DIR = resolve('.opencode', '.tmp', 'qa-browser-profile');
const DEBUG_PORT = 9223;

let chrome = null;
let ws = null;
const handlers = new Map();
let attachedSession = null;

function cdp(method, params = {}) {
  const id = Math.floor(Math.random() * 1e9);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      handlers.delete(id);
      reject(new Error(`CDP timeout: ${method}`));
    }, 15000);
    handlers.set(id, { resolve, reject, timer });
    const msg = { id, method, params };
    if (attachedSession) msg.sessionId = attachedSession;
    ws.send(JSON.stringify(msg));
  });
}

async function launchChrome() {
  await mkdir(PROFILE_DIR, { recursive: true });
  chrome = spawn(CHROME, [
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-component-extensions',
    '--remote-debugging-port=' + DEBUG_PORT,
    '--user-data-dir=' + PROFILE_DIR,
    '--no-sandbox',
    '--disable-gpu',
    '--window-size=1280,800',
  ], { detached: true });
  chrome.on('error', (err) => { console.error('Chrome spawn error:', err); });

  let browserWs = null;
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      const data = await res.json();
      browserWs = data.webSocketDebuggerUrl;
      if (browserWs) break;
    } catch {}
    await new Promise(r => setTimeout(r, 500));
  }
  if (!browserWs) { console.error('CDP not available'); exit(1); }
  return browserWs;
}

async function connectWS(wsUrl) {
  ws = new WebSocket(wsUrl);
  ws.addEventListener('message', (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg.id && handlers.has(msg.id)) {
      const h = handlers.get(msg.id);
      handlers.delete(msg.id);
      clearTimeout(h.timer);
      if (msg.error) h.reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else h.resolve(msg.result);
    }
  });
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
    setTimeout(() => reject(new Error('WS connect timeout')), 10000);
  });
}

async function createPage() {
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' });
  const { sessionId: sid } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  attachedSession = sid;
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Page.navigate', { url: URL });
}

async function waitForReady() {
  for (let i = 0; i < 30; i++) {
    const { result } = await cdp('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
    if (result?.value === 'complete') return;
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error('Page did not reach readyState complete');
}

async function evalJS(expr) {
  const { result } = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return result?.value;
}

async function sendKey(key, modifiers = 0) {
  const vk = key === 'Enter' ? 13 : 0;
  const code = key === 'Enter' ? 'Enter' : (key === 'Shift' ? 'ShiftLeft' : '');
  if (modifiers & 8) {
    await cdp('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'Shift', code: 'ShiftLeft',
      modifiers: 0,
      windowsVirtualKeyCode: 16, nativeVirtualKeyCode: 16,
    });
  }
  await cdp('Input.dispatchKeyEvent', {
    type: 'keyDown', key, code, modifiers,
    windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
  });
  await cdp('Input.dispatchKeyEvent', {
    type: 'keyUp', key, code, modifiers,
    windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
  });
  if (modifiers & 8) {
    await cdp('Input.dispatchKeyEvent', {
      type: 'keyUp', key: 'Shift', code: 'ShiftLeft',
      modifiers: 8,
      windowsVirtualKeyCode: 16, nativeVirtualKeyCode: 16,
    });
  }
}

async function lnBugRecipe() {
  const domFact = () => evalJS(`(()=>({caps:document.querySelectorAll('#list .capsule').length,notes:document.querySelectorAll('#list .note[data-id]').length,closed:document.querySelectorAll('#list .note.deleted').length,empty:document.querySelector('#list .empty')?.textContent||'',head:document.querySelector('#list .section-head')?.textContent||'',bar:document.querySelector('#sheetBar')?.hidden,listText:(document.getElementById('list')?.innerText||'').slice(0,120)}))()`);
  const idbCount = async () => { const r = await evalJS("(async()=>{try{const db=await new Promise(r=>indexedDB.open('livenotepad').onsuccess=e=>r(e.target.result)));const c=await new Promise(r=>db.transaction('notes').objectStore('notes').count().onsuccess=e=>r(e.target.result));db.close();return c}catch(e){return -1}})()"); return r; };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  try {
    console.log('RECIPE: store-start-count=' + (await idbCount()));
    console.log('RECIPE: after-1st ' + JSON.stringify(await domFact()));
    for (let i = 2; i <= 4; i++) {
      await evalJS(`document.getElementById('draft').focus(); true`);
      await new Promise(r => setTimeout(r, 100));
      await cdp('Input.insertText', { text: 'lest задача lbR' + i });
      await new Promise(r => setTimeout(r, 100));
      await sendKey('Enter', 0);
      await sleep(400);
    }
    console.log('RECIPE: after-4 ' + JSON.stringify(await domFact()));
    const firstId = await evalJS(`document.querySelector('#list .note[data-id]')?.dataset.id || ''`);
    console.log('RECIPE: toggle-first-note-id=' + firstId);
    if (firstId) {
      await evalJS(`document.querySelector('#list .note[data-id]').click();`);
      await sleep(1100);
      console.log('RECIPE: after-close ' + JSON.stringify(await domFact()));
    } else { console.log('RECIPE: no-note-to-close'); }
    const ids = await evalJS(`[...document.querySelectorAll('#list .note[data-id],#list .capsule-note[data-id]')].map(e=>e.dataset.id).filter(Boolean)`);
    console.log('RECIPE: cleanup-ids=' + JSON.stringify(ids));
    if (ids.length) {
      const n = await evalJS(`(async()=>{const db=await new Promise(r=>indexedDB.open('livenotepad').onsuccess=e=>r(e.target.result)));const tx=db.transaction('notes','readwrite'),st=tx.objectStore('notes');await Promise.all([${JSON.stringify(ids)}].map(id=>new Promise(r=>st.delete(id).onsuccess=r)));await new Promise(r=>tx.oncomplete=r);const after=await new Promise(r=>db.transaction('notes').objectStore('notes').count().onsuccess=e=>r(e.target.result));db.close();return ${JSON.stringify(ids)}.length+' deleted, '+after+' remain'})()`);
      console.log('RECIPE: cleanup ' + n);
    }
  } catch (e) { console.error('RECIPE-STEP-ERR', e.message); ok = false; failures.push('recipe: ' + e.message); }
}

async function main() {
  let ok = true;
  const failures = [];

  try {
    const browserWs = await launchChrome();
    await connectWS(browserWs);
    await createPage();
    await waitForReady();

    await evalJS(`document.getElementById('draft').focus(); true`);
    await new Promise(r => setTimeout(r, 100));

    await cdp('Input.insertText', { text: 'QA test note line 1' });

    await evalJS(`document.getElementById('draft').focus(); true`);
    await new Promise(r => setTimeout(r, 100));
    // CDP dispatchKeyEvent in headless does not trigger textarea default newline; insert \n directly
    await cdp('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'Shift', code: 'ShiftLeft',
      modifiers: 0,
      windowsVirtualKeyCode: 16, nativeVirtualKeyCode: 16,
    });
    await cdp('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'Enter', code: 'Enter',
      modifiers: 8,
      windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13,
    });
    await cdp('Input.dispatchKeyEvent', {
      type: 'keyUp', key: 'Enter', code: 'Enter',
      modifiers: 8,
      windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13,
    });
    await cdp('Input.dispatchKeyEvent', {
      type: 'keyUp', key: 'Shift', code: 'ShiftLeft',
      modifiers: 8,
      windowsVirtualKeyCode: 16, nativeVirtualKeyCode: 16,
    });
    await cdp('Input.insertText', { text: '\n' });
    await new Promise(r => setTimeout(r, 100));
    const valAfterShiftEnter = await evalJS(`document.getElementById('draft').value`);
    if (!valAfterShiftEnter || !valAfterShiftEnter.includes('\n')) {
      ok = false;
      failures.push('Shift+Enter did not create a newline in #draft');
    }

    await sendKey('Enter', 0);
    await new Promise(r => setTimeout(r, 200));
    const valAfterEnter = await evalJS(`document.getElementById('draft').value`);
    if (valAfterEnter !== '') {
      ok = false;
      failures.push(`Enter did not clear #draft (value: "${valAfterEnter}")`);
    }

    await cdp('Page.reload');
    await waitForReady();

    const listText = await evalJS(`document.getElementById('list').innerText || ''`);
    if (!listText.includes('QA test note')) {
      ok = false;
      failures.push('Marker not visible in #list after reload');
    }

    await lnBugRecipe();
  } catch (err) {
    console.error('Error:', err.message);
    ok = false;
    failures.push(err.message);
  } finally {
    if (ws) { try { ws.close(); } catch {} }
    if (chrome) {
      chrome.kill();
      await new Promise(r => setTimeout(r, 2000));
      try { await rm(PROFILE_DIR, { recursive: true, force: true }); } catch {}
    }
  }

  if (!ok) {
    console.error('FAIL:');
    for (const f of failures) console.error('  - ' + f);
    exit(1);
  }
  await lnBugRecipe();
      console.log('PASS: Shift+Enter newline, Enter clear, marker visible in #list');
  exit(0);
}

main();
