import {withBrowser} from './i0-browser.mjs'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

await withBrowser(async ({cdp,evaluate:E,url})=>{
  await cdp('Page.enable')
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.saves = []
    window.Capacitor = {
      isNativePlatform:()=>true, getPlatform:()=>'android',
      Plugins:{
        NotebookFiles:{save:async file=>saves.push(file)},
        App:{addListener:()=>{}}, SplashScreen:{hide:async()=>{}},
        LocalNotifications:{getPending:async()=>({notifications:[]}),checkPermissions:async()=>({display:'denied'})}
      }
    }`})
  await cdp('Page.navigate',{url})
  async function wait(expr){
    for(let i=0;i<120;i++){await delay(80);if(await E('!!('+expr+')')) return}
    throw Error(expr)
  }
  async function click(sel){
    const q='document.querySelector('+JSON.stringify(sel)+')'
    await wait(q)
    await E(q+'.click()')
  }
  await wait('window.__isNative?.()')
  await click('#monitorBtn')
  let n=0
  for(const [tab,ids] of [['overview',['ExportAll']],['notes',['ExportNotes']],['learning',['ExportLearning','ExportLearningJSONL']],['logs',['ExportLogs','DownloadAudit']]]){
    if(tab!=='overview') await click('[data-tab='+tab+']')
    for(const id of ids){
      await click('#mon'+id)
      await wait('saves.length==='+ ++n)
      const file=await E('saves.at(-1)')
      console.log(id,file.name)
      if(id.endsWith('JSONL')){
        assert.match(file.name,/\.jsonl$/)
        file.json.split('\n').filter(Boolean).forEach(line=>JSON.parse(line))
      }else{
        assert.match(file.name,/\.json$/)
        assert.ok(JSON.parse(file.json))
      }
    }
  }
  assert.equal(await E('navigator.serviceWorker.controller'),null)
})
