// Offline: network first (so updates arrive), cache as the fallback.
// Feature threads: you don't need to list your files; anything fetched once is cached.
// Bump CACHE when you want old caches dropped.
const CACHE = 'habits-v1';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png',
  './css/tokens.css', './css/app.css', './css/habits.css',
  './js/app.js', './js/core/brand.js', './js/core/dates.js', './js/core/habits.js', './js/core/store.js', './js/core/registry.js',
  './js/ui/dom.js', './js/ui/icons.js', './js/ui/sheet.js', './js/ui/theme.js',
  './js/views/habits.js', './js/views/habit-page.js', './js/views/habit-editor.js', './js/views/quantity.js', './js/views/settings.js',
  './js/features/index.js', './js/features/placeholder.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('habits-') && k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !font) return;
  if (font) { // fonts never change: cache first
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)); return r; })));
    return;
  }
  e.respondWith(fetch(req).then((r) => {
    if (r.ok && r.type === 'basic') { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)); }
    return r;
  }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html'))));
});
