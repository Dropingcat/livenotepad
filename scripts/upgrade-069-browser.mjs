import {withBrowser} from './i0-browser.mjs'
import {cp,mkdtemp,mkdir} from 'node:fs/promises'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
const base=resolve('.opencode/.tmp')
await mkdir(base,{recursive:true})
const root=await mkdtemp(base+'/upgrade-')
await cp(process.argv[2]||base+'/site069/preview',root,{recursive:true})
await withBrowser(async ({cdp,evaluate,url,disconnect})=>{
  const run=fn=>evaluate('('+fn.toString()+')()')
  await cdp('Page.navigate',{url})
  await wait(1400)
  const from=await run(()=>document.title.split(' · ').at(-1))
  assert.ok(['v0.68-preview.3','v0.69-preview.1','v0.69-preview.2'].includes(from))
  const old=await run(async()=>{
    await navigator.serviceWorker.ready
    const row=document.querySelector('#list [data-id]')
    const key='note:'+row.dataset.id
    const slip={key,label:'старый стикер',color:2,main:true}
    localStorage.setItem('lnPreview.stickers.v1',JSON.stringify([slip]))
    if(document.title.includes('v0.69-preview.')){
      const current={...slip,id:'existing-preview-note',scope:'archive',stackRank:0,origin:{key,createdAt:Date.now()}}
      localStorage.setItem('lnPreview.stickers.v2',JSON.stringify([current]))
    }
    localStorage.setItem('lnPreview.paper.v1',JSON.stringify({theme:'cream',dots:true,large:false}))
    localStorage.setItem('lnPreview.draft.v1',JSON.stringify('Строка для переноса'))
    localStorage.setItem('livenotepad.stickers.v1','root sentinel')
    return key
  })
  await cp(base+'/android694/preview',root,{recursive:true})
  await cdp('Page.reload')
  await wait(2000)
  const check=()=>run(()=>{
    const papers=JSON.parse(localStorage.getItem('lnPreview.stickers.v2'))
    const paper=papers[0]
    return [document.title,document.querySelector('#draft').value,document.documentElement.dataset.paper,
      paper.id,paper.key,paper.origin.key,paper.scope,paper.color,paper.main,
      JSON.parse(localStorage.getItem('lnPreview.stickers.v1'))[0].label,
      localStorage.getItem('livenotepad.stickers.v1'),document.querySelector('#list .paper-slip').innerText]
  })
  const data=await check()
  assert.match(data[0],/0\.69-preview\.4/)
  assert.ok(data[3])
  if(from.startsWith('v0.69-preview.')) assert.equal(data[3],'existing-preview-note')
  assert.deepEqual(data.slice(1),['Строка для переноса','cream',data[3],old,old,'archive',2,true,'старый стикер','root sentinel','старый стикер'])
  await run(async()=>{const reg=await navigator.serviceWorker.ready;await reg.update()})
  for(let i=0;i<60;i++) {
    const keys=await run(()=>caches.keys())
    if(keys.includes('lnPreview-v0.69-preview.4')&&!keys.includes('lnPreview-'+from)) break
    await wait(200)
  }
  console.log('Cache after upgrade',await run(()=>caches.keys()))
  assert.deepEqual(await run(()=>caches.keys()),['lnPreview-v0.69-preview.4'])
  disconnect()
  await cdp('Page.reload')
  await wait(1500)
  assert.deepEqual(await check(),data)
  console.log('PASS '+from+' to preview.4, stable ID, settings, draft, legacy and root isolation, offline restart')
},root)
