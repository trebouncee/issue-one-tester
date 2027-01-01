// Network-first offline shell for the blank tester.
const CACHE = 'issue-one-tester-v19';
const SHELL = [
  './', './index.html', './design-tokens.css?v=19', './styles.css?v=19',
  './manifest.webmanifest?v=19', './assets/app-icon-full-bleed.jpg', './assets/issue-logo.svg?v=19',
  './assets/bg-archival-halftone-dark.svg?v=19', './assets/banner-archival-panels.svg?v=19',
  './assets/tab-bar-5-icons-ivory.svg', './assets/icon-bell-vermilion-dot.svg?v=19',
  './js/assets-data.js?v=19',
  './js/app.js?v=19', './js/data.js?v=19', './js/icons.js?v=19',
  './js/scanner.js?v=19', './js/decode.js?v=19', './js/receipt.js?v=19', './js/lookup.js?v=19', './js/store.js?v=19', './js/templates.js?v=19',
  './js/home.js?v=19', './js/theme.js?v=19', './js/voice.js?v=19', './js/auto-import.js?v=19'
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
