/* Service Worker - EXPLONORTE SpA
   App shell: network-first (updates visibles) con fallback a caché (offline).
   CDN libs: stale-while-revalidate.
   Auto-actualización: SKIP_WAITING + controllerchange para que la apk instalada reciba cambios. */
const CACHE='explonorte-v5';
const APP_SHELL=[
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];
const CDN_LIBS=[
  'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js'
];

self.addEventListener('install', e=>{
  self.skipWaiting();
  e.waitUntil((async()=>{
    const c=await caches.open(CACHE);
    await c.addAll(APP_SHELL).catch(()=>{});
    await Promise.all(CDN_LIBS.map(u=>fetch(u,{mode:'no-cors'}).then(r=>c.put(u,r.clone())).catch(()=>{})));
  })());
});

self.addEventListener('message', e=>{
  if(e.data==='SKIP_WAITING'){ self.skipWaiting(); }
});

self.addEventListener('activate', e=>{
  e.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)));
    self.clients.claim();
  })());
});

self.addEventListener('fetch', e=>{
  const req=e.request;
  if(req.method!=='GET') return;
  const url=new URL(req.url);

  // Navegación y mismo origen: network-first con fallback a caché
  if(req.mode==='navigate' || url.origin===self.location.origin){
    e.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      try{
        const r=await fetch(req);
        cache.put(req.url.includes('index.html')||req.url.endsWith('/')?'./index.html':req, r.clone());
        return r;
      }catch(err){
        const cached=await cache.match('./index.html') || await cache.match(req);
        if(cached) return cached;
        return new Response('Sin conexión y sin caché local.',{status:503});
      }
    })());
    return;
  }

  // CDN: stale-while-revalidate
  if(url.origin!==self.location.origin){
    e.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      const cached=await cache.match(req);
      const fetchPromise=fetch(req).then(r=>{ cache.put(req,r.clone()); return r; }).catch(()=>cached);
      return cached||fetchPromise;
    })());
    return;
  }
});
