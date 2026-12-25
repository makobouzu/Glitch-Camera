// The model and runtime (about 40 MB) are kept on the device after the first visit. Page code always tries the network first.
const HEAVY = 'heavy-yolo11n-ort1.24.3', SHELL = 'shell';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== HEAVY && k !== SHELL) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.search) return;
  const heavy = /^\/(model|ort)\//.test(u.pathname);
  e.respondWith((async () => {
    const c = await caches.open(heavy ? HEAVY : SHELL);
    const keep = r => { if (r.status === 200 && !r.redirected) e.waitUntil(c.put(e.request, r.clone()).catch(() => {})); return r; };
    if (heavy) return (await c.match(e.request)) || keep(await fetch(e.request));
    try { return keep(await fetch(e.request)); } catch (x) { const hit = await c.match(e.request); if (hit) return hit; throw x; }
  })());
});
