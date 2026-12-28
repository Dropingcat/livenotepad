import {withBrowser} from './i0-browser.mjs'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
await withBrowser(async({cdp,evaluate:E,url})=>{
 await cdp('Page.enable')
 await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`window.errors=[]; window.addEventListener('error', e=>errors.push(e.message));window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason))); window.confirm=()=>true;window.alert=msg=>errors.push(msg); const original=URL.createObjectURL.bind(URL); URL.createObjectURL=b=>{window.payload=b;return original(b)}; HTMLAnchorElement.prototype.click=()=>{};const origClick=HTMLInputElement.prototype.click;HTMLInputElement.prototype.click=function(){if(this.type==='file'){window.importer=this;return}origClick.call(this)}`})
 await cdp('Page.navigate',{url})
 const wait=async expr=>{for(let i=0;i<100;i++){await delay(80);if(await E('!!('+expr+')'))return}throw Error(expr+' '+await E('JSON.stringify([errors,document.body.innerText.slice(-200)])'))}
 const click=async s=>{await wait('document.querySelector('+JSON.stringify(s)+')');await E('document.querySelector('+JSON.stringify(s)+').click()');await delay(150)}
 await wait("document.querySelector('#list .note')")
 await click('#viewBtn')
 for(const id of ['neya','crow','dog','cat','listik','off','neya']){
  await E(`paperGuardian.value='${id}';paperGuardian.dispatchEvent(new Event('change'))`)
  assert.equal(await E('guardianHome.hidden'),id==='off')
 }
 await E("guardianRhythm.value='quiet';guardianRhythm.dispatchEvent(new Event('change'))")
 await click('#guardianHome')
 assert.equal(await E('girlName.textContent'),'Нея')
 assert.equal(await E('getComputedStyle(girlUndo).display'),'none')
 await click('#guardianHome')
 await click('#viewBtn')
 await click('#historyBtn')
 await click('#newSticker')
 await E("slipLabel.value='Контроль';slipMain.checked=true")
 await click('#slipForm button[type=submit]')
 await click('#closeHistory')
 await click('#monitorBtn')
 await click('#monExportAll')
 const file=await E("payload.text().then(JSON.parse)")
 assert.equal(file.data.stickers[0].label,'Контроль')
 console.log('Export OK',file.counts)
 await click('[data-tab=backups]')
 await click('#monCreateBackup')
 await wait("document.querySelector('[data-restore-id]')")
 await click('#monitorClose')
 const remove=async()=>{
  await click('#historyBtn');await click('#allStickers');await click('[data-edit="0"]');await click('#slipRemove');await click('#closeHistory')
 }
 await remove()
 await click('#monitorBtn');await click('[data-tab=backups]');await click('[data-restore-id]')
 const saved="JSON.parse(localStorage.getItem('livenotepad.stickers.v1'))?.[0]?.label==='Контроль'"
 await wait(saved)
 console.log('Backup restored')
 await click('#monitorClose')
 const fileInput=async()=>{
  await wait("window.importer")
  await E("window.importer.onchange({target:{files:[new File([window.payload],'sample.json')]}})")
  await E("window.importer=null")
  await wait(saved)
 }
 await remove()
 await click('#monitorBtn');await click('#monImportAll');await fileInput()
 console.log('Merge OK')
 await click('#monitorClose');await remove()
 await click('#monitorBtn');await click('[data-tab=backups]');await click('#monReplaceAll');await fileInput()
 assert.deepEqual(await E('errors'),[])
 console.log('Replace OK')
})
