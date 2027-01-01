// Network-first offline shell for the blank tester.
const CACHE = 'issue-one-tester-v35';
const SHELL = [
  './', './index.html', './stitch-v35.css?v=35', './design-tokens.css?v=35', './styles.css?v=35',
  './manifest.webmanifest?v=35', './assets/app-icon-full-bleed.jpg', './assets/issue-logo.png?v=35',
  './assets/bg-archival-halftone-dark.svg?v=35', './assets/banner-archival-panels.svg?v=35',
  './assets/tab-bar-5-icons-ivory.svg', './assets/icon-bell-vermilion-dot.svg?v=35',
  './js/assets-data.js?v=35', './js/cover-catalog.js?v=35', './js/title-match.js?v=35',
  './js/app.js?v=35',  './js/icons.js?v=35',
  './js/scanner.js?v=35', './js/decode.js?v=35', './js/receipt.js?v=35', './js/lookup.js?v=35', './js/store.js?v=35', './js/templates.js?v=35',
  './js/cover-search.js?v=35', './js/home.js?v=35', './js/panel-art.js?v=35', './js/hero-art.js?v=35', './js/cover-art.js?v=35', './js/reader.js?v=35', './js/panels.js?v=35', './js/backup.js?v=35', './js/data.js?v=35', './js/theme.js?v=35', './js/voice.js?v=35', './js/auto-import.js?v=35'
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
  if (new URL(req.url).pathname.endsWith('/seed.json')) { event.respondWith(fetch(req, {cache:'no-store'})); return; }
  event.respondWith(fetch(req, {cache:'no-cache'}).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)).catch(() => undefined); }
    return res;
  }).catch(() => caches.match(req, {ignoreSearch:true}).then(cached =>
    cached || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())
  )));
});
