import {collectMissingCovers, searchCoverForItem} from './cover-search.js?v=35';
import {decodeBarcode, recognizeImage} from './decode.js?v=35';
import {normalizeCode, parseCode} from './lookup.js?v=35';
import * as D from './data.js?v=35';
import * as T from './templates.js?v=35';
import { mountReader, wireLibbyLinks, listBooks, applyReaderProgress } from './reader.js?v=35';
import { Store, STORAGE_KEY } from './store.js?v=35';
import { icon } from './icons.js?v=35';
import { createDictation } from './voice.js?v=35';
import { createScanner, fileToResizedDataUrl, lookupBarcodeOnline, lookupTitleOnline, bestTitleFromOcr } from './scanner.js?v=35';
import { applyRunAccent } from './theme.js?v=35';
import { openAutoImport } from './auto-import.js?v=35';
import { addPanels, updatePanel, removePanel, restorePanel, loadPanels, savePanels } from './panels.js?v=35';
import { buildEnvelope, parseEnvelope, mergePanels, mergeReaderProgress, collectReaderProgress, savePendingProgress, LAST_BACKUP_KEY } from './backup.js?v=35';
import { SEEDED_PANELS } from './panel-art.js?v=35';

const ROUTES = ['home', 'runs', 'pull', 'shelf', 'search', 'stats', 'reader'];
const ROUTE_TITLES = { home: 'Home', runs: 'Library', pull: 'Pull List', shelf: 'TBR', search: 'Search', stats: 'Stats', reader: 'Reader' };

const store = new Store();
let app, viewEl, mainEl, sideRailEl, mobileTopEl, bottomNavEl, fabEl, selectionRootEl, overlayRootEl, toastRootEl;

const ui = {
  route: routeFromHash(),
  filters: { category: 'all', lane: 'all', query: '' },
  expandedRuns: new Set(),
  selection: { type: null, ids: new Set() },
  overlay: null,
  quick: { mode: 'run', prefill: {}, coverData: '', error: '', voiceStatus: '' },
  scan: { mode: 'cover', status: 'idle', message: '', busy: false },
  covers: { running: false, pending: [], errors: [], progress: '', report: '' },
  data: { mergeText: '', mergePreview: null, error: '', rawRemote: null },
  search: { query: '' },
  catalog: { query: '', browse: 'character', filter: 'owned' },
  panelIndex: 0,
  panelOpen: false,
  activeRunId: null,
  confirm: null,
  showArchivedPull: false,
  canUndo: false,
  storageError: false,
  loadError: false,
  todayLabel: '',
  refocus: null,
  focusIssue: null,
  focusExpandRun: null,
  focusAfterRender: null,
  resetScroll: false
};

let scanner = null;
let noteDictation = null;
let noteDictationRunId = null;
let quickDictation = null;
let heroBusy = false;
let toastTimer = null;
let gesture = null;
let longPressTimer = null;
let suppressClickUntil = 0;
let lastTouchTap = { time: 0, stage: null };
let pendingHeroStage = null;
let heroRotateTimer = null;
let heroRotateIndex = 0;
const HERO_ROTATE_MS = 5 * 60 * 1000;
function heroPanelPool() {
  const user = loadPanels();
  const seeded = (SEEDED_PANELS || []).filter(x => x && x.image && !user.some(u => u.id === x.id));
  return [...user, ...seeded].map(x => x.image).filter(Boolean);
}
function setupHeroRotation() {
  if (heroRotateTimer) { clearInterval(heroRotateTimer); heroRotateTimer = null; }
  const art = document.querySelector('[data-hero-rotate]');
  if (!art) return;
  const pool = heroPanelPool();
  if (!pool.length) return;
  const interval = Number(window.__ISSUE_ONE_HERO_ROTATE_MS) || HERO_ROTATE_MS;
  // Preload next trio so the fade never flashes empty.
  const preload = (start) => { for (let i = 0; i < 3; i++) { const im = new Image(); im.src = pool[(start + i) % pool.length]; } };
  preload(heroRotateIndex + 3);
  heroRotateTimer = setInterval(() => {
    if (document.hidden) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const strips = art.querySelectorAll('.ec-hero-strip .cover-img');
    if (!strips.length) return;
    heroRotateIndex = (heroRotateIndex + 3) % pool.length;
    art.classList.add('is-fading');
    setTimeout(() => {
      strips.forEach((img, i) => { img.src = pool[(heroRotateIndex + i) % pool.length]; });
      art.classList.remove('is-fading');
      preload(heroRotateIndex + 3);
    }, 450);
  }, interval);
}

function routeFromHash() {
  const h = location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  return ROUTES.includes(h) ? h : 'home';
}

function init() {
  app = document.getElementById('app');
  if (!app) return;
  app.innerHTML = `
    <div class="app-frame" id="app-frame">
      <aside class="side-rail" id="side-rail" aria-label="Sidebar"></aside>
      <header class="mobile-top" id="mobile-top"></header>
      <main id="main" class="main" tabindex="-1"><div id="view" class="view-root"></div></main>
      <nav class="bottom-nav" id="bottom-nav" aria-label="Primary mobile navigation"></nav>
      <div class="fab-cluster" id="fab-cluster"></div>
      <div id="selection-root"></div>
    </div>
    <div id="overlay-root"></div>
    <div id="toast-root" class="toast-root" role="status" aria-live="polite" aria-atomic="true"></div>`;
  viewEl = document.getElementById('view');
  mainEl = document.getElementById('main');
  sideRailEl = document.getElementById('side-rail');
  mobileTopEl = document.getElementById('mobile-top');
  bottomNavEl = document.getElementById('bottom-nav');
  fabEl = document.getElementById('fab-cluster');
  selectionRootEl = document.getElementById('selection-root');
  overlayRootEl = document.getElementById('overlay-root');
  toastRootEl = document.getElementById('toast-root');

  document.addEventListener('click', handleClick);
  document.addEventListener('issue-one-check-duplicate', (event) => {
    const q = event.detail;
    const normalize = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const title = normalize(q.title);
    const state = store.getState();
    if (title && [...state.runs, ...state.pullItems, ...state.physicalTbr.items].some(item => normalize(item.title) === title)) event.preventDefault();
  });
  document.addEventListener('input', handleInput);
  document.addEventListener('change', handleChange);
  document.addEventListener('submit', handleSubmit);
  document.addEventListener('keydown', handleKeydown);
  document.addEventListener('dblclick', handleDoubleClick);
  document.addEventListener('pointerdown', handlePointerDown, { passive: true });
  document.addEventListener('pointermove', handlePointerMove, { passive: false });
  document.addEventListener('pointerup', handlePointerUp);
  document.addEventListener('pointercancel', handlePointerCancel);
  document.addEventListener('error', handleMediaError, true);
  window.addEventListener('hashchange', handleRoute);
  window.addEventListener('popstate', handleRoute);

  store.subscribe(() => {
    render();
    if (ui.overlay?.type === 'drawer' || ui.overlay?.type === 'confirm') renderOverlay();
  });

  if (store.loadError) {
    ui.loadError = true;
  }

  render();
  renderOverlay();
  bootExtras();
}

function bootExtras() {
  if (store.loadError) {
    showToast('Saved data could not be read — the known snapshot opened. A copy was kept in local storage.');
  }
  checkFocReminders();
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      let swReloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (swReloaded) return;
        swReloaded = true;
        window.location.reload();
      });
      navigator.serviceWorker.register('./sw.js?v=35', { scope: './', updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => undefined))
        .catch(() => { /* offline is optional */ });
    });
  }
}

function handleRoute() {
  const next = routeFromHash();
  if (next === ui.route) return;
  if (next !== 'runs') ui.activeRunId = null;
  ui.route = next;
  clearSelection();
  ui.resetScroll = true;
  render();
}

function navigate(route) {
  if (!ROUTES.includes(route)) return;
  if (location.hash !== `#${route}`) history.pushState(null, '', `#${route}`);
  if (route !== 'runs') ui.activeRunId = null;
  ui.route = route;
  clearSelection();
  ui.resetScroll = true;
  render();
}

function activeRunFor(state, uiState) {
  if (uiState.overlay?.type === 'drawer') {
    return D.getRun(state, uiState.overlay.runId) || null;
  }
  if (uiState.route === 'home') return D.nextMainRun(state);
  if (uiState.route === 'runs' && uiState.activeRunId) {
    return D.getRun(state, uiState.activeRunId) || null;
  }
  return null;
}

// ---------- Rendering ----------

function render() {
  if (!viewEl) return;
  const state = store.getState();
  applyRunAccent(activeRunFor(state, ui));
  ui.canUndo = store.canUndo();
  ui.storageError = Boolean(store.storageError);
  ui.loadError = Boolean(store.loadError);
  try {
    ui.todayLabel = `${new Date().toLocaleDateString(undefined, { weekday: 'long' })} · Main line`;
  } catch (_) {
    ui.todayLabel = 'Main line';
  }
  if (ui.overlay?.type === 'drawer' && !D.getRun(state, ui.overlay.runId)) {
    ui.overlay = null;
    renderOverlay();
  }
  const scroll = mainEl ? mainEl.scrollTop : 0;
  sideRailEl.innerHTML = T.sidebarHTML(state, ui);
  mobileTopEl.innerHTML = T.topbarHTML(state, ui);
  bottomNavEl.innerHTML = T.bottomNavHTML(state, ui);
  fabEl.innerHTML = T.fabClusterHTML();
  selectionRootEl.innerHTML = T.selectionBarHTML(state, ui);
  viewEl.innerHTML = T.viewHTML(state, ui);
  setupHeroRotation();
  if (ui.route === 'reader') mountReader(document.getElementById('reader-root'), showToast);
  document.title = `${ROUTE_TITLES[ui.route] || 'Home'} · Issue One`;
  if (mainEl) {
    mainEl.scrollTop = ui.resetScroll ? 0 : scroll;
    ui.resetScroll = false;
  }
  if (!ui.overlay) applyPendingFocus();
}

