import vm from 'node:vm';
import assert from 'node:assert/strict';
export function swHarness(source,{network=async()=>new Response('unavailable',{status:503}), cached}={}){
  const handlers=new Map(), puts=[], data=new Map();
  const key=r=>typeof r==='string'?new URL(r,'https://test.local/').href:r.url;
  if(cached) data.set('https://test.local/js/app.js',cached);
  const cache={match:async r=>data.get(key(r))?.clone(),put:async(r,v)=>{puts.push(key(r));data.set(key(r),v.clone());},addAll:async()=>{}};
  const caches={open:async()=>cache,match:cache.match,keys:async()=>[],delete:async()=>true};
  const self={location:new URL('https://test.local/sw.js'),registration:{scope:'https://test.local/'},addEventListener:(n,f)=>handlers.set(n,f),skipWaiting:async()=>{},clients:{claim:async()=>{},matchAll:async()=>[]}};
  vm.runInNewContext(source,{self,caches,fetch:network,URL,Request,Response,Headers,console,Promise,setTimeout,clearTimeout,location:self.location},{filename:'sw.js'});
  return {puts,async fetch(path='/js/app.js'){
    const request=new Request(new URL(path,self.location)); let response; const work=[];
    assert.ok(handlers.has('fetch'),'missing fetch listener');
    handlers.get('fetch')({request,respondWith:p=>{response=Promise.resolve(p);},waitUntil:p=>work.push(Promise.resolve(p))});
    assert.ok(response,'SW did not intercept release resource');
    const value=await response; await Promise.all(work); assert.ok(value instanceof Response,'SW must return a Response even on cache miss');
    return {value,waitCount:work.length};
  }};
}
