const cacheName='livenotepad-web-0.69.2'
const base=new URL('./',self.location.href)
const index=new URL('index.html',base).href
const shell=['manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png','icons/maskable-512.png']
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const response=await fetch(index+'?app=0.69.2',{cache:'reload'})
  if(!response.ok || !(await response.clone().text()).includes('Живой блокнот · v0.69.2')) throw Error('Site update pending')
  const cache=await caches.open(cacheName)
  await cache.put(index,response)
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(k=>k!==cacheName && /^livenotepad-(?:v\d|web-\d)/.test(k)).map(k=>caches.delete(k)))
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const request=event.request
  const url=new URL(request.url)
  if(request.method!=='GET'||url.origin!==base.origin||!url.pathname.startsWith(base.pathname))return
  const path=url.pathname.slice(base.pathname.length)
  if(request.mode==='navigate' && ['preview/','preview/index.html','preview'].includes(path)){
    event.respondWith(Response.redirect(base.href+'?from=preview',302))
    return
  }
  const home=request.mode==='navigate' && (path==='' || path==='index.html')
  if(!home && !shell.includes(path))return
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    const hit=await cache.match(home?index:request)
    if(hit)return hit
    const response=await fetch(request)
    if(response.ok)await cache.put(home?index:request,response.clone()).catch(()=>{})
    return response
  })())
})