function renderOverlay() {
  if (!overlayRootEl) return;
  applyRunAccent(activeRunFor(store.getState(), ui));
  const prevDrawerScroll = overlayRootEl.querySelector('[data-drawer-scroll]')?.scrollTop || 0;
  const prevSheetScroll = overlayRootEl.querySelector('.sheet')?.scrollTop || 0;
  overlayRootEl.innerHTML = T.overlayHTML(store.getState(), ui);
  const drawerScroll = overlayRootEl.querySelector('[data-drawer-scroll]');
  if (drawerScroll) drawerScroll.scrollTop = prevDrawerScroll;
  const sheet = overlayRootEl.querySelector('.sheet');
  if (sheet) sheet.scrollTop = prevSheetScroll;
  const frame = document.getElementById('app-frame');
  if (frame) {
    const hasOverlay = Boolean(ui.overlay);
    if ('inert' in frame) frame.inert = hasOverlay;
    if (hasOverlay) frame.setAttribute('aria-hidden', 'true');
    else frame.removeAttribute('aria-hidden');
  }
  applyPendingFocus();
}

function applyPendingFocus() {
  const root = ui.overlay && overlayRootEl ? overlayRootEl : document;
  if (ui.focusIssue) {
    const { runId, issueId } = ui.focusIssue;
    const el = root.querySelector(`[data-action="toggle-issue"][data-run="${cssEscape(runId)}"][data-issue="${cssEscape(issueId)}"]`);
    if (el) { el.focus({ preventScroll: false }); ui.focusIssue = null; }
  }
  if (ui.focusExpandRun) {
    const el = root.querySelector(`[data-action="toggle-expand"][data-run="${cssEscape(ui.focusExpandRun)}"]`);
    if (el) { el.focus(); ui.focusExpandRun = null; }
  }
  if (ui.focusAfterRender) {
    const el = typeof ui.focusAfterRender === 'function' ? ui.focusAfterRender() : document.getElementById(ui.focusAfterRender);
    if (el) { el.focus(); ui.focusAfterRender = null; }
  }
  if (ui.refocus) {
    const el = document.getElementById(ui.refocus);
    if (el) {
      el.focus();
      if (typeof el.setSelectionRange === 'function') {
        try { const len = el.value.length; el.setSelectionRange(len, len); } catch (_) { /* some input types */ }
      }
    }
    ui.refocus = null;
  }
}

