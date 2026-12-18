// Lumen app helper: lets Lumen install as an app, open with a weak connection, and show phone notifications.
// The page is always fetched fresh when online; the saved copy is only used offline.
// Requests to the Lumen server (Google Apps Script) are never cached.
const CACHE = 'lumen-v2', AUTH = 'lumen-auth';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-180.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== AUTH).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/__auth')) return;
  e.respondWith(fetch(e.request).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html'))));
});

// A push has no message inside it. It just says "something's new", so ask Lumen what it is and show it.
self.addEventListener('push', e => { e.waitUntil(showNew()); });
async function showNew() {
  let notes = [];
  try {
    const saved = await (await caches.open(AUTH)).match('./__auth');
    if (saved) { const a = await saved.json();
      const res = await fetch(a.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ app: 'lumen', action: 'pushPeek', token: a.token }) });
      const j = await res.json(); if (j.ok) notes = j.notes; }
  } catch (err) {}
  if (!notes.length) notes = [{ title: 'Lumen', body: 'You have something new in Lumen.', url: '#/alerts' }];
  await Promise.all(notes.map((n, i) => self.registration.showNotification(n.title, { body: n.body, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'lumen-' + Date.now() + '-' + i, data: { url: n.url } })));
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL('./' + ((e.notification.data && e.notification.data.url) || '#/'), self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) { if ('navigate' in c) c.navigate(url); return c.focus(); }
    return clients.openWindow(url);
  }));
});
