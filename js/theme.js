// Matte Obsidian theme tokens for the blank tester build: monochrome chrome only.
// Per-run accents stay on the white/gray scale so opening a run never tints the
// chrome and nothing biases a tester toward particular series.

export const DEFAULT_PALETTE = Object.freeze({
  id: 'obsidian',
  label: 'Obsidian',
  theme: 'obsidian',
  primary: '#FFFFFF',
  primaryText: '#000000',
  secondary: '#FFFFFF',
  border: 'rgba(255, 255, 255, 0.16)',
  glow: 'rgba(255, 255, 255, 0.06)',
  done: '#FFFFFF'
});

export const SANDSTONE = '#9A9A9A';

// Tester build keeps a single monochrome palette; the matcher returns the default.
export const RUN_PALETTES = Object.freeze([]);

function rgba(hex, alpha) {
  const value = String(hex || '').trim().replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  if (!/^[0-9a-f]{6}$/i.test(full)) return `rgba(255, 255, 255, ${alpha})`;
  return `rgba(${parseInt(full.slice(0, 2), 16)}, ${parseInt(full.slice(2, 4), 16)}, ${parseInt(full.slice(4, 6), 16)}, ${alpha})`;
}

export function paletteForRun(run) {
  if (!run) return DEFAULT_PALETTE;
  return DEFAULT_PALETTE;
}

export function accentTokens(palette = DEFAULT_PALETTE) {
  const safe = palette || DEFAULT_PALETTE;
  return {
    accent: safe.primary,
    accentText: safe.primaryText || '#000000',
    secondary: safe.secondary,
    tertiary: safe.secondary,
    soft: safe.glow || rgba(safe.primary, 0.06),
    border: safe.border || rgba(safe.primary, 0.16),
    done: safe.done || safe.primary,
    theme: safe.theme || 'obsidian'
  };
}

export function applyRunAccent(run, target = document.documentElement) {
  const palette = paletteForRun(run);
  const tokens = accentTokens(palette);
  if (target && target.style) {
    target.style.setProperty('--run-accent', tokens.accent);
    target.style.setProperty('--run-accent-text', tokens.accentText);
    target.style.setProperty('--run-accent-secondary', tokens.secondary);
    target.style.setProperty('--run-accent-tertiary', tokens.tertiary);
    target.style.setProperty('--run-accent-soft', tokens.soft);
    target.style.setProperty('--run-accent-border', tokens.border);
    target.style.setProperty('--run-accent-done', tokens.done);
  }
  if (target && target.dataset) {
    target.dataset.runAccent = run ? palette.id : 'default';
    target.dataset.theme = tokens.theme;
    target.classList.toggle('has-run-accent', Boolean(run));
  }
  return palette;
}
