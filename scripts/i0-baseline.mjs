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
    `window.Date = class extends Date {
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
  const initial = await read({ notes, entities })
  assert.deepEqual(initial, [...notes].sort((a,b) => a.id.localeCompare(b.id)))
  assert.deepEqual(ids(initial), expected.stored)
  disconnect()
  await cdp('Network.enable')
  await cdp('Network.emulateNetworkConditions', {
    offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0
  })
  async function capture() {
    await evaluate('window.i0OldPage = true')
    await open("!window.i0OldPage && document.querySelector('#list .note.closed') != null", true)
    assert.equal(await evaluate('navigator.onLine'), false)
    assert.equal(await evaluate('Date.now()'), now)
    const stored = await read()
    assert.deepEqual(stored, initial)
    const model = await evaluate(`(async () => {
      const {computeSheet} = await import('./js/sheet-view.js')
      const {rankAgenda} = await import('./js/agenda-order.js')
      const live = computeSheet(${JSON.stringify(stored)}, {now: Date.now()})
      return {live:live.map(n => n.id),agenda:rankAgenda(live, Date.now()).order}
    })()`)
    const ui = await observe(evaluate)
    console.log(JSON.stringify({ model, ui }))
    assert.deepEqual(model.live, expected.live)
    assert.deepEqual(model.agenda, expected.agenda)
    for (const key of ['sheet', 'done', 'trash', 'overdue', 'digest']) {
      assert.deepEqual(ids(ui[key]), expected[key], key)
      for (const row of ui[key]) assert.ok(row.text.includes(row.id), key + ' ' + row.id)
    }
    assert.deepEqual([...ids(ui.overdue), ...ids(ui.sheet)], model.agenda)
    assert.deepEqual(await read(), initial)
    return { model, ui }
  }
  const first = await capture()
  assert.deepEqual(await capture(), first)
})
console.log('I0 offline comparison passed')
