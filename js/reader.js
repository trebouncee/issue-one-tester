// Issue One Reader — DRM-free files the user owns, stored only on this device.
// CBZ (ZIP of page images), PDF (browser viewer), EPUB (spine chapters).
// No uploads to a server, no DRM circumvention: encrypted/DRM files are refused.

import { bookKeyOf, PENDING_PROGRESS_KEY } from './backup.js?v=35';
const DB_NAME = 'issue-one-reader-v1';
const STORE = 'books';
const IMAGE_EXT = /\.(jpe?g|png|gif|webp|avif|bmp)$/i;
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml', css: 'text/css' };

export function escHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function cleanTitle(filename) {
  return String(filename || 'Untitled')
    .replace(/\.(cbz|pdf|epub)$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Untitled';
}

export function formatOf(filename) {
  const m = String(filename || '').toLowerCase().match(/\.(cbz|pdf|epub)$/);
  return m ? m[1] : '';
}

// Per-book "Read" search deep links. Libby does not accept a prefilled
// search query by URL, so its link copies the title for pasting instead.
export function readLinksFor(title) {
  const q = encodeURIComponent(String(title || '').trim());
  return [
    { label: 'Marvel', href: `https://www.marvel.com/search?content_type=comics&offset=0&query=${q}` },
    { label: 'DC Universe Infinite', href: `https://www.dcuniverseinfinite.com/search?group=comics&q=${q}` },
    { label: 'Libby', href: 'https://libbyapp.com/search', copyTitle: String(title || ''), note: 'copies title' },
    { label: 'Kindle', href: `https://www.amazon.com/s?i=digital-text&k=${q}` },
  ];
}

export function readLinksHTML(title) {
  const links = readLinksFor(title).map((l) => {
    const copy = l.copyTitle ? ` data-libby-title="${escHtml(l.copyTitle)}" title="Opens Libby search and copies the title to paste"` : '';
    const note = l.note ? ` <span class="read-link-note">(${escHtml(l.note)})</span>` : '';
    return `<a class="read-link" href="${escHtml(l.href)}" target="_blank" rel="noopener noreferrer"${copy}>${escHtml(l.label)}${note}</a>`;
  }).join('');
  return `<div class="read-links" aria-label="Read ${escHtml(title)} in your apps"><span class="read-links-label">Read in</span>${links}</div>`;
}

// ---------- ZIP (CBZ / EPUB container) ----------

export function listZipEntries(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let eocd = -1;
  const start = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= start; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Not a valid CBZ/EPUB (no ZIP directory found).');
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  if (offset === 0xffffffff || count === 0xffff) throw new Error('ZIP64 files are not supported yet.');
  const decoder = new TextDecoder();
  const entries = [];
  for (let n = 0; n < count; n += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) break;
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const size = view.getUint32(offset + 24, true);
    const nameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const localOffset = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen));
    entries.push({ name, method, compressedSize, size, localOffset, encrypted: Boolean(flags & 1) });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  if (!entries.length) throw new Error('This file has no readable entries.');
  if (entries.some((e) => e.encrypted)) throw new Error('This file is encrypted/DRM-protected. Issue One only reads DRM-free files you own.');
  return entries;
}

export async function extractZipEntry(buffer, entry) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const offset = entry.localOffset;
  if (view.getUint32(offset, true) !== 0x04034b50) throw new Error(`Damaged entry: ${entry.name}`);
  const nameLen = view.getUint16(offset + 26, true);
  const extraLen = view.getUint16(offset + 28, true);
  const dataStart = offset + 30 + nameLen + extraLen;
  const data = bytes.subarray(dataStart, dataStart + entry.compressedSize);
  if (entry.method === 0) return data.slice();
  if (entry.method === 8) {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot decompress CBZ/EPUB files.');
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  throw new Error(`Unsupported compression in ${entry.name}.`);
}

const natural = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });

export function cbzPages(entries) {
  return entries
    .filter((e) => IMAGE_EXT.test(e.name) && !e.name.includes('__MACOSX') && !/(^|\/)\./.test(e.name))
    .sort(natural);
}

// ---------- EPUB package ----------

function resolvePath(baseDir, href) {
  const clean = decodeURIComponent(String(href || '').split('#')[0]);
  const parts = (baseDir ? baseDir.split('/') : []).concat(clean.split('/'));
  const out = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop(); else out.push(part);
  }
  return out.join('/');
}

