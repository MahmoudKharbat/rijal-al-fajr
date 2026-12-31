// Replaces the old app's service worker, which would keep opening the saved old copy: clears it and forwards open pages.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const key of await caches.keys()) await caches.delete(key)
  await self.clients.claim()
  await self.registration.unregister()
  for (const c of await self.clients.matchAll({ type: 'window' })) {
    await c.navigate('https://rijalfajr.web.app/' + new URL(c.url).hash).catch(() => {})
  }
})()))
