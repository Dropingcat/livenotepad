import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {verifyRelease} from '../../../scripts/refactor/check-release.mjs';
import {swHarness} from '../helpers/sw-vm.mjs';
import {deferred,order} from '../helpers/target.mjs';
test('helper: deterministic reverse resolution',async()=>{const a=deferred(),b=deferred(),seen=[];const x=a.promise.then(v=>seen.push(v)),y=b.promise.then(v=>seen.push(v));b.resolve('B');await y;a.resolve('A');await x;assert.deepEqual(seen,['B','A']);});
test('helper: event order rejects wrong order',()=>{assert.throws(()=>order([{type:'B'},{type:'A'}],'A','B'));});
test('release verifier rejects tampering and missing coverage',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'ln-test-'));t.after(()=>rm(dir,{recursive:true,force:true}));await mkdir(join(dir,'js'));
 const files={};for(const p of ['index.html','js/app.js','js/bootstrap.js','sw.js','manifest.json']){await writeFile(join(dir,p),p);files[p]=createHash('sha256').update(p).digest('hex');}
 const manifest=()=>writeFile(join(dir,'release-manifest.json'),JSON.stringify({buildId:'A',files}));await manifest();await verifyRelease(dir);
 await writeFile(join(dir,'js/app.js'),'tampered');await assert.rejects(verifyRelease(dir),/hash mismatch/);
 await writeFile(join(dir,'js/app.js'),'js/app.js');delete files['js/app.js'];await manifest();await assert.rejects(verifyRelease(dir),/manifest misses/);
});
test('SW harness detects cache miss returning undefined',async()=>{const sw=swHarness(`self.addEventListener('fetch',e=>e.respondWith(caches.match(e.request)))`);await assert.rejects(sw.fetch(),/must return a Response/);});
test('SW harness sees cached response and waitUntil',async()=>{const sw=swHarness(`self.addEventListener('fetch',e=>{e.waitUntil(Promise.resolve());e.respondWith(caches.match(e.request))})`,{cached:new Response('cached')});const r=await sw.fetch();assert.equal(await r.value.text(),'cached');assert.equal(r.waitCount,1);});