export function epubPackage(containerXml, opfXml) {
  const rootfile = String(containerXml).match(/full-path="([^"]+)"/)?.[1];
  if (!rootfile) throw new Error('EPUB container is missing its package file.');
  const opfDir = rootfile.includes('/') ? rootfile.slice(0, rootfile.lastIndexOf('/')) : '';
  const title = String(opfXml).match(/<dc:title[^>]*>([^<]+)<\/dc:title>/)?.[1]?.trim() || '';
  const manifest = new Map();
  for (const m of String(opfXml).matchAll(/<item\s[^>]*>/g)) {
    const tag = m[0];
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    const href = tag.match(/\bhref="([^"]+)"/)?.[1];
    if (id && href) manifest.set(id, resolvePath(opfDir, href));
  }
  const chapters = [];
  for (const m of String(opfXml).matchAll(/<itemref\s[^>]*\bidref="([^"]+)"/g)) {
    const path = manifest.get(m[1]);
    if (path) chapters.push(path);
  }
  if (!chapters.length) throw new Error('EPUB has no readable chapters.');
  return { title, chapters, manifest };
}

async function loadEpub(buffer) {
  const entries = listZipEntries(buffer);
  const byName = new Map(entries.map((e) => [e.name, e]));
  const container = byName.get('META-INF/container.xml');
  if (!container) throw new Error('Not a valid EPUB (missing container).');
  const decoder = new TextDecoder();
  const containerXml = decoder.decode(await extractZipEntry(buffer, container));
  const rootfile = containerXml.match(/full-path="([^"]+)"/)?.[1];
  const opfEntry = rootfile && byName.get(rootfile);
  if (!opfEntry) throw new Error('EPUB package file not found.');
  const opfXml = decoder.decode(await extractZipEntry(buffer, opfEntry));
  const pkg = epubPackage(containerXml, opfXml);
  return { entries, byName, ...pkg };
}

// ---------- PDF ----------

export function pdfInfo(buffer) {
  const text = new TextDecoder('latin1').decode(new Uint8Array(buffer));
  let total = 0;
  for (const m of text.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)/g)) total = Math.max(total, Number(m[1]));
  if (!total) for (const m of text.matchAll(/\/Count\s+(\d+)/g)) total = Math.max(total, Number(m[1]));
  const rawTitle = text.match(/\/Title\s*\(([^)]{1,200})\)/)?.[1] || '';
  const title = rawTitle.replace(/\\([()\\])/g, '$1').trim();
  return { total: total || 0, title: /^untitled$/i.test(title) ? '' : title };
}

