// Network-first offline shell for the blank tester.
const CACHE = 'issue-one-tester-v32';
const SHELL = [
  './', './index.html', './stitch-v32.css?v=32', './design-tokens.css?v=32', './styles.css?v=32',
  './manifest.webmanifest?v=32', './assets/app-icon-full-bleed.jpg', './assets/issue-logo.png?v=32',
  './assets/bg-archival-halftone-dark.svg?v=32', './assets/banner-archival-panels.svg?v=32',
  './assets/tab-bar-5-icons-ivory.svg', './assets/icon-bell-vermilion-dot.svg?v=32',
  './js/assets-data.js?v=32', './js/cover-catalog.js?v=32', './js/title-match.js?v=32',
  './js/app.js?v=32',  './js/icons.js?v=32',
  './js/scanner.js?v=32', './js/decode.js?v=32', './js/receipt.js?v=32', './js/lookup.js?v=32', './js/store.js?v=32', './js/templates.js?v=32',
  './js/home.js?v=32', './js/panel-art.js?v=32', './js/hero-art.js?v=32', './js/cover-art.js?v=32', './js/reader.js?v=32', './js/panels.js?v=32', './js/backup.js?v=32', './js/data.js?v=32', './js/theme.js?v=32', './js/voice.js?v=32', './js/auto-import.js?v=32'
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
