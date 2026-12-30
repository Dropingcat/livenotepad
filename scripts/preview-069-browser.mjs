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
  assert.equal(await run(()=>document.body.classList.contains('diag-on') || document.querySelector('#footer').innerText.includes('диагностика')),false)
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
  await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:1650,deviceScaleFactor:1,mobile:false})
  await wait(250)
  const centers=await run(()=>{
    const slip=document.querySelector('#list .paper-slip')
    const dest=[...document.querySelectorAll('#list [data-id]')].find(e=>!e.contains(slip))
    const point=e=>{const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}}
    const from=point(slip),to=point(dest)
    if(!slip.contains(document.elementFromPoint(from.x,from.y)) || !dest.contains(document.elementFromPoint(to.x,to.y))) throw Error('drag point is covered '+JSON.stringify([from,to]))
    return [from,to]
  })
  const mouse=(type,point,down)=>cdp('Input.dispatchMouseEvent',{type,...point,button:'left',buttons:down?1:0,clickCount:1})
  await mouse('mousePressed',centers[0],true)
  await mouse('mouseMoved',{x:centers[0].x+7,y:centers[0].y},true)
  await mouse('mouseMoved',centers[1],true)
  await mouse('mouseReleased',centers[1],false)
  await wait(200)
  assert.equal(await run(()=>document.querySelectorAll('#list .paper-slip').length),2)
  assert.equal(await run(()=>!!document.querySelector('.paper-ghost')),false)
  assert.equal(await run(()=>document.querySelector('#stickerDialog').open),false)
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
  await run(()=>document.querySelector('#closeHistory').click())
  const teach=await evaluate(`(async()=>{
    const {classify}=await import('./js/app.js')
    const {PhraseBook}=await import('./js/phrase-book.js')
    const {UserOverrideService}=await import('./js/learning-service.js')
    const ctx={hour:12,isWeekend:false,bootMs:100000,wordCount:4}
    const a='Дочитать отчёт завтра в 11', b='Завтра к врачу'
    const read=async t=>(await classify(t,ctx)).branch
    const book=new PhraseBook(localStorage)
    UserOverrideService.correctPhrase(book,a,'rabota',false)
    const first=await read(a)
    UserOverrideService.correctPhrase(book,a,'rabota',true)
    return [first,await read(a),await read(b)]
  })()`)
  assert.deepEqual(teach,['ucheba','rabota','zdorovie'])
  await cdp('Page.reload')
  await wait(1150)
  assert.equal(await run(()=>document.documentElement.dataset.paper),'cream')
  assert.equal(await run(()=>document.querySelectorAll('#list .paper-slip').length),2)
  assert.equal(await evaluate("(async()=>new (await import('./js/phrase-book.js')).PhraseBook(localStorage).match('Дочитать отчёт завтра в 11'))()"),'rabota')
  console.log('PASS layout themes service stacks archive')
})
