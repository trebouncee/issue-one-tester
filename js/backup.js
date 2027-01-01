// Phase 1 cloud backup envelope (v31): one versioned file for iCloud Drive /
// Google Drive via the share sheet or file picker. No account, no server.
export const ENVELOPE_VERSION = 1;
export const LAST_BACKUP_KEY = 'issue-one-last-backup';
export const PENDING_PROGRESS_KEY = 'issue-one-reader-progress-pending';

export function bookKeyOf(book) {
  if (!book) return '';
  if (book.bookKey) return String(book.bookKey);
  return [String(book.title || '').trim().toLowerCase(), book.format || '', book.total || 0].join('|');
}

export function buildEnvelope({ library, panels = [], readerProgress = [], deviceId = null, exportedAt = new Date().toISOString() } = {}) {
  return {
    app: 'issue-one',
    envelopeVersion: ENVELOPE_VERSION,
    exportedAt,
    deviceId,
    library,
    panels: (panels || []).filter(p => p && p.image),
    readerProgress: (readerProgress || []).filter(p => p && (p.bookKey || p.bookId) && Number(p.page) > 0)
  };
}

export function parseEnvelope(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('That file does not contain an Issue One backup.');
  if (raw.app === 'issue-one' && raw.library && typeof raw.library === 'object') {
    return {
      isEnvelope: true,
      envelopeVersion: raw.envelopeVersion || 1,
      exportedAt: raw.exportedAt || null,
      library: raw.library,
      panels: Array.isArray(raw.panels) ? raw.panels : [],
      readerProgress: Array.isArray(raw.readerProgress) ? raw.readerProgress : []
    };
  }
  // Old bare-state backup / merge code.
  const library = raw.state && typeof raw.state === 'object' ? raw.state
    : raw.data && typeof raw.data === 'object' ? raw.data : raw;
  return { isEnvelope: false, envelopeVersion: 0, exportedAt: null, library, panels: [], readerProgress: [] };
}

// Union by id; local caption/tag win, remote only fills gaps. Never deletes.
export function mergePanels(local = [], remote = []) {
  const byId = new Map();
  for (const p of remote || []) if (p && p.id && p.image) byId.set(p.id, { ...p });
  let added = 0;
  for (const p of local || []) {
    if (!p || !p.id || !p.image) continue;
    const r = byId.get(p.id);
    if (!r) added += 0; // local-only, kept below
    byId.set(p.id, r ? { ...r, ...p, caption: p.caption || r.caption || '', tag: p.tag || r.tag || '' } : { ...p });
  }
  const localIds = new Set((local || []).map(p => p && p.id));
  added = [...byId.keys()].filter(id => !localIds.has(id)).length;
  return { panels: [...byId.values()], added };
}

// Max page per book wins; never rewinds progress.
export function mergeReaderProgress(local = [], remote = []) {
  const byKey = new Map();
  for (const p of [...(local || []), ...(remote || [])]) {
    if (!p) continue;
    const key = p.bookKey || p.bookId;
    if (!key || !(Number(p.page) > 0)) continue;
    const cur = byKey.get(key);
    if (!cur || Number(p.page) > Number(cur.page)) byKey.set(key, { ...p, bookKey: p.bookKey || key, page: Number(p.page) });
  }
  return [...byKey.values()];
}

export function collectReaderProgress(storage, books = []) {
  const byKey = new Map();
  for (const book of books || []) {
    if (!book || !(Number(book.page) > 1)) continue;
    const bookKey = bookKeyOf(book);
    byKey.set(bookKey, { bookKey, title: book.title || '', format: book.format || '', total: book.total || 0, page: Number(book.page), updatedAt: book.updatedAt || 0 });
  }
  try {
    if (storage) {
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (!k || !k.startsWith('issue-one-reader-progress:')) continue;
        const page = Number(storage.getItem(k));
        if (!(page > 1)) continue;
        const bookId = k.slice('issue-one-reader-progress:'.length);
        if (![...byKey.values()].some(p => p.bookId === bookId)) {
          byKey.set('id:' + bookId, { bookKey: 'id:' + bookId, bookId, page, updatedAt: 0 });
        }
      }
      const pending = JSON.parse(storage.getItem(PENDING_PROGRESS_KEY) || '[]');
      for (const p of Array.isArray(pending) ? pending : []) {
        if (p && p.bookKey && Number(p.page) > 1 && !byKey.has(p.bookKey)) byKey.set(p.bookKey, p);
      }
    }
  } catch (_) { /* progress mirror is optional */ }
  return [...byKey.values()];
}

export function savePendingProgress(storage, entries) {
  if (!storage) return [];
  let existing = [];
  try { existing = JSON.parse(storage.getItem(PENDING_PROGRESS_KEY) || '[]'); } catch (_) { existing = []; }
  const merged = mergeReaderProgress(Array.isArray(existing) ? existing : [], entries || []);
  try { storage.setItem(PENDING_PROGRESS_KEY, JSON.stringify(merged)); } catch (_) { /* optional */ }
  return merged;
}