function cssEscape(value) {
  if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(String(value));
  return String(value).replace(/["\\]/g, '\\$&');
}

function clearSelection() {
  ui.selection.type = null;
  ui.selection.ids.clear();
}

function selectedRunIds() {
  return [...ui.selection.ids];
}

// ---------- Toast ----------

function showToast(message, actionLabel = '', action = null) {
  if (!toastRootEl) return;
  toastRootEl.innerHTML = `<div class="toast"><span class="toast-text">${T.esc(message)}</span>${actionLabel ? `<button type="button" class="toast-btn" data-toast-action>${T.esc(actionLabel)}</button>` : ''}</div>`;
  if (actionLabel && action) {
    const btn = toastRootEl.querySelector('[data-toast-action]');
    if (btn) btn.addEventListener('click', () => { hideToast(); action(); }, { once: true });
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 4800);
}

function hideToast() {
  if (toastRootEl) toastRootEl.innerHTML = '';
  clearTimeout(toastTimer);
}

// ---------- Overlay management ----------

function focusOverlay() {
  if (!ui.overlay || !overlayRootEl) return;
  if (ui.overlay.type === 'quick') {
    const title = document.getElementById('quick-title-input');
    if (title) title.focus();
    else overlayRootEl.querySelector('.quick-sheet button')?.focus();
    return;
  }
  if (ui.overlay.type === 'scan') {
    overlayRootEl.querySelector('.sheet-head .icon-btn')?.focus();
    return;
  }
  if (ui.overlay.type === 'confirm') {
    overlayRootEl.querySelector('.modal-actions .btn-primary, .modal-actions .btn-danger')?.focus();
    return;
  }
  overlayRootEl.querySelector('.sheet-head .icon-btn, .drawer-head .icon-btn')?.focus();
}

function openOverlay(type, data = {}) {
  flushNoteInput();
  stopScanner();
  destroyDictations();
  const prev = ui.overlay;
  ui.overlay = { type, ...data };
  if (type !== 'confirm') ui.confirm = null;
  if (prev?.type !== type) {
    overlayRootEl.innerHTML = '';
  }
  renderOverlay();
  focusOverlay();
}

function closeOverlay() {
  flushNoteInput();
  stopScanner();
  destroyDictations();
  ui.overlay = null;
  ui.confirm = null;
  renderOverlay();
  const frame = document.getElementById('app-frame');
  if (frame && 'inert' in frame) frame.inert = false;
}

function openRunDrawer(runId) {
  if (ui.selection.type === 'runs') {
    toggleSelectRun(runId);
    return;
  }
  ui.activeRunId = runId || null;
  openOverlay('drawer', { runId });
}

function confirmAction(options) {
  flushNoteInput();
  const returnOverlay = ui.overlay && ui.overlay.type !== 'confirm' ? ui.overlay : null;
  ui.confirm = { ...options, returnOverlay };
  ui.overlay = { type: 'confirm' };
  renderOverlay();
  focusOverlay();
}

function cancelConfirmSafe() {
  const c = ui.confirm;
  ui.confirm = null;
  ui.overlay = c?.returnOverlay || null;
  renderOverlay();
  focusOverlay();
}

function acceptConfirmSafe() {
  const c = ui.confirm;
  ui.confirm = null;
  ui.overlay = null;
  renderOverlay();
  if (c && typeof c.onConfirm === 'function') c.onConfirm();
}

// ---------- Quick add ----------

function openQuick(opts = {}) {
  flushNoteInput();
  stopScanner();
  destroyDictations();
  const state = store.getState();
  const mode = ['run', 'pull', 'shelf'].includes(opts.mode) ? opts.mode : 'run';
  const prefill = opts.prefill ? { ...opts.prefill } : {};
  if (mode === 'run' && !prefill.category && prefill.title) prefill.category = D.inferCategory(prefill.title + ' ' + (prefill.creator || ''));
  ui.quick = {
    mode,
    prefill,
    coverData: opts.coverData || prefill.cover || '',
    error: '',
    voiceStatus: opts.voiceStatus || ''
  };
  ui.overlay = { type: 'quick' };
  renderOverlay();
  focusOverlay();
  if (mode === 'run' && screen.width < 700) {
    // keep keyboard from covering the form until needed
  }
}

function closeQuick() {
  destroyDictations();
  ui.overlay = null;
  ui.quick = { mode: 'run', prefill: {}, coverData: '', error: '', voiceStatus: '' };
  renderOverlay();
}

function quickError(message) {
  ui.quick.error = message;
  const el = document.getElementById('quick-error');
  if (el) el.textContent = message;
}

function updateQuickCoverPreview(dataUrl) {
  const prev = document.getElementById('quick-cover-preview');
  if (!prev) return;
  const titleInput = document.getElementById('quick-title-input');
  const title = titleInput?.value?.trim() || 'New cover';
  prev.innerHTML = `${T.coverBox(dataUrl, title, 'cover-md', { alt: 'Selected cover preview' })}<div><span class="field-hint">${dataUrl ? 'Cover ready on this device.' : 'No cover chosen — a typographic fallback keeps every card unbroken.'}</span><label class="btn btn-ghost btn-sm file-btn">${icon('image')} Choose cover<input type="file" accept="image/*" data-cover-input id="quick-cover-file"></label></div>`;
}

// ---------- Scanner ----------

function openScan(mode = 'cover') {
  destroyDictations();
  const safeMode = ['cover', 'upc', 'spine'].includes(mode) ? mode : 'cover';
  ui.scan = { mode: safeMode, status: 'idle', message: '', busy: false };
  ui.overlay = { type: 'scan' };
  renderOverlay();
  focusOverlay();
  startScanCamera();
}

function startScanCamera() {
  if (ui.overlay?.type !== 'scan') return;
  const video = document.getElementById('scan-video');
  if (!video) return;
  stopScanner();
  ui.scan.status = 'starting';
  ui.scan.message = 'Starting camera…';
  updateScanDom();
  scanner = createScanner({
    video,
    mode: ui.scan.mode,
    onStatus: (state, message) => {
      ui.scan.status = state;
      ui.scan.message = message || '';
      updateScanDom();
    },
    onBarcode: (code) => {
      if (ui.scan.busy) return;
      handleBarcodeCode(code, null);
    },
    onCapture: (result) => {
      handleScanCapture(result, null);
    }
  });
  scanner.start();
}

function stopScanner() {
  if (scanner) {
    try { scanner.stop(); } catch (_) { /* ignore */ }
    scanner = null;
  }
}

function updateScanDom() {
  if (ui.overlay?.type !== 'scan') return;
  const statusEl = document.getElementById('scan-status');
  if (statusEl) statusEl.textContent = ui.scan.message || (ui.scan.status === 'ready' ? 'Camera ready.' : 'Camera is off. Tap Start camera or choose a photo.');
  const captureBtn = overlayRootEl.querySelector('[data-action="scan-capture"]');
  if (captureBtn) {
    captureBtn.disabled = ui.scan.status !== 'ready';
  }
  const frame = overlayRootEl.querySelector('.camera-frame');
  if (frame) frame.classList.toggle('has-error', ui.scan.status === 'error');
}

async function captureScan() {
  if (!scanner || ui.scan.busy) return;
  ui.scan.busy = true;
  const result = await scanner.capture();
  if (!result) { ui.scan.busy = false; updateScanDom(); }
}

function currentScanTargetMode() {
  if (ui.scan.mode === 'upc') return 'pull';
  if (ui.scan.mode === 'spine') return 'shelf';
  return 'run';
}

async function handleScanCapture(result, extraBarcode) {
  ui.scan.busy = false;
  if (extraBarcode) return handleBarcodeCode(extraBarcode, result?.dataUrl);
  return processScanImage(result?.dataUrl, result?.mode || ui.scan.mode);
}

let coverJob = null;
function refreshCoverSheet() {
  if (ui.overlay?.type === 'data') renderOverlay();
}
async function checkAddedCovers(items) {
  try {
    let added = 0;
    for (const item of items.slice(0, 50)) {
      const result = await searchCoverForItem(item);
      if (result.status === 'confident' && store.setCover(item.kind, item.id, result.candidate.cover)) added++;
    }
    if (added) showToast(items.length === 1 ? 'Cover found for ' + items[0].title : 'Found ' + added + ' covers.');
  } catch (_) { /* Cover lookup must never interrupt adding. */ }
}
function checkNewCovers(previous) {
  try {
    const keys = new Set(previous.map(x => x.kind + ':' + x.id));
    const fresh = collectMissingCovers(store.getState()).filter(x => !keys.has(x.kind + ':' + x.id));
    if (fresh.length) void checkAddedCovers(fresh);
  } catch (_) { /* optional lookup */ }
}
function checkAddedCover(kind, added) {
  try {
    if (!added || added.cover || added.coverKey) return;
    const item = collectMissingCovers(store.getState()).find(x => x.kind === kind && x.id === added.id);
    if (item) void checkAddedCovers([item]);
  } catch (_) { /* optional lookup */ }
}
async function findMissingCovers() {
  if (coverJob) return;
  const all = collectMissingCovers(store.getState());
  const items = all.slice(0, 50);
  const job = {cancelled:false};
  coverJob = job;
  ui.covers = {running:true, pending:[], errors:[], progress:'', report:''};
  const fills = [];
  let notFound = 0, errors = 0;
  try {
    for (let i = 0; i < items.length && !job.cancelled; i++) {
      const item = items[i];
      ui.covers.progress = 'Searching… ' + (i+1) + '/' + items.length + ' — ' + item.title;
      refreshCoverSheet();
      try {
        const result = await searchCoverForItem(item);
        if (result.errors.length) ui.covers.errors = ["Some cover sources didn't answer — try again later."];
        if (result.status === 'confident') fills.push({kind:item.kind,id:item.id,url:result.candidate.cover});
        else if (result.status === 'confirm') ui.covers.pending.push({item,candidates:result.candidates});
        else if (result.status === 'error') errors++;
        else notFound++;
      } catch { errors++; ui.covers.errors = ["Some cover sources didn't answer — try again later."]; }
      if (i + 1 < items.length && !job.cancelled) await new Promise(r => setTimeout(r,250));
    }
  } finally {
    let added = 0;
    // Count only entries still empty at commit time.
    const missing = new Set(collectMissingCovers(store.getState()).map(x => x.kind + ':' + x.id));
    const applicable = fills.filter(x => missing.has(x.kind + ':' + x.id));
    if (applicable.length && store.applyCovers(applicable)) added = applicable.length;
    ui.covers.running = false;
    ui.covers.progress = '';
    ui.covers.report = (job.cancelled ? 'Cancelled. ' : '') + added + ' found & added · ' +
      ui.covers.pending.length + ' needs confirmation · ' + (notFound + errors) + ' not found' +
      (all.length > items.length ? ' · ' + (all.length-items.length) + ' beyond the 50-item limit' : '');
    coverJob = null;
    refreshCoverSheet();
    showToast(ui.covers.report);
  }
}

function addImportItems(items) {
  const previous = collectMissingCovers(store.getState());
        for (const item of items) {
          const data = { title: item.title, creator: item.author || item.creator, publisher:item.publisher, category:item.category, cover: item.cover, barcode: item.upc, issueLabel:item.issueLabel, variant:item.variant, releaseDate:item.releaseDate, amount:item.amount, quantity:item.quantity, note: [item.series,item.issueLabel ? '#' + String(item.issueLabel).replace(/^#/, '') : '',item.variant,item.publisher,item.releaseDate,item.author || item.creator,item.volume ? 'Vol. ' + item.volume : ''].filter(Boolean).join(' · ') };
          if (item.dest === 'TBR') store.addShelf(data);
          else if (item.dest === 'Pull') store.addPull(data);
          else store.addRun(data);
        }
        checkNewCovers(previous);
        showToast('Imported ' + items.length + ' candidate(s).');
}

async function handleBarcodeCode(code, coverData) {
  const raw = normalizeCode(code);
  if (!raw || ui.scan.busy) return;
  ui.scan.busy = true;
  stopScanner();
  const local = store.findCatalogMatch(raw);
  if (local) {
    ui.scan.busy = false;
    ui.overlay = null;
    renderOverlay();
    if (local.kind === 'run') openRunDrawer(local.item.id);
    else navigate(local.kind === 'pull' ? 'pull' : 'shelf');
    showToast('Matched ' + local.item.title + ' in your collection.');
    return;
  }
  ui.scan.message = 'UPC ' + raw + ' read — looking up…';
  updateScanDom();
  const online = await lookupBarcodeOnline(raw);
  if (ui.overlay?.type !== 'scan') return;
  ui.scan.busy = false;
  const prefill = online || parseCode(raw);
  openQuick({mode:'pull', prefill, coverData:coverData || '',
    voiceStatus:online ? 'Match found — check the details before adding.' : 'No catalog match. Barcode details are filled in. Add a title or retry lookup.'});
}

async function processScanImage(dataUrl, mode) {
  if (!dataUrl || ui.scan.busy) return;
  if(mode==='cover'){
    stopScanner();ui.overlay=null;renderOverlay();
    openAutoImport(addImportItems,dataUrl);return;
  }
  ui.scan.busy = true;
  stopScanner();
  ui.scan.message = 'Decoding…'; updateScanDom();
  try {
    const img = new Image();
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('Could not read image.'));img.src=dataUrl;});
    let code = '';
    try { code = await decodeBarcode(img); } catch { /* OCR remains available */ }
    if (ui.overlay?.type !== 'scan') return;
    ui.scan.busy = false;
    if (code) return handleBarcodeCode(code, dataUrl);
    if (mode === 'upc') {
      ui.scan.status='error';ui.scan.message='No barcode found. Try another photo or enter the UPC below.';updateScanDom();return;
    }
    ui.scan.message='Reading text…';updateScanDom();
    let text='';
    try {text=await recognizeImage(img);} catch { /* show review with retry available */ }
    if (ui.overlay?.type !== 'scan') return;
    const title=bestTitleFromOcr(text);
    openQuick({mode:mode==='spine'?'shelf':'run',prefill:{title,category:D.inferCategory(title)},coverData:dataUrl,
      voiceStatus:title?'Text read — check before adding.':'No text found. Enter a title or retry with a clearer photo.'});
  } catch (err) {
    ui.scan.busy=false;ui.scan.status='error';ui.scan.message=err.message || 'Could not read photo.';updateScanDom();
  }
}

async function handleScanPhotoFile(file) {
  if (!file || ui.scan.busy) return;
  ui.scan.message='Preparing photo…';updateScanDom();
  try {await processScanImage(await fileToResizedDataUrl(file, 1800, 0.95), ui.scan.mode);}
  catch(err){ui.scan.status='error';ui.scan.message=err.message;updateScanDom();}
}

// ---------- Dictation ----------

function flushNoteInput() {
  const area = document.querySelector('[data-note-input]');
  if (area && area._noteTimer) {
    clearTimeout(area._noteTimer);
    area._noteTimer = null;
    store.setRunNote(area.dataset.noteInput, area.value, { notify: false });
  }
  const review = document.querySelector('[data-review-input]');
  if (review && review._reviewTimer) {
    clearTimeout(review._reviewTimer);
    review._reviewTimer = null;
    store.setRunReviewNote(review.dataset.reviewInput, review.value, { notify: false });
  }
}

function destroyDictations() {
  for (const key of ['noteDictation', 'quickDictation']) {
    const d = key === 'noteDictation' ? noteDictation : quickDictation;
    if (d) { try { d.destroy(); } catch (_) { /* ignore */ } }
  }
  noteDictation = null;
  noteDictationRunId = null;
  quickDictation = null;
  if (ui.quick) ui.quick.voiceStatus = ui.quick?.voiceStatus || '';
}

function setText(el, text) {
  if (el) el.textContent = text;
}

function toggleNoteDictation(runId) {
  if (noteDictation) {
    const wasSame = noteDictationRunId === runId;
    try { noteDictation.stop(); noteDictation.destroy(); } catch (_) { /* ignore */ }
    noteDictation = null;
    noteDictationRunId = null;
    setText(document.getElementById('note-voice-status'), 'Dictation stopped. Saved automatically on this device.');
    if (wasSame) return;
  }
  noteDictationRunId = runId;
  noteDictation = createDictation({
    onInterim: (text) => setText(document.getElementById('note-voice-status'), `Heard: “${text}”…`),
    onFinal: (text) => {
      const area = document.querySelector(`[data-note-input="${cssEscape(runId)}"]`);
      if (area) {
        const current = area.value.trim();
        const next = current ? `${current} ${text}` : text;
        area.value = next;
        store.setRunNote(runId, next, { notify: false });
        setText(document.getElementById('note-voice-status'), 'Dictated — saved on this device.');
      }
    },
    onState: (state, detail) => {
      if (state === 'listening') setText(document.getElementById('note-voice-status'), 'Listening… speak your note.');
      else if (state === 'error' || state === 'unsupported') setText(document.getElementById('note-voice-status'), detail || 'Voice input unavailable — type instead.');
      else if (state === 'idle') setText(document.getElementById('note-voice-status'), 'Saved automatically on this device.');
    }
  });
  if (!noteDictation.start()) {
    noteDictation = null;
    noteDictationRunId = null;
    setText(document.getElementById('note-voice-status'), "Voice input isn't available in this browser — type instead.");
  }
}

function toggleQuickDictation() {
  if (quickDictation) {
    try { quickDictation.stop(); quickDictation.destroy(); } catch (_) { /* ignore */ }
    quickDictation = null;
    setText(document.getElementById('quick-voice-status'), 'Dictation stopped.');
    return;
  }
  const statusEl = document.getElementById('quick-voice-status');
  quickDictation = createDictation({
    onInterim: (text) => setText(statusEl, `Heard: “${text}”…`),
    onFinal: (text) => {
      quickDictation = null;
      applyQuickTranscript(text);
    },
    onState: (state, detail) => {
      if (state === 'listening') setText(statusEl, 'Listening… say “Add Saga 3 to pull list”.');
      else if (state === 'error' || state === 'unsupported') setText(statusEl, detail || "Voice input isn't available in this browser — type instead.");
    }
  });
  if (!quickDictation.start()) {
    setText(statusEl, "Voice input isn't available in this browser — type instead.");
    quickDictation = null;
  }
}

function applyQuickTranscript(transcript) {
  const text = String(transcript || '').trim();
  if (!text) return;
  let mode = ui.quick?.mode || 'run';
  const lower = text.toLowerCase();
  if (/\b(pull list|pull|preorder|pre-order|variant)\b/.test(lower)) mode = 'pull';
  else if (/\b(shelf|physical|tbr|book on my shelf)\b/.test(lower)) mode = 'shelf';
  else if (/\b(run|runs|catalog|collection|reading list)\b/.test(lower)) mode = 'run';

  let cleaned = text
    .replace(/^(please\s+)?(add|put|create|new|scan)\s+/i, '')
    .replace(/\b(to|on|into)\s+(my\s+|the\s+)?(pull list|pull|watch list|shelf|physical shelf|physical tbr|tbr|runs|catalog|collection|reading list)\b/gi, '')
    .replace(/\b(preorder(ed)?|on pull|watch list|to watch)\b/gi, '')
    .trim();

  let variant = '';
  let variantWatch = false;
  if (/\bvariant\b/i.test(cleaned)) { variantWatch = true; variant = 'Variant cover'; } else {
    const vm = /\b([a-z]+(?:\s*[+&]\s*[a-z]+)?)\s+variant\b/i.exec(cleaned);
    if (vm) {
      variant = `${vm[1].trim()} variant`;
      cleaned = cleaned.replace(vm[0], '').replace(/\s+/g, ' ').trim();
    }
  }

  let status = mode === 'pull' ? 'pull' : mode === 'shelf' ? 'owned' : 'next';
  if (mode === 'pull' && /\b(preorder(ed)?|pre-order(ed)?)\b/i.test(text)) status = 'preordered';
  else if (mode === 'pull' && /\bwatch(ing)?\b/i.test(text)) status = 'watch';
  if (mode === 'shelf' && /\b(arriving|in transit|ordered)\b/i.test(text)) status = 'arriving';

  let issueNum = null;
  const issueMatch = /(?:#|issue\s+|number\s+|no\.?\s*)(\d{1,4})\b/i.exec(cleaned);
  if (issueMatch) {
    issueNum = issueMatch[1];
    cleaned = cleaned.replace(issueMatch[0], '').trim();
  } else if (mode === 'pull') {
    const trailing = /^(.*?)\s+(\d{1,4})$/.exec(cleaned);
    if (trailing && trailing[1].trim()) {
      cleaned = trailing[1].trim();
      issueNum = trailing[2];
    }
  }

  const title = cleaned.replace(/[.,;:]+$/g, '').replace(/\s+/g, ' ').trim();
  const prefill = { title };
  if (mode === 'pull') {
    if (issueNum) prefill.issueLabel = `#${issueNum}`;
    prefill.variant = variant;
    prefill.variantWatch = variantWatch;
    prefill.status = status;
  } else if (mode === 'shelf') {
    prefill.status = status;
  } else {
    prefill.lane = 'next';
    if (title) prefill.category = D.inferCategory(text);
  }
  ui.quick = {
    mode,
    prefill,
    coverData: ui.quick?.coverData || '',
    error: '',
    voiceStatus: `Heard: “${text}”`
  };
  renderOverlay();
  const titleInput = document.getElementById('quick-title-input');
  if (titleInput) titleInput.focus();
}

// ---------- Data & sync ----------

const LAST_SYNC = `${STORAGE_KEY}:last-sync`;
const PRE_SYNC = `${STORAGE_KEY}:pre-sync-backup`;
function readSyncKey(key) {
  try { return localStorage.getItem(key) || ''; } catch { return ''; }
}
function syncCounts(s) {
  return [s.runs.length, s.runs.reduce((n,r) => n + (r.issues?.length || 0),0),
    s.pullItems.length, D.physicalRuns(s).length + (s.physicalTbr?.items?.length || 0)];
}
function undoSync() {
  try {
    const backup = JSON.parse(readSyncKey(PRE_SYNC));
    if (!validSeed(backup?.state)) throw new Error();
    store.replaceState(backup.state);
    localStorage.removeItem(PRE_SYNC);
    ui.data.syncReport = 'Sync undone — your previous data is back.';
    ui.data.backupAt = '';
    ui.overlay = {type:'data'};
    renderOverlay();
    showToast('Sync undone — your previous data is back.');
  } catch { showToast("Couldn't undo sync."); }
}
function validSeed(s) {
  return s && Array.isArray(s.runs) && Array.isArray(s.pullItems) &&
    s.physicalTbr && Array.isArray(s.physicalTbr.items);
}
function requestSync() {
  const counts = syncCounts(store.getState());
  confirmAction({eyebrow:'Sync', title:'Replace local data?',
    body:`This device has ${counts[0]} runs, ${counts[1]} issue rows, ${counts[2]} pull items and ${counts[3]} TBR books. Sync replaces the library, pull list and TBR with the published snapshot. Local check-offs, ratings, notes and additions absent from the snapshot are removed. Safe merge keeps local data and only fills gaps. Uploaded panels and reader progress are kept. Current data is backed up first and Undo restores it.`,
    label:'Replace with blank starter', onConfirm:() => { void applySync(); }});
}
async function applySync() {
  try {
    const response = await fetch('./seed.json?sync=' + Date.now(), {cache:'no-store'});
    if (!response.ok) throw new Error();
    const seed = await response.json();
    if (!validSeed(seed)) throw new Error();
    const current = store.getState(), before = syncCounts(current), after = syncCounts(seed);
    const at = new Date().toISOString();
    try { localStorage.setItem(PRE_SYNC, JSON.stringify({at,state:current})); }
    catch { showToast("Sync couldn't back up your data — nothing changed."); ui.overlay = {type:'data'}; renderOverlay(); return; }
    store.replaceState(seed);
    try { localStorage.setItem(LAST_SYNC, at); } catch { /* backup already saved */ }
    ui.data.lastSync = at; ui.data.backupAt = at;
    ui.data.syncReport = ['Runs','Issue rows','Pull','TBR'].map((v,i) => v + ' ' + before[i] + ' → ' + after[i]).join(' · ');
    ui.overlay = {type:'data'}; renderOverlay();
    showToast('Sync complete.', 'Undo', undoSync);
  } catch {
    ui.overlay = {type:'data'}; renderOverlay();
    showToast("Sync didn't finish — your data is unchanged.");
  }
}

function openData() {
  flushNoteInput();
  destroyDictations();
  stopScanner();
  ui.data = { lastSync:readSyncKey(LAST_SYNC), backupAt:(() => { try { return JSON.parse(readSyncKey(PRE_SYNC))?.at || ''; } catch { return ''; } })(), mergeText: '', mergePreview: null, error: '', rawRemote: null, lastBackup: (() => { try { return localStorage.getItem(LAST_BACKUP_KEY) || ''; } catch (_) { return ''; } })() };
  ui.overlay = { type: 'data' };
  renderOverlay();
  focusOverlay();
}

function closeData() {
  ui.overlay = null;
  ui.data = { lastSync:readSyncKey(LAST_SYNC), backupAt:(() => { try { return JSON.parse(readSyncKey(PRE_SYNC))?.at || ''; } catch { return ''; } })(), mergeText: '', mergePreview: null, error: '', rawRemote: null, lastBackup: (() => { try { return localStorage.getItem(LAST_BACKUP_KEY) || ''; } catch (_) { return ''; } })() };
  renderOverlay();
}

async function buildBackupEnvelope() {
  const state = store.getState();
  let books = [];
  try { books = await listBooks(); } catch (_) { books = []; }
  return buildEnvelope({
    library: state,
    panels: loadPanels(),
    readerProgress: collectReaderProgress(localStorage, books),
    deviceId: state.sync?.deviceId || null
  });
}
async function exportBackup() {
  try {
    const envelope = await buildBackupEnvelope();
    const json = JSON.stringify(envelope, null, 2);
    const name = `issue-one-backup-${D.toDateKey(new Date())}.json`;
    const file = new File([json], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
      await navigator.share({ files: [file], title: 'Issue One backup' });
      showToast('Backup shared — save it to iCloud Drive or Drive.');
    } else {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('Backup downloaded.');
    }
    try { localStorage.setItem(LAST_BACKUP_KEY, new Date().toLocaleString()); } catch (_) {}
    if (json.length > 8 * 1024 * 1024) showToast('Heads up: backup is over 8 MB (panels included).');
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    showToast('Could not create a backup here — copy the merge code instead.');
  }
}

async function copyMergeCode() {
  try {
    const json = JSON.stringify(await buildBackupEnvelope());
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(json);
      showToast('Merge code copied.');
      return;
    }
    throw new Error('clipboard unavailable');
  } catch (_) {
    const ta = document.getElementById('merge-text');
    if (ta) {
      ta.value = JSON.stringify(await buildBackupEnvelope());
      ta.focus();
      ta.select();
      ui.data.mergeText = ta.value;
      showToast('Clipboard unavailable — the JSON is selected in the box.');
    } else {
      showToast('Clipboard unavailable here.');
    }
  }
}

function previewMergeFromText(text) {
  ui.data.mergeText = text;
  ui.data.error = '';
  ui.data.mergePreview = null;
  ui.data.rawRemote = null;
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    ui.data.error = 'Paste a merge code or choose a JSON backup first.';
    renderOverlay();
    return;
  }
  try {
    const parsed = JSON.parse(trimmed);
    const envelope = parseEnvelope(parsed);
    const result = D.mergeStates(store.getState(), envelope.library);
    const panelMerge = mergePanels(loadPanels(), envelope.panels);
    ui.data.rawRemote = envelope;
    ui.data.mergePreview = { ...result.summary, changes: result.changes || [], panelsAdded: panelMerge.added, progressCount: envelope.readerProgress.length };
  } catch (err) {
    ui.data.error = err?.message || 'That did not parse as an Issue One backup.';
  }
  renderOverlay();
}

function applyMerge() {
  if (!ui.data.rawRemote) return;
  try {
    const envelope = ui.data.rawRemote && ui.data.rawRemote.library ? ui.data.rawRemote : parseEnvelope(ui.data.rawRemote);
    const previousIds = new Set(collectMissingCovers(store.getState()).map(x => x.kind + ':' + x.id));
    const summary = store.mergeRemoteState(envelope.library);
    checkNewCovers(collectMissingCovers(store.getState()).filter(x => previousIds.has(x.kind + ':' + x.id)));
    const panelMerge = mergePanels(loadPanels(), envelope.panels);
    if (panelMerge.added) savePanels(panelMerge.panels);
    if (envelope.readerProgress.length) {
      savePendingProgress(localStorage, envelope.readerProgress);
      applyReaderProgress(envelope.readerProgress).catch(() => undefined);
    }
    summary.panelsAdded = panelMerge.added;
    ui.data.mergePreview = null;
    ui.data.rawRemote = null;
    ui.data.mergeText = '';
    ui.data.error = '';
    renderOverlay();
    const parts = [];
    if (summary.runsAdded) parts.push(`+${summary.runsAdded} runs`);
    if (summary.issuesAdded) parts.push(`+${summary.issuesAdded} issues`);
    if (summary.pullsAdded) parts.push(`+${summary.pullsAdded} pulls`);
    if (summary.shelfAdded) parts.push(`+${summary.shelfAdded} shelf`);
    if (summary.panelsAdded) parts.push(`+${summary.panelsAdded} panels`);
    const tail = parts.length ? parts.join(' · ') : 'no new rows';
    showToast(`Merged safely (${tail}). Local check-offs, ratings and notes kept.`, 'Undo', () => { store.undo(); showToast('Merge undone.'); });
  } catch (err) {
    ui.data.error = err?.message || 'Merge failed.';
    renderOverlay();
  }
}

// ---------- Notifications / FOC ----------

async function ensureNotifyPermission() {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch (_) {
    return 'unsupported';
  }
}

async function toggleRemind(id) {
  const item = D.getPull(store.getState(), id);
  if (!item) return;
  const next = !item.remindFoc;
  if (next) {
    const perm = await ensureNotifyPermission();
    if (perm === 'unsupported') showToast('Notifications are not supported here — the in-app FOC banner still works.');
    else if (perm === 'denied') showToast('Notifications are blocked in settings — the in-app FOC banner still works.');
  }
  store.updatePull(id, { remindFoc: next });
  showToast(next ? 'FOC reminder on.' : 'FOC reminder off.', 'Undo', () => { store.undo(); showToast('Undone.'); });
}

function checkFocReminders() {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const state = store.getState();
  const summary = D.computePullSummary(state);
  const today = D.toDateKey(new Date());
  for (const { item, days } of summary.focItems) {
    if (!item.remindFoc) continue;
    const key = `issue-one-tester:foc-notified:${item.id}:${today}`;
    try {
      if (localStorage.getItem(key)) continue;
      new Notification(`FOC ${days < 0 ? 'passed' : days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`}: ${item.title} ${item.issueLabel}`, {
        body: `${state.settings.store.name}${item.variant ? ` · ${item.variant}` : ''}`,
        tag: `foc-${item.id}`
      });
      localStorage.setItem(key, '1');
    } catch (_) { /* ignore notification failures */ }
  }
}

// ---------- Hero completion ----------

function completionMessage(runId, fallback) {
  const run = D.getRun(store.getState(), runId);
  if (!run || !D.isFinishedRun(run)) return fallback;
  const rec = D.recommendationsForRun(store.getState(), run, 1);
  const first = rec.items[0];
  return first
    ? `Finished ${run.title} — read next: ${first.title} (see Home / Library)`
    : `Finished ${run.title}.`;
}

function markHeroDone(runId, issueId) {
  const state = store.getState();
  const run = D.getRun(state, runId);
  const issue = run?.issues?.find((i) => i.id === issueId);
  if (!run || !issue || issue.done) return;
  const ok = store.setIssueDone(runId, issueId, true);
  if (ok) {
    showToast(completionMessage(runId, `Done: ${run.title} ${D.issueLabel(issue)}`), 'Undo', () => {
      store.undo();
      showToast('Undone.');
    });
  }
}

function playTurnAndFinish(stage, runId, issueId) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!stage || reduced) {
    markHeroDone(runId, issueId);
    return;
  }
  heroBusy = true;
  const card = stage.querySelector('[data-hero-card]');
  if (card) {
    card.style.transition = 'transform 240ms cubic-bezier(.32,.72,0,1), opacity 180ms ease';
    card.style.transform = 'translateX(-112%) scale(0.96)';
    card.style.opacity = '0';
  }
  setTimeout(() => {
    heroBusy = false;
    markHeroDone(runId, issueId);
  }, 220);
}

function completeHero(runId, issueId, { animate = true } = {}) {
  if (heroBusy) return;
  const state = store.getState();
  const run = D.getRun(state, runId);
  const issue = run?.issues?.find((i) => i.id === issueId);
  if (!run || !issue || issue.done) return;
  const stage = document.querySelector('[data-hero-stage]');
  if (!animate || !stage) {
    markHeroDone(runId, issueId);
    return;
  }
  playTurnAndFinish(stage, runId, issueId);
}

// ---------- Events: click ----------

async function handleClick(event) {
  if (!(event.target instanceof Element)) return;
  if (performance.now() < suppressClickUntil) {
    const blocked = event.target.closest('[data-hero-stage], [data-swipe-row] .swipe-content');
    if (blocked) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
  }
  const libbyEl = event.target.closest('[data-libby-title]');
  if (libbyEl && !libbyEl.closest('#reader-root')) wireLibbyLinks(document);
  const actionEl = event.target.closest('[data-action]');
  if (!actionEl) return;
  const action = actionEl.dataset.action;
  const runId = actionEl.dataset.run || actionEl.dataset.heroRun || '';
  const id = actionEl.dataset.id || '';
  const state = store.getState();

  switch (action) {
    case 'open-run': {
      if (ui.selection.type === 'runs') { toggleSelectRun(runId); return; }
      openRunDrawer(runId);
      return;
    }
    case 'close-drawer': closeOverlay(); return;
    case 'open-reader': { if (ui.overlay) closeOverlay(); navigate('reader'); return; }
    case 'header-back': {
      if (ui.overlay) { closeOverlay(); return; }
      if (ui.route !== 'home') { navigate('home'); return; }
      if (mainEl) mainEl.scrollTop = 0;
      return;
    }
    case 'header-search': navigate('search'); return;
    case 'home-continue': {
      openRunDrawer(runId);
      ui.focusIssue = { runId, issueId: actionEl.dataset.issue };
      applyPendingFocus();
      return;
    }
    case 'catalog-browse': ui.catalog.browse = actionEl.dataset.value || 'character'; render(); return;
    case 'catalog-filter': ui.catalog.filter = actionEl.dataset.value || 'owned'; render(); return;
    case 'panel-prev': ui.panelIndex = (ui.panelIndex || 0) - 1; render(); return;
    case 'panel-next': ui.panelIndex = (ui.panelIndex || 0) + 1; render(); return;
    case 'panel-dot': ui.panelIndex = Number(actionEl.dataset.value) || 0; render(); return;
    case 'panel-open': ui.panelOpen = true; render(); return;
    case 'panel-close': ui.panelOpen = false; render(); return;
    case 'panel-save': {
      const caption = document.getElementById('panel-caption-' + id)?.value || '';
      const tag = document.getElementById('panel-tag-' + id)?.value || '';
      const result = updatePanel(id, { caption, tag });
      showToast(result.ok ? 'Panel saved.' : 'Could not save panel here.');
      render(); return;
    }
    case 'panel-delete': {
      const result = removePanel(id);
      ui.panelIndex = 0;
      showToast(result.removed ? 'Panel deleted.' : 'Panel not found.', result.removed ? 'Undo' : '', result.removed ? () => { restorePanel(result.removed); render(); showToast('Panel restored.'); } : null);
      render(); return;
    }
    case 'open-notifications': openOverlay('notify'); return;
    case 'close-notifications': closeOverlay(); return;
    case 'done-hero': {
      const issueId = actionEl.dataset.issue;
      completeHero(runId, issueId, { animate: true });
      return;
    }
    case 'undo': {
      if (store.undo()) showToast('Undone.');
      else showToast('Nothing to undo.');
      return;
    }

    case 'lookup-title': {
      const input = document.querySelector('#quick-title-input');
      const status = document.querySelector('#lookup-status');
      const upc = document.querySelector('#lookup-upc')?.value?.trim() || '';
      const q = upc || input?.value?.trim() || '';
      if (!q) { if (status) status.textContent = 'Type a title or UPC first.'; break; }
      if (status) status.textContent = 'Looking up public catalogs…';
      const hit = await (/^\d{8,}$/.test(q.replace(/[^0-9]/g,'')) ? lookupBarcodeOnline(q) : lookupTitleOnline(q)).catch(()=>null);
      if (!hit) { if (status) status.textContent = 'No match found — check the title/UPC, then confirm manually.'; break; }
      if (input && hit.title) input.value = hit.title;
      for (const key of ['issueLabel','variant','releaseDate','note']) {
        const field=document.querySelector('.quick-form [name="'+key+'"]');
        if(field && hit[key]) field.value=hit[key];
      }

      const creator = document.querySelector('input[name="creator"]'); if (creator && (hit.creator || hit.publisher)) creator.value = hit.creator || hit.publisher;
      if (hit.cover) { ui.quick = ui.quick || {}; ui.quick.coverData = hit.cover; const prev=document.querySelector('#quick-cover-preview'); if(prev){ const box=prev.querySelector('.cover-box'); if(box){ box.classList.remove('is-broken'); let img=box.querySelector('img.cover-img'); if(!img){ img=document.createElement('img'); img.className='cover-img'; img.alt='Selected cover preview'; box.prepend(img); } img.src=hit.cover; } const hint=prev.querySelector('.field-hint'); if(hint) hint.textContent='Cover found — check it, then tap Add to confirm.'; } }
      if (status) status.textContent = `Match found: “${hit.title}”. Check it, then tap Add to confirm.`;
      break;
    }
    case 'open-auto-import': {
      openAutoImport(addImportItems);
      return;
    }
    case 'open-search-lookup': {
      openQuick({ mode: 'run', prefill: { title: ui.search.query } });
      return;
    }
    case 'open-quick': {
      const mode = actionEl.dataset.quickMode || (ui.route === 'pull' ? 'pull' : ui.route === 'shelf' ? 'shelf' : 'run');
      const prefill = {};
      if (actionEl.dataset.quickTitle) prefill.title = actionEl.dataset.quickTitle;
      openQuick({ mode, prefill });
      return;
    }
    case 'rec-add': {
      const mode = ['run', 'pull', 'shelf'].includes(actionEl.dataset.recMode) ? actionEl.dataset.recMode : 'run';
      const prefill = {
        title: actionEl.dataset.recTitle || '',
        creator: actionEl.dataset.recCreator || '',
        category: actionEl.dataset.recCategory || '',
        note: actionEl.dataset.recNote || ''
      };
      if (mode === 'run') prefill.lane = 'next';
      if (mode === 'pull') prefill.status = 'watch';
      openQuick({ mode, prefill });
      return;
    }
    case 'close-quick': closeQuick(); return;
    case 'quick-mode': {
      const mode = actionEl.dataset.mode;
      if (!['run', 'pull', 'shelf'].includes(mode)) return;
      const q = ui.quick;
      const title = document.getElementById('quick-title-input')?.value?.trim();
      const nextPrefill = { ...(q.prefill || {}) };
      if (title) nextPrefill.title = title;
      if (mode === 'run' && !nextPrefill.category && nextPrefill.title) nextPrefill.category = D.inferCategory(nextPrefill.title);
      ui.quick = { mode, prefill: nextPrefill, coverData: q.coverData || '', error: '', voiceStatus: q.voiceStatus || '' };
      renderOverlay();
      focusOverlay();
      return;
    }
    case 'find-missing-covers': void findMissingCovers().catch(() => showToast('Cover search failed.')); return;
    case 'cancel-cover-search': if (coverJob) coverJob.cancelled = true; return;
    case 'cover-use': {
      const i = Number(actionEl.dataset.index), p = ui.covers.pending[i];
      if (p) { store.setCover(p.item.kind, p.item.id, p.candidates[Number(actionEl.dataset.candidate || 0)]?.cover); ui.covers.pending.splice(i,1); refreshCoverSheet(); }
      return;
    }
    case 'cover-skip': {
      const i = Number(actionEl.dataset.index);
      if (ui.covers.pending[i]) { ui.covers.pending.splice(i,1); refreshCoverSheet(); }
      return;
    }
    case 'open-data': openData(); return;
    case 'sync-replace': requestSync(); return;
    case 'sync-undo': undoSync(); return;
    case 'close-data': closeData(); return;
    case 'open-scan': openScan(actionEl.dataset.scanMode || 'cover'); return;
    case 'close-scan': closeOverlay(); return;
    case 'scan-mode': {
      stopScanner();
      ui.scan = { mode: actionEl.dataset.mode || 'cover', status: 'idle', message: '', busy: false };
      renderOverlay();
      focusOverlay();
      startScanCamera();
      return;
    }
    case 'scan-start': startScanCamera(); return;
    case 'scan-capture': captureScan(); return;
    case 'scan-lookup': {
      const code=normalizeCode(document.querySelector('#scan-upc')?.value);
      if (!code) {ui.scan.message='Enter 12, 13, or 17 barcode digits.';updateScanDom();return;}
      handleBarcodeCode(code, null); return;
    }
    case 'unlink-run': {
      if (store.unlinkRun(runId)) {
        showToast('Unlinked editions.', 'Undo', () => { store.undo(); showToast('Undone.'); });
      }
      return;
    }
    case 'toggle-issue': {
      const issueId = actionEl.dataset.issue;      const run = D.getRun(state, runId);
      const issue = run?.issues?.find((i) => i.id === issueId);
      if (!issue) return;
      const willDone = !issue.done;
      ui.focusIssue = { runId, issueId };
      const ok = store.toggleIssue(runId, issueId);
      if (ok) {
        showToast(willDone ? completionMessage(runId, `Checked off ${run.title} ${D.issueLabel(issue)}`) : `Unchecked ${run.title} ${D.issueLabel(issue)}`, 'Undo', () => {
          store.undo();
          showToast('Undone.');
        });
      }
      return;
    }
    case 'toggle-expand': {
      if (ui.expandedRuns.has(runId)) {
        ui.expandedRuns.delete(runId);
        if (ui.activeRunId === runId) ui.activeRunId = null;
      } else {
        ui.expandedRuns.add(runId);
        ui.activeRunId = runId;
      }
      ui.focusExpandRun = runId;
      render();
      return;
    }
    case 'rate-run': {
      const rating = Number(actionEl.dataset.rating);
      store.rateRun(runId, rating);
      return;
    }
    case 'clear-rating': store.rateRun(runId, null); return;
    case 'dictate-note': toggleNoteDictation(runId); return;
    case 'toggle-select': {
      toggleSelectRun(runId);
      return;
    }
    case 'toggle-select-mode': {
      if (ui.selection.type === 'runs') clearSelection();
      else { ui.selection.type = 'runs'; ui.selection.ids.clear(); }
      render();
      return;
    }
    case 'selection-clear': {
      clearSelection();
      render();
      return;
    }
    case 'bulk-archive': {
      const ids = selectedRunIds();
      if (!ids.length) return;
      clearSelection();
      store.bulkArchive(ids, true);
      showToast(`Archived ${ids.length} run${ids.length === 1 ? '' : 's'}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
      return;
    }
    case 'bulk-restore': {
      const ids = selectedRunIds();
      if (!ids.length) return;
      clearSelection();
      store.bulkArchive(ids, false);
      showToast(`Restored ${ids.length} run${ids.length === 1 ? '' : 's'}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
      return;
    }
    case 'bulk-move': {
      const ids = selectedRunIds();
      const lane = document.getElementById('bulk-lane-select')?.value;
      if (!ids.length || !lane) return;
      clearSelection();
      store.bulkMoveLane(ids, lane);
      showToast(`Moved ${ids.length} run${ids.length === 1 ? '' : 's'} to ${D.LANES[lane]?.label || lane}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
      return;
    }
    case 'bulk-delete': {
      const ids = selectedRunIds();
      if (!ids.length) return;
      confirmAction({
        eyebrow: 'Bulk delete',
        title: `Delete ${ids.length} run${ids.length === 1 ? '' : 's'}?`,
        body: 'This removes the selected runs and their issue rows. You can undo once right after.',
        label: 'Delete runs',
        onConfirm: () => {
          clearSelection();
          store.bulkDeleteRuns(ids);
          showToast(`Deleted ${ids.length} run${ids.length === 1 ? '' : 's'}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
        }
      });
      return;
    }
    case 'archive-run': {
      store.archiveRun(runId, true);
      if (ui.overlay?.type === 'drawer' && ui.overlay.runId === runId) closeOverlay();
      showToast(`Archived ${D.getRun(state, runId)?.title || 'run'}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
      return;
    }
    case 'restore-run': {
      store.archiveRun(runId, false);
      if (ui.overlay?.type === 'drawer' && ui.overlay.runId === runId) closeOverlay();
      showToast(`Restored ${D.getRun(state, runId)?.title || 'run'}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
      return;
    }
    case 'delete-run': {
      const run = D.getRun(state, runId);
      if (!run) return;
      confirmAction({
        eyebrow: 'Delete run',
        title: `Delete “${run.title}”?`,
        body: 'This removes the run and its issue rows from this device. Export a backup first if you want a permanent copy. You can undo once right after.',
        label: 'Delete run',
        onConfirm: () => {
          store.deleteRun(runId);
          showToast(`Deleted ${run.title}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
        }
      });
      return;
    }
    case 'archive-pull': {
      const item = D.getPull(state, id);
      if (!item) return;
      store.archivePull(id, true);
      showToast(`Archived ${item.title} ${item.issueLabel}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
      return;
    }
    case 'restore-pull': {
      const item = D.getPull(state, id);
      if (!item) return;
      store.archivePull(id, false);
      showToast(`Restored ${item.title} ${item.issueLabel}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
      return;
    }
    case 'delete-pull': {
      const item = D.getPull(state, id);
      if (!item) return;
      confirmAction({
        eyebrow: 'Remove pull item',
        title: `Remove ${item.title} ${item.issueLabel}?`,
        body: 'It leaves your pull list. You can undo once right after.',
        label: 'Remove',
        onConfirm: () => {
          store.deletePull(id);
          showToast(`Removed ${item.title} ${item.issueLabel}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
        }
      });
      return;
    }
    case 'delete-shelf': {
      const item = D.getShelfItem(state, id);
      if (!item) return;
      confirmAction({
        eyebrow: 'Delete shelf book',
        title: `Delete “${item.title}”?`,
        body: 'This removes it from your listed physical shelf. The legacy shelf count is kept. You can undo once right after.',
        label: 'Delete',
        onConfirm: () => {
          store.deleteShelf(id);
          showToast(`Deleted ${item.title}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
        }
      });
      return;
    }
    case 'filter-category': ui.filters.category = actionEl.dataset.value || 'all'; render(); return;
    case 'filter-lane': ui.filters.lane = actionEl.dataset.value || 'all'; render(); return;
    case 'clear-filters': ui.filters = { category: 'all', lane: 'all', query: '' }; render(); return;
    case 'search-query': ui.search.query = actionEl.dataset.value || ''; render(); return;
    case 'search-bucket': ui.search.bucket = actionEl.dataset.value; render(); return;
    case 'stage-all': {
      const items = store.getState().pullItems.filter(p => !p.archived && p.status !== 'preordered');
      ui.stagedPull = new Set(items.map(p => p.id));
      showToast(items.length ? items.length + ' pull items staged for review.' : 'No active pull items to stage.');
      render(); return;
    }
    case 'dictate-search': {
      const voice = createDictation({
        onFinal: text => { ui.search.query = text; voice.destroy(); render(); },
        onState: (state, detail) => { if (state === 'listening') showToast('Listening…'); else if (state === 'error' || state === 'unsupported') showToast(detail || 'Voice input unavailable.'); }
      });
      voice.start(); return;
    }
    case 'search-clear': ui.search.query = ''; ui.refocus = 'search-input'; render(); return;
    case 'search-universe': {
      const category = actionEl.dataset.value || '';
      ui.filters = { category: CATEGORIES.includes(category) ? category : 'all', lane: 'all', query: '' };
      navigate('runs');
      return;
    }
    case 'toggle-pull-archive': ui.showArchivedPull = !ui.showArchivedPull; render(); return;
    case 'clear-foc': {
      store.setFocDate(id, null);
      showToast('FOC date cleared.', 'Undo', () => { store.undo(); showToast('Undone.'); });
      return;
    }
    case 'toggle-remind': toggleRemind(id); return;
    case 'export-data': exportBackup(); return;
    case 'copy-merge': copyMergeCode(); return;
    case 'preview-merge': {
      const ta = document.getElementById('merge-text');
      const text = ta ? ta.value : ui.data.mergeText;
      previewMergeFromText(text);
      return;
    }
    case 'apply-merge': applyMerge(); return;
    case 'discard-merge': {
      ui.data.mergePreview = null;
      ui.data.rawRemote = null;
      ui.data.error = '';
      renderOverlay();
      return;
    }
    case 'confirm-ok': acceptConfirmSafe(); return;
    case 'confirm-cancel': cancelConfirmSafe(); return;
    default: return;
  }
}

function toggleSelectRun(runId) {
  if (!runId) return;
  if (ui.selection.type !== 'runs') {
    ui.selection.type = 'runs';
    ui.selection.ids.clear();
  }
  if (ui.selection.ids.has(runId)) ui.selection.ids.delete(runId);
  else ui.selection.ids.add(runId);
  render();
}

// ---------- Events: input / change / submit ----------

let searchTimer = null;

function handleInput(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  if (target.id === 'run-search') {
    ui.filters.query = target.value;
    ui.refocus = 'run-search';
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { render(); }, 140);
    return;
  }

  if (target.id === 'catalog-search') {
    ui.catalog.query = target.value;
    ui.refocus = 'catalog-search';
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { render(); }, 120);
    return;
  }

  if (target.id === 'search-input') {
    ui.search.query = target.value;
    ui.refocus = 'search-input';
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { render(); }, 150);
    return;
  }

  if (target.id === 'quick-title-input') {
    const select = document.getElementById('quick-category');
    if (select && select.dataset.touched !== '1') {
      const cat = D.inferCategory(target.value);
      if (CATEGORIES.includes(cat)) select.value = cat;
    }
    const previewTitle = document.querySelector('#quick-cover-preview .cf-title');
    if (previewTitle) previewTitle.textContent = target.value.trim() || 'New cover';
    const letter = document.querySelector('#quick-cover-preview .cf-letter');
    if (letter && target.value.trim()) letter.textContent = target.value.trim().charAt(0).toUpperCase();
    return;
  }

  if (target.matches('[data-note-input]')) {
    const runId = target.dataset.noteInput;
    const value = target.value;
    const status = document.getElementById('note-voice-status');
    if (status) status.textContent = 'Saving…';
    clearTimeout(target._noteTimer);
    target._noteTimer = setTimeout(() => {
      store.setRunNote(runId, value, { notify: false });
      if (status) status.textContent = 'Saved automatically on this device.';
    }, 260);
    return;
  }

  if (target.matches('[data-review-input]')) {
    const runId = target.dataset.reviewInput;
    const value = target.value;
    const hint = target.nextElementSibling;
    if (hint && hint.classList.contains('field-hint')) hint.textContent = 'Saving…';
    clearTimeout(target._reviewTimer);
    target._reviewTimer = setTimeout(() => {
      store.setRunReviewNote(runId, value, { notify: false });
      if (hint && hint.classList.contains('field-hint')) hint.textContent = 'Saved automatically on this device.';
    }, 260);
    return;
  }

  if (target.closest('[data-form="calc-pickup"]')) {
    updatePickupCalc();
    return;
  }

  if (target.id === 'merge-text') {
    ui.data.mergeText = target.value;
    return;
  }
}

const CATEGORIES = D.CATEGORIES;

function updatePickupCalc() {
  const form = document.querySelector('[data-form="calc-pickup"]');
  const out = document.getElementById('pickup-result');
  if (!form || !out) return;
  const pct = store.getState().settings.store.discountPct;
  const raw = form.elements.cover?.value;
  if (raw === '' || raw === undefined) {
    out.textContent = `Pickup = cover × ${(1 - pct / 100).toFixed(2)} (${pct}% discount)`;
    return;
  }
  const m = D.pickupMath(raw, 'cover', pct);
  if (!m) { out.textContent = 'Enter a valid cover price.'; return; }
  out.textContent = `Pickup $${m.pickup.toFixed(2)} · saves $${m.savings.toFixed(2)} with ${m.pct}% subscriber discount`;
}

function handleChange(event) {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  if (target.id === 'quick-category') {
    target.dataset.touched = '1';
    return;
  }

  const change = target.dataset.change;
  if (change === 'pull-status') {
    if (store.setPullStatus(target.dataset.id, target.value)) {
      showToast('Pull status updated.', 'Undo', () => { store.undo(); showToast('Undone.'); });
    }
    return;
  }
  if (change === 'shelf-status') {
    if (store.setShelfStatus(target.dataset.id, target.value)) {
      showToast('Shelf status updated.', 'Undo', () => { store.undo(); showToast('Undone.'); });
    }
    return;
  }
  if (change === 'run-lane') {
    if (store.setRunLane(target.dataset.run, target.value)) {
      showToast(`Moved to ${D.LANES[target.value]?.label || target.value}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
    }
    return;
  }
  if (change === 'link-run') {
    const runId = target.dataset.run;
    const targetId = target.value;
    if (!runId || !targetId) return;
    if (store.linkRun(runId, targetId)) {
      showToast('Editions linked — combined progress is in Stats.', 'Undo', () => { store.undo(); showToast('Undone.'); });
    }
    return;
  }

  if (target.matches('[data-panel-input]')) {
    const files = [...(target.files || [])].filter(file => file.type.startsWith('image/'));
    if (!files.length) return;
    const caption = document.getElementById('panel-new-caption')?.value?.trim() || '';
    const tag = document.getElementById('panel-new-tag')?.value?.trim() || '';
    Promise.all(files.map(file => fileToResizedDataUrl(file, 1400, 0.86)
      .then(image => ({ id: 'panel-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), image, caption, tag, createdAt: new Date().toISOString() }))
      .catch(() => null))).then(entries => {
        const result = addPanels(entries.filter(Boolean));
        ui.panelOpen = true; ui.panelIndex = 0;
        showToast(result.ok && result.added ? `Added ${result.added} panel${result.added === 1 ? '' : 's'} to your slideshow.` : 'Could not save those panels — storage may be full.');
        render();
      });
    return;
  }

  if (target.matches('[data-cover-input]')) {
    const file = target.files && target.files[0];
    if (!file) return;
    fileToResizedDataUrl(file, 640, 0.82).then((dataUrl) => {
      ui.quick.coverData = dataUrl;
      updateQuickCoverPreview(dataUrl);
      quickError('');
    }).catch((err) => quickError(err?.message || 'Could not read that image.'));
    return;
  }

  if (target.matches('[data-import-file]')) {
    const file = target.files && target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => { ui.data.error = 'Could not read that file.'; renderOverlay(); };
    reader.onload = () => {
      const text = String(reader.result || '');
      previewMergeFromText(text);
    };
    reader.readAsText(file);
    return;
  }

  if (target.matches('[data-scan-photo]')) {
    const file = target.files && target.files[0];
    if (file) handleScanPhotoFile(file);
    return;
  }
}

function handleSubmit(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  const formName = form.dataset.form;
  if (!formName) return;
  event.preventDefault();

  if (formName === 'quick-add') {
    submitQuickAdd(form);
    return;
  }
  if (formName === 'set-foc') {
    const id = form.dataset.id;
    const date = form.elements.focDate?.value;
    if (!date) { form.elements.focDate?.focus(); return; }
    store.setFocDate(id, date);
    showToast('FOC date saved.', 'Undo', () => { store.undo(); showToast('Undone.'); });
    return;
  }
  if (formName === 'calc-pickup') {
    updatePickupCalc();
    return;
  }
}

function submitQuickAdd(form) {
  const mode = ui.quick.mode;
  const titleInput = form.elements.title;
  const title = titleInput?.value?.trim() || '';
  if (!title) {
    quickError('Add a title first.');
    titleInput?.focus();
    return;
  }
  const fd = new FormData(form);
  const cover = ui.quick.coverData || '';
  const barcode = fd.get('barcode') ? String(fd.get('barcode')) : null;

  if (mode === 'run') {
    const totalRaw = String(fd.get('totalIssues') || '').trim();
    const nextRaw = String(fd.get('nextIssue') || '').trim();
    const total = totalRaw ? Number(totalRaw) : null;
    const nextIssue = nextRaw ? Number(nextRaw) : null;
    if (total !== null && (!Number.isFinite(total) || total < 0 || !Number.isInteger(total))) {
      quickError('Total issues must be a whole number.');
      form.elements.totalIssues?.focus();
      return;
    }
    if (nextIssue !== null && (!Number.isFinite(nextIssue) || nextIssue < 1 || !Number.isInteger(nextIssue))) {
      quickError('Next issue must be a whole number of 1 or more.');
      form.elements.nextIssue?.focus();
      return;
    }
    if (total === 0) {
      quickError('Total issues must be 1 or more when included.');
      form.elements.totalIssues?.focus();
      return;
    }
    const added = store.addRun({
      title,
      creator: String(fd.get('creator') || '').trim(),
      category: String(fd.get('category') || D.inferCategory(title)),
      lane: String(fd.get('lane') || 'next'),
      totalIssues: total,
      nextIssue,
      note: String(fd.get('note') || '').trim(),
      cover,
      barcode
    });
    if (!added) { quickError('Could not add that run.'); return; }
    checkAddedCover('run', added);
    closeQuick();
    showToast(`Added run: ${added.title}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
    return;
  }

  if (mode === 'pull') {
    const amountRaw = String(fd.get('amount') || '').trim();
    const amount = amountRaw ? Number(amountRaw) : null;
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      quickError('Price must be a number of 0 or more.');
      form.elements.amount?.focus();
      return;
    }
    const remindFoc = Boolean(form.elements.remindFoc?.checked);
    const added = store.addPull({
      title,
      issueLabel: String(fd.get('issueLabel') || '').trim(),
      variant: String(fd.get('variant') || '').trim(),
      status: String(fd.get('status') || 'pull'),
      releaseDate: fd.get('releaseDate') ? String(fd.get('releaseDate')) : null,
      focDate: fd.get('focDate') ? String(fd.get('focDate')) : null,
      amount,
      priceBasis: String(fd.get('priceBasis') || 'cover'),
      quantity: Math.max(1, Math.floor(Number(fd.get('quantity')) || 1)),
      variantWatch: Boolean(form.elements.variantWatch?.checked),
      remindFoc,
      note: String(fd.get('note') || '').trim(),
      cover,
      barcode
    });
    if (!added) { quickError('Could not add that pull item.'); return; }
    checkAddedCover('pull', added);
    if (remindFoc) ensureNotifyPermission().then((perm) => {
      if (perm === 'denied') showToast('Notifications are blocked — the in-app FOC banner still works.');
    });
    closeQuick();
    showToast(`Added to pull list: ${added.title} ${added.issueLabel}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
    return;
  }

  if (mode === 'shelf') {
    const added = store.addShelf({
      title,
      status: String(fd.get('status') || 'owned'),
      arrivalDate: fd.get('arrivalDate') ? String(fd.get('arrivalDate')) : null,
      note: String(fd.get('note') || '').trim(),
      cover,
      barcode
    });
    if (!added) { quickError('Could not add that shelf book.'); return; }
    checkAddedCover('shelf', added);
    closeQuick();
    showToast(`Added to shelf: ${added.title}.`, 'Undo', () => { store.undo(); showToast('Undone.'); });
    return;
  }
}

// ---------- Events: keyboard ----------

function handleKeydown(event) {
  if (event.key === 'Escape') {
    if (ui.overlay) {
      event.preventDefault();
      if (ui.overlay.type === 'confirm') cancelConfirmSafe();
      else if (ui.overlay.type === 'drawer') closeOverlay();
      else if (ui.overlay.type === 'quick') closeQuick();
      else if (ui.overlay.type === 'data') closeData();
      else closeOverlay();
      return;
    }
  }
  if (event.key === 'Tab' && ui.overlay) {
    trapFocus(event);
    return;
  }
  if (ui.overlay) return;
  const tag = event.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) return;
  if (ui.route === 'home' && !event.metaKey && !event.ctrlKey && !event.altKey) {
    if (event.key === 'ArrowRight') {
      const stage = document.querySelector('[data-hero-stage]');
      if (stage) {
        event.preventDefault();
        completeHero(stage.dataset.runId, stage.dataset.issueId, { animate: true });
      }
    } else if (event.key === 'ArrowLeft') {
      if (store.canUndo()) {
        event.preventDefault();
        store.undo();
        showToast('Undone.');
      }
    }
  }
}

function trapFocus(event) {
  if (!overlayRootEl) return;
  const focusable = [...overlayRootEl.querySelectorAll('button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter((el) => el.offsetParent !== null || el === document.activeElement);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (active === first || !overlayRootEl.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !overlayRootEl.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}

function handleDoubleClick(event) {
  if (ui.overlay || !(event.target instanceof Element)) return;
  const stage = event.target.closest('[data-hero-stage]');
  if (!stage) return;
  if (performance.now() < suppressClickUntil) return;
  completeHero(stage.dataset.runId, stage.dataset.issueId, { animate: true });
}

// ---------- Gestures ----------

function handlePointerDown(event) {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (gesture) return;
  const target = event.target;
  if (!(target instanceof Element)) return;

  if (ui.overlay?.type === 'drawer') {
    const drawer = target.closest('[data-drawer]');
    if (drawer) {
      const rect = drawer.getBoundingClientRect();
      const inHeader = Boolean(target.closest('.drawer-head, .drawer-hero'));
      const nearEdge = event.clientX <= rect.left + 40;
      if ((inHeader || nearEdge) && !target.closest('button, a, input, textarea, select, label')) {
        gesture = {
          type: 'drawer',
          drawer,
          startX: event.clientX,
          startY: event.clientY,
          lastX: event.clientX,
          lastT: performance.now(),
          moved: false,
          dragging: false,
          pointerType: event.pointerType
        };
      }
    }
    return;
  }
  if (ui.overlay) return;

  const hero = target.closest('[data-hero-stage]');
  if (hero) {
    gesture = {
      type: 'hero',
      stage: hero,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastT: performance.now(),
      startT: performance.now(),
      moved: false,
      dragging: false,
      pointerType: event.pointerType,
      card: hero.querySelector('[data-hero-card]'),
      width: hero.getBoundingClientRect().width || 280
    };
    return;
  }

  const swipeRow = target.closest('[data-swipe-row]');
  if (swipeRow && !target.closest('[data-issue-panel], .swipe-actions, .expand-btn, .select-check, input, textarea, select, label')) {
    const content = swipeRow.querySelector('.swipe-content');
    if (!content) return;
    const isOpen = swipeRow.classList.contains('is-open');
    gesture = {
      type: 'swipe',
      row: swipeRow,
      content,
      startX: event.clientX,
      startY: event.clientY,
      base: isOpen ? -96 : 0,
      moved: false,
      dragging: false,
      dx: isOpen ? -96 : 0,
      pointerType: event.pointerType
    };
    const selectable = swipeRow.matches('[data-selectable="runs"]') && ui.route === 'runs';
    if (selectable) {
      const runId = swipeRow.dataset.runRow;
      clearLongPress();
      longPressTimer = setTimeout(() => {
        longPressTimer = null;
        if (!gesture || gesture.type !== 'swipe' || gesture.dragging) return;
        gesture.longPressed = true;
        suppressClickUntil = performance.now() + 600;
        enterSelection(runId);
      }, 520);
    }
  }
}

function handlePointerMove(event) {
  if (!gesture) return;
  const dx = event.clientX - gesture.startX;
  const dy = event.clientY - gesture.startY;
  const dist = Math.hypot(dx, dy);
  if (!gesture.moved && dist > 8) {
    gesture.moved = true;
    if (!gesture.longPressed) clearLongPress();
  }
  if (gesture.type === 'hero') {
    if (!gesture.dragging && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 0.75) {
      gesture.dragging = true;
    }
    if (gesture.dragging) {
      if (event.cancelable) event.preventDefault();
      gesture.lastX = event.clientX;
      gesture.lastT = performance.now();
      const w = gesture.width || 280;
      const clamped = Math.max(-w * 0.92, Math.min(w * 0.28, dx));
      if (gesture.card) {
        gesture.card.style.transition = 'none';
        const scale = 1 - Math.min(0.04, (Math.abs(clamped) / w) * 0.04);
        gesture.card.style.transform = `translateX(${clamped * 0.9}px) scale(${scale})`;
        gesture.card.style.opacity = String(1 - Math.min(0.3, (Math.abs(clamped) / w) * 0.35));
      }
      gesture.stage.classList.add('is-dragging');
    }
    return;
  }
  if (gesture.type === 'swipe') {
    if (!gesture.dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.1) {
      gesture.dragging = true;
      clearLongPress();
    }
    if (gesture.dragging) {
      if (event.cancelable) event.preventDefault();
      const x = Math.max(-104, Math.min(0, gesture.base + dx));
      gesture.dx = x;
      gesture.content.style.transition = 'none';
      gesture.content.style.transform = `translateX(${x}px)`;
    }
    return;
  }
  if (gesture.type === 'drawer') {
    if (!gesture.dragging && dx > 10 && Math.abs(dx) > Math.abs(dy)) {
      gesture.dragging = true;
    }
    if (gesture.dragging) {
      if (event.cancelable) event.preventDefault();
      const x = Math.max(0, dx);
      gesture.dx = x;
      gesture.drawer.style.transition = 'none';
      gesture.drawer.style.transform = `translateX(${x}px)`;
    }
  }
}

function handlePointerUp(event) {
  clearLongPress();
  if (!gesture) return;
  const g = gesture;
  gesture = null;

  if (g.type === 'hero') {
    if (g.dragging) {
      suppressClickUntil = performance.now() + 420;
      const dx = event.clientX - g.startX;
      const dt = Math.max(1, performance.now() - g.startT);
      const velocity = dx / dt;
      const threshold = Math.min(96, (g.width || 280) * 0.28);
      if (dx < -threshold || velocity < -0.55) {
        playTurnAndFinish(g.stage, g.stage.dataset.runId, g.stage.dataset.issueId);
      } else {
        if (g.card) {
          g.card.style.transition = 'transform 260ms cubic-bezier(.32,.72,0,1), opacity 180ms ease';
          g.card.style.transform = '';
          g.card.style.opacity = '';
        }
        g.stage.classList.remove('is-dragging');
        setTimeout(() => { if (g.card) g.card.style.transition = ''; }, 260);
      }
      return;
    }
    if (!g.moved && g.pointerType !== 'mouse') {
      const now = performance.now();
      if (lastTouchTap.stage === g.stage && now - lastTouchTap.time < 380) {
        lastTouchTap = { time: 0, stage: null };
        suppressClickUntil = performance.now() + 420;
        completeHero(g.stage.dataset.runId, g.stage.dataset.issueId, { animate: true });
      } else {
        lastTouchTap = { time: now, stage: g.stage };
      }
    }
    return;
  }

  if (g.type === 'swipe') {
    if (g.dragging) {
      suppressClickUntil = performance.now() + 360;
      const open = (g.dx ?? 0) < -48;
      g.content.style.transition = 'transform 220ms cubic-bezier(.32,.72,0,1)';
      g.content.style.transform = open ? 'translateX(-96px)' : 'translateX(0)';
      g.row.classList.toggle('is-open', open);
      setTimeout(() => { g.content.style.transition = ''; }, 220);
    }
    return;
  }

  if (g.type === 'drawer') {
    if (g.dragging) {
      const open = (g.dx ?? 0) > 80;
      if (open) {
        g.drawer.style.transition = 'transform 180ms cubic-bezier(.32,.72,0,1)';
        g.drawer.style.transform = 'translateX(100%)';
        setTimeout(() => { closeOverlay(); }, 170);
      } else {
        g.drawer.style.transition = 'transform 220ms cubic-bezier(.32,.72,0,1)';
        g.drawer.style.transform = 'translateX(0)';
        setTimeout(() => { g.drawer.style.transition = ''; }, 240);
      }
    }
  }
}

function handlePointerCancel() {
  clearLongPress();
  if (!gesture) return;
  const g = gesture;
  gesture = null;
  if (g.type === 'swipe' && g.dragging) {
    g.content.style.transition = 'transform 180ms cubic-bezier(.32,.72,0,1)';
    g.content.style.transform = g.row.classList.contains('is-open') ? 'translateX(-96px)' : 'translateX(0)';
  } else if (g.type === 'hero' && g.dragging && g.card) {
    g.card.style.transition = 'transform 260ms cubic-bezier(.32,.72,0,1)';
    g.card.style.transform = '';
    g.card.style.opacity = '';
    g.stage.classList.remove('is-dragging');
  } else if (g.type === 'drawer' && g.drawer) {
    g.drawer.style.transition = 'transform 220ms ease';
    g.drawer.style.transform = 'translateX(0)';
  }
}

function clearLongPress() {
  if (longPressTimer) {
    clearTimeout(longPressTimer);
    longPressTimer = null;
  }
}

function enterSelection(runId) {
  if (!runId) return;
  ui.selection.type = 'runs';
  ui.selection.ids.clear();
  ui.selection.ids.add(runId);
  render();
}

function handleMediaError(event) {
  const t = event.target;
  if (t && t.tagName === 'IMG' && t.classList.contains('cover-img')) {
    const box = t.closest('.cover-box');
    if (box) box.classList.add('is-broken');
  }
}

// ---------- Boot ----------

try {
  init();
} catch (err) {
  console.error('Issue One failed to start', err);
  const host = document.getElementById('app') || document.body;
  host.innerHTML = `<div class="fatal-screen" role="alert">
    <p class="eyebrow">Issue One</p>
    <h1>Something tore a page.</h1>
    <p>The app could not start on this device. Your saved data has not been changed.</p>
    <pre>${T.esc(err?.message || String(err))}</pre>
    <div class="empty-actions"><button type="button" class="btn btn-primary" onclick="location.reload()">Reload</button></div>
  </div>`;
}

