// Network-first offline shell for the blank tester.
const CACHE = 'issue-one-tester-v11';
const SHELL = [
  './', './index.html', './design-tokens.css?v=8', './styles.css?v=11',
  './manifest.webmanifest?v=8', './assets/favicon.png',
  './assets/apple-touch-icon.png', './assets/app-icon-512.png',
  './assets/bg-archival-halftone-dark.svg?v=8', './assets/banner-archival-panels.svg?v=8',
  './assets/tab-bar-5-icons-ivory.svg', './assets/icon-bell-vermilion-dot.svg?v=8',
  './assets/logo-open-book.jpg?v=8', './assets/bucket-characters-art.jpg',
  './assets/bucket-universes-art.jpg?v=8', './assets/bucket-storylines-art.jpg?v=8',
  './js/app.js?v=11', './js/data.js?v=8', './js/icons.js?v=8',
  './js/scanner.js?v=8', './js/store.js?v=8', './js/templates.js?v=8',
  './js/theme.js?v=8', './js/voice.js?v=8', './js/auto-import.js?v=11'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => Promise.all(SHELL.map(url => cache.add(url).catch(() => undefined)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('issue-one-tester-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(fetch(req, {cache:'no-cache'}).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)).catch(() => undefined); }
    return res;
  }).catch(() => caches.match(req, {ignoreSearch:true}).then(cached =>
    cached || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())
  )));
});