// ---------- IndexedDB library ----------

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbOp(mode, run) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = run(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(req?.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}

export const listBooks = async () => (await dbOp('readonly', (s) => s.getAll()) || [])
  .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
const getBook = (id) => dbOp('readonly', (s) => s.get(id));
const putBook = (book) => dbOp('readwrite', (s) => s.put(book));
const deleteBook = (id) => dbOp('readwrite', (s) => s.delete(id));
const clearBooks = () => dbOp('readwrite', (s) => s.clear());

async function inspectFile(file) {
  const format = formatOf(file.name);
  if (!format) throw new Error(`${file.name}: only DRM-free .cbz, .pdf and .epub files you own are supported.`);
  const buffer = await file.arrayBuffer();
  let total = 0;
  let title = cleanTitle(file.name);
  if (format === 'cbz') {
    total = cbzPages(listZipEntries(buffer)).length;
    if (!total) throw new Error(`${file.name}: no page images found in this CBZ.`);
  } else if (format === 'epub') {
    const epub = await loadEpub(buffer);
    total = epub.chapters.length;
    if (epub.title) title = epub.title;
  } else {
    const info = pdfInfo(buffer);
    total = info.total;
    if (info.title) title = info.title;
  }
  return { format, total, title };
}

async function saveProgress(book) {
  book.updatedAt = Date.now();
  try { localStorage.setItem(`issue-one-reader-progress:${book.id}`, String(book.page)); } catch (_) { /* mirror is optional */ }
  await putBook(book);
}

// ---------- Reader view ----------

export function readerViewHTML() {
  return `<section class="view reader-view" aria-labelledby="reader-title">
    <header class="view-head">
      <div><p class="eyebrow">Files you own</p><h1 id="reader-title" class="display-xl">Reader</h1></div>
    </header>
    <div id="reader-root"><p class="reader-loading">Opening your reader library…</p></div>
  </section>`;
}

let toastFn = () => {};
let rootEl = null;

export async function mountReader(root, toast) {
  rootEl = root;
  if (toast) toastFn = toast;
  if (!rootEl) return;
  let books = [];
  try { books = await listBooks(); } catch (_) { books = []; }
  if (!rootEl.isConnected) return;
  rootEl.innerHTML = `
    <div class="reader-upload" data-reader-drop>
      <h2>Read a file you own</h2>
      <p>Upload a <strong>DRM-free CBZ, PDF or EPUB</strong> from your own library. Files and reading progress stay on this device — nothing is uploaded to a server. Your reading order stays the core; the reader is here when you have the file.</p>
      <label class="btn btn-primary reader-upload-btn">Upload CBZ / PDF / EPUB
        <input type="file" accept=".cbz,.pdf,.epub,application/pdf,application/epub+zip" multiple hidden data-reader-input>
      </label>
      <p class="field-hint">Or drag files here. DRM-protected store files won't open — use the Read links on each book for Marvel, DC, Libby or Kindle instead.</p>
      <p class="reader-status" role="status" aria-live="polite" data-reader-status></p>
    </div>
    ${books.length ? `<div class="reader-list-head"><h2>On this device (${books.length})</h2>
      <button type="button" class="btn btn-ghost btn-sm" data-reader-clear>Remove all reader files</button></div>
      <div class="reader-list">${books.map(bookCardHTML).join('')}</div>`
    : `<div class="empty-state reader-empty"><p class="eyebrow">Nothing here yet</p>
      <h2>No reader files on this device.</h2>
      <p>Upload a DRM-free file you own and it will wait here with your page saved, ready to continue.</p></div>`}`;
  wireReaderView();
}

function bookCardHTML(book) {
  const page = Math.min(Math.max(1, book.page || 1), book.total || 1);
  const pct = book.total ? Math.round((page / book.total) * 100) : 0;
  const unit = book.format === 'epub' ? 'Chapter' : 'Page';
  return `<article class="reader-book">
    <div class="reader-book-badge" aria-hidden="true">${escHtml(book.format.toUpperCase())}</div>
    <div class="reader-book-main">
      <h3>${escHtml(book.title)}</h3>
      <p>${book.total ? `${unit} ${page} of ${book.total} · ${pct}%` : `${unit} ${page}`} · ${(book.size / 1048576).toFixed(1)} MB · on this device</p>
      <div class="reader-progress" role="progressbar" aria-label="Reading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
      ${readLinksHTML(book.title)}
    </div>
    <div class="reader-book-actions">
      <button type="button" class="btn btn-primary btn-sm" data-reader-open="${escHtml(book.id)}">${page > 1 ? 'Continue' : 'Read'}</button>
      <button type="button" class="btn btn-ghost btn-sm" data-reader-delete="${escHtml(book.id)}">Remove</button>
    </div>
  </article>`;
}

function setStatus(message) {
  const el = rootEl?.querySelector('[data-reader-status]');
  if (el) el.textContent = message;
}

async function addFiles(files) {
  const list = [...files];
  if (!list.length) return;
  setStatus(`Adding ${list.length} file${list.length === 1 ? '' : 's'}…`);
  let added = 0;
  for (const file of list) {
    try {
      const info = await inspectFile(file);
      const now = Date.now();
      await putBook(await applyPendingToBook({
        id: `book-${now}-${Math.random().toString(36).slice(2, 8)}`,
        title: info.title, format: info.format, total: info.total,
        size: file.size, file, page: 1, addedAt: now, updatedAt: now,
      }));
      added += 1;
    } catch (err) {
      setStatus(err.message || `Could not add ${file.name}.`);
      toastFn(err.message || `Could not add ${file.name}.`);
    }
  }
  if (added) toastFn(`Added ${added} reader file${added === 1 ? '' : 's'} — stored on this device.`);
  await mountReader(rootEl, toastFn);
}

function wireReaderView() {
  const input = rootEl.querySelector('[data-reader-input]');
  input?.addEventListener('change', () => addFiles(input.files));
  const drop = rootEl.querySelector('[data-reader-drop]');
  drop?.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('is-drag'); });
  drop?.addEventListener('dragleave', () => drop.classList.remove('is-drag'));
  drop?.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('is-drag'); addFiles(e.dataTransfer.files); });
  rootEl.querySelectorAll('[data-reader-open]').forEach((btn) =>
    btn.addEventListener('click', () => openBook(btn.dataset.readerOpen)));
  rootEl.querySelectorAll('[data-reader-delete]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const book = await getBook(btn.dataset.readerDelete);
      if (book && confirm(`Remove “${book.title}” and its saved page from this device?`)) {
        await deleteBook(book.id);
        try { localStorage.removeItem(`issue-one-reader-progress:${book.id}`); } catch (_) { /* ignore */ }
        toastFn('Reader file removed.');
        await mountReader(rootEl, toastFn);
      }
    }));
  rootEl.querySelector('[data-reader-clear]')?.addEventListener('click', async () => {
    if (confirm('Remove all reader files and saved pages from this device? Your reading order is not affected.')) {
      await clearBooks();
      toastFn('Reader library cleared.');
      await mountReader(rootEl, toastFn);
    }
  });
  wireLibbyLinks(rootEl);
}

