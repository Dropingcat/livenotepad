import test from 'node:test'
import assert from 'node:assert/strict'
import { getStatus, hydrate, initPrefs, installMirror } from '../www/js/prefs-store.js'

const key='livenotepad.paper.v1'
function localStore(items={}) {
  const data=new Map(Object.entries(items))
  return {
    get length(){return data.size},
    key:i=>[...data.keys()][i]??null,
    getItem:k=>data.get(k)??null, setItem:(k,v)=>data.set(k,String(v)),
    removeItem:k=>data.delete(k), clear:()=>data.clear()
  }
}
function plugin(values={}) {
  return {
    load:async()=>({...values}),
    set:async({key,value})=>{values[key]=value},
    remove:async({key})=>{delete values[key]},
    clear:async()=>{for(const k of Object.keys(values))delete values[k]}
  }
}
test('migration, native precedence, and independent web storage',async()=>{
  const local=localStore({[key]:'night',foreign:'private'})
  const values={}
  const native=plugin(values)
  assert.deepEqual(await hydrate({local,native}),{backend:'native',error:null})
  assert.deepEqual(values,{[key]:'night'})
  local.setItem(key,'day')
  await hydrate({local,native})
  assert.equal(local.getItem(key),'night')
  const host={localStorage:local}
  await initPrefs(host)
  assert.equal(host.localStorage,local)
  assert.equal(getStatus().backend,'localStorage')
})
test('only notebook keys reach native storage, including property writes and removals', async()=>{
  const values={}
  const local=localStore()
  const mirror=installMirror({local,native:plugin(values)})
  mirror.setItem('foreign','x')
  mirror[key]='cream'
  await mirror.setItem('livenotepad.draft.v1','abc')
  assert.deepEqual(values,{[key]:'cream','livenotepad.draft.v1':'abc'})
  await mirror.removeItem(key)
  assert.equal(mirror[key],undefined)
  assert.equal(key in values,false)
  await mirror.clear()
  assert.deepEqual(values,{})
})
test('native commit failure remains visible, writes survive in session',async()=>{
  const native=plugin()
  native.set=async()=>{throw Error('commit failed')}
  const host={localStorage:localStore(),Capacitor:{Plugins:{NotebookPrefs:native}}}
  await initPrefs(host)
  await host.localStorage.setItem(key,'cream')
  assert.equal(host.localStorage.getItem(key),'cream')
  assert.equal(getStatus().error,'commit failed')
})
test('blocked storage and unavailable plugin fall back to memory',async()=>{
  const host={get localStorage(){throw Error('blocked')}}
  await initPrefs(host)
  host.localStorage.setItem(key,'day')
  assert.equal(host.localStorage[key],'day')
  assert.equal(getStatus().backend,'memory')
})
test('native values survive a blocked localStorage getter',async()=>{
  const values={[key]:'night'}
  const host={get localStorage(){throw Error('blocked')},Capacitor:{Plugins:{NotebookPrefs:plugin(values)}}}
  await initPrefs(host)
  assert.equal(host.localStorage[key],'night')
  await host.localStorage.setItem(key,'cream')
  assert.equal(values[key],'cream')
})

test('preview maps lnPreview to canonical Android keys and recovers after a failed write',async()=>{
  const { readFile } = await import('node:fs/promises')
  const source=await readFile(new URL('../www/js/prefs-store.js',import.meta.url),'utf8')
  const preview=source.replaceAll("'livenotepad.","'lnPreview.")
  const prefs=await import('data:text/javascript;base64,'+Buffer.from(preview).toString('base64'))
  const values={[key]:'night'}
  const native=plugin(values)
  const host={localStorage:localStore(),Capacitor:{Plugins:{NotebookPrefs:native}}}
  await prefs.initPrefs(host)
  const previewKey='lnPreview.paper.v1'
  assert.equal(host.localStorage.getItem(previewKey),'night')
  const set=native.set
  native.set=async()=>{throw Error('disk')}
  await host.localStorage.setItem(previewKey,'cream')
  assert.equal(prefs.getStatus().error,'disk')
  native.set=set
  await host.localStorage.setItem(previewKey,'white')
  assert.equal(values[key],'white')
  assert.equal(prefs.getStatus().error,null)
})

test('blocked WebView writes preserve the native value and subsequent edits',async()=>{
  const local=localStore()
  local.setItem=()=>{throw Error('storage unavailable')}
  const values={[key]:'night'}
  const host={localStorage:local,Capacitor:{Plugins:{NotebookPrefs:plugin(values)}}}
  await initPrefs(host)
  assert.equal(host.localStorage.getItem(key),'night')
  await host.localStorage.setItem(key,'cream')
  assert.equal(values[key],'cream')
})
