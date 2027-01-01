// Favorite Panels (v26): user-uploaded panel images, on-device only.
// Separate storage key so library state/merge/undo stay untouched.
export const PANELS_KEY = 'issue-one-tester:panels:v1';
const MAX_PANELS = 60;
function storageOrNull(storage) {
  if (storage) return storage;
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (_) { return null; }
}
export function normalizePanel(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const image = String(raw.image || '');
  if (!/^data:image\//.test(image)) return null;
  return {
    id: String(raw.id || ('panel-' + Math.random().toString(36).slice(2, 10))),
    image,
    caption: String(raw.caption || '').slice(0, 140),
    tag: String(raw.tag || '').slice(0, 40),
    createdAt: String(raw.createdAt || new Date().toISOString())
  };
}
export function loadPanels(storage) {
  const store = storageOrNull(storage);
  if (!store) return [];
  try {
    const parsed = JSON.parse(store.getItem(PANELS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.map(normalizePanel).filter(Boolean).slice(0, MAX_PANELS) : [];
  } catch (_) { return []; }
}
export function savePanels(panels, storage) {
  const store = storageOrNull(storage);
  if (!store) return false;
  try {
    store.setItem(PANELS_KEY, JSON.stringify(panels.map(normalizePanel).filter(Boolean).slice(0, MAX_PANELS)));
    return true;
  } catch (_) { return false; }
}
export function addPanels(entries, storage) {
  const fresh = (entries || []).map(normalizePanel).filter(Boolean);
  if (!fresh.length) return { panels: loadPanels(storage), added: 0, ok: false };
  const panels = [...fresh, ...loadPanels(storage)].slice(0, MAX_PANELS);
  return { panels, added: fresh.length, ok: savePanels(panels, storage) };
}
export function updatePanel(id, patch, storage) {
  const panels = loadPanels(storage).map(p => p.id === id
    ? normalizePanel({ ...p, caption: patch.caption ?? p.caption, tag: patch.tag ?? p.tag }) : p);
  return { panels, ok: savePanels(panels, storage) };
}
export function removePanel(id, storage) {
  const before = loadPanels(storage);
  const removed = before.find(p => p.id === id) || null;
  const panels = before.filter(p => p.id !== id);
  return { panels, removed, ok: savePanels(panels, storage) };
}
export function restorePanel(panel, storage) {
  const clean = normalizePanel(panel);
  if (!clean) return { panels: loadPanels(storage), ok: false };
  const panels = [clean, ...loadPanels(storage).filter(p => p.id !== clean.id)].slice(0, MAX_PANELS);
  return { panels, ok: savePanels(panels, storage) };
}
