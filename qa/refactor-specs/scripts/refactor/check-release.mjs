import assert from 'node:assert/strict';
import {readFile,readdir,realpath} from 'node:fs/promises';
import {resolve,relative,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export async function verifyRelease(dir){
  dir=await realpath(dir);
  const manifest=JSON.parse(await readFile(resolve(dir,'release-manifest.json'),'utf8'));
  assert.ok(typeof manifest.buildId==='string' && manifest.buildId.trim());
  assert.ok(manifest.files && typeof manifest.files==='object' && !Array.isArray(manifest.files));
  const required=['index.html','js/app.js','js/bootstrap.js','sw.js','manifest.json'];
  async function walk(base){
    for(const entry of await readdir(base,{withFileTypes:true})){
      const p=resolve(base,entry.name);
      if(entry.isDirectory()) await walk(p);
      else if(entry.isFile() && /\.(?:js|mjs|css|html|json|webmanifest|png|svg|ico|woff2?)$/i.test(entry.name) && entry.name!=='release-manifest.json') required.push(relative(dir,p).split(sep).join('/'));
    }
  }
  await walk(dir);
  for(const name of new Set(required)) assert.ok(Object.hasOwn(manifest.files,name),`manifest misses ${name}`);
  for(const [name,sha] of Object.entries(manifest.files)){
    assert.ok(!name.includes('\\')&&!name.startsWith('/')&&!name.split('/').includes('..')&&name!=='release-manifest.json',`unsafe/self-referential manifest path ${name}`);
    const path=await realpath(resolve(dir,name)); assert.ok(path.startsWith(dir+sep));
    assert.match(sha,/^[0-9a-f]{64}$/i);
    assert.equal(createHash('sha256').update(await readFile(path)).digest('hex'),sha.toLowerCase(),`hash mismatch ${name}`);
  }
  return manifest;
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){await verifyRelease(process.argv[2]||'www'); console.log('Release hashes OK');}
