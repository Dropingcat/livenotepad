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
  const extra = [3, 6, 1, 7, 4, 8, 9, 10, 11, 12, 13].map((hours, i) => ({
    ...original[0], id: 'j'+i, text: 'j'+i, branch: 'rabota',
    createdAt: now - hours * 3600000, importance: 2
  }))
  const notes = [...original, ...extra]
  const initial = await read({ notes, entities })
  disconnect()
  await cdp('Network.enable')
  await cdp('Network.emulateNetworkConditions', {
    offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0
  })
  const rows = () => evaluate("[...document.querySelectorAll('#list > .note:not(.deleted):not(.closed)')].map(n=>n.dataset.id)")
  const visible = () => evaluate("!!document.querySelector('#sheetOrder')?.getClientRects().length")
  async function click(selector, ready) {
    const point = await evaluate(`(async()=>{
      const button = document.querySelector(${JSON.stringify(selector)})
      button.scrollIntoView({block:'nearest'})
      for (let i=0;i<100;i++) {
        await new Promise(requestAnimationFrame)
        const r = button.getBoundingClientRect()
        const x = r.x+r.width/2, y = r.y+r.height/2
        if (button.contains(document.elementFromPoint(x,y))) return {x,y}
      }
      throw Error('Control covered: '+button.outerHTML)
    })()`)
    for (const type of ['mousePressed','mouseReleased']) {
      await cdp('Input.dispatchMouseEvent',{...point,type,button:'left',clickCount:1})
    }
    for (let i=0;i<60;i++) {
      await delay(50)
      if(await evaluate(ready))return
    }
    const info = await evaluate("window.errors")
    throw Error('Timeout after '+selector+' '+JSON.stringify(info))
  }
  await open("document.querySelector('[data-sheet=rabota]') != null && document.activeElement.id === 'draft'",true)
  assert.equal(await evaluate('navigator.onLine'), false)
  const main = await rows()
  assert.deepEqual(main,['f-separate-today','d-marked','a-undated'])
  assert.equal(await visible(),true)
  const branch = () => click('[data-sheet=rabota]',"document.querySelector('[data-sheet=rabota].active') != null")
  await branch()
  const ascending = ['g-shared-today','j10','j9','j8','j7','j6','j5','j3','j1','j4','j0','j2']
  console.log('Branch',await rows())
  assert.deepEqual(await rows(),ascending.slice(0,5))
  await click('[data-page="next"]',"document.querySelector('[data-page=fold]') != null")
  assert.deepEqual(await rows(),ascending.slice(0,10))
  await click('[data-page="next"]',"document.querySelector('[data-page=next]') == null")
  assert.deepEqual(await rows(),ascending)
  assert.equal(await visible(),true)
  assert.equal(await evaluate('document.querySelector("#sheetBar").scrollWidth <= document.documentElement.clientWidth'),true)
  const sections = () => evaluate("[...document.querySelectorAll('#list .note.closed,#overdueBody .overdue-item,#trashBody .note.deleted')].map(n=>n.dataset.id||n.dataset.deletedId)")
  const other = await sections()
  assert.ok(other.includes('e-shared-overdue') && other.includes('b-done-today'))
  await click('#sheetOrder',"document.querySelectorAll('#list > .note')[1]?.dataset.id === 'j2'")
  assert.deepEqual(await rows(),[ascending[0], ...ascending.slice(1).reverse()])
  assert.deepEqual(await sections(),other)
  await click('#sheetPrev',"document.querySelector('[data-sheet=main].active') != null")
  assert.deepEqual(await rows(),main)
  assert.equal(await visible(),true)
  await branch()
  assert.deepEqual(await rows(),[ascending[0], ...ascending.slice(1).reverse()])
  await click('#sheetOrder',"document.querySelectorAll('#list > .note')[1]?.dataset.id === 'j10'")
  assert.deepEqual(await rows(),ascending)
  await click('[data-page=fold]',"document.querySelector('[data-page=next]') != null")
  assert.deepEqual(await rows(),ascending.slice(0,5))
  await click('#historyBtn',"document.querySelector('#historySheet').open")
  assert.equal(await evaluate("document.querySelector('[data-history-id=c-done-yesterday]') != null"),true)
  assert.equal(await evaluate("document.querySelector('[data-history-id=i-trash-yesterday]')"),null)
  await evaluate("const q=document.getElementById('historySearch');q.value='A-UNDATED';q.dispatchEvent(new Event('input'))")
  assert.deepEqual(await evaluate("[...document.querySelectorAll('[data-history-id]')].map(n=>n.dataset.historyId)"),['a-undated'])
  await click('#closeHistory',"!document.querySelector('#historySheet').open")
  assert.deepEqual(await rows(),ascending.slice(0,5))
  await click('[data-page=all]',"document.querySelector('[data-page=next]') == null")
  assert.deepEqual(await rows(),ascending)
  await click('[data-page=fold]',"document.querySelector('[data-page=next]') != null")
  const y = await evaluate("document.querySelector('#sheetBar').getBoundingClientRect().top + 20")
  await cdp('Emulation.setTouchEmulationEnabled',{enabled:true})
  for (const [type,x] of [['touchStart',120],['touchMove',170],['touchMove',230],['touchEnd',null]]) {
    await cdp('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y}]:[]})
  }
  for(let i=0;i<50 && !await evaluate("!!document.querySelector('[data-sheet=main].active')");i++) await delay(50)
  assert.equal(await visible(),true)
  assert.deepEqual(await rows(),main)
  await click('.capsule[data-branch=rabota] .capsule-toggle',"document.querySelector('[data-jump=j2]') != null")
  await click('[data-jump=j2]',"document.activeElement.dataset.id === 'j2'")
  assert.deepEqual(await rows(),ascending)
  assert.deepEqual(await evaluate('window.errors'),[])
  assert.deepEqual(await read(),initial)
  console.log('I1/I2 branch and history offline PASS')
})