export function wireLibbyLinks(scope) {
  scope?.querySelectorAll('[data-libby-title]').forEach((a) => {
    if (a.dataset.libbyWired) return;
    a.dataset.libbyWired = '1';
    a.addEventListener('click', () => {
      const title = a.dataset.libbyTitle || '';
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(title).catch(() => undefined);
      toastFn(`Title copied — paste it into Libby search: ${title}`);
    });
  });
}

// ---------- Reading overlay ----------

let session = null;

async function openBook(id) {
  const book = await getBook(id);
  if (!book) { toastFn('That reader file is no longer on this device.'); return; }
  closeReader();
  const buffer = await book.file.arrayBuffer();
  session = { book, buffer, page: Math.max(1, book.page || 1), urls: [], pages: [], epub: null, pdfUrl: '' };
  if (book.format === 'cbz') session.pages = cbzPages(listZipEntries(buffer));
  if (book.format === 'epub') session.epub = await loadEpub(buffer);
  if (book.format === 'pdf') session.pdfUrl = URL.createObjectURL(book.file);
  if (session.pages.length) book.total = session.pages.length;
  if (session.epub) book.total = session.epub.chapters.length;
  session.page = Math.min(session.page, book.total || session.page);

  const overlay = document.createElement('div');
  overlay.className = 'reader-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', `Reading ${book.title}`);
  overlay.innerHTML = `
    <header class="reader-bar">
      <button type="button" class="btn btn-ghost btn-sm" data-reader-close>← Library</button>
      <div class="reader-bar-title"><strong>${escHtml(book.title)}</strong><span data-reader-page-label></span></div>
      <span class="reader-format">${escHtml(book.format.toUpperCase())}</span>
      <details class="reader-external"><summary>Open in</summary>${readLinksHTML(book.title)}</details>
    </header>
    <div class="reader-stage" data-reader-stage></div>
    <footer class="reader-controls">
      <button type="button" class="btn btn-ghost" data-reader-prev>← Prev</button>
      <input type="range" min="1" max="${book.total || 1}" step="1" value="${session.page}" data-reader-slider aria-label="Page">
      <button type="button" class="btn btn-primary" data-reader-next>Next →</button>
    </footer>`;
  document.body.appendChild(overlay);
  document.body.classList.add('reader-open');
  session.overlay = overlay;
  overlay.querySelector('[data-reader-close]').addEventListener('click', closeReader);
  overlay.querySelector('[data-reader-prev]').addEventListener('click', () => goTo(session.page - 1));
  overlay.querySelector('[data-reader-next]').addEventListener('click', () => goTo(session.page + 1));
  overlay.querySelector('[data-reader-slider]').addEventListener('change', (e) => goTo(Number(e.target.value)));
  session.keyHandler = (e) => {
    if (e.key === 'Escape') closeReader();
    else if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); goTo(session.page + 1); }
    else if (e.key === 'ArrowLeft') goTo(session.page - 1);
  };
  document.addEventListener('keydown', session.keyHandler);
  await renderPage();
}

function revokeUrls() {
  session?.urls.forEach((u) => URL.revokeObjectURL(u));
  if (session) session.urls = [];
}

async function goTo(page) {
  if (!session) return;
  const total = session.book.total || page;
  const next = Math.min(Math.max(1, page), Math.max(1, total));
  if (next === session.page && page !== next) return;
  session.page = next;
  session.book.page = next;
  await saveProgress(session.book);
  await renderPage();
}

