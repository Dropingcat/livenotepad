import {withBrowser} from './i0-browser.mjs'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {writeFile} from 'node:fs/promises'

await withBrowser(async ({cdp,evaluate,url})=>{
  const size=width=>cdp('Emulation.setDeviceMetricsOverride',{width,height:700,deviceScaleFactor:1,mobile:true})
  const click=id=>evaluate('document.getElementById('+JSON.stringify(id)+').click()')
  const snapshot=async name=>{
    if(!process.env.LN_SCREENSHOTS) return
    const {data}=await cdp('Page.captureScreenshot',{format:'png'})
    await writeFile('.opencode/.tmp/mobile-'+name+'.png',Buffer.from(data,'base64'))
  }
  await size(320)
  await cdp('Emulation.setTouchEmulationEnabled',{enabled:true})
  await cdp('Page.navigate',{url})
  await wait(1100)
  for(const width of [320,390]){
    await size(width)
    await click('viewBtn')
    assert.equal(await evaluate("document.querySelectorAll('#paperPrefs button').length"),6)
    await evaluate("document.querySelector('[data-theme="+(width===320?'cream':'night')+"]').click()")
    assert.equal(await evaluate("document.querySelectorAll('#paperPrefs [aria-pressed=true]').length"),1)
    assert.equal(await evaluate("paperPrefs.scrollWidth<=paperPrefs.clientWidth && [...paperPrefs.querySelectorAll('button')].every(b=>b.offsetHeight>=44 && b.offsetWidth>=44)"),true)
    assert.equal(await evaluate('historyBtn.getBoundingClientRect().top>=liftSticker.getBoundingClientRect().bottom'),true)
    await snapshot('quick'+width)
    await click('openSettings')
    assert.equal(await evaluate("notebookSettings.open && paperPrefs.hidden && !notebookSettings.contains(monitorBackdrop)"),true)
    if(width===320) {
      await click('paperLarge')
      await click('paperDots')
      await evaluate("guardianRhythm.value='quiet'; guardianRhythm.dispatchEvent(new Event('change')); paperGuardian.value='cat'; paperGuardian.dispatchEvent(new Event('change'))")
    }
    await snapshot('settings'+width)
    await evaluate("assistantPrefs.open=true; labels.open=true; assistantPrefs.scrollIntoView(); true")
    await wait(100)
    assert.equal(await evaluate("notebookSettings.scrollWidth<=notebookSettings.clientWidth && [...notebookSettings.querySelectorAll('summary,button,select,input:not([type=checkbox]),label')].every(b=>b.offsetHeight>=44 && b.getBoundingClientRect().right<=innerWidth)"),true)
    await snapshot('cloud'+width)
    await evaluate("assistantPrefs.open=false; labels.open=false; true")
    await click('settingsDone')
  }
  await cdp('Page.reload',{})
  await wait(1000)
  assert.equal(await evaluate("paperLarge.checked && paperDots.checked && paperGuardian.value==='cat' && guardianRhythm.value==='quiet' && document.documentElement.dataset.paper==='night'"),true)
  await click('viewBtn')
  await click('openSettings')
  await click('userCopies')
  assert.equal(await evaluate("!notebookSettings.open && monitorBackdrop.matches('.visible.copies-only')"),true)
  await click('monitorClose')
  await evaluate("draft.value='Проверить блокнот'; draft.dispatchEvent(new Event('input')); draft.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))")
  await wait(550)
  const open=()=>evaluate("!![...document.querySelectorAll('#list [data-id]:not(.closed) .note-text')].find(e=>e.textContent.includes('Проверить блокнот'))")
  assert.equal(await open(),true)
  for(let i=0;i<7;i++) await click('footer')
  await evaluate("document.querySelector('.monitor-tab[data-tab=settings]').click()")
  await wait(220)
  assert.equal(await evaluate("document.body.classList.contains('diag-on')"),false)
  await click('monToggleDiagnostics')
  await click('monitorClose')
  assert.equal(await evaluate("document.body.classList.contains('diag-on')"),true)
  await click('footer')
  assert.equal(await evaluate("document.body.classList.contains('diag-on') || !!document.querySelector('.note-lifetime')"),false)
  const center=()=>evaluate("(()=>{const t=[...document.querySelectorAll('#list .note-text')].find(e=>e.textContent.includes('Проверить блокнот')); t.scrollIntoView({block:'center'}); const r=t.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+8}})()")
  let point=await center()
  await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
  for(const dy of [-40,-80]) {
    await cdp('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x-10,y:point.y+dy}]})
  }
  await cdp('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await wait(600)
  assert.equal(await open(),true)
  point=await center()
  await wait(200)
  const touch=(type,...offsets)=>cdp('Input.dispatchTouchEvent',{type,touchPoints:offsets.map(dx=>({x:point.x+dx,y:point.y}))})
  for(const path of [[],[-40],[-95,-5],[-45,-100]]){
    await touch('touchStart',0)
    for(const dx of path) await touch('touchMove',dx)
    await touch('touchEnd')
    await wait(450)
    assert.equal(await open(),path.at(-1)!==-100,JSON.stringify(path))
  }
  for (const expected of [true,false]){
    await evaluate("(()=>{const t=[...document.querySelectorAll('#list .note-text')].find(e=>e.textContent.includes('Проверить блокнот'));t.closest('[data-id]').querySelector('.note-hint').click()})()")
    await wait(200)
    assert.equal(await evaluate("branchMenu.classList.contains('visible')"),true)
    assert.match(await evaluate("branchMenu.querySelector('[data-action=complete]').textContent"),expected?/Вернуть/:/Выполнить/)
    await evaluate("branchMenu.querySelector('[data-action=complete]').click()")
    await wait(400)
    assert.equal(await open(),expected)
  }
  await click('historyBtn')
  for(const [width,height] of [[320,568],[360,740],[640,320],[800,360],[915,412],[390,844]]) {
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true})
    await wait(120)
    assert.equal(await evaluate("archiveScroll.clientHeight >= innerHeight * .6 && archiveScroll.scrollWidth <= archiveScroll.clientWidth && historySheet.scrollHeight <= historySheet.clientHeight"),true,width+'x'+height)
    await click('archiveToggle')
    assert.equal(await evaluate("archiveCalendar.offsetHeight>0 && archiveScroll.scrollWidth<=archiveScroll.clientWidth"),true)
    await click('archiveFind')
    assert.equal(await evaluate("historySearch.offsetHeight>0 && archiveScroll.scrollWidth<=archiveScroll.clientWidth"),true)
    await click('archiveFind')
  }
  await click('closeHistory')
  console.log('PASS archive portrait, landscape, date picker and filters')
  console.log('PASS mobile settings, service mode, tap, scroll, short, cancelled and deliberate swipe, menu close/reopen')
})
