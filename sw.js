// Cleary Pitching service worker.
// Files with a fingerprint in the name never change, so they are saved once and served from the phone.
// The page itself still comes from the network first, so everyone gets a new version right away.
const BUILD = '6c3b5cd418';
const CORE = ['clubhouse.b1dd5cadea.webp','clubhouse-phone.24d3bcc487.webp','fonts/barlow-condensed-latin-600-normal.woff2','fonts/barlow-condensed-latin-700-normal.woff2','fonts/barlow-latin-400-normal.woff2','fonts/barlow-latin-500-normal.woff2','fonts/barlow-latin-600-normal.woff2','fonts/barlow-latin-700-normal.woff2','supabase.1b1f9fe020.js','looks.5dbb39e583.css','screens.cdb33edc6f.css','app.005d3d2d40.css','part-1.3d0ee63411.js','part-2.a41e893ae0.js','part-3.a118ed000c.js','part-4.340c3eff52.js','part-5.939ec79922.js','part-6.fe0d32f29b.js','part-7.f9ee785afc.js','part-8.2fadd9cefb.js','part-9.3947144a7c.js','part-10.2f4ac65e99.js','part-11.12d0dd324f.js','part-12.b56517f2b4.js','part-13.9bba9f7db8.js','part-14.2d5addebac.js','part-15.d987683363.js','part-16.58dc6f842f.js','part-17.5af5ce7a36.js','part-18.674bf6c12d.js','part-19.3a345e6ab7.js','part-20.a5274d3004.js','part-21.7b34018bfc.js','part-22.fe49d49d00.js','part-23.64e4aae93c.js','part-24.bf7d7f83f4.js','part-25.237a160eb7.js','part-26.d15421afad.js','part-27.7ed599b9d4.js','part-28.0461bf04b9.js','part-29.6dbaec4bfd.js','part-30.410f7e2866.js','part-31.662972be81.js','part-32.52cee5c42d.js','part-33.856558f01a.js','part-34.3e5c6888b4.js','part-35.8e033e438c.js','part-36.a7a7009f26.js','part-37.d9494da25d.js','part-38.d1a94a1f1b.js','part-39.27b319d298.js','part-40.3b76551425.js','part-41.de254ba431.js','part-42.987bc3787b.js','part-43.db5d508dba.js','part-44.7d7f3ec1de.js','part-45.ec41b67bff.js','part-46.9e1aa78c40.js','part-47.5abfb47d6f.js','part-48.53526cb92e.js','part-49.0421b4fbad.js','part-50.ac4ee60aef.js','part-51.d43b3474e9.js','part-52.54e746eb31.js','part-53.82561fdd22.js','part-54.166a78ae17.js'];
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
