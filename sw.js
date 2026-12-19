const files=['/','/bridge','/base.css','/icon.svg','/common.js','/motion.js','/bridge.js','/map.js','/app.webmanifest']
self.oninstall=e=>e.waitUntil(caches.open('fieldkit3').then(c=>c.addAll(files)).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(self.clients.claim())
self.onfetch=e=>{
 const url=new URL(e.request.url)
 if(url.origin===location.origin&&files.includes(url.pathname)&&e.request.method==='GET')
 e.respondWith(fetch(e.request).catch(()=>caches.match(url.pathname)))
}
