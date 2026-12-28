import {withBrowser} from './i0-browser.mjs'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
await withBrowser(async ({cdp,evaluate,url})=>{
  await cdp('Page.navigate',{url})
  await wait(1150)
  const run=fn=>evaluate('('+fn.toString()+')()')
  for(const width of [320,390,540,1180]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height:780,deviceScaleFactor:1,mobile:false})
    assert.equal(await run(()=>document.documentElement.scrollWidth<=innerWidth),true)
  }
  console.log(await run(()=>[document.title,document.querySelector('#footer').innerText,document.querySelector('#dateSub').innerText]))
  await run(()=>{document.querySelector('#viewBtn').click();document.querySelector('[data-theme=cream]').click();document.querySelector('#viewBtn').click()})
  assert.equal(await run(()=>document.documentElement.dataset.paper),'cream')
  await run(()=>{for(let i=0;i<6;i++) document.querySelector('#footer').click()})
  assert.equal(await run(()=>!!document.querySelector('#monitorBackdrop.visible')),false)
  await run(()=>document.querySelector('#footer').click())
  assert.equal(await run(()=>!!document.querySelector('#monitorBackdrop.visible')),true)
  await run(()=>document.querySelector('#monitorClose').click())
  const initial=await run(()=>document.querySelectorAll('#list [data-id]').length)
  for(const text of ['Проверить отчёт завтра в 11','Позвонить маме']){
    await evaluate("document.querySelector('#draft').value="+JSON.stringify(text))
    await run(()=>{const d=document.querySelector('#draft');d.dispatchEvent(new Event('input'));d.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})
    await wait(430)
  }
  assert.equal(await run(()=>document.querySelectorAll('#list [data-id]').length),initial+2)
  for(const label of ['A','B','C']){
    await run(()=>document.querySelector('#liftSticker').click())
    assert.equal(await run(()=>document.querySelector('#slipLabel').value),'')
    await evaluate("document.querySelector('#slipLabel').value="+JSON.stringify(label))
    await run(()=>document.querySelector('#slipForm').requestSubmit())
    await wait(100)
  }
  assert.match(await run(()=>document.querySelector('#list .paper-slip').innerText),/×3/)
  await run(()=>document.querySelector('#historyBtn').click())
  assert.equal(await run(()=>document.querySelector('#historySheet').open),true)
  await run(()=>document.querySelector('#archiveNewer').click())
  assert.equal(await run(()=>document.querySelector('[data-mode=flow]').getAttribute('aria-pressed')),'true')
  assert.equal(await run(()=>document.querySelector('#historyRows').textContent.includes('Проверить отчёт')),true)
  await run(()=>document.querySelector('#archiveOlder').click())
  await run(()=>document.querySelector('[data-mode=history]').click())
  assert.equal(await run(()=>document.querySelector('#historyRows').textContent.includes('Позвонить маме')),true)
  await run(()=>{const d=document.querySelector('#archivePicker');d.value='2028-01-31';d.dispatchEvent(new Event('change'));document.querySelector('[data-mode=forward]').click()})
  assert.equal(await run(()=>document.querySelector('#archivePicker').value),'2028-02-29')
  console.log('PASS layout themes service stacks archive')
})
