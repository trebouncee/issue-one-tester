// Network-first offline shell for the blank tester.
const CACHE = 'issue-one-tester-v13';
const SHELL = [
  './', './index.html', './design-tokens.css?v=13', './styles.css?v=13',
  './manifest.webmanifest?v=13', './assets/app-icon-full-bleed.jpg',
  './assets/bg-archival-halftone-dark.svg?v=13', './assets/banner-archival-panels.svg?v=13',
  './assets/tab-bar-5-icons-ivory.svg', './assets/icon-bell-vermilion-dot.svg?v=13',
  './js/assets-data.js?v=13',
  './js/app.js?v=13', './js/data.js?v=13', './js/icons.js?v=13',
  './js/scanner.js?v=13', './js/store.js?v=13', './js/templates.js?v=13',
  './js/home.js?v=13', './js/theme.js?v=13', './js/voice.js?v=13', './js/auto-import.js?v=13'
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
