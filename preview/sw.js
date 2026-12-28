self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(k=>/^lnPreview-v\d/.test(k)).map(k=>caches.delete(k)))
  await self.registration.unregister()
})()))
self.addEventListener('fetch',event=>{
  if(event.request.mode==='navigate')event.respondWith(Response.redirect(new URL('../?from=preview',self.location.href).href,302))
})
