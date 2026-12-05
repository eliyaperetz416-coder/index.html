// Replaces the old demo's offline copy: clear every saved file, take over at once and
// reload open windows, so they show the "the real app is live" screen.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key);
    await self.clients.claim();
    for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
  })());
});
self.addEventListener('fetch', () => {}); // always from the network
