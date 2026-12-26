// Remove only caches from the retired game at this scope.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const scope = self.registration.scope;
  await self.clients.claim();
  const windows = await self.clients.matchAll({type:'window'});
  const keys = await caches.keys();
  await Promise.allSettled(keys.filter(k => k.startsWith("pixel-farm-rpg-")).map(k => caches.delete(k)));
  await self.registration.unregister();
  await Promise.allSettled(windows.filter(w => w.url.startsWith(scope) &&
    ['', 'index.html', 'offline.html'].includes(new URL(w.url).pathname.slice(new URL(scope).pathname.length)))
    .map(w => w.navigate(scope)));
})()));
