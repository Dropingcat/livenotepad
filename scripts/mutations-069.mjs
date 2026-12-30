import {cp,mkdtemp,readFile,writeFile,mkdir} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const tmp=new URL('../.opencode/.tmp/',import.meta.url)
await mkdir(tmp,{recursive:true})
const root=await mkdtemp(new URL('mut069-',tmp))
await mkdir(root+'/www/js',{recursive:true})
await mkdir(root+'/test')
await writeFile(root+'/package.json',JSON.stringify({type:'module'}))
const cases=[
  ['sticker-model','max + 1;','max - 1;'],
  ['paper-drag','>= THRESHOLD','> THRESHOLD'],
  ['day-index','Math.min(day, last)','day'],
  ['cloud-profile','temperature > 2','temperature > 3'],
  ['phrase-book','.toLowerCase()',''],
]
for (const [name,from,to] of cases) {
  const file=root+'/www/js/'+name+'.js'
  const original=await readFile(new URL('../www/js/'+name+'.js',import.meta.url),'utf8')
  assert.ok(original.includes(from))
  const test='test/'+name+'.test.js'
  await cp(new URL('../'+test,import.meta.url),root+'/'+test)
  const run=()=>spawnSync(process.execPath,['--test','--test-reporter=tap',test],{cwd:root,encoding:'utf8'})
  await writeFile(file,original)
  assert.equal(run().status,0)
  await writeFile(file,original.replace(from,to))
  const r=run()
  assert.equal(r.status,1,name)
  assert.match(r.stdout,/ERR_ASSERTION/)
  console.log(name,r.stdout.split('\n').find(l=>l.startsWith('not ok')))
}
