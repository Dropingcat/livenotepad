import {withBrowser} from './i0-browser.mjs'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'

await withBrowser(async ({cdp,evaluate:E,url})=>{
  await cdp('Page.enable')
  await cdp('Emulation.setDeviceMetricsOverride',{width:393,height:760,deviceScaleFactor:1,mobile:true})
  await cdp('Emulation.setTimezoneOverride',{timezoneId:'Europe/Moscow'})
  await cdp('Page.addScriptToEvaluateOnNewDocument',{source:`
    const t=Date.parse('2026-12-23T10:00:00+03:00')
    const elapsed=performance.now()
    window.Date=class extends Date {
      constructor(...args){super(...(args.length?args:[t]))}
      static now(){return t+Math.floor(performance.now()-elapsed)}
    }
    window.errors=[];window.addEventListener('error',e=>errors.push(e.message+' '+e.lineno));window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)))
    window.calls=0
    const realFetch=window.fetch
    window.fetch=async (url,opts)=>{
      if(!String(url).includes('foundation-models.api.cloud.ru')) return realFetch(url,opts)
      calls++
      return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({branch:'rabota',date:'2026-12-31',time:'11:00'})}}]})}
    }`})
  const wait=async expr=>{for(let i=0;i<100;i++){await delay(80);if(await E('!!('+expr+')'))return}throw Error(expr+JSON.stringify(await E("errors")))}
  const click=async sel=>{const key='document.querySelector('+JSON.stringify(sel)+')';await wait(key);await E(key+'.click()')}
  const shot=async name=>{
    await delay(320)
    assert.ok(await E('document.documentElement.scrollWidth<=innerWidth'))
    await writeFile('qa/'+name+'.png',Buffer.from((await cdp('Page.captureScreenshot')).data,'base64'))
  }
  await cdp('Page.navigate',{url})
  await wait('document.querySelector("#list .note button.note-hint")')
  await E("draft.value='Напомни 5 января в 9:30 позвонить врачу';draft.dispatchEvent(new Event('input'))")
  await wait("inputHint.textContent.includes('09:30')")
  await shot('mobile-input')
  const enter=()=>E("draft.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))")
  await enter()
  await wait("document.querySelector('#list').innerText.includes('09:30')")
  const row=await E("Array.from(document.querySelectorAll('#list .note')).find(n=>n.innerText.includes('09:30')).dataset.id")
  const sel='[data-id="'+row+'"]'
  const edit=async()=>{await click(sel+' button.note-hint');await delay(200);await click('#branchMenu [data-action=edit]');await wait('document.querySelector("#editSheet[open]")')}
  await edit()
  await E("editDay.value='2027-01-07';editDay.dispatchEvent(new Event('input'))")
  await shot('mobile-edit')
  await click('[data-save]')
  await wait("document.querySelector('#list').innerText.includes('7 января 2027')")
  await cdp('Page.reload')
  await wait("document.querySelector('#list')?.innerText.includes('7 января 2027')")
  await wait("document.querySelector('#list').innerText.includes('Новый срок')")
  await shot('mobile-moved')
  await edit()
  assert.equal(await E("editDay.value"),'2027-01-07')
  await click('[data-clear]')
  await click('[data-cancel]')
  await edit()
  assert.equal(await E("editTime.value"),'09:30')
  await click('[data-clear]')
  await click('[data-save]')
  await wait("!document.querySelector('#list').innerText.includes('09:30')")
  await E("assistantToken.value='test';assistantConnect.click();draft.value='Подготовить отчёт к концу года';draft.dispatchEvent(new Event('input'))")
  await delay(350)
  assert.equal(await E('calls'),0)
  await click('#checkDraft')
  await wait('!useCheck.hidden')
  await click('#useCheck')
  await enter()
  await wait("document.querySelector('#list').innerText.includes('31 декабря')")
  assert.equal(await E('calls'),1)
  assert.deepEqual(await E('errors'),[])
  console.log('Edit, cancel, clear, reload and mock draft review passed')
})
