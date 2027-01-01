// Network-first offline shell for the blank tester.
const CACHE = 'issue-one-tester-v31';
const SHELL = [
  './', './index.html', './design-tokens.css?v=27', './styles.css?v=30',
  './manifest.webmanifest?v=30', './assets/app-icon-full-bleed.jpg', './assets/issue-logo.png?v=27',
  './assets/bg-archival-halftone-dark.svg?v=22', './assets/banner-archival-panels.svg?v=22',
  './assets/tab-bar-5-icons-ivory.svg', './assets/icon-bell-vermilion-dot.svg?v=22',
  './js/assets-data.js?v=22', './js/cover-catalog.js?v=22', './js/title-match.js?v=22',
  './js/app.js?v=31',  './js/icons.js?v=22',
  './js/scanner.js?v=22', './js/decode.js?v=22', './js/receipt.js?v=22', './js/lookup.js?v=22', './js/store.js?v=22', './js/templates.js?v=31',
  './js/home.js?v=30', './js/panel-art.js?v=30', './js/hero-art.js?v=27.1', './js/cover-art.js?v=29', './js/reader.js?v=31', './js/panels.js?v=26', './js/backup.js?v=31', './js/data.js?v=22', './js/theme.js?v=22', './js/voice.js?v=22', './js/auto-import.js?v=22'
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
