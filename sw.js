// Network-first offline shell for the blank tester.
const CACHE = 'issue-one-tester-v15';
const SHELL = [
  './', './index.html', './design-tokens.css?v=15', './styles.css?v=15',
  './manifest.webmanifest?v=15', './assets/app-icon-full-bleed.jpg',
  './assets/bg-archival-halftone-dark.svg?v=15', './assets/banner-archival-panels.svg?v=15',
  './assets/tab-bar-5-icons-ivory.svg', './assets/icon-bell-vermilion-dot.svg?v=15',
  './js/assets-data.js?v=15',
  './js/app.js?v=15', './js/data.js?v=15', './js/icons.js?v=15',
  './js/scanner.js?v=15', './js/store.js?v=15', './js/templates.js?v=15',
  './js/home.js?v=15', './js/theme.js?v=15', './js/voice.js?v=15', './js/auto-import.js?v=15'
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
