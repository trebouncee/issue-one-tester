// Network-first offline shell for the blank tester.
const CACHE = 'issue-one-tester-v33';
const SHELL = [
  './', './index.html', './stitch-v33.css?v=33', './design-tokens.css?v=33', './styles.css?v=33',
  './manifest.webmanifest?v=33', './assets/app-icon-full-bleed.jpg', './assets/issue-logo.png?v=33',
  './assets/bg-archival-halftone-dark.svg?v=33', './assets/banner-archival-panels.svg?v=33',
  './assets/tab-bar-5-icons-ivory.svg', './assets/icon-bell-vermilion-dot.svg?v=33',
  './js/assets-data.js?v=33', './js/cover-catalog.js?v=33', './js/title-match.js?v=33',
  './js/app.js?v=33',  './js/icons.js?v=33',
  './js/scanner.js?v=33', './js/decode.js?v=33', './js/receipt.js?v=33', './js/lookup.js?v=33', './js/store.js?v=33', './js/templates.js?v=33',
  './js/home.js?v=33', './js/panel-art.js?v=33', './js/hero-art.js?v=33', './js/cover-art.js?v=33', './js/reader.js?v=33', './js/panels.js?v=33', './js/backup.js?v=33', './js/data.js?v=33', './js/theme.js?v=33', './js/voice.js?v=33', './js/auto-import.js?v=33'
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
