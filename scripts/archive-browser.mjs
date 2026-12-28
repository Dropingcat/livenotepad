import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { withBrowser } from './i0-browser.mjs'
import { now, notes as original, entities } from './i0-fixture.mjs'

async function records(seed) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('livenotepad')
    req.onupgradeneeded = () => req.transaction.abort()
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  })
  try {
    const tx = db.transaction(['notes', 'note_entities'], seed ? 'readwrite' : 'readonly')
    const store = tx.objectStore('notes')
    const links = tx.objectStore('note_entities')
    if (seed) {
      store.clear()
      links.clear()
      seed.notes.forEach(n => store.add(n))
      seed.entities.forEach(n => links.add(n))
    }
    const result = store.getAll()
    return await new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(result.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

await withBrowser(async ({ cdp, evaluate, url, disconnect }) => {
  const read = (seed = null) => evaluate('(' + records + ')(' + JSON.stringify(seed) + ')')
  await cdp('Page.enable')
  await cdp('Emulation.setDeviceMetricsOverride', {width:360,height:800,deviceScaleFactor:1,mobile:true})
  await cdp('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Moscow' })
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source:
    `window.errors = []
    window.addEventListener('error', e => errors.push(e.message))
    window.addEventListener('unhandledrejection', e => errors.push(String(e.reason)))
    window.Date = class extends Date {
      constructor(...args) { super(...(args.length ? args : [${now}])) }
      static now() { return ${now} }
    }` })
  async function open(ready, reload = false) {
    console.log('Opening', ready)
    const nav = reload ? await cdp('Page.reload') : await cdp('Page.navigate', { url })
    if (nav.errorText) throw new Error(nav.errorText)
    for (let i = 0; i < 100; i++) {
      await delay(100)
      if (await evaluate('location.href === ' + JSON.stringify(url) + ' && (' + ready + ')')) return
    }
    throw new Error('Readiness timeout ' + ready)
  }
  await open("localStorage['livenotepad.repairSeen'] && navigator.serviceWorker.controller != null")
  assert.equal(await evaluate('location.href'), url)
  const titles = ['Проверить таблицу измерений','Забрать заказ','Отправить отчёт','Позвонить маме','Перечитать заметки о дифракции','Подготовить статью']
  const extra = Array.from({length:400},(_,i)=>{
    const t=now-(i+2)*86400000
    return {...original[0],id:'past'+i,text:titles[i%6],branch:['rabota','byt','ljudi','zdorovie','ucheba'][i%5],
      importance:i%3===0?1:0,createdAt:t-3600000,completedAt:t,ink:i%4===0?[[0,6,'mint']]:[]}
  })
  const sample=original.map(n=>n.id==='c-done-yesterday'?{...n,text:'Сверить результаты калибровки'}:n.id==='a-undated'?{...n,text:'Заказать материалы для опыта'}:n)
  const initial=await read({notes:[...sample,...extra],entities})
  disconnect()
  await cdp('Network.enable')
  await cdp('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
  await evaluate('window.old=true')
  await open("!window.old && !!document.querySelector('#list .note')",true)
  const click=sel=>evaluate('document.querySelector('+JSON.stringify(sel)+').click()')
  const count=()=>evaluate("document.querySelectorAll('[data-history-id]').length")
  const shot=async (width,height,name)=>{
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<600})
    await delay(320)
    assert.equal(await evaluate('historySheet.scrollWidth<=historySheet.clientWidth'),true)
    assert.equal(await evaluate('historyRows.clientHeight>100'),true)
    await writeFile('qa/'+name+'.png',Buffer.from((await cdp('Page.captureScreenshot')).data,'base64'))
  }
  await click('#historyBtn')
  assert.equal(await count(),30)
  await click('#archiveWeek')
  assert.equal(await evaluate("historyRows.querySelectorAll('section').length"),7)
  await click('#archiveOlder')
  assert.equal(await evaluate("historyRows.querySelectorAll('section').length"),1)
  const latest = await evaluate('historyCount.textContent')
  await click('#archiveOlder')
  assert.notEqual(await evaluate('historyCount.textContent'),latest)
  await click('#archiveNewer')
  assert.equal(await evaluate('historyCount.textContent'),latest)
  await click('#archiveToggle')
  assert.equal(await evaluate('getComputedStyle(archiveCalendar).display')!=='none',true)
  await click('#historyReset')
  await click('#archiveMore')
  assert.equal(await count(),60)
  await click('#historyReset')
  await click('[data-topic=rabota]')
  await click('[data-kind=ink]')
  assert.equal(await count(),20)
  await click('#historyReset')
  await evaluate("archiveYear.value='2025';archiveYear.dispatchEvent(new Event('change'))")
  assert.equal(await evaluate("archiveYear.value"),'2025')
  await click('[data-date]:not(:disabled)')
  assert.equal(await count(),1)
  await evaluate("historySearch.value='СТАТЬЮ';historySearch.dispatchEvent(new Event('input'))")
  assert.equal(await count(),30)
  await click('#historyReset')
  await click('[data-topic=rabota]')
  await shot(1200,850,'archive-app')
  await shot(360,800,'archive-phone')
  assert.equal(await evaluate("document.querySelector('.archive-months [aria-pressed=true]').getBoundingClientRect().right<=document.querySelector('.archive-months').getBoundingClientRect().right+1"),true)
  await click('[data-period][aria-pressed=true]:not([data-period=all])')
  await click('[data-date]:not(:disabled)')
  assert.equal(await count(),1)
  await click('#closeHistory')
  await click('#historyBtn')
  assert.equal(await count(),30)
  const createSlip=async (selector,label,color)=>{
    await click(selector)
    await evaluate(`document.getElementById("slipLabel").value=${JSON.stringify(label)}`)
    await click('.slip-colors input:nth-child('+color+')')
    await click('#slipMain')
    await click('#slipForm button[type=submit]')
    assert.equal(await evaluate('stickerDialog.open'),false)
  }
  const stickCount=()=>evaluate("document.querySelectorAll('#mainStickers .slip-card').length")
  await createSlip('[data-history-id=past0] .attach-slip','К защите',1)
  await click('[data-kind=sticker]')
  assert.equal(await count(),1)
  await click('#historyReset')
  await createSlip('#newSticker','Зимние планы',2)
  await click('[data-topic=rabota]')
  await createSlip('#newSticker','Лаборатория',3)
  await click('#historyReset')
  await click('[data-period][aria-pressed=true]:not([data-period=all])')
  await click('[data-date]:not(:disabled)')
  await createSlip('#newSticker','День эксперимента',4)
  assert.equal(await stickCount(),4)
  await click('#historyReset')
  assert.equal(await evaluate("document.querySelectorAll('#historySheet .slip-pin').length"),3)
  await click('#mainStickers [data-shift="1"]')
  const order=()=>evaluate("Array.from(document.querySelectorAll('#mainStickers .slip-open'),b=>b.lastChild.textContent)")
  assert.equal((await order())[0],'Зимние планы')
  await cdp('Emulation.setDeviceMetricsOverride',{width:1200,height:850,deviceScaleFactor:1,mobile:false})
  await delay(350)
  const [p1,p2]=await evaluate("Array.from(document.querySelectorAll('#mainStickers .slip-grip'),g=>{const r=g.getBoundingClientRect();return {x:r.x+8,y:r.y+r.height/2}})")
  for(const [type,p] of [['mousePressed',p2],['mouseMoved',p1],['mouseReleased',p1]]) {
    await cdp('Input.dispatchMouseEvent',{type,...p,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1})
  }
  assert.equal((await order())[0],'К защите')
  await evaluate('window.old=true')
  await open("!window.old && !!document.querySelector('#list .note')",true)
  await click('#historyBtn')
  assert.deepEqual(await order(),['К защите','Зимние планы','Лаборатория','День эксперимента'])
  await shot(1200,850,'stickers-app')
  await click('#mainStickers [data-go="0"]')
  assert.equal(await evaluate("document.querySelector('.slip-found').dataset.historyId"),'past0')
  await click('#mainStickers [data-go="1"]')
  assert.match(await evaluate('historyCount.textContent'),/декабрь/i)
  await click('#mainStickers [data-go="2"]')
  assert.equal(await evaluate("document.querySelector('[data-topic=rabota]').getAttribute('aria-pressed')"),'true')
  await click('#mainStickers [data-go="3"]')
  assert.equal(await count(),1)
  await click('#historyReset')
  await click('#allStickers')
  await click('#stickerDialog [data-main="3"]')
  assert.equal(await stickCount(),3)
  assert.equal(await evaluate("document.querySelectorAll('#stickerDialog .slip-card').length"),4)
  await click('#stickerDialog [data-edit="3"]')
  await click('#slipRemove')
  await createSlip('[data-day-slip]','Черновики',4)
  await click('[data-day-slip]')
  assert.equal(await evaluate('slipLabel.value'),'Черновики')
  await click('#slipRemove')
  await shot(360,800,'stickers-phone')
  await click('#closeHistory')
  await evaluate("document.querySelector('#list [data-id=d-marked]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:80,clientY:120}));window.Date.now=()=>"+(now+500))
  await createSlip('#branchMenu [data-action=sticker]','Мой <лист>',2)
  assert.equal(await evaluate("document.querySelector('#list [data-id=d-marked] .paper-slip').textContent"),'Мой <лист>')
  await click('#list [data-id=d-marked] .paper-slip')
  await click('#slipRemove')
  assert.equal(await evaluate("document.querySelector('#list [data-id=d-marked] .paper-slip')"),null)
  await click('#historyBtn')
  await click('#allStickers')
  await shot(360,800,'stickers-list')
  await click('#stickerDialog [data-close]')
  assert.deepEqual(await read(),initial)
  assert.deepEqual(await evaluate('errors'),[])
  console.log('Offline archive PASS')
})

