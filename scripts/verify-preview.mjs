import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {checkScope} from './preview-scope.mjs'

const cwd=fileURLToPath(new URL('../',import.meta.url))
const git=(...args)=>execFileSync('git',args,{cwd})
const revision=git('rev-parse','--verify','refs/heads/gh-pages^{commit}').toString().trim()
const changed=git('diff','--no-renames','--name-only','-z',revision+'^',revision).toString().split('\0').slice(0,-1)
checkScope(changed)
const files=new Map()
for (const entry of git('ls-tree','-r','-z',revision,'preview/').toString().split('\0').slice(0,-1)) {
  const [meta,path]=entry.split('\t')
  if(!meta.startsWith('100644 blob ')) throw Error('Unexpected file type '+path)
  files.set(path,git('show',revision+':'+path))
}
checkScope([...files.keys()])
const read=path=>files.get('preview/'+path)?.toString()??''
if(read('js/guardian-key.js').trim()!=="export const GUARDIAN_KEY_B64 = '';") throw Error('Guardian key stub required')
if(!read('js/app.js').includes("indexedDB.open('lnPreview',") || !read('sw.js').includes("CACHE_PREFIX = 'lnPreview-'")) throw Error('Preview storage isolation missing')
const version=read('js/constants.js').match(/APP_VERSION = '(v[\w.-]+)'/)?.[1]
if(!version || !read('index.html').includes(version) || !read('sw.js').includes(version)) throw Error('Version mismatch')
for(const [,asset] of read('sw.js').matchAll(/^\s*'\.\/([^']+)',?\s*$/gm)) {
  if(!files.has('preview/'+asset)) throw Error('Missing shell asset '+asset)
}
console.log('Local scope OK',revision,version,files.size)
if(!process.argv.includes('--local')) {
  const remote=git('ls-remote','https://github.com/Dropingcat/livenotepad.git','refs/heads/gh-pages').toString().split(/\s/)[0]
  if(remote!==revision) throw Error('Remote gh-pages differs from local revision')
  const check=async path=>{
    const url='https://dropingcat.github.io/livenotepad/'+path+'?build='+revision.slice(0,12)
    const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(20000)})
    if(!response.ok || !Buffer.from(await response.arrayBuffer()).equals(files.get(path))) throw Error('Remote mismatch '+path+' HTTP '+response.status)
  }
  const paths=[...files.keys()]
  for(let i=0;i<paths.length;i+=5) await Promise.all(paths.slice(i,i+5).map(check))
  console.log('Pages verified',files.size,'files')
}