async function renderPage() {
  if (!session) return;
  const { book, overlay } = session;
  const unit = book.format === 'epub' ? 'Chapter' : 'Page';
  overlay.querySelector('[data-reader-page-label]').textContent =
    book.total ? `${unit} ${session.page} of ${book.total} · saved on this device` : `${unit} ${session.page} · saved on this device`;
  const slider = overlay.querySelector('[data-reader-slider]');
  slider.max = String(book.total || session.page);
  slider.value = String(session.page);
  overlay.querySelector('[data-reader-prev]').disabled = session.page <= 1;
  overlay.querySelector('[data-reader-next]').disabled = Boolean(book.total) && session.page >= book.total;
  const stage = overlay.querySelector('[data-reader-stage]');
  revokeUrls();
  try {
    if (book.format === 'cbz') {
      const entry = session.pages[session.page - 1];
      const data = await extractZipEntry(session.buffer, entry);
      const ext = entry.name.split('.').pop().toLowerCase();
      const url = URL.createObjectURL(new Blob([data], { type: MIME[ext] || 'image/jpeg' }));
      session.urls.push(url);
      stage.innerHTML = `<button type="button" class="reader-tap reader-tap-prev" data-tap="-1" aria-label="Previous page"></button>
        <img class="reader-page-img" src="${url}" alt="${escHtml(book.title)} — page ${session.page} of ${book.total}">
        <button type="button" class="reader-tap reader-tap-next" data-tap="1" aria-label="Next page"></button>`;
    } else if (book.format === 'pdf') {
      stage.innerHTML = `<iframe class="reader-pdf" title="${escHtml(book.title)}" src="${session.pdfUrl}#page=${session.page}&toolbar=0"></iframe>`;
    } else {
      const chapterPath = session.epub.chapters[session.page - 1];
      const entry = session.epub.byName.get(chapterPath);
      let html = new TextDecoder().decode(await extractZipEntry(session.buffer, entry));
      html = await inlineEpubImages(html, chapterPath);
      const doc = `<!doctype html><html><head><meta charset="utf-8"><style>
        body{background:#0b0b0d;color:#ececf0;font:18px/1.65 Georgia,serif;margin:0 auto;padding:28px 22px 60px;max-width:42em}
        img{max-width:100%;height:auto} a{color:#ff6b6f} h1,h2,h3{font-family:system-ui,sans-serif;line-height:1.2}
        </style></head><body>${html.replace(/<script[\s\S]*?<\/script>/gi, '')}</body></html>`;
      stage.innerHTML = `<iframe class="reader-epub" title="${escHtml(book.title)} — chapter ${session.page}" sandbox="allow-same-origin"></iframe>`;
      stage.querySelector('iframe').srcdoc = doc;
    }
  } catch (err) {
    stage.innerHTML = `<div class="reader-error"><h2>Couldn't open this page</h2><p>${escHtml(err.message || err)}</p></div>`;
  }
  stage.querySelectorAll('[data-tap]').forEach((btn) =>
    btn.addEventListener('click', () => goTo(session.page + Number(btn.dataset.tap))));
  stage.scrollTop = 0;
}

async function inlineEpubImages(html, chapterPath) {
  const dir = chapterPath.includes('/') ? chapterPath.slice(0, chapterPath.lastIndexOf('/')) : '';
  const refs = [...html.matchAll(/(?:src|href)="([^"]+\.(?:jpe?g|png|gif|webp|svg))"/gi)];
  let out = html;
  for (const ref of refs) {
    const path = resolvePath(dir, ref[1]);
    const entry = session.epub.byName.get(path);
    if (!entry) continue;
    try {
      const data = await extractZipEntry(session.buffer, entry);
      const ext = path.split('.').pop().toLowerCase();
      const url = URL.createObjectURL(new Blob([data], { type: MIME[ext] || 'image/jpeg' }));
      session.urls.push(url);
      out = out.split(ref[1]).join(url);
    } catch (_) { /* missing image stays broken, text still reads */ }
  }
  return out;
}

export function closeReader() {
  if (!session) return;
  document.removeEventListener('keydown', session.keyHandler);
  revokeUrls();
  if (session.pdfUrl) URL.revokeObjectURL(session.pdfUrl);
  session.overlay?.remove();
  document.body.classList.remove('reader-open');
  session = null;
  if (rootEl?.isConnected) mountReader(rootEl, toastFn);
}

// Phase 1 backup: apply restored reader progress (max page wins, never rewinds).
export async function applyReaderProgress(entries = []) {
  let applied = 0;
  try {
    const books = await listBooks();
    for (const book of books) {
      const key = bookKeyOf(book);
      const hit = (entries || []).find(e => e && (e.bookKey === key || e.bookId === book.id));
      if (hit && Number(hit.page) > Number(book.page || 1)) {
        book.page = Math.min(Number(hit.page), book.total || Number(hit.page));
        await saveProgress(book);
        applied += 1;
      }
    }
  } catch (_) { /* pending copy still applies on add */ }
  return applied;
}
async function applyPendingToBook(book) {
  try {
    const pending = JSON.parse(localStorage.getItem(PENDING_PROGRESS_KEY) || '[]');
    const hit = (Array.isArray(pending) ? pending : []).find(e => e && e.bookKey === bookKeyOf(book));
    if (hit && Number(hit.page) > 1) book.page = Math.min(Number(hit.page), book.total || Number(hit.page));
  } catch (_) { /* optional */ }
  return book;
}
