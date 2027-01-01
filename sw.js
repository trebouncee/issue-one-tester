// Network-first offline shell for the blank tester.
const CACHE = 'issue-one-tester-v20';
const SHELL = [
  './', './index.html', './design-tokens.css?v=20', './styles.css?v=20',
  './manifest.webmanifest?v=20', './assets/app-icon-full-bleed.jpg', './assets/issue-logo.png?v=20',
  './assets/bg-archival-halftone-dark.svg?v=20', './assets/banner-archival-panels.svg?v=20',
  './assets/tab-bar-5-icons-ivory.svg', './assets/icon-bell-vermilion-dot.svg?v=20',
  './js/assets-data.js?v=20',
  './js/app.js?v=20', './js/data.js?v=20', './js/icons.js?v=20',
  './js/scanner.js?v=20', './js/decode.js?v=20', './js/receipt.js?v=20', './js/lookup.js?v=20', './js/store.js?v=20', './js/templates.js?v=20',
  './js/home.js?v=20', './js/theme.js?v=20', './js/voice.js?v=20', './js/auto-import.js?v=20'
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
