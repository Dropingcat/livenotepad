import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { withBrowser } from './i0-browser.mjs'
import { now, notes, entities, expected } from './i0-fixture.mjs'
import { observe } from './i0-observe.mjs'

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

const ids = rows => rows.map(n => n.id)
await withBrowser(async ({ cdp, evaluate, url, disconnect }) => {
  const read = (seed = null) => evaluate('(' + records + ')(' + JSON.stringify(seed) + ')')
  await cdp('Page.enable')
  await cdp('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Moscow' })
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source:
    `window.testNow = Number(localStorage.testNow || ${now}); window.Date = class extends Date {
      constructor(...args) { super(...(args.length ? args : [window.testNow])) }
      static now() { return window.testNow }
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
  const initial = await read({ notes, entities })
  assert.deepEqual(initial, [...notes].sort((a,b) => a.id.localeCompare(b.id)))
  assert.deepEqual(ids(initial), expected.stored)
  disconnect()
  await cdp('Network.enable')
  await cdp('Network.emulateNetworkConditions', {
    offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0
  })
  await evaluate("localStorage.setItem('livenotepad.guardian','neya');window.old=true")
  await open("!window.old && !!document.querySelector('#list .note.closed')",true)
  const call = () => evaluate("guardianHome.click();guardianHome.click();JSON.parse(localStorage['livenotepad.guardianMemory']).neya?.days")
  const visits = [await call(),await call()]
  await evaluate("historyBtn.click();historySearch.value='b-done';historySearch.dispatchEvent(new Event('input'))")
  assert.equal(await evaluate("historyRows.children.length"),0)
  await evaluate("localStorage.testNow = window.testNow = Date.parse('2026-12-22T00:00:00+03:00');window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
  for (let i=0;i<60 && await evaluate("!!document.querySelector('#list .note.closed')");i++) await delay(50)
  const check = async () => {
    const ui = await observe(evaluate)
    assert.deepEqual(ids(ui.done),[])
    assert.deepEqual(ids(ui.trash),[])
    assert.deepEqual(ids(ui.overdue).sort(),['e-shared-overdue','f-separate-today','g-shared-today'])
    assert.deepEqual(ids(ui.sheet).sort(),['a-undated','d-marked'])
    assert.deepEqual(await read(),initial)
  }
  await check()
  assert.equal(await evaluate("historySearch.value"),'b-done')
  assert.equal(await evaluate("historyRows.querySelectorAll('[data-history-id=b-done-today]').length"),1,'history open at midnight')
  await evaluate("closeHistory.click()")
  visits.push(await call())
  await evaluate("window.old=true")
  await open("!window.old && document.querySelector('#list .note') != null",true)
  await check()
  visits.push(await call())
  assert.deepEqual(visits,[1,1,2,2])
  const tomorrow = Date.parse('2026-12-23T00:00:00+03:00')
  await evaluate("localStorage.testNow=" + (tomorrow-1400) + ";window.old=true")
  await open("!window.old && !!document.querySelector('.note[data-id=d-marked]')",true)
  const sub = await evaluate('dateSub.textContent')
  await evaluate(`document.querySelector('.note[data-id=d-marked]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:80,clientY:100}))
    window.testNow += 200
    document.querySelector('#branchMenu [data-action=delete]').click()`)
  for (let i=0;i<40 && !(await read()).find(n=>n.id==='d-marked').deletedAt;i++) await delay(25)
  assert.equal((await read()).find(n=>n.id==='d-marked').deletedAt,tomorrow-1200)
  assert.equal(await evaluate("JSON.parse(localStorage['livenotepad.guardianMemory']).neya.days"),2)
  await evaluate('window.testNow='+ (tomorrow+1000))
  for (let i=0;i<65 && await evaluate('dateSub.textContent')===sub;i++) await delay(50)
  assert.notEqual(await evaluate('dateSub.textContent'),sub,'scheduled midnight')
  assert.equal(await evaluate("document.querySelectorAll('[data-deleted-id=d-marked]').length"),0)
  await evaluate("girlUndo.click()")
  for (let i=0;i<40 && (await read()).find(n=>n.id==='d-marked').deletedAt;i++) await delay(25)
  assert.deepEqual(await read(),initial)
  assert.equal(await call(),3)
  assert.match(await evaluate("girlPhrase.textContent"),/встретились|уголок пригрела/)
  assert.equal(await evaluate('navigator.onLine'),false)
})
console.log('I3 offline rollover and NeYa memory passed')

