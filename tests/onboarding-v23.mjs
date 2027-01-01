import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const home = read('../js/home.js');
const templates = read('../js/templates.js');
const index = read('../index.html');
const styles = read('../styles.css');
const sw = read('../sw.js');
// Core promise, verbatim on Home + boot
for (const phrase of [
  'Track what you own, follow reading orders, and get what to read next.',
  'Now with a reader for files you own',
  'Know what to read next.',
  'Add what you own',
  'Put it in order',
  'Check off, get next',
  'your reading order is the core',
  'Blank tester — starts at 0 / 0 / 0',
]) assert.ok(home.includes(phrase), `home missing: ${phrase}`);
assert.ok(index.includes('read DRM-free CBZ, PDF and EPUB files you own'));
// Catalog secondary, reading order core — in Library/Search empty states too
assert.ok(templates.includes('Reading order is the core — catalog details just help fill in titles.'));
assert.ok(templates.includes('Catalog lookup only fills details — the order is yours.'));
assert.ok(templates.includes('the catalog is secondary'));
assert.ok(!templates.includes('Archival catalog'));
assert.ok(!templates.includes('Personal catalog'));
// No Vision tab in tester nav
assert.ok(!/label: 'Vision'/.test(templates), 'Vision tab must not ship in tester');
for (const tab of ["'Home'", "'Library'", "'Pull'", "'TBR'", "'Search'"])
  assert.ok(templates.includes(`label: ${tab}`), `missing tab ${tab}`);
// Matte black onboarding + v23 cache bust
assert.ok(styles.includes('.home-onboarding'));
assert.ok(styles.includes('background: #050506'));
assert.ok(index.includes('./styles.css?v=33') && index.includes('./js/app.js?v=33'));
assert.ok(sw.includes("issue-one-tester-v33"));
console.log('Onboarding copy (reader for owned files), catalog-secondary framing, no Vision tab, matte style and cache version passed.');
