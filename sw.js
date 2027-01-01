// Network-first offline shell for the blank tester.
const CACHE = 'issue-one-tester-v34';
const SHELL = [
  './', './index.html', './stitch-v34.css?v=34', './design-tokens.css?v=34', './styles.css?v=34',
  './manifest.webmanifest?v=34', './assets/app-icon-full-bleed.jpg', './assets/issue-logo.png?v=34',
  './assets/bg-archival-halftone-dark.svg?v=34', './assets/banner-archival-panels.svg?v=34',
  './assets/tab-bar-5-icons-ivory.svg', './assets/icon-bell-vermilion-dot.svg?v=34',
  './js/assets-data.js?v=34', './js/cover-catalog.js?v=34', './js/title-match.js?v=34',
  './js/app.js?v=34',  './js/icons.js?v=34',
  './js/scanner.js?v=34', './js/decode.js?v=34', './js/receipt.js?v=34', './js/lookup.js?v=34', './js/store.js?v=34', './js/templates.js?v=34',
  './js/cover-search.js?v=34', './js/home.js?v=34', './js/panel-art.js?v=34', './js/hero-art.js?v=34', './js/cover-art.js?v=34', './js/reader.js?v=34', './js/panels.js?v=34', './js/backup.js?v=34', './js/data.js?v=34', './js/theme.js?v=34', './js/voice.js?v=34', './js/auto-import.js?v=34'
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
