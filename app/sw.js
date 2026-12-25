// MezLab sans Internet : toujours la version du site quand il répond, sinon la dernière gardée sur l'appareil.
const NAME = 'mezlab-1', SHELL = ['./', 'index.html', 'style.css', 'icon.svg', 'data/index.json', 'vendor/pinets.min.browser.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(NAME).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== NAME).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/apk/')) return;
  const key = u.origin + u.pathname;
  e.respondWith((async () => {
    const c = await caches.open(NAME);
    try { const x = await fetch(r.mode === 'navigate' ? key : new Request(r, { cache: 'no-cache' })); if (x.ok && x.status === 200) e.waitUntil(c.put(key, x.clone()).catch(() => {})); return x; }
    catch (err) { const y = await c.match(key) || (r.mode === 'navigate' && await c.match('./')); if (y) return y; throw err; }
  })());
});
