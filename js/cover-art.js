// Beta: no bundled personal covers. User-added cover URLs/data and uploaded panels pass through.
export const REAL_COVERS = {};
export const COVER_ALIASES = {};
export function resolveCover(src, coverKey = '') {
  const raw = String(src || '').trim();
  const key = String(coverKey || '').trim();
  if (key && REAL_COVERS[key]) return REAL_COVERS[key];
  if (!raw) return '';
  if (/^(data:image\/|https?:\/\/)/i.test(raw)) return raw;
  const base = raw.split('?')[0].split('/').pop();
  if (REAL_COVERS[base]) return REAL_COVERS[base];
  if (COVER_ALIASES[base] && REAL_COVERS[COVER_ALIASES[base]]) return REAL_COVERS[COVER_ALIASES[base]];
  return raw;
}
