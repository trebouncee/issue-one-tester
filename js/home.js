import * as D from './data.js?v=35';
import { icon } from './icons.js?v=35';
import { loadPanels } from './panels.js?v=35';
import { HERO_FALLBACK_ART } from './hero-art.js?v=35';
import { resolveCover } from './cover-art.js?v=35';
import { SEEDED_PANELS } from './panel-art.js?v=35';

// E Clean Home (v27 D Triptych Panels hero): dynamic comic strips + E Catalog/Library +
// one Favorite Panels slideshow. No rail, no feed clutter,
// no extra bottom sections. Lots of black breathing room.
export function homeDashboard(state, ui, { esc, coverBox, logoMark }) {
  const runs = state.runs.filter(r => !r.archived);
  const pulls = state.pullItems.filter(p => !p.archived);
  const shelfItems = state.physicalTbr.items || [];
  const shelf = [...D.physicalRuns(state).map(run => ({ run, title: run.title, cover: run.cover })),
    ...shelfItems.map(item => ({ item, title: item.title, cover: item.cover }))];
  const tbrCount = shelf.length + (state.physicalTbr.legacyCount || 0);
  const empty = !runs.length && !pulls.length && !tbrCount;

  const finished = [];
  for (const run of runs) {
    for (const issue of D.countedIssues(run)) if (issue.done) finished.push({ run, issue, stamp: Date.parse(issue.doneAt) || 0 });
    if (run.lane === 'finished' && !D.countedIssues(run).some(i => i.done)) finished.push({ run, issue: null, stamp: 0 });
  }
  finished.sort((a, b) => b.stamp - a.stamp);
  const latest = finished[0];
  let next = D.nextMainRun(state);
  if (!next) next = ['now', 'next', 'side'].flatMap(lane => runs.filter(r => r.lane === lane && D.getNextIssue(r)))[0] || null;
  const issue = next && D.getNextIssue(next);
  const fallback = !issue ? (shelf[0] ? { title: shelf[0].title, cover: shelf[0].cover, route: 'shelf' } : pulls[0] ? { title: pulls[0].title, cover: pulls[0].cover, route: 'pull' } : null) : null;

  const stats = '<div class="home-stats">' + [['runs', runs.length, 'Library'], ['pull', pulls.length, 'Pull'], ['shelf', tbrCount, 'In TBR']]
    .map(([route, count, label]) => '<a href="#' + route + '"><strong>' + count + '</strong><span>' + label + '</span></a>').join('') + '</div>';

  // ---- D Triptych Panels hero (v29 real covers/panels) ----
  // Slot order: 1 next issue/run cover, 2 latest-read cover,
  // 3 uploaded favorite panel, else another real run/pull/TBR cover.
  // Dynamic fallback art only fills slots with no real art available.
  const userPanels = loadPanels();
  const seededPanels = (SEEDED_PANELS || []).filter(x => x && x.image);
  const allPanels = [...userPanels, ...seededPanels.filter(x => !userPanels.some(u => u.id === x.id))];
  const heroPanel = allPanels[0] ? { cover: allPanels[0].image, title: allPanels[0].caption || 'Favorite panel' } : null;
  const heroFallbackArt = HERO_FALLBACK_ART;
  const heroEntry = (entry) => {
    if (!entry) return null;
    const raw = typeof entry === 'object' ? (entry.image || entry.cover) : entry;
    const src = resolveCover(raw, entry && entry.coverKey);
    if (!src || !/^(data:image\/|https?:\/\/|\.\/|\/)/.test(src)) return null;
    // Unresolved local asset paths would 404 on GitHub Pages; treat as no art.
    if (/^\.?\/?assets\//.test(src)) return null;
    return { src, title: (entry && entry.title) || 'Comic art' };
  };
  const heroArtHtml = (preferred = []) => {
    const slots = preferred.map(heroEntry);
    const seen = new Set(slots.filter(Boolean).map(x => x.src));
    const pool = [];
    for (const entry of [...runs, ...pulls, ...shelfItems]) {
      const item = heroEntry(entry);
      if (!item || seen.has(item.src)) continue;
      seen.add(item.src); pool.push(item);
    }
    const strips = [0, 1, 2].map(i => slots[i] || pool.shift() || { src: heroFallbackArt[i], title: 'Dynamic comic panel art' });
    return '<div class="ec-hero-art" data-hero-rotate aria-hidden="true">'
      + strips.map(strip => coverBox(strip.src, strip.title, 'ec-hero-strip')).join('')
      + '</div><div class="ec-hero-scrim" aria-hidden="true"></div>';
  };
  let hero;
  if (issue) {
    const p = D.runProgress(next);
    const latestHtml = latest
      ? '<div class="ec-hero-latest"><span>Latest read</span><strong>' + esc(latest.run.title) + '</strong><small>' +
        esc((latest.issue ? D.issueLabel(latest.issue) + ' · ' : '') + (D.runProgress(latest.run).total ? D.runProgress(latest.run).done + '/' + D.runProgress(latest.run).total + ' done' : 'Finished')) + '</small></div>'
      : '<div class="ec-hero-latest"><span>Latest read</span><strong>Nothing finished yet</strong><small>' + p.done + '/' + (p.total || '—') + ' done</small></div>';
    hero = '<article class="ec-hero ec-hero-triptych" data-hero-stage data-run-id="' + esc(next.id) + '" data-issue-id="' + esc(issue.id) + '" tabindex="0" aria-label="Next issue. Swipe or double-click to mark read.">'
      + heroArtHtml([next, latest && latest.run, heroPanel])
      + '<div class="ec-hero-content"><p class="ec-hero-kicker">' + esc(D.issueLabel(issue)) + ' · NEXT ISSUE</p>'
      + '<div class="ec-hero-bottom"><h1 id="home-title" class="ec-hero-title">' + esc(next.title) + '</h1>'
      + (next.creator ? '<p class="ec-hero-creator">' + esc(next.creator) + '</p>' : '')
      + latestHtml
      + '<div class="ec-hero-actions"><button type="button" class="ec-continue" data-action="home-continue" data-run="' + esc(next.id) + '" data-issue="' + esc(issue.id) + '">Continue ›</button>'
      + '<button type="button" class="ec-mark-read" data-action="done-hero" data-run="' + esc(next.id) + '" data-issue="' + esc(issue.id) + '">Mark read</button></div>'
      + '</div></div></article>';
  } else if (fallback) {
    hero = '<a class="ec-hero ec-hero-triptych ec-hero-link" href="#' + fallback.route + '">'
      + heroArtHtml([fallback, latest && latest.run, heroPanel])
      + '<div class="ec-hero-content"><p class="ec-hero-kicker">NEXT ISSUE</p>'
      + '<div class="ec-hero-bottom"><h1 id="home-title" class="ec-hero-title">' + esc(fallback.title) + '</h1>'
      + '<div class="ec-hero-latest"><span>Up next</span><strong>Open ' + (fallback.route === 'shelf' ? 'TBR' : 'Pull') + '</strong></div>'
      + '<div class="ec-hero-actions"><span class="ec-continue">Continue ›</span></div></div></div></a>';
  } else {
    hero = '<article class="ec-hero ec-hero-triptych ec-hero-empty">'
      + heroArtHtml([null, null, heroPanel])
      + '<div class="ec-hero-content"><p class="ec-hero-kicker">NEXT ISSUE</p>'
      + '<div class="ec-hero-bottom"><h1 id="home-title" class="ec-hero-title">Your next issue will live here</h1>'
      + '<p class="ec-hero-creator">Add a comic and Issue One surfaces what to read next.</p>'
      + '<div class="ec-hero-latest"><span>Latest read</span><strong>Nothing yet</strong><small>0/0 done</small></div>'
      + '<div class="ec-hero-actions"><button type="button" class="home-primary" data-action="open-quick">Add your first comic ›</button></div>'
      + '</div></div></article>';
  }

  // ---- Onboarding (blank only, copy preserved) ----
  const onboarding = empty
    ? '<div class="home-empty home-onboarding">' + logoMark('home-empty-logo')
      + '<p class="home-kicker">Reading order first · reader for files you own</p>'
      + '<h2 class="ec-onboard-title">Know what to read next.</h2>'
      + '<p class="home-lead">Track what you own, follow reading orders, and get what to read next.</p>'
      + '<ol class="home-steps">'
      + '<li><strong>Add what you own</strong><span>Scan a UPC or cover, or add by name.</span></li>'
      + '<li><strong>Put it in order</strong><span>Now Reading, Up Next, Side Lane — your order, your pace.</span></li>'
      + '<li><strong>Check off, get next</strong><span>Finish an issue and Issue One surfaces what\'s next.</span></li>'
      + '</ol>'
      + '<p class="home-note"><strong>Now with a reader for files you own.</strong> Upload DRM-free CBZ, PDF or EPUB and read here with your page saved on this device — or jump to Marvel, DC, Libby or Kindle from any book. Catalog lookups just help fill in details; your reading order is the core.</p>'
      + '<div class="home-empty-actions"><button class="home-primary" data-action="open-quick">' + icon('plus') + ' Add your first comic</button><button class="home-outline" data-action="open-auto-import">' + icon('scan') + ' Scan UPC or cover</button><a class="home-outline" href="#reader">Open reader</a></div>'
      + '<p class="home-blank-note">Blank tester — starts at 0 / 0 / 0. Your data stays on this device.</p>'
      + '</div>' + stats
    : '';

  // ---- E Catalog ----
  const cat = ui.catalog || { query: '', browse: 'character', filter: 'owned' };
  const items = [];
  for (const run of runs) {
    const p = D.runProgress(run);
    const isRead = run.lane === 'finished' || (p.total > 0 && p.done >= p.total);
    items.push({
      kind: 'run', id: run.id, title: run.title, cover: run.cover, coverKey: run.coverKey, creator: run.creator || '',
      category: run.category || '', tags: (run.tags || []).join(' '), note: run.note || '',
      label: (D.getNextIssue(run) ? D.issueLabel(D.getNextIssue(run)) : (isRead ? 'READ' : 'VOL. 1')),
      badge: isRead ? 'READ' : (D.isPhysicalRun(run) ? 'OWNED' : 'OWNED'),
      filter: isRead ? 'read' : 'owned', percent: p.percent
    });
  }
  for (const pull of pulls) items.push({
    kind: 'pull', id: pull.id, title: pull.title, cover: pull.cover, coverKey: pull.coverKey, creator: pull.creator || '',
    category: pull.category || '', tags: '', note: pull.note || '',
    label: pull.issueLabel || 'PULL', badge: 'PULL', filter: 'pull', percent: 0
  });
  for (const item of shelfItems) items.push({
    kind: 'shelf', id: item.id, title: item.title, cover: item.cover, coverKey: item.coverKey, creator: item.creator || '',
    category: item.category || '', tags: '', note: item.note || '',
    label: item.issueLabel || 'TBR', badge: 'TBR', filter: 'tbr', percent: 0
  });

  const q = String(cat.query || '').trim().toLowerCase();
  const browseField = it => cat.browse === 'creator' ? it.creator
    : cat.browse === 'universe' ? (it.category + ' ' + it.title)
    : cat.browse === 'storyline' ? (it.tags + ' ' + it.note + ' ' + it.title)
    : (it.title + ' ' + it.tags); // character
  let shown = items.filter(it => it.filter === cat.filter);
  if (q) shown = shown.filter(it => (it.title + ' ' + it.creator + ' ' + browseField(it)).toLowerCase().includes(q));
  // When a filter is empty but library isn't, still show honest empty state.
  const chip = (group, value, label) =>
    '<button type="button" class="ec-chip' + (cat[group] === value ? ' is-active' : '') + '" data-action="catalog-' + group + '" data-value="' + value + '" aria-pressed="' + (cat[group] === value) + '">' + label + '</button>';
  const grid = shown.length
    ? '<div class="ec-grid">' + shown.slice(0, 24).map(it => {
        const inner = '<span class="ec-cover-wrap">' + coverBox(it.cover, it.title, 'ec-cover', { coverKey: it.coverKey })
          + '<span class="ec-badge ec-badge-' + it.badge.toLowerCase() + '">' + it.badge + '</span></span>'
          + '<span class="ec-item-title">' + esc(it.title) + '</span>'
          + (it.label && it.label.trim().toLowerCase() !== it.title.trim().toLowerCase() ? '<span class="ec-item-label">' + esc(it.label) + '</span>' : '')
          + (it.creator ? '<span class="ec-item-creator">' + esc(it.creator) + '</span>' : '')
          + '<span class="ec-progress"><i style="width:' + Math.max(0, Math.min(100, it.percent || 0)) + '%"></i></span>';
        return it.kind === 'run'
          ? '<button type="button" class="ec-item" data-action="open-run" data-run="' + esc(it.id) + '">' + inner + '</button>'
          : '<a class="ec-item" href="#' + (it.kind === 'pull' ? 'pull' : 'shelf') + '">' + inner + '</a>';
      }).join('') + '</div>'
    : '<p class="ec-empty">' + (empty
        ? 'Your catalog is empty — add what you own and covers land here.'
        : 'Nothing in ' + esc(cat.filter.toUpperCase()) + (q ? ' matches “' + esc(cat.query) + '”' : '') + ' yet.') + '</p>';
  const catalog = '<section class="ec-catalog" aria-label="Catalog">'
    + '<div class="ec-section-head"><h2>Catalog</h2><a href="#runs">Library ›</a></div>'
    + '<input id="catalog-search" class="ec-search" type="search" placeholder="Search runs, issues, creators" value="' + esc(cat.query || '') + '" aria-label="Search catalog" autocomplete="off">'
    + '<div class="ec-chips" role="group" aria-label="Browse by">' + chip('browse', 'character', 'Character') + chip('browse', 'universe', 'Universe') + chip('browse', 'storyline', 'Storyline') + chip('browse', 'creator', 'Creator') + '</div>'
    + '<div class="ec-chips ec-chips-filter" role="group" aria-label="Filter">' + chip('filter', 'owned', 'Owned') + chip('filter', 'pull', 'Pull') + chip('filter', 'tbr', 'TBR') + chip('filter', 'read', 'Read')
    + '<a class="ec-next-up" href="#runs">Next up ›</a></div>'
    + grid + '</section>';

  // ---- Favorite Panels slideshow (user uploads first) ----
  const art = [...runs, ...pulls, ...shelfItems].filter(x => x.cover).slice(0, 9);
  const slides = allPanels.length
    ? allPanels.map(panel => ({ panel, caption: panel.caption || 'Favorite panel', source: panel.tag || (seededPanels.some(x => x.id === panel.id) ? 'Panel Vault · your saved panel' : 'Your panel · saved on this device') }))
    : art.length
    ? [0, 1, 2].map(i => {
        const trio = [art[(i * 3) % art.length], art[(i * 3 + 1) % art.length], art[(i * 3 + 2) % art.length]];
        return { trio, caption: '“Favorite panel”', source: trio[0].title };
      })
    : [
        { trio: [], caption: '“Hope rises.”', source: 'Upload your favorite panels', tone: 'ec-tone-a' },
        { trio: [], caption: 'Save the panels that hit.', source: 'Your panels stay on this device', tone: 'ec-tone-b' },
        { trio: [], caption: 'Tap to open your panel space.', source: 'Add a panel image to start', tone: 'ec-tone-c' }
      ];
  const idx = ((ui.panelIndex || 0) % slides.length + slides.length) % slides.length;
  const slide = slides[idx];
  const triptych = slide.panel
    ? '<div class="ec-panel-photo"><img src="' + esc(slide.panel.image) + '" alt="' + esc(slide.caption) + '"></div>'
    : slide.trio.length
    ? '<div class="ec-triptych">' + slide.trio.map(x => coverBox(x.cover, x.title, 'ec-panel-art')).join('') + '</div>'
    : '<div class="ec-triptych ec-triptych-empty ' + (slide.tone || '') + '" aria-hidden="true"><span></span><span></span><span></span></div>';
  const panels = '<section class="ec-panels" aria-label="Favorite Panels">'
    + '<div class="ec-section-head"><h2>Favorite Panels</h2><button type="button" class="ec-open-panels" data-action="panel-open">' + (allPanels.length ? 'Manage panels ›' : 'Add panels ›') + '</button></div>'
    + '<div class="ec-slideshow">'
    + '<button type="button" class="ec-slide-main" data-action="panel-open" aria-label="Open panel space">' + triptych
    + '<span class="ec-panel-tag">' + esc(slide.panel && slide.panel.tag ? slide.panel.tag.toUpperCase() : 'FAVORITE PANEL') + '</span>'
    + '<span class="ec-panel-caption"><strong>' + esc(slide.caption) + '</strong><small>' + esc(slide.source) + ' · tap to open</small></span></button>'
    + '<button type="button" class="ec-arrow ec-arrow-prev" data-action="panel-prev" aria-label="Previous panel">‹</button>'
    + '<button type="button" class="ec-arrow ec-arrow-next" data-action="panel-next" aria-label="Next panel">›</button>'
    + '<div class="ec-dots">' + slides.map((_, i) =>
        '<button type="button" class="ec-dot' + (i === idx ? ' is-active' : '') + '" data-action="panel-dot" data-value="' + i + '" aria-label="Panel ' + (i + 1) + '"></button>').join('') + '</div>'
    + '</div><p class="ec-panels-note">' + (allPanels.length ? allPanels.length + ' panel' + (allPanels.length === 1 ? '' : 's') + (seededPanels.length ? ' in rotation · hero fades to a new trio every 5 minutes' : ' saved on this device · hero rotates your panels every 5 minutes') : 'Slideshow on Home · tap to upload your panels') + '</p></section>';

  const panelList = userPanels.length
    ? '<div class="ec-panel-list">' + userPanels.map(panel =>
        '<article class="ec-panel-card"><img src="' + esc(panel.image) + '" alt="' + esc(panel.caption || 'Favorite panel') + '">'
        + '<label>Caption<input id="panel-caption-' + esc(panel.id) + '" value="' + esc(panel.caption) + '" maxlength="140" placeholder="Why this panel hits"></label>'
        + '<label>Tag<input id="panel-tag-' + esc(panel.id) + '" value="' + esc(panel.tag) + '" maxlength="40" placeholder="e.g. Hope Summers"></label>'
        + '<div class="ec-panel-card-actions"><button type="button" class="home-outline" data-action="panel-save" data-id="' + esc(panel.id) + '">Save</button>'
        + '<button type="button" class="ec-panel-delete" data-action="panel-delete" data-id="' + esc(panel.id) + '">Delete</button></div></article>').join('') + '</div>'
    : '<p class="ec-empty">No panels yet — upload the first one below.</p>';
  const placeholder = ui.panelOpen
    ? '<div class="ec-panel-sheet" role="dialog" aria-modal="true" aria-label="Panel space">'
      + '<div class="ec-panel-sheet-card ec-panel-space"><p class="home-kicker">Favorite Panels</p><h2>Your panel space</h2>'
      + '<p>Upload panel images you saved. They stay on this device and join the Home slideshow and hero rotation.</p>' + (seededPanels.length ? '<p>' + seededPanels.length + ' Panel Vault panels are seeded in your personal copy and rotate through the hero every 5 minutes.</p>' : '') + ''
      + '<div class="ec-panel-upload"><label>Caption for new panels<input id="panel-new-caption" maxlength="140" placeholder="Caption (optional)"></label>'
      + '<label>Tag<input id="panel-new-tag" maxlength="40" placeholder="Tag (optional)"></label>'
      + '<label class="home-primary ec-panel-file">Upload panels<input type="file" accept="image/*" multiple data-panel-input hidden></label></div>'
      + panelList
      + '<button type="button" class="home-primary" data-action="panel-close">Back to Home</button></div></div>'
    : '';

  return '<section class="view home-dashboard ec-home" aria-labelledby="home-title">'
    + hero + onboarding + catalog + panels + placeholder + '</section>';
}
