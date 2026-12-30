import {withBrowser} from './i0-browser.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

// Simulate the Capacitor bridge, keeping native data separate from WebView storage.
await withBrowser(async ({cdp,evaluate:E,url}) => {
  await cdp('Page.enable')
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`{
    const read = () => JSON.parse(sessionStorage.prefs || '{}')
    const save = data => {sessionStorage.prefs=JSON.stringify(data)}
    localStorage.clear()
    window.Capacitor = {isNativePlatform:()=>true, getPlatform:()=>'android', Plugins:{
      NotebookPrefs:{
        load:async()=>{await new Promise(r=>setTimeout(r,80));return read()},
        set:async({key,value})=>save({...read(),[key]:value}),
        remove:async({key})=>{const data=read();delete data[key];save(data)},
        clear:async()=>save({})
      },
      SplashScreen:{hide:async()=>{}},App:{addListener:()=>{}},
      LocalNotifications:{getPending:async()=>({notifications:[]})}
    }}
  }`})
  async function waitFor(expr) {
    for(let i=0;i<100;i++) {
      await delay(100)
      if(await E(expr)) return
    }
    throw Error(expr)
  }
  await cdp('Page.navigate',{url})
  await waitFor('!!document.querySelector("#list .note")')
  await E(`paperTheme.value="night";paperTheme.dispatchEvent(new Event("change",{bubbles:true}));
    draft.value="first\\nsecond";draft.dispatchEvent(new Event("input"));
    window.dispatchEvent(new Event("pagehide"));window.priorPage=true`)
  await waitFor('!!JSON.parse(sessionStorage.prefs || "{}")["livenotepad.draft.v1"]')
  await cdp('Page.reload',{ignoreCache:true})
  await waitFor('!window.priorPage && !!document.querySelector("#list .note")')
  assert.deepEqual(await E('[paperTheme.value,draft.value]'),['night','first\nsecond'])
  await E('for(let i=0;i<7;i++) document.querySelector("#footer").click();document.querySelector("[data-tab=settings]").click();true')
  await waitFor('!!document.querySelector("#prefsStatus")')
  assert.match(await E('document.querySelector("#prefsStatus").textContent'),/native.*Ошибок записи нет/s)
  console.log('PASS: restored theme and multiline draft after clearing WebView storage (mock bridge)')
})
