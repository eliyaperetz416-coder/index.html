// Service worker: keeps a copy of the app on the phone so it opens instantly and works
// without a connection, and lets the app offer a new version (see js/pwa.js).
//
// Every release changes VERSION (the same value as APP_VERSION in js/pwa.js; a unit test
// checks they match and that every app file is listed below). The new worker downloads
// the new files and waits; the app then shows "a new version is ready" with an install
// button, which tells the waiting worker to take over.
const VERSION = '2026.12.04-10';
const CACHE = `shopping-list-${VERSION}`;

const APP_FILES = [
  './',
  'index.html',
  'privacy.html',
  'accessibility.html',
  'manifest.json',
  'css/app.css',
  'css/page.css',
  'fonts/rubik-hebrew-wght-normal.woff2',
  'fonts/rubik-latin-wght-normal.woff2',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'i18n/he.js',
  'js/words/he.js',
  'js/account.js',
  'js/actions.js',
  'js/app.js',
  'js/auth.js',
  'js/autocomplete.js',
  'js/category.js',
  'js/celebrate.js',
  'js/codes.js',
  'js/confirm.js',
  'js/connection.js',
  'js/debug.js',
  'js/boot.js',
  'js/splash.js',
  'js/errors.js',
  'js/firebase.js',
  'js/gestures.js',
  'js/html.js',
  'js/i18n.js',
  'js/icons.js',
  'js/ids.js',
  'js/item-edit.js',
  'js/quantity.js',
  'js/keep-awake.js',
  'js/learned.js',
  'js/list-manage.js',
  'js/lists-ui.js',
  'js/model.js',
  'js/profile.js',
  'js/pwa.js',
  'js/recategorize-legacy.js',
  'js/recategorize.js',
  'js/render.js',
  'js/resort-ui.js',
  'js/settings.js',
  'js/state.js',
  'js/stats-calc.js',
  'js/stats.js',
  'js/suggest.js',
  'js/swipe.js',
  'js/sync.js',
  'js/templates-ui.js',
  'js/templates.js',
  'js/ui.js',
  'js/undo.js',
  'js/util.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('shopping-list-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

// This app's own files and the Firebase code are served from the copy. Google sign-in and the
// database go straight to the network (Firestore keeps its own offline copy).
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // The Firebase code itself never changes for a version number, so it is kept once
  // used: opening the app then waits for no download (eliya, 2026-12-04: "faster").
  if (url.origin === 'https://www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((cache) => cache.put(req, copy)); }
      return res;
    })));
    return;
  }
  if (url.origin !== self.location.origin || url.pathname.startsWith('/__/')) return;

  if (req.mode === 'navigate') {
    // Opening a page (also the app with ?join=CODE): the saved copy; without one the
    // network; offline and unknown, the app itself.
    event.respondWith(caches.match(req, { ignoreSearch: true })
      .then((hit) => hit || fetch(req).catch(() => caches.match('index.html'))));
    return;
  }
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      // Other languages (texts and department words) and fonts are kept once used.
      if (res.ok && /\/(i18n|fonts|words)\//.test(url.pathname)) {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copy));
      }
      return res;
    })),
  );
});
