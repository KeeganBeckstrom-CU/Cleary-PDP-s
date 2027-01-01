// Cleary Pitching service worker.
// Files with a fingerprint in the name never change, so they are saved once and served from the phone.
// The page itself still comes from the network first, so everyone gets a new version right away.
const BUILD = '414983aa30';
const CORE = ['clubhouse.b1dd5cadea.webp','clubhouse-phone.24d3bcc487.webp','fonts/barlow-condensed-latin-600-normal.woff2','fonts/barlow-condensed-latin-700-normal.woff2','fonts/barlow-latin-400-normal.woff2','fonts/barlow-latin-500-normal.woff2','fonts/barlow-latin-600-normal.woff2','fonts/barlow-latin-700-normal.woff2','supabase.1b1f9fe020.js','looks.5dbb39e583.css','screens.cdb33edc6f.css','app.acd368b3ef.css','part-1.2e792bacb0.js','part-2.01cdabf543.js','part-3.a118ed000c.js','part-4.69da95d9d3.js','part-5.939ec79922.js','part-6.c7975728ac.js','part-7.f9ee785afc.js','part-8.2fadd9cefb.js','part-9.8e795bd3fe.js','part-10.717f9b3c54.js','part-11.12d0dd324f.js','part-12.b56517f2b4.js','part-13.9bba9f7db8.js','part-14.13de51a0f6.js','part-15.d987683363.js','part-16.25bec45cda.js','part-17.105a6658df.js','part-18.6247e715c2.js','part-19.f1f657f5c8.js','part-20.f61b183b7d.js','part-21.343f6cc230.js','part-22.895b82ff7c.js','part-23.36c590cc52.js','part-24.b17c81f14e.js','part-25.b6f7475e2a.js','part-26.3dc2351037.js','part-27.5318dbcdef.js','part-28.fc0ae66292.js','part-29.90fcc6fcbb.js','part-30.7f4e46cd90.js','part-31.9d8fcf7baa.js','part-32.7ed599b9d4.js','part-33.2f9899d9d7.js','part-34.19426ed87c.js','part-35.8f9528575c.js','part-36.65df6936fd.js','part-37.53d80f0a22.js','part-38.856558f01a.js','part-39.37ffd0505d.js','part-40.5a2894d0a8.js','part-41.a7a7009f26.js','part-42.d99865c60f.js','part-43.aec2158ae2.js','part-44.4ec59f3748.js','part-45.3b76551425.js','part-46.de254ba431.js','part-47.ac20e51665.js','part-48.399f3dc524.js','part-49.7d7f3ec1de.js','part-50.b2ade15326.js','part-51.ec41b67bff.js','part-52.9e1aa78c40.js','part-53.4b9b4e6223.js','part-54.53526cb92e.js','part-55.38c6598300.js','part-56.8c53a2eb9c.js','part-57.960030c407.js','part-58.b21ea22ad7.js','part-59.5f05ab4e71.js','part-60.66fabf1ca0.js','part-61.7fbfec40ef.js','part-62.30502f4016.js'];
const OLD = ['cu-shell'];   // caches of the app this one replaces
const FILES = 'cu-files-v1', SHELL = 'cu-shell-v2', PAGE = new URL('./', self.registration.scope).href;
const STAMPED = /\.[0-9a-f]{10}\.[a-z0-9]+$|\/img\/[0-9a-f]{10}\.[a-z]+$|\/fonts\/[^/]+\.woff2$/;

self.addEventListener('install', e => {
  self.skipWaiting();
  // save the page too, so the app opens offline even right after the very first visit
  e.waitUntil(caches.open(SHELL).then(c => fetch(PAGE, { cache: 'no-store' }).then(r => r.ok && c.put(PAGE, r))).catch(() => {}));
  e.waitUntil(caches.open(FILES).then(async c => {
    const have = new Set((await c.keys()).map(r => new URL(r.url).pathname));
    await Promise.all(CORE.map(u => new URL(u, self.registration.scope)).filter(u => !have.has(u.pathname)).map(u => c.add(u.href).catch(() => {})));
  }));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  const names = await caches.keys();
  // the old app's copy; the other team's app may keep its own in the same cache, so only this app's part goes
  await Promise.all(names.filter(n => OLD.includes(n)).map(async n => { const o = await caches.open(n); await Promise.all((await o.keys()).filter(r => r.url.startsWith(self.registration.scope)).map(r => o.delete(r))); }));
  const c = await caches.open(FILES), keep = new Set(CORE.map(u => new URL(u, self.registration.scope).pathname));
  // code from older versions goes; pictures and fonts stay
  await Promise.all((await c.keys()).filter(r => /\.(js|css)$/.test(new URL(r.url).pathname) && !keep.has(new URL(r.url).pathname)).map(r => c.delete(r)));
  await self.clients.claim();
})()));

async function page(e, r) {
  const shell = await caches.open(SHELL), saved = await shell.match(PAGE);
  const net = fetch(r.url, { cache: 'no-store', credentials: 'same-origin' }).then(async res => { if (res.ok) await shell.put(PAGE, res.clone()); return res; });
  e.waitUntil(net.catch(() => {}));
  if (!saved) return net;
  // weak signal: after 2.5 seconds open the saved copy; the app checks version.json and refreshes itself if it is behind
  return Promise.race([net.catch(() => saved), new Promise(ok => setTimeout(() => ok(saved), 2500))]);
}
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (u.origin !== self.location.origin || !u.href.startsWith(self.registration.scope)) return;
  if (STAMPED.test(u.pathname)) {
    e.respondWith(caches.open(FILES).then(async c => { const hit = await c.match(u.origin + u.pathname); if (hit) return hit; const res = await fetch(r); if (res.ok) c.put(u.origin + u.pathname, res.clone()); return res; }));
  } else if (r.mode === 'navigate' && (u.origin + u.pathname) === PAGE) {
    e.respondWith(page(e, r));
  } else if (r.mode === 'navigate' && u.href.startsWith(PAGE + 'index%20Cleary.html')) {
    e.respondWith(Response.redirect(PAGE + u.search, 302));   // old links and notifications; the browser keeps the part after #
  } else if (u.pathname.endsWith('version.json')) {
    e.respondWith(fetch(r.url, { cache: 'no-store' }));
  }
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data && e.data.text() }; }
  e.waitUntil((async () => {
    const tag = d.tag || 'cleary-morning', at = Date.now(), id = Math.random();
    await self.registration.showNotification(d.title || 'Cleary Pitching', {
      body: d.body || "Today's throwing work is ready. Get it done and log it.",
      icon: 'icon-192.png',
      badge: 'badge-96.png',
      tag,
      renotify: true,
      requireInteraction: true,
      timestamp: at,
      data: { url: d.url || 'index%20Cleary.html#daily-work', tag, at, id }
    });
    // iPhones keep the old alert for a chat next to the new one, so once the new one is up, take the older ones down
    try {
      for (const n of await self.registration.getNotifications()) {
        const o = n.data || {};
        if ((n.tag || o.tag) === tag && o.id !== id && (o.at || 0) <= at) n.close();
      }
    } catch (_) {}
    try { if (d.n != null && self.navigator.setAppBadge) await (d.n ? self.navigator.setAppBadge(d.n) : self.navigator.clearAppBadge()); } catch (_) {}
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data && e.notification.data.url || 'index%20Cleary.html#daily-work', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    for (const w of ws) {
      if (w.url.startsWith(self.registration.scope) && 'focus' in w) { w.navigate(url).catch(() => {}); return w.focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
