import {readFile, writeFile, mkdir} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const android=process.argv.includes('--android')
const dist=join(root,'.opencode','.tmp',android?'android694':'pages-069','preview')
const version=android?'v0.69-preview.4':'v0.69-preview.2'
const worker=await readFile(join(root,'www','sw.js'),'utf8')
const assets=new Set(['sw.js',...Array.from(worker.matchAll(/^\s*'\.\/([\w./-]+)',?\s*$/gm),m=>m[1])])
if (!assets.has('js/stickers.js') || !assets.has('index.html') || !assets.has('js/guardian-key.js')) throw Error('Incomplete shell')
for(const name of assets) {
  if (!/^(?:index\.html|manifest\.webmanifest|sw\.js|js\/[\w-]+\.js|icons\/[\w-]+\.png|css\/[\w-]+\.css)$/.test(name)) throw Error('Bad asset '+name)
  const path=join(dist,name)
  await mkdir(dirname(path),{recursive:true})
  let data
  if (name==='js/guardian-key.js') data="export const GUARDIAN_KEY_B64 = '';\n"
  else if (name.endsWith('.png')) data=await readFile(join(root,'www',name))
  else {
    data=await readFile(join(root,'www',name),'utf8')
    if (name.endsWith('.js')) data=data.replaceAll("'livenotepad.","'lnPreview.").replaceAll("indexedDB.open('livenotepad',","indexedDB.open('lnPreview',")
    if (name==='sw.js') data=data.replace("const CACHE_PREFIX = 'livenotepad-';","const CACHE_PREFIX = 'lnPreview-';")
    if (['index.html','sw.js','js/constants.js'].includes(name)) data=data.replaceAll('v0.69',version)
    if (name==='index.html') data=data.replace('<meta charset="UTF-8">','<meta charset="UTF-8">\n<meta name="robots" content="noindex">\n<meta http-equiv="Content-Security-Policy" content="connect-src \'self\' https://foundation-models.api.cloud.ru">')
    if (name==='manifest.webmanifest') {
      const manifest=JSON.parse(data)
      data=JSON.stringify({...manifest,name:'Живой блокнот · Предпросмотр',short_name:'Блокнот β'},null,2)+'\n'
    }
    if (/(?:github_pat_|gh[pousr]_[\w]{24}|-----BEGIN .*PRIVATE KEY|Bearer [a-zA-Z0-9._-]{20})/.test(data)) throw Error('Unexpected credential material in '+name)
  }
  await writeFile(path,data)
}
console.log(version, assets.size, 'assets')
