import {withBrowser} from './i0-browser.mjs'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
await withBrowser(async({cdp,evaluate,url})=>{
  await cdp('Page.navigate',{url})
  const run=fn=>evaluate('('+fn.toString()+')()')
  await wait(1200)
  const day=await run(async()=>{
    const dbName=(await indexedDB.databases()).map(v=>v.name).find(k=>['lnPreview','livenotepad'].includes(k))
    const date=new Date()
    date.setHours(12,0,0,0)
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(dbName)
      req.onsuccess=()=>{
        const db=req.result,tx=db.transaction('notes','readwrite'),store=tx.objectStore('notes')
        const all=store.getAll()
        all.onsuccess=()=>{
          for(let i=1;i<=125;i++){
            date.setDate(date.getDate()-1)
            const at=date.getTime()
            store.put({...all.result[0],id:'prior'+i,text:'День '+i,createdAt:at,completedAt:at+60000,dueAt:null,branch:'byt',deletedAt:null})
          }
        }
        tx.oncomplete=()=>{db.close();resolve([date.getFullYear(),date.getMonth()+1,date.getDate()].map(v=>String(v).padStart(2,'0')).join('-'))}
        tx.onerror=()=>reject(tx.error)
      }
    })
  })
  await cdp('Page.reload')
  await wait(1300)
  await run(()=>document.querySelector('#historyBtn').click())
  await evaluate("archivePicker.value="+JSON.stringify(day)+";archivePicker.dispatchEvent(new Event('change'))")
  assert.deepEqual(await run(()=>[historyRows.querySelectorAll('[data-history-id]').length,historyRows.textContent.includes('День 125'),historyCount.textContent.includes('Внесено 1 · Закрыто 1')]),[1,true,true])
  await run(()=>archiveOlder.click())
  assert.equal(await run(()=>historyRows.querySelectorAll('[data-history-id]').length),0)
  await run(()=>archiveNewer.click())
  for(const label of ['A','B','<img src=x>','Г','Д']){
    await run(()=>{historyRows.querySelector('.paper-slip,.attach-slip').click();stickerDialog.querySelector('[data-plus]')?.click()})
    assert.equal(await run(()=>slipLabel.value),'')
    await evaluate("slipLabel.value="+JSON.stringify(label)+";slipForm.requestSubmit()")
  }
  assert.match(await run(()=>historyRows.querySelector('.paper-slip').textContent),/×5/)
  await run(()=>historyRows.querySelector('.paper-slip').click())
  assert.equal(await run(()=>!!stickerDialog.querySelector('img')),false)
  assert.deepEqual(await run(()=>Array.from(stickerDialog.querySelectorAll('[data-pick]'),b=>b.textContent)),['Д','Г','<img src=x>','B','A'])
  await run(()=>{stickerDialog.querySelector('[data-pick="3"]').click();slipRemove.click()})
  assert.match(await run(()=>historyRows.querySelector('.paper-slip').textContent),/×4/)
  console.log('PASS 125 days, same-day counts, empty day, five papers, literal markup, middle removal')
})
