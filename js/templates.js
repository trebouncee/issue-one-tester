import { icon } from './icons.js?v=35';
import { homeDashboard } from './home.js?v=35';
import { resolveCover } from './cover-art.js?v=35';
import { readerViewHTML, readLinksHTML } from './reader.js?v=35';
import { LOGO, BUCKET_CHARACTERS, BUCKET_UNIVERSES, BUCKET_STORYLINES } from './assets-data.js?v=35';
import {
  LANES, LANE_KEYS, CATEGORIES, runProgress, issueLabel, getNextIssue, getRun, getPull,
  activeRuns, archivedRuns, runsByLane, nextMainRun, nextPlannedSequenceItem, sideLaneRuns,
  upNextRuns, computeStats, computePullSummary, itemPickup, pickupMath, formatDate,
  formatRelativeDay, daysUntil, formatTimestampShort, formatDateTime, sanitizeCoverUrl,
  getShelfItem, countedIssues, childIssues, physicalRuns, shelfStatusOfRun, isPhysicalRun,
  linkedRuns, combinedGroupProgress, linkCandidates, progressEntities,
  nextReads, recommendationsForRun, isFinishedRun
} from './data.js?v=35';

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

const LOGO_SRC = LOGO;
const BUCKET_ART = { characters: BUCKET_CHARACTERS, universes: BUCKET_UNIVERSES, storylines: BUCKET_STORYLINES };
const BELL_SRC = './assets/icon-bell-vermilion-dot.svg?v=35';
function logoMark(cls = 'empty-logo') {
  return `<span class="${cls}" aria-hidden="true"><img src="${LOGO_SRC}" alt=""></span>`;
}
function bellMark(cls = 'bell-img') {
  return `<img class="${cls}" src="${BELL_SRC}" alt="" aria-hidden="true">`;
}

function starsRow() {
  return Array.from({ length: 5 }, () => icon('star')).join('');
}

export function starsDisplay(value) {
  if (value === null || value === undefined) return '';
  const n = Math.max(0, Math.min(5, Number(value) || 0));
  const pct = (n / 5) * 100;
  return `<span class="stars-display" role="img" aria-label="${esc(n)} out of 5 stars"><span class="stars-base">${starsRow()}</span><span class="stars-fill" style="width:${pct}%">${starsRow()}</span></span>`;
}

export function coverBox(src, title, className = '', opts = {}) {
  const clean = sanitizeCoverUrl(resolveCover(src, opts.coverKey));
  const broken = clean ? '' : 'is-broken';
  const initial = String(title || '?').trim().charAt(0).toUpperCase() || '?';
  const ribbon = opts.ribbon ? `<span class="cover-ribbon">${esc(opts.ribbon)}</span>` : '';
  const loading = opts.eager ? 'eager' : 'lazy';
  const img = clean
    ? `<img class="cover-img" src="${esc(clean)}" alt="${esc(opts.alt || `Cover of ${title}`)}" loading="${loading}" decoding="async">`
    : '';
  return `<div class="cover-box ${className} ${broken}">${img}<div class="cover-fallback" aria-hidden="true"><span class="cf-letter">${esc(initial)}</span>${opts.showTitle ? `<span class="cf-title">${esc(title)}</span>` : ''}</div>${ribbon}</div>`;
}


// ---------- Next reads (recommendations after finishing a run) ----------
export function nextReadsHTML(state, { run = null, limit = 6, heading = 'Read next' } = {}) {
  const rec = run ? recommendationsForRun(state, run, limit) : nextReads(state, limit);
  if (!rec.source || !rec.items.length) return '';
  const cards = rec.items.map((item) => {
    const marker = item.kind === 'path' ? String(item.step) : item.kind === 'library' ? '✓' : '★';
    const kindLabel = item.kind === 'path' ? (item.step === 1 ? 'Direct follow-up' : `Step ${item.step} on the path`)
      : item.kind === 'library' ? 'Already in your library' : 'More in this universe';
    const actions = item.inLibrary
      ? `<button type="button" class="btn btn-primary btn-sm" data-action="open-run" data-run="${esc(item.inLibrary)}">Open in Library</button>`
      : `<button type="button" class="btn btn-primary btn-sm" data-action="rec-add" data-rec-mode="run" data-rec-title="${esc(item.title)}" data-rec-creator="${esc(item.creator)}" data-rec-category="${esc(item.category)}" data-rec-note="${esc(`Read next after ${rec.source.title} — ${item.why}`)}">${icon('plus')} Library</button>
         <button type="button" class="btn btn-ghost btn-sm" data-action="rec-add" data-rec-mode="pull" data-rec-title="${esc(item.title)}" data-rec-note="${esc(`Read next after ${rec.source.title}`)}">Pull</button>
         <button type="button" class="btn btn-ghost btn-sm" data-action="rec-add" data-rec-mode="shelf" data-rec-title="${esc(item.title)}" data-rec-note="${esc(`Read next after ${rec.source.title}`)}">TBR</button>`;
    return `<article class="rec-card">
      <span class="rec-marker" aria-hidden="true">${esc(marker)}</span>
      <div class="rec-main">
        <p class="rec-kind"><i class="rec-dot" aria-hidden="true"></i>${esc(kindLabel)}${item.detail ? ` · ${esc(item.detail)}` : ''}</p>
        <h3 class="rec-title">${esc(item.title)}</h3>
        ${item.creator ? `<p class="rec-creator">${esc(item.creator)}</p>` : ''}
        <p class="rec-why">${esc(item.why)}</p>
        <div class="rec-actions">${actions}</div>
      </div>
    </article>`;
  }).join('');
  return `<section class="next-reads" aria-label="Recommended next reads">
    <div class="section-head section-head-tight">
      <p class="eyebrow"><i class="rec-dot" aria-hidden="true"></i> Finished ${esc(rec.source.title)}</p>
      <h2 class="section-title section-title-sm">${esc(heading)}</h2>
      ${rec.pathLabel ? `<p class="section-note">${esc(rec.pathLabel)}</p>` : '<p class="section-note">Same characters, creator and universe — starting with what you already own.</p>'}
    </div>
    <div class="rec-list">${cards}</div>
  </section>`;
}

function progressLine(run) {
  const p = runProgress(run);
  return `<div class="progress-line" role="progressbar" aria-label="${esc(run.title)} reading progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.percent}"><span style="width:${p.percent}%"></span></div>`;
}

function laneChip(run) {
  if (run.archived) return '<span class="status-tag status-tag-archive">Archive</span>';
  const label = LANES[run.lane]?.label || run.lane;
  return `<span class="status-tag status-tag-lane-${esc(run.lane)}">${esc(label)}</span>`;
}

function categoryChip(run) {
  return `<span class="status-tag status-tag-cat status-tag-cat-${esc(String(run.category).toLowerCase())}">${esc(run.category)}</span>`;
}

function statusTagPull(p) {
  if (p.status === 'preordered') return '<span class="status-tag status-tag-preordered">Preordered</span>';
  if (p.status === 'watch') return '<span class="status-tag status-tag-watch">Watch</span>';
  return '<span class="status-tag status-tag-pull">On pull</span>';
}

function navCount(state, key) {
  if (key === 'runs') return activeRuns(state).length;
  if (key === 'pull') return state.pullItems.filter((p) => !p.archived).length;
  if (key === 'shelf') return physicalRuns(state).length + (state.physicalTbr.legacyCount || 0) + state.physicalTbr.items.length;
  return 0;
}

const NAV = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'runs', label: 'Library', icon: 'library' },
  { key: 'pull', label: 'Pull', icon: 'pull' },
  { key: 'shelf', label: 'TBR', icon: 'shelf' },
  { key: 'search', label: 'Search', icon: 'search' }
];

const MOBILE_TABS = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'runs', label: 'Library', icon: 'library' },
  { key: 'pull', label: 'Pull', icon: 'pull' },
  { key: 'shelf', label: 'TBR', icon: 'shelf' },
  { key: 'search', label: 'Search', icon: 'search' }
];

export function sidebarHTML(state, ui) {
  return `<a class="brand" href="#home" aria-label="Issue One home"><span class="brand-mark" aria-hidden="true"><img class="brand-logo" src="${LOGO_SRC}" alt=""></span><span class="brand-name comic-wordmark">ISSUE ONE</span></a>
  <nav class="rail-nav" aria-label="Primary">
    ${NAV.map(n => `<a class="nav-item ${ui.route === n.key ? 'is-active' : ''}" href="#${n.key}" ${ui.route === n.key ? 'aria-current="page"' : ''}>${n.label}</a>`).join('')}
  </nav>
  <div class="desktop-actions">
    <button type="button" class="icon-btn" data-action="header-search" aria-label="Search">${icon('search')}</button>
    <details class="tools-menu"><summary aria-label="App tools">Tools</summary>
    <div class="tools-menu-items">
      <a href="#reader">${icon('library')} Reader</a>
      <a href="#stats">${icon('stats')} Stats</a>
      <button type="button" data-action="open-quick">${icon('plus')} Quick add</button>
      <button type="button" data-action="open-scan">${icon('scan')} Scan to add</button>
      <button type="button" data-action="open-notifications">${bellMark()} Notifications</button>
      <button type="button" data-action="open-data">${icon('sync')} Data &amp; sync</button>
    </div></details>
  </div>`;
}

export function topbarHTML(state, ui) {
  const onSearch = ui.route === 'search';
  return `<a class="header-book" href="#home" aria-label="Issue One home">${logoMark('header-logo')}</a>
  <a class="header-brand" href="#home" aria-label="Issue One home"><span class="comic-wordmark" aria-hidden="true"><span>ISSUE</span><b>ONE</b></span></a>
  <button type="button" class="mobile-tools" data-action="open-data" aria-label="Data and backup">Data</button>
  <button type="button" class="icon-btn header-btn header-search ${onSearch ? 'is-active' : ''}" data-action="header-search" aria-label="Search" ${onSearch ? 'aria-current="page"' : ''}>${icon('search')}</button>`;
}

export function bottomNavHTML(state, ui) {
  return MOBILE_TABS.map((n) => {
    const active = ui.route === n.key;
    return `<a class="tab-item tab-item-${n.key} ${active ? 'is-active' : ''}" href="#${n.key}" ${active ? 'aria-current="page"' : ''}>
      <span class="tab-icon" aria-hidden="true">${icon(n.icon)}</span>
      <span class="tab-label">${n.label}</span>
      ${n.key === 'pull' && navCount(state, 'pull') ? `<span class="tab-dot" aria-hidden="true"></span>` : ''}
    </a>`;
  }).join('');
}

export function fabClusterHTML() {
  return '';
}

export function selectionBarHTML(state, ui) {
  const sel = ui.selection;
  if (!sel.type || !sel.ids.size) return '';
  const selectedRuns = state.runs.filter((r) => sel.ids.has(r.id));
  const anyActive = selectedRuns.some((r) => !r.archived);
  const anyArchived = selectedRuns.some((r) => r.archived);
  return `<div class="selection-bar" role="region" aria-label="Bulk actions">
    <div class="selection-count"><strong>${sel.ids.size}</strong> selected</div>
    <div class="selection-actions">
      <label class="select-wrap selection-lane"><span class="sr-only">Move selected runs to lane</span>
        <select id="bulk-lane-select" aria-label="Move selected runs to lane">
          ${LANE_KEYS.map((k) => `<option value="${k}">${esc(LANES[k].label)}</option>`).join('')}
        </select>
      </label>
      <button type="button" class="btn btn-ghost btn-sm" data-action="bulk-move">Move</button>
      ${anyActive ? `<button type="button" class="btn btn-ghost btn-sm" data-action="bulk-archive">${icon('archive')} Archive</button>` : ''}
      ${anyArchived ? `<button type="button" class="btn btn-ghost btn-sm" data-action="bulk-restore">${icon('undo')} Restore</button>` : ''}
      <button type="button" class="btn btn-danger btn-sm" data-action="bulk-delete">${icon('trash')} Delete</button>
      <button type="button" class="btn btn-ghost btn-sm" data-action="selection-clear">Cancel</button>
    </div>
  </div>`;
}

// ---------- Home ----------

function heroHTML(state, ui) {
  const hero = nextMainRun(state);
  if (hero) {
    const issue = getNextIssue(hero);
    const p = runProgress(hero);
    const altCover = hero.altCover || hero.cover;
    return `<div class="next-hero" data-hero-run="${esc(hero.id)}">
      <div class="hero-cover-col">
        <div class="hero-cover-stage" data-hero-stage data-run-id="${esc(hero.id)}" data-issue-id="${esc(issue.id)}" tabindex="0" role="group" aria-label="Next issue: ${esc(hero.title)} ${esc(issueLabel(issue))}. Swipe left or double-tap to mark done.">
          <div class="hero-cover-under" aria-hidden="true">${coverBox(altCover, hero.title, 'cover-hero cover-under-img')}</div>
          <div class="hero-cover-card" data-hero-card>
            ${coverBox(hero.cover, hero.title, 'cover-hero', { eager: true, ribbon: issueLabel(issue) })}
          </div>
        </div>
        <p class="gesture-hint">${icon('chevronLeft')} Swipe cover to turn page · double-tap to finish</p>
      </div>
      <div class="hero-info">
        <div class="hero-meta-row">
          <span class="status-tag status-tag-red">Next issue</span>
          ${categoryChip(hero)}
          ${hero.creator ? `<span class="status-tag">${esc(hero.creator)}</span>` : ''}
          ${hero.mainLine ? '<span class="status-tag status-tag-line">Main line</span>' : ''}
        </div>
        <h2 class="hero-title">${esc(hero.title)}</h2>
        <p class="hero-issue">${esc(issueLabel(issue))}</p>
        <p class="hero-note">${hero.note ? esc(hero.note) : 'The main line pick. Side lanes stay where they are.'}</p>
        <div class="hero-progress">
          <div class="hero-progress-row"><span>${esc(p.label)} tracked</span><span>${p.percent}%</span></div>
          ${progressLine(hero)}
        </div>
        <div class="hero-actions">
          <button type="button" class="btn btn-primary btn-lg" data-action="done-hero" data-run="${esc(hero.id)}" data-issue="${esc(issue.id)}">${icon('check')} Tap Done</button>
          <button type="button" class="btn btn-ghost" data-action="undo" ${ui.canUndo ? '' : 'disabled'}>${icon('undo')} Undo</button>
          <button type="button" class="btn btn-ghost" data-action="open-run" data-run="${esc(hero.id)}">Full run</button>
        </div>
        <p class="key-hint">Desktop: double-click the cover or press <kbd>→</kbd> to finish · <kbd>←</kbd> to undo</p>
      </div>
    </div>`;
  }
  const planned = nextPlannedSequenceItem(state);
  if (planned) {
    return `<div class="next-hero planned-hero">
      <div class="hero-cover-col">
        ${coverBox(planned.item.cover, planned.item.title, 'cover-hero', { eager: true, ribbon: 'Next' })}
      </div>
      <div class="hero-info">
        <div class="hero-meta-row"><span class="status-tag status-tag-red">Main line clear</span><span class="status-tag status-tag-lane-next">Planned next</span></div>
        <h2 class="hero-title">${esc(planned.item.title)}</h2>
        <p class="hero-issue">Next stop on the spine</p>
        <p class="hero-note">${esc(planned.item.note || 'Planned next after your current main-line run.')}</p>
        <div class="hero-actions">
          <button type="button" class="btn btn-primary" data-action="open-quick" data-quick-mode="run" data-quick-title="${esc(planned.item.title)}">${icon('plus')} Add to Runs</button>
          <button type="button" class="btn btn-ghost" data-action="undo" ${ui.canUndo ? '' : 'disabled'}>${icon('undo')} Undo last</button>
        </div>
      </div>
    </div>`;
  }
  return `<div class="empty-state empty-hero">
    ${logoMark()}
    <p class="eyebrow">Your reading order</p>
    <h2>Nothing up next yet.</h2>
    <p>Add a run or move something from Up Next. Check issues off as you read and this spot always shows what to read next.</p>
    <div class="empty-actions"><button type="button" class="btn btn-primary" data-action="open-quick">${icon('plus')} Add a run</button><a class="btn btn-ghost" href="#runs">Open Runs</a></div>
  </div>`;
}

function sequenceHTML(state, ui) {
  const seqs = state.sequences || [];
  const side = sideLaneRuns(state);
  if (!seqs.length && !side.length) return '';
  const seqBlocks = seqs.map((seq) => {
    const items = (seq.items || []).map((item, idx) => {
      if (item.kind === 'run') {
        const run = getRun(state, item.runId);
        if (!run) {
          return `<li class="seq-step"><span class="seq-num">${idx + 1}</span><div class="seq-body"><strong>${esc(item.label || 'Run')}</strong><span class="seq-meta">Not in catalog</span></div></li>`;
        }
        const p = runProgress(run);
        const next = getNextIssue(run);
        const stateLabel = p.complete || run.lane === 'finished' ? 'Finished' : (next ? `Next ${issueLabel(next)}` : 'Active');
        return `<li class="seq-step ${p.complete ? 'is-done' : 'is-current'}">
          <span class="seq-num">${p.complete ? icon('check') : idx + 1}</span>
          <div class="seq-body">
            <strong>${esc(run.title)}</strong>
            <span class="seq-meta">${esc(stateLabel)} · ${esc(p.label)}</span>
          </div>
          <button type="button" class="text-btn" data-action="open-run" data-run="${esc(run.id)}">Open</button>
        </li>`;
      }
      return `<li class="seq-step is-planned">
        <span class="seq-num">${idx + 1}</span>
        <div class="seq-body">
          <strong>${esc(item.title)}</strong>
          <span class="seq-meta">Planned${item.note ? ` · ${esc(item.note)}` : ''}</span>
        </div>
      </li>`;
    }).join('');
    return `<div class="sequence-block">
      <div class="section-head">
        <p class="eyebrow">Sequence intelligence</p>
        <h2 class="section-title">${esc(seq.title)}</h2>
        <p class="section-note">${esc(seq.note)}</p>
      </div>
      <ol class="sequence-rail">${items}</ol>
    </div>`;
  }).join('');
  const sideBlock = side.length ? `<div class="side-lanes">
    <div class="section-head section-head-tight">
      <p class="eyebrow">Side lanes</p>
      <h2 class="section-title section-title-sm">Never blocks the main line</h2>
    </div>
    <div class="side-lane-list">
      ${side.slice(0, 5).map((r) => {
        const next = getNextIssue(r);
        return `<article class="side-lane-row" data-run-row="${esc(r.id)}">
          ${coverBox(r.cover, r.title, 'cover-xs')}
          <div class="side-lane-main">
            <div class="side-lane-top"><strong>${esc(r.title)}</strong>${categoryChip(r)}${r.linkGroup ? '<span class="status-tag status-tag-linked">Linked</span>' : ''}</div>
            <span class="side-lane-meta">${esc(runProgress(r).label)} checked · next ${esc(next ? issueLabel(next) : '—')}</span>
            ${progressLine(r)}
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-action="open-run" data-run="${esc(r.id)}">Open</button>
        </article>`;
      }).join('')}
      ${side.length > 5 ? `<a class="text-link side-lane-more" href="#runs">${side.length - 5} more side-lane runs in Runs ${icon('arrowRight')}</a>` : ''}
    </div>
  </div>` : '';
  return `<section class="sequence-section" aria-label="Reading sequence">${seqBlocks}${sideBlock}</section>`;
}

function pullPreviewHTML(state) {
  const s = computePullSummary(state);
  const next = s.nextRelease;
  return `<section class="ledger-panel" aria-labelledby="home-pull-title">
    <div class="section-head section-head-tight">
      <p class="eyebrow">Pull list</p>
      <h2 class="section-title section-title-sm" id="home-pull-title">${s.total} active at ${esc(state.settings.store.name)}</h2>
    </div>
    ${next ? `<div class="ledger-row">
      ${coverBox(next.cover, `${next.title} ${next.issueLabel}`, 'cover-xs')}
      <div class="ledger-main"><strong>${esc(next.title)}${next.issueLabel ? ` ${esc(next.issueLabel)}` : ''}</strong><span>${esc(next.variant || next.details || 'Standard')} · ${esc(formatDate(next.releaseDate))} (${esc(formatRelativeDay(next.releaseDate))})</span></div>
      ${statusTagPull(next)}
    </div>` : '<p class="empty-note">No dated pull items yet.</p>'}
    <div class="ledger-facts">
      <span><strong>${s.preorderCount}</strong> preordered</span>
      <span><strong>${s.pickupKnownCount ? `$${s.pickupTotal.toFixed(2)}` : '—'}</strong> known pickup est.</span>
      <span><strong>${s.discountPct}%</strong> subscriber discount</span>
    </div>
    <a class="text-link" href="#pull">Open pull list ${icon('arrowRight')}</a>
  </section>`;
}

function shelfPreviewHTML(state) {
  const tbr = state.physicalTbr;
  const pRuns = physicalRuns(state);
  const ownedRuns = pRuns.filter((r) => shelfStatusOfRun(r) === 'owned').length;
  const arrivingRuns = pRuns.filter((r) => shelfStatusOfRun(r) === 'arriving').length;
  const ownedItems = tbr.items.filter((i) => i.status === 'owned').length;
  const arrivingItems = tbr.items.filter((i) => i.status === 'arriving').length;
  const arrivingPulls = state.pullItems.filter((p) => !p.archived && p.status === 'preordered').length;
  const owned = ownedRuns + (tbr.legacyCount || 0) + ownedItems;
  const arriving = arrivingRuns + arrivingItems;
  const total = owned + arriving;
  return `<section class="ledger-panel" aria-labelledby="home-shelf-title">
    <div class="section-head section-head-tight">
      <p class="eyebrow">Physical TBR</p>
      <h2 class="section-title section-title-sm" id="home-shelf-title">${total} books on your physical shelf</h2>
    </div>
    <div class="ledger-big"><span class="big-num">${total}</span><span class="big-sub">${owned} owned · ${arriving} arriving</span></div>
    <div class="ledger-facts">
      <span><strong>${owned}</strong> owned</span>
      <span><strong>${arriving}</strong> arriving</span>
      <span><strong>${arrivingPulls}</strong> preordered pull</span>
    </div>
    <a class="text-link" href="#shelf">Open physical shelf ${icon('arrowRight')}</a>
  </section>`;
}

function trialBanner(state) {
  const t = state.settings?.trial;
  if (!t) return '';
  const days = daysUntil(t.cancelBy);
  const timing = days === null ? '' : days > 0 ? `${days} days left` : days === 0 ? 'Deadline today' : `Deadline passed ${Math.abs(days)} days ago`;
  return `<section class="trial-banner" aria-label="Trial reminder">
    <span class="trial-mark">${icon('clock')}</span>
    <div><strong>${esc(t.service)} trial</strong><span>${esc(t.entries)} entries · cancel by ${esc(formatDate(t.cancelBy, { year: true }))}${timing ? ` · ${esc(timing)}` : ''}</span></div>
  </section>`;
}

export function homeViewHTML(state, ui) {
  return homeDashboard(state, ui, { esc, coverBox, logoMark });
}

// ---------- Runs ----------

function filteredRuns(state, ui) {
  const f = ui.filters;
  let list;
  if (f.lane === 'archive') list = archivedRuns(state);
  else if (f.lane === 'all') list = activeRuns(state);
  else list = runsByLane(state, f.lane);
  if (f.category === 'physical') list = list.filter((r) => isPhysicalRun(r));
  else if (f.category !== 'all') list = list.filter((r) => r.category === f.category);
  const q = String(f.query || '').trim().toLowerCase();
  if (q) {
    list = list.filter((r) => {
      const hay = `${r.title} ${r.creator} ${(r.tags || []).join(' ')} ${r.note} ${r.category} ${r.lane} ${(r.issues || []).map((i) => issueLabel(i)).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }
  const order = { now: 0, next: 1, side: 2, finished: 3 };
  return list.slice().sort((a, b) => (order[a.lane] ?? 9) - (order[b.lane] ?? 9) || (a.sequenceOrder || 0) - (b.sequenceOrder || 0) || a.title.localeCompare(b.title));
}

export function issueChecklistHTML(run, opts = {}) {
  const issues = run.issues || [];
  const p = runProgress(run);
  if (!issues.length) {
    const msg = run.progressMode === 'complete'
      ? 'Marked complete as a whole run — individual issue rows were not in the snapshot.'
      : 'No issue rows tracked yet. Progress is not being counted for this run.';
    return `<div class="issue-panel" data-issue-panel><div class="issue-empty"><span>${esc(p.label)}</span><p>${esc(msg)}</p></div></div>`;
  }
  const countedIds = new Set(countedIssues(run).map((i) => i.id));
  const top = issues.filter((i) => !i.parentId);
  const row = (i, isChild, isArc) => {
    const label = issueLabel(i) || 'Untitled issue';
    const done = Boolean(i.done);
    return `<button type="button" class="issue-row ${isChild ? 'is-child' : ''} ${isArc ? 'is-arc' : ''} ${done ? 'is-done' : ''}" data-action="toggle-issue" data-run="${esc(run.id)}" data-issue="${esc(i.id)}" aria-pressed="${done ? 'true' : 'false'}">
      <span class="issue-check" aria-hidden="true">${done ? icon('check') : ''}</span>
      <span class="issue-title">${esc(label)}${isArc ? ' <em class="issue-arc-tag">arc</em>' : ''}${!isArc && !isChild && !countedIds.has(i.id) ? ' <em class="issue-arc-tag">summary</em>' : ''}</span>
      <span class="issue-state">${done ? (i.doneAt ? `Done ${esc(formatTimestampShort(i.doneAt))}` : 'Done · legacy') : 'Tap to check off'}</span>
    </button>`;
  };
  const renderTop = (i) => {
    const children = childIssues(run, i.id);
    if (children.length) {
      const doneCount = children.filter((c) => c.done).length;
      const allDone = doneCount === children.length;
      return `<div class="issue-group" data-issue-panel>
        <button type="button" class="issue-group-head ${allDone ? 'is-done' : ''}" data-action="toggle-issue" data-run="${esc(run.id)}" data-issue="${esc(i.id)}" aria-pressed="${allDone ? 'true' : 'false'}">
          <span class="issue-check" aria-hidden="true">${allDone ? icon('check') : ''}</span>
          <span class="issue-group-title">${esc(i.title || `#${i.number}`)}</span>
          <span class="issue-group-count">${doneCount} / ${children.length}</span>
        </button>
        <div class="issue-child-list">${children.map((c) => row(c, true, false)).join('')}</div>
      </div>`;
    }
    if (i.isGroup) return row(i, false, true);
    return row(i, false, false);
  };
  return `<div class="issue-panel" data-issue-panel>
    <div class="issue-panel-head"><span>Volume checklist</span><span>${esc(p.label)} checked</span></div>
    <div class="issue-list" role="group" aria-label="${esc(run.title)} issues">
      ${top.map(renderTop).join('')}
    </div>
  </div>`;
}

function runRowHTML(state, ui, run) {
  const p = runProgress(run);
  const next = getNextIssue(run);
  const siblings = run.linkGroup ? linkedRuns(state, run) : [];
  const combined = siblings.length ? combinedGroupProgress(state, run.linkGroup) : null;
  const expanded = ui.expandedRuns.has(run.id);
  const selected = ui.selection.type === 'runs' && ui.selection.ids.has(run.id);
  const inSelect = ui.selection.type === 'runs';
  const nextLine = run.archived
    ? 'Archived — restore to put it back in its lane'
    : combined
      ? (combined.complete ? 'Complete across linked editions' : combined.nextLabel ? `Linked series next: ${combined.nextLabel}` : `Linked series: ${combined.label}`)
      : p.complete
        ? (run.lane === 'finished' ? 'Complete — closed in Finished' : 'Complete — all issues checked')
        : next
          ? `Next: ${issueLabel(next)}`
          : p.unknown ? 'Progress not tracked yet' : 'No unchecked issue';
  return `<article class="run-row ${selected ? 'is-selected' : ''} ${run.archived ? 'is-archived' : ''} ${ui.activeRunId === run.id ? 'is-active-run' : ''} ${expanded ? 'is-expanded' : ''}" data-run-row="${esc(run.id)}" data-selectable="runs" data-swipe-row>
    <div class="swipe-actions" aria-hidden="true">
      ${run.archived
        ? `<button type="button" tabindex="-1" class="swipe-btn" data-action="restore-run" data-run="${esc(run.id)}">Restore</button>`
        : `<button type="button" tabindex="-1" class="swipe-btn" data-action="archive-run" data-run="${esc(run.id)}">Archive</button>`}
      <button type="button" tabindex="-1" class="swipe-btn swipe-danger" data-action="delete-run" data-run="${esc(run.id)}">Delete</button>
    </div>
    <div class="swipe-content">
      <button type="button" class="run-cover-btn" data-action="open-run" data-run="${esc(run.id)}" aria-label="Open ${esc(run.title)}">${coverBox(run.cover, run.title, 'cover-md')}</button>
      <div class="run-main">
        <div class="run-topline">${categoryChip(run)}${laneChip(run)}${isPhysicalRun(run) ? `<span class="status-tag status-tag-owned">${icon('check')} ${esc(run.ownershipLabel || 'Physical')}</span>` : `<span class="status-tag">${esc(run.format || 'Digital')}</span>`}${run.linkGroup && linkedRuns(state, run).length ? `<span class="status-tag status-tag-linked">${linkedRuns(state, run).length + 1} linked editions</span>` : ''}${run.mainLine && !run.archived ? '<span class="status-tag status-tag-line">Main line</span>' : ''}${run.neverResurrect && run.lane === 'finished' ? `<span class="status-tag status-tag-lock">${icon('lock')} Locked finished</span>` : ''}</div>
        <h2 class="run-title"><button type="button" data-action="open-run" data-run="${esc(run.id)}">${esc(run.title)}</button></h2>
        <p class="run-sub">${esc(run.creator || run.publisher || run.category)}${run.publisher && run.creator && run.publisher !== run.category ? ` · ${esc(run.publisher)}` : ''}${run.source ? ` · ${esc(run.source)}` : ''}</p>
        <div class="run-progress-row">${progressLine(run)}<span class="progress-label">${esc(p.label)}</span></div>
        <div class="run-meta-row"><span>${esc(nextLine)}</span>${run.rating != null ? starsDisplay(run.rating) : ''}</div>
      </div>
      <div class="run-row-actions">
        ${inSelect ? `<button type="button" class="select-check ${selected ? 'is-on' : ''}" data-action="toggle-select" data-run="${esc(run.id)}" aria-pressed="${selected ? 'true' : 'false'}" aria-label="${selected ? 'Deselect' : 'Select'} ${esc(run.title)}">${selected ? icon('check') : ''}</button>` : ''}
        <button type="button" class="icon-btn expand-btn ${expanded ? 'is-open' : ''}" data-action="toggle-expand" data-run="${esc(run.id)}" aria-expanded="${expanded ? 'true' : 'false'}" aria-controls="issues-${esc(run.id)}" aria-label="${expanded ? 'Hide' : 'Show'} issues for ${esc(run.title)}">${icon('chevronDown')}</button>
      </div>
    </div>
    ${expanded ? `<div id="issues-${esc(run.id)}" class="run-expanded">${issueChecklistHTML(run, { compact: true })}</div>` : ''}
  </article>`;
}

export function runsViewHTML(state, ui) {
  const f = ui.filters;
  const list = filteredRuns(state, ui);
  const totalIssueRows = state.runs.reduce((n, r) => n + (r.issues?.length || 0), 0);
  const archiveCount = archivedRuns(state).length;
  const laneOptions = [
    ['all', 'All'], ['now', 'Now Reading'], ['next', 'Up Next'], ['side', 'Side Lane'], ['finished', 'Finished'], ['archive', `Archive${archiveCount ? ` (${archiveCount})` : ''}`]
  ];
  const isEmpty = list.length === 0;
  return `<section class="view runs-view" aria-labelledby="runs-title">
    <header class="view-head">
      <div><p class="eyebrow">Your reading order</p><h1 id="runs-title" class="display-xl">Library</h1></div>
      <div class="view-actions">
        <a class="btn btn-ghost btn-sm" href="#stats">${icon('stats')} Stats</a>
        <button type="button" class="btn btn-ghost btn-sm" data-action="open-auto-import">${icon('scan')} Photo import</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="open-scan">${icon('scan')} Scan</button>
        <button type="button" class="btn btn-primary btn-sm" data-action="open-quick">${icon('plus')} Add</button>
      </div>
    </header>
    <div class="catalog-ledger">
      <span><strong>${state.runs.length}</strong> run${state.runs.length === 1 ? '' : 's'} loaded</span>
      <span><strong>${totalIssueRows}</strong> issue rows</span>
      <span><strong>${archiveCount}</strong> archived</span>
      <span class="muted">Reading order is the core — catalog details just help fill in titles.</span>
    </div>
    <div class="filter-bar">
      <label class="search-box">${icon('search')}<span class="sr-only">Search library</span><input id="run-search" type="search" placeholder="Search titles, creators, notes" value="${esc(f.query)}" autocomplete="off"></label>
      <div class="chip-row" role="group" aria-label="Filter by category">
        <button type="button" class="chip ${f.category === 'all' ? 'is-active' : ''}" data-action="filter-category" data-value="all" aria-pressed="${f.category === 'all'}">All categories</button>
        ${CATEGORIES.map((c) => `<button type="button" class="chip ${f.category === c ? 'is-active' : ''}" data-action="filter-category" data-value="${esc(c)}" aria-pressed="${f.category === c}">${esc(c)}</button>`).join('')}
        <button type="button" class="chip ${f.category === 'physical' ? 'is-active' : ''}" data-action="filter-category" data-value="physical" aria-pressed="${f.category === 'physical'}">Physical TBR</button>
      </div>
      <div class="chip-row" role="group" aria-label="Filter by lane">
        ${laneOptions.map(([v, label]) => `<button type="button" class="chip ${f.lane === v ? 'is-active' : ''}" data-action="filter-lane" data-value="${esc(v)}" aria-pressed="${f.lane === v}">${esc(label)}</button>`).join('')}
      </div>
      <div class="filter-meta">
        <span>${list.length} showing</span>
        <button type="button" class="text-btn" data-action="toggle-select-mode">${ui.selection.type === 'runs' ? 'Done selecting' : 'Select multiple'}</button>
        ${f.query || f.category !== 'all' || f.lane !== 'all' ? '<button type="button" class="text-btn" data-action="clear-filters">Clear filters</button>' : ''}
      </div>
    </div>
    ${(f.lane === 'finished' || f.lane === 'all') ? nextReadsHTML(state, { limit: 8 }) : ''}
    ${isEmpty ? `<div class="empty-state">
      ${logoMark()}
      <p class="eyebrow">${state.runs.length ? 'Nothing here' : 'Start here'}</p>
      <h2>${state.runs.length ? 'No runs match these filters.' : 'Your reading order starts empty.'}</h2>
      <p>${state.runs.length ? 'Try a wider lane or clear the search.' : 'Track what you own: add a run by UPC, cover photo, or name, then put it in Now Reading or Up Next. Catalog lookup only fills details — the order is yours.'}</p>
      <div class="empty-actions">
        ${state.runs.length ? '<button type="button" class="btn btn-primary" data-action="clear-filters">Clear filters</button>' : `<button type="button" class="btn btn-primary" data-action="open-quick">${icon('plus')} Add a run</button>`}
        <button type="button" class="btn btn-ghost" data-action="open-data">${icon('sync')} Import</button>
      </div>
    </div>` : `<div class="runs-list" role="list" aria-label="Runs">${list.map((r) => runRowHTML(state, ui, r)).join('')}</div>`}
    <p class="foot-note">Volume check-offs live under each run's chevron. Long-press a run for multi-select; swipe left for quick actions.</p>
  </section>`;
}

// ---------- Pull ----------

function focBlock(state, p, nowDaysLabel = '') {
  if (p.status === 'preordered') {
    return `<div class="foc-row"><span class="foc-meta">${icon('check')} Preordered${p.releaseDate ? ` · releases ${esc(formatDate(p.releaseDate))}` : ''}${p.quantity > 1 ? ` · ${p.quantity} copies` : ''}</span>${p.remindFoc ? '<span class="status-tag status-tag-remind">Reminder on</span>' : ''}</div>`;
  }
  if (p.focDate) {
    const d = daysUntil(p.focDate);
    const label = d === null ? '' : d < 0 ? `${Math.abs(d)} day${Math.abs(d) === 1 ? '' : 's'} ago` : d === 0 ? 'today' : `in ${d} day${d === 1 ? '' : 's'}`;
    const cls = d !== null && d <= 7 ? 'foc-urgent' : '';
    return `<div class="foc-row"><span class="foc-meta ${cls}">${icon('clock')} FOC ${esc(formatDate(p.focDate))} · ${esc(label)}</span><button type="button" class="text-btn" data-action="clear-foc" data-id="${esc(p.id)}">Clear</button><button type="button" class="text-btn ${p.remindFoc ? 'is-on' : ''}" data-action="toggle-remind" data-id="${esc(p.id)}" aria-pressed="${p.remindFoc ? 'true' : 'false'}">${p.remindFoc ? 'Reminder on' : 'Remind me'}</button></div>`;
  }
  return `<form class="foc-form" data-form="set-foc" data-id="${esc(p.id)}">
    <label class="inline-field"><span>Set FOC</span><input type="date" name="focDate" required aria-label="Final order cutoff date for ${esc(p.title)} ${esc(p.issueLabel)}"></label>
    <button type="submit" class="btn btn-ghost btn-sm">Save FOC</button>
  </form>`;
}

export function pullViewHTML(state, ui) {
  const summary = computePullSummary(state);
  const archived = state.pullItems.filter((p) => p.archived);
  const items = ui.showArchivedPull ? archived : summary.active;
  const store = state.settings.store;
  return `<section class="view pull-view" aria-labelledby="pull-title">
    <header class="view-head">
      <div><p class="eyebrow">${esc(store.name)}${store.city ? ` · ${esc(store.city)}` : ''}</p><h1 id="pull-title" class="display-xl">Pull List</h1></div>
      <div class="view-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-action="stage-all">Stage all</button>
        ${archived.length ? `<button type="button" class="btn btn-ghost btn-sm" data-action="toggle-pull-archive">${ui.showArchivedPull ? 'Show active' : `Archived (${archived.length})`}</button>` : ''}
        <button type="button" class="btn btn-primary btn-sm" data-action="open-quick" data-quick-mode="pull">${icon('plus')} Add pull</button>
      </div>
    </header>
    ${ui.stagedPull?.size ? `<p class="field-hint" role="status">${ui.stagedPull.size} items staged for preorder review on this session.</p>` : ''}
    <div class="pull-ledger">
      <div class="pull-stat"><span class="pull-stat-num">${summary.total}</span><span class="pull-stat-label">active items</span></div>
      <div class="pull-stat"><span class="pull-stat-num">${summary.nextRelease ? esc(formatDate(summary.nextRelease.releaseDate)) : '—'}</span><span class="pull-stat-label">${summary.nextRelease ? `next · ${esc(summary.nextRelease.title)} ${esc(summary.nextRelease.issueLabel)}` : 'next date not recorded'}</span></div>
      <div class="pull-stat"><span class="pull-stat-num">${summary.pickupKnownCount ? `$${summary.pickupTotal.toFixed(2)}` : '—'}</span><span class="pull-stat-label">known pickup est.</span></div>
      <div class="pull-stat"><span class="pull-stat-num">${summary.discountPct}%</span><span class="pull-stat-label">${store.subscriber ? 'subscriber discount' : 'discount'}</span></div>
    </div>
    <p class="store-line">${icon('store')} ${esc(store.name)}${store.city ? `, ${esc(store.city)}` : ''} · ${summary.pullCountLine || `${summary.pulls} on pull · ${summary.preorderCount} preordered · ${summary.watches} watching`} · ${summary.variantWatchCount} variant watch flagged</p>
    ${summary.focItems.length ? `<div class="foc-banner" role="status">${bellMark('bell-img bell-img-lg')}<div><strong>FOC coming up</strong><span>${summary.focItems.map((x) => `${esc(x.item.title)} ${esc(x.item.issueLabel)} — ${x.days < 0 ? `${Math.abs(x.days)} day${Math.abs(x.days) === 1 ? '' : 's'} overdue` : x.days === 0 ? 'today' : `in ${x.days} day${x.days === 1 ? '' : 's'}`}`).join(' · ')}</span></div></div>` : `<div class="info-strip">${icon('info')}<span>No FOC dates are due in the next 7 days. Set an FOC on a pull item to turn on reminders.</span></div>`}
    ${items.length === 0 ? `<div class="empty-state">
      ${logoMark()}
      <p class="eyebrow">${ui.showArchivedPull ? 'Archive' : 'Pull list'}</p>
      <h2>${ui.showArchivedPull ? 'No archived pull items.' : 'Nothing on the pull list yet.'}</h2>
      <p>${ui.showArchivedPull ? 'Removed pull items will be listed here if you archive instead of delete.' : 'Add a title with its release date and FOC, or scan a UPC at the shop. Pull tracks what\'s coming; your reading order decides what\'s next.'}</p>
      <div class="empty-actions"><button type="button" class="btn btn-primary" data-action="open-quick" data-quick-mode="pull">${icon('plus')} Add pull item</button></div>
    </div>` : `<div class="pull-list" role="list" aria-label="Pull list items">
      ${items.map((p) => pullItemHTML(state, p, summary)).join('')}
    </div>`}
    <section class="pickup-calc" aria-labelledby="calc-title">
      <div class="section-head section-head-tight"><p class="eyebrow">Subscriber math</p><h2 class="section-title section-title-sm" id="calc-title">Pickup calculator</h2></div>
      <form class="calc-form" data-form="calc-pickup">
        <label class="inline-field"><span>Cover price $</span><input name="cover" type="number" inputmode="decimal" step="0.01" min="0" placeholder="4.99" aria-label="Cover price in dollars"></label>
        <button type="submit" class="btn btn-ghost btn-sm">Calculate</button>
        <output id="pickup-result" class="calc-result" aria-live="polite">Pickup = cover × ${(1 - summary.discountPct / 100).toFixed(2)} (${summary.discountPct}% discount)</output>
      </form>
    </section>
    <p class="foot-note">FOC reminders show in-app while the app is open and can notify if notifications are allowed. Dates and prices are only what you or the snapshot provided.</p>
  </section>`;
}

function pullItemHTML(state, p, summary) {
  const m = itemPickup(p, summary.discountPct);
  const releaseRel = p.releaseDate ? formatRelativeDay(p.releaseDate) : '';
  return `<article class="pull-item ${p.archived ? 'is-archived' : ''}" data-pull-row="${esc(p.id)}" data-swipe-row data-selectable="pull">
    <div class="swipe-actions" aria-hidden="true">
      ${p.archived
        ? `<button type="button" tabindex="-1" class="swipe-btn" data-action="restore-pull" data-id="${esc(p.id)}">Restore</button>`
        : `<button type="button" tabindex="-1" class="swipe-btn" data-action="archive-pull" data-id="${esc(p.id)}">Archive</button>`}
      <button type="button" tabindex="-1" class="swipe-btn swipe-danger" data-action="delete-pull" data-id="${esc(p.id)}">Remove</button>
    </div>
    <div class="swipe-content">
      ${coverBox(p.cover, `${p.title} ${p.issueLabel}`, 'cover-sm')}
      <div class="pull-main">
        <div class="status-tag-row">${statusTagPull(p)}${p.variantWatch ? `<span class="status-tag status-tag-watch">${icon('flag')} Variant watch</span>` : ''}${p.status === 'watch' ? '<span class="status-tag status-tag-watch">Watch list</span>' : ''}${p.archived ? '<span class="status-tag status-tag-archive">Archived</span>' : ''}</div>
        <h2 class="pull-title">${esc(p.title)} ${p.issueLabel ? `<span>${esc(p.issueLabel)}</span>` : ''}</h2>
        ${p.variant ? `<p class="pull-variant">${esc(p.variant)}</p>` : ''}
        ${p.details ? `<p class="pull-variant">${esc(p.details)}</p>` : ''}
        <div class="pull-lines">
          <div class="pull-date">${icon('calendar')}<span>${p.releaseDate ? `Releases ${esc(formatDate(p.releaseDate))} · ${esc(releaseRel)}` : 'Release date not recorded'}${p.checkEveryDays ? ` · check every ${esc(p.checkEveryDays)} days` : ''}</span></div>
          ${focBlock(state, p)}
          ${m ? `<div class="price-line">${m.basis === 'cover' ? `<strong>$${m.pickup.toFixed(2)}</strong> pickup · ${m.quantity > 1 ? `${m.quantity} × $${Number(m.unitPrice).toFixed(2)} = $${m.cover.toFixed(2)} list · ` : `cover $${m.cover.toFixed(2)} · `}saves $${m.savings.toFixed(2)} at ${m.pct}%` : `<strong>≈$${m.pickup.toFixed(2)}</strong> pickup estimate · ${m.pct}% subscriber discount not re-applied`}</div>` : ''}
          ${p.note ? `<p class="pull-note">${esc(p.note)}</p>` : ''}
        </div>
        <div class="pull-actions">
          <label class="select-wrap"><span class="sr-only">Status for ${esc(p.title)} ${esc(p.issueLabel)}</span>
            <select data-change="pull-status" data-id="${esc(p.id)}" aria-label="Status for ${esc(p.title)} ${esc(p.issueLabel)}">
              <option value="pull" ${p.status === 'pull' ? 'selected' : ''}>On pull</option>
              <option value="preordered" ${p.status === 'preordered' ? 'selected' : ''}>Preordered</option>
              <option value="watch" ${p.status === 'watch' ? 'selected' : ''}>Watch</option>
            </select>
          </label>
          <button type="button" class="btn btn-ghost btn-sm" data-action="${p.archived ? 'restore-pull' : 'archive-pull'}" data-id="${esc(p.id)}">${icon('archive')} ${p.archived ? 'Restore' : 'Archive'}</button>
          <button type="button" class="btn btn-ghost btn-sm danger-text" data-action="delete-pull" data-id="${esc(p.id)}">${icon('trash')} Remove</button>
        </div>
      </div>
    </div>
  </article>`;
}

// ---------- Shelf ----------

export function shelfViewHTML(state, ui) {
  const tbr = state.physicalTbr;
  const pRuns = physicalRuns(state);
  const ownedRuns = pRuns.filter((r) => shelfStatusOfRun(r) === 'owned');
  const arrivingRuns = pRuns.filter((r) => !r.archived && shelfStatusOfRun(r) === 'arriving');
  const archivedPhysical = pRuns.filter((r) => r.archived);
  const ownedItems = tbr.items.filter((i) => i.status === 'owned');
  const arrivingItems = tbr.items.filter((i) => i.status === 'arriving');
  const arrivingPulls = state.pullItems.filter((p) => !p.archived && p.status === 'preordered');
  const ownedCount = (tbr.legacyCount || 0) + ownedRuns.length + ownedItems.length;
  const arrivingCount = arrivingRuns.length + arrivingItems.length;
  const total = ownedCount + arrivingCount;
  const showArriving = arrivingCount > 0 || arrivingPulls.length > 0;
  const listedOwnedRuns = ownedRuns.slice().sort((a, b) => Number(a.archived) - Number(b.archived) || (a.queueOrder || 0) - (b.queueOrder || 0) || a.title.localeCompare(b.title));
  return `<section class="view shelf-view" aria-labelledby="shelf-title">
    <header class="view-head">
      <div><p class="eyebrow">Physical TBR</p><h1 id="shelf-title" class="display-xl">TBR</h1></div>
      <div class="view-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-action="open-scan" data-scan-mode="spine">${icon('scan')} Add by scan</button>
        <button type="button" class="btn btn-primary btn-sm" data-action="open-quick" data-quick-mode="shelf">${icon('plus')} Add book</button>
      </div>
    </header>
    <div class="shelf-summary">
      <div class="shelf-score">
        <span class="shelf-score-num">${total}</span>
        <div><div class="status-tag-row"><span class="status-tag status-tag-owned">${icon('check')} ${ownedCount} owned</span><span class="status-tag status-tag-arriving">${icon('clock')} ${arrivingCount} arriving</span></div><p>Physical TBR books on your shelf${archivedPhysical.length ? ` · ${archivedPhysical.length} archived` : ''}.</p></div>
      </div>
      <div class="shelf-side-stats">
        <div><strong>${ownedCount}</strong><span>owned</span></div>
        <div><strong>${arrivingCount}</strong><span>arriving</span></div>
        <div><strong>${archivedPhysical.length}</strong><span>archived</span></div>
      </div>
    </div>
    ${arrivingPulls.length ? `<p class="field-hint shelf-pull-note">${arrivingPulls.length} preordered pull item${arrivingPulls.length === 1 ? '' : 's'} also shown under Arriving — not counted in the ${total} physical TBR books yet.</p>` : ''}
    ${showArriving ? `<section class="shelf-section" aria-labelledby="arriving-title">
      <div class="section-head section-head-tight"><p class="eyebrow">In transit</p><h2 class="section-title section-title-sm" id="arriving-title">Arriving</h2></div>
      <div class="shelf-arriving-list">
        ${arrivingPulls.map((p) => {
          const m = itemPickup(p, state.settings.store.discountPct);
          return `<article class="arriving-card">
            ${coverBox(p.cover, p.title, 'cover-sm')}
            <div class="arriving-main">
              <div class="status-tag-row"><span class="status-tag status-tag-arriving">${icon('clock')} Arriving</span><span class="status-tag">From pull list</span>${p.quantity > 1 ? `<span class="status-tag">${p.quantity} copies</span>` : ''}</div>
              <h3>${esc(p.title)}</h3>
              <p>${esc(p.details || p.variant || 'Preordered')}${p.releaseDate ? ` · ${esc(formatDate(p.releaseDate))} (${esc(formatRelativeDay(p.releaseDate))})` : ''}</p>
              ${m ? `<p class="price-line"><strong>$${m.pickup.toFixed(2)}</strong> pickup · ${m.basis === 'cover' ? `saves $${m.savings.toFixed(2)} at ${m.pct}%` : 'pickup estimate'}</p>` : ''}
            </div>
            <a class="btn btn-ghost btn-sm" href="#pull">Pull list</a>
          </article>`;
        }).join('')}
        ${arrivingRuns.map((r) => `<article class="arriving-card">
          ${coverBox(r.cover, r.title, 'cover-sm')}
          <div class="arriving-main">
            <div class="status-tag-row"><span class="status-tag status-tag-arriving">${icon('clock')} Arriving</span>${categoryChip(r)}<span class="status-tag">${esc(r.ownershipLabel || 'In transit')}</span></div>
            <h3>${esc(r.title)}</h3>
            <p>${esc(r.creator || r.publisher || '')}${r.note ? ` · ${esc(r.note)}` : ''}</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-action="open-run" data-run="${esc(r.id)}">Open</button>
        </article>`).join('')}
        ${arrivingItems.map((i) => shelfItemHTML(state, i, true)).join('')}
      </div>
    </section>` : ''}
    ${tbr.legacyCount ? `<section class="legacy-shelf" aria-label="Legacy shelf snapshot">
      <div class="legacy-num">${esc(tbr.legacyCount)}</div>
      <div class="legacy-copy">
        <p class="eyebrow">${esc(tbr.legacyLabel || 'Legacy shelf snapshot')}</p>
        <h2>${esc(tbr.legacyCount)} owned books are counted here.</h2>
        <p>These books came from an older count without individual titles, so they are preserved as a count rather than invented.</p>
      </div>
      <div class="legacy-status-tag"><span class="status-tag status-tag-owned">${icon('check')} Owned</span></div>
    </section>` : ''}
    <section class="shelf-section" aria-labelledby="listed-title">
      <div class="section-head section-head-tight"><p class="eyebrow">On the shelf</p><h2 class="section-title section-title-sm" id="listed-title">Owned books</h2></div>
      ${listedOwnedRuns.length + ownedItems.length === 0 ? `<div class="empty-state empty-compact">
        ${logoMark()}
        <h3>Nothing tracked as owned yet.</h3>
        <p>${tbr.legacyCount ? `The ${tbr.legacyCount} legacy books are safely counted above. ` : ''}Track what you own so your TBR and reading order stay honest. Add one with Quick add, scan a spine, or merge a backup.</p>
        <div class="empty-actions"><button type="button" class="btn btn-primary" data-action="open-quick" data-quick-mode="shelf">${icon('plus')} Add a physical book</button><button type="button" class="btn btn-ghost" data-action="open-scan" data-scan-mode="spine">${icon('scan')} Scan spine</button></div>
      </div>` : `<div class="shelf-list" role="list" aria-label="Physical shelf books">
        ${listedOwnedRuns.map((r) => `<article class="shelf-item ${r.archived ? 'is-archived' : ''}" data-shelf-run="${esc(r.id)}">
          <div class="swipe-content">
            ${coverBox(r.cover, r.title, 'cover-md')}
            <div class="shelf-main">
              <div class="status-tag-row"><span class="status-tag status-tag-owned">${icon('check')} Owned</span>${categoryChip(r)}${r.archived ? '<span class="status-tag status-tag-archive">Archive</span>' : ''}${r.lane === 'now' ? '<span class="status-tag status-tag-lane-now">Now Reading</span>' : ''}</div>
              <h3>${esc(r.title)}</h3>
              <p class="shelf-date">${icon('store')} ${esc(r.ownershipLabel || r.source || 'Owned')}${r.queueOrder ? ` · queue #${esc(r.queueOrder + 1)}` : ''}</p>
              ${r.creator ? `<p class="shelf-note">${esc(r.creator)}${r.publisher ? ` · ${esc(r.publisher)}` : ''}</p>` : ''}
              <div class="pull-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="open-run" data-run="${esc(r.id)}">Open run</button></div>
            </div>
          </div>
        </article>`).join('')}
        ${ownedItems.map((i) => shelfItemHTML(state, i, false)).join('')}
      </div>`}
    </section>
    <p class="foot-note">Owned and arriving are separate states. Pull-list preorders appear under Arriving automatically; nothing is counted twice. Archived physical books stay on the shelf, marked Archive.</p>
  </section>`;
}

function shelfItemHTML(state, item, compact) {
  return `<article class="shelf-item ${item.status === 'arriving' ? 'is-arriving' : ''} ${compact ? 'is-compact' : ''}" data-shelf-row="${esc(item.id)}" data-swipe-row data-selectable="shelf">
    <div class="swipe-actions" aria-hidden="true"><button type="button" tabindex="-1" class="swipe-btn swipe-danger" data-action="delete-shelf" data-id="${esc(item.id)}">Delete</button></div>
    <div class="swipe-content">
      ${coverBox(item.cover, item.title, compact ? 'cover-sm' : 'cover-md')}
      <div class="shelf-main">
        <div class="status-tag-row">${item.status === 'arriving' ? `<span class="status-tag status-tag-arriving">${icon('clock')} Arriving</span>` : `<span class="status-tag status-tag-owned">${icon('check')} Owned</span>`}${compact ? '<span class="status-tag">Physical TBR</span>' : ''}</div>
        <h3>${esc(item.title)}</h3>
        ${item.arrivalDate ? `<p class="shelf-date">${icon('calendar')} ${esc(formatDate(item.arrivalDate))} · ${esc(formatRelativeDay(item.arrivalDate))}</p>` : ''}
        ${item.note ? `<p class="shelf-note">${esc(item.note)}</p>` : ''}
        ${compact ? '' : `<div class="pull-actions">
          <label class="select-wrap"><span class="sr-only">Status for ${esc(item.title)}</span><select data-change="shelf-status" data-id="${esc(item.id)}" aria-label="Status for ${esc(item.title)}"><option value="owned" ${item.status === 'owned' ? 'selected' : ''}>Owned</option><option value="arriving" ${item.status === 'arriving' ? 'selected' : ''}>Arriving</option></select></label>
          <button type="button" class="btn btn-ghost btn-sm danger-text" data-action="delete-shelf" data-id="${esc(item.id)}">${icon('trash')} Delete</button>
        </div>`}
      </div>
    </div>
  </article>`;
}

// ---------- Stats ----------

export function statsViewHTML(state, ui) {
  const s = computeStats(state);
  const maxBar = Math.max(1, ...s.last14.map((d) => d.count));
  const trial = state.settings?.trial;
  const trialDays = trial ? daysUntil(trial.cancelBy) : null;
  const sortedRatings = s.ratedRuns.slice().sort((a, b) => (b.rating || 0) - (a.rating || 0) || a.title.localeCompare(b.title));
  const ledgerEntities = progressEntities(state)
    .filter((e) => !e.complete && e.lane !== 'finished')
    .slice()
    .sort((a, b) => {
      const order = { now: 0, side: 1, next: 2, finished: 3 };
      return (order[a.lane] ?? 9) - (order[b.lane] ?? 9) || (a.primary.queueOrder || 0) - (b.primary.queueOrder || 0) || a.title.localeCompare(b.title);
    });
  return `<section class="view stats-view" aria-labelledby="stats-title">
    <header class="view-head">
      <div><p class="eyebrow">Reading log</p><h1 id="stats-title" class="display-xl">Stats</h1></div>
      <div class="streak-chip">${icon('spark')}<span><strong>${s.currentStreak}</strong> day streak</span></div>
    </header>
    <div class="stat-grid">
      <div class="stat-cell"><span class="stat-kicker">Checked off</span><strong class="stat-num">${s.doneIssues}</strong><span class="stat-foot">issue rows · ${s.legacyChecks} legacy undated</span></div>
      <div class="stat-cell"><span class="stat-kicker">Finished runs</span><strong class="stat-num">${s.finishedRuns}</strong><span class="stat-foot">finished lane or fully checked</span></div>
      <div class="stat-cell"><span class="stat-kicker">Tracked progress</span><strong class="stat-num">${s.trackedTotal ? Math.round((s.trackedDone / s.trackedTotal) * 100) : 0}%</strong><span class="stat-foot">${s.trackedDone} / ${s.trackedTotal} issue rows on runs with checklists</span></div>
      <div class="stat-cell"><span class="stat-kicker">Longest streak</span><strong class="stat-num">${s.longestStreak}</strong><span class="stat-foot">days · ${s.datedChecks} dated check-off${s.datedChecks === 1 ? '' : 's'}</span></div>
    </div>
    <section class="stats-section" aria-labelledby="activity-title">
      <div class="section-head section-head-tight"><p class="eyebrow">From check-off dates</p><h2 class="section-title" id="activity-title">Last 14 days</h2></div>
      ${s.datedChecks === 0 ? `<div class="empty-inline">${icon('info')}<span>No dated check-offs yet. The ${s.legacyChecks} legacy check-offs count in totals, but streaks and this chart start the first time you mark an issue done.</span></div>` : ''}
      <div class="activity-chart" role="img" aria-label="Check-offs per day over the last 14 days">
        ${s.last14.map((d) => `<div class="activity-col" title="${esc(d.key)}: ${d.count}">
          <div class="activity-track"><span class="activity-bar ${d.count ? 'has-value' : ''}" style="height:${d.count ? Math.max(10, Math.round((d.count / maxBar) * 100)) : 3}%"></span></div>
          <span class="activity-count">${d.count || ''}</span>
          <span class="activity-day">${esc(d.weekday)}</span>
        </div>`).join('')}
      </div>
    </section>
    <div class="stats-two-col">
      <section class="stats-section" aria-labelledby="ratings-title">
        <div class="section-head section-head-tight"><p class="eyebrow">Half-star ratings</p><h2 class="section-title section-title-sm" id="ratings-title">Ratings &amp; notes</h2></div>
        ${s.ratedRuns.length ? `<div class="rating-summary"><strong class="big-num">${s.avgRating.toFixed(1)}</strong><div><span>average across ${s.ratedRuns.length} rated run${s.ratedRuns.length === 1 ? '' : 's'}</span>${starsDisplay(s.avgRating)}</div></div>
          <div class="rated-list">${sortedRatings.map((r) => `<div class="rated-row"><div><strong>${esc(r.title)}</strong>${r.note ? `<span>${esc(r.note)}</span>` : ''}</div>${starsDisplay(r.rating)}</div>`).join('')}</div>` : `<div class="empty-inline">${icon('star')}<span>No ratings yet. Open any run and tap the stars to rate it in half-star steps.</span></div>`}
        <p class="stat-foot">${s.notesCount} run note${s.notesCount === 1 ? '' : 's'} saved.</p>
      </section>
      <section class="stats-section" aria-labelledby="category-title">
        <div class="section-head section-head-tight"><p class="eyebrow">Big two plus one</p><h2 class="section-title section-title-sm" id="category-title">Catalog mix</h2></div>
        <div class="category-bars">
          ${CATEGORIES.map((c) => { const n = s.categoryCounts[c] || 0; const pct = s.activeRuns ? Math.round((n / s.activeRuns) * 100) : 0; return `<div class="cat-bar-row"><span class="cat-bar-label">${esc(c)}</span><div class="cat-bar"><span style="width:${pct}%"></span></div><span class="cat-bar-num">${n}</span></div>`; }).join('')}
        </div>
        <p class="stat-foot">${s.activeRuns} active runs · ${s.archivedRuns} archived.</p>
      </section>
    </div>
    <section class="stats-section" aria-labelledby="ledger-title">
      <div class="section-head section-head-tight"><p class="eyebrow">Live progress</p><h2 class="section-title section-title-sm" id="ledger-title">Run ledger</h2></div>
      <div class="progress-ledger">
        ${ledgerEntities.map((e) => `<button type="button" class="ledger-progress-row" data-action="open-run" data-run="${esc(e.primary.id)}">
          ${coverBox(e.primary.cover, e.title, 'cover-xs')}
          <span class="ledger-progress-main"><strong>${esc(e.title)}${e.kind === 'group' ? ` <em class="linked-tag">${e.members.length} editions</em>` : ''}</strong><span>${esc(LANES[e.lane]?.label || e.lane)} · ${e.kind === 'group' ? `combined · ${esc(e.progress.nextLabel ? `next ${e.progress.nextLabel}` : e.progress.label)}` : esc(e.nextLabel || e.progress.label)}</span><div class="progress-line" role="progressbar" aria-label="${esc(e.title)} progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${e.progress.percent}"><span style="width:${e.progress.percent}%"></span></div></span>
          <span class="ledger-progress-label">${esc(e.progress.label)}</span>
        </button>`).join('')}
      </div>
    </section>
    ${trial ? `<section class="trial-card" aria-labelledby="trial-title">
      <div class="trial-card-head"><p class="eyebrow">Trial watch</p><h2 class="section-title section-title-sm" id="trial-title">${esc(trial.service)} · ${esc(trial.entries)} entries</h2></div>
      <div class="trial-card-body">
        <div><span class="big-num">${trialDays !== null ? Math.max(0, trialDays) : '—'}</span><span>${trialDays !== null && trialDays > 0 ? 'days left' : trialDays === 0 ? 'deadline today' : 'days past deadline'}</span></div>
        <p>Cancel by <strong>${esc(formatDate(trial.cancelBy, { year: true }))}</strong>. ${trial.active ? 'Still active.' : 'Marked inactive.'} ${esc(trial.note || '')}</p>
      </div>
    </section>` : ''}
    <p class="foot-note">Every number here comes from check-off dates, ratings and notes on this device. Legacy check-offs without dates are not counted in streaks.</p>
  </section>`;
}

// ---------- Search ----------

const SEARCH_SHORTCUTS = [];

function searchTerms(query) {
  return String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function searchHit(haystack, terms) {
  if (!terms.length) return true;
  const text = String(haystack || '').toLowerCase();
  return terms.every((term) => text.includes(term));
}

function searchRunRow(run) {
  return `<button type="button" class="search-result" data-action="open-run" data-run="${esc(run.id)}">
    ${coverBox(run.cover, run.title, 'cover-xs')}
    <span class="search-result-main"><strong>${esc(run.title)}</strong><span>${esc(run.creator || run.publisher || run.category)}${run.archived ? ' · Archived' : ''}</span></span>
    <span class="search-result-meta">${esc(runProgress(run).label)}</span>
  </button>`;
}

function searchIssueRow(run, issue) {
  const done = Boolean(issue.done);
  return `<button type="button" class="search-result" data-action="open-run" data-run="${esc(run.id)}">
    ${coverBox(run.cover, run.title, 'cover-xs')}
    <span class="search-result-main"><strong>${esc(issueLabel(issue) || 'Untitled issue')}</strong><span>${esc(run.title)}${done ? ' · Checked off' : ''}</span></span>
    <span class="search-result-meta">${done ? icon('check') : issue.number ? `#${esc(issue.number)}` : ''}</span>
  </button>`;
}

function searchPullRow(p) {
  return `<a class="search-result" href="#pull">
    ${coverBox(p.cover, p.title, 'cover-xs')}
    <span class="search-result-main"><strong>${esc(p.title)}${p.issueLabel ? ` ${esc(p.issueLabel)}` : ''}</strong><span>${esc(p.variant || p.details || 'Pull list')}${p.releaseDate ? ` · ${esc(formatDate(p.releaseDate))}` : ''}</span></span>
    <span class="search-result-meta">${statusTagPull(p)}</span>
  </a>`;
}

function searchShelfRow(entry) {
  if (entry.kind === 'run') {
    const run = entry.run;
    return `<button type="button" class="search-result" data-action="open-run" data-run="${esc(run.id)}">
      ${coverBox(run.cover, run.title, 'cover-xs')}
      <span class="search-result-main"><strong>${esc(run.title)}</strong><span>${esc(run.creator || run.publisher || 'Physical TBR')}${run.archived ? ' · Archived' : ''}</span></span>
      <span class="search-result-meta"><span class="status-tag ${shelfStatusOfRun(run) === 'arriving' ? 'status-tag-arriving' : 'status-tag-owned'}">${shelfStatusOfRun(run) === 'arriving' ? 'Arriving' : 'Owned'}</span></span>
    </button>`;
  }
  const item = entry.item;
  return `<a class="search-result" href="#shelf">
    ${coverBox(item.cover, item.title, 'cover-xs')}
    <span class="search-result-main"><strong>${esc(item.title)}</strong><span>${esc(item.note || 'Physical TBR')}${item.arrivalDate ? ` · ${esc(formatDate(item.arrivalDate))}` : ''}</span></span>
    <span class="search-result-meta"><span class="status-tag ${item.status === 'arriving' ? 'status-tag-arriving' : 'status-tag-owned'}">${item.status === 'arriving' ? 'Arriving' : 'Owned'}</span></span>
  </a>`;
}

function searchUniverseRow(category, count) {
  return `<button type="button" class="search-result universe-row" data-action="search-universe" data-value="${esc(category)}">
    <span class="universe-glyph" aria-hidden="true">${icon('globe')}</span>
    <span class="search-result-main"><strong>${esc(category)}</strong><span>${count} ${count === 1 ? 'run' : 'runs'} in this universe · open in Library</span></span>
    <span class="search-result-meta">${icon('arrowRight')}</span>
  </button>`;
}

function searchBucketHTML({ key, index, title, description, count, rows, more, empty }) {
  return `<section class="bucket-card bucket-${key}" aria-labelledby="bucket-${key}-title">
    <header class="bucket-head">
      <span class="bucket-art" aria-hidden="true"><img class="bucket-art-img" src="${BUCKET_ART[key] || LOGO_SRC}" alt=""></span>
      <div class="bucket-title"><p class="eyebrow">Bucket ${esc(index)}</p><h2 id="bucket-${key}-title">${esc(title)}</h2></div>
      <span class="bucket-count" aria-label="${esc(String(count))} results">${esc(String(count))}</span>
    </header>
    <p class="bucket-desc">${esc(description)}</p>
    <div class="bucket-results">${rows.length ? rows.join('') : `<p class="bucket-empty">${esc(empty)}</p>`}</div>
    ${more > 0 ? `<p class="bucket-more">+${more} more in this bucket — refine the search to narrow it.</p>` : ''}
  </section>`;
}

export function searchViewHTML(state, ui) {
  const query = String(ui.search?.query || '');
  const terms = searchTerms(query);
  const hasQuery = terms.length > 0;
  const runs = state.runs || [];
  const allIssues = runs.reduce((sum, run) => sum + (run.issues?.length || 0), 0);
  const pullItems = state.pullItems || [];
  const shelfRuns = physicalRuns(state);
  const shelfItems = state.physicalTbr?.items || [];

  const runMatches = runs.filter((run) => searchHit(
    `${run.title} ${run.creator} ${run.publisher} ${run.category} ${run.lane} ${run.source} ${run.note} ${run.reviewNote} ${(run.tags || []).join(' ')} ${(run.issues || []).map((i) => issueLabel(i)).join(' ')}`,
    terms
  ));
  const issueMatches = [];
  for (const run of runs) {
    for (const issue of run.issues || []) {
      if (searchHit(`${run.title} ${run.creator} ${issueLabel(issue)} ${issue.title || ''} ${issue.label || ''} ${issue.number || ''}`, terms)) {
        issueMatches.push({ run, issue });
      }
    }
  }
  const pullMatches = pullItems.filter((p) => searchHit(
    `${p.title} ${p.issueLabel} ${p.variant} ${p.details} ${p.note} ${p.status} ${p.store}`,
    terms
  ));
  const shelfRunMatches = shelfRuns.filter((r) => searchHit(`${r.title} ${r.creator} ${r.publisher} ${r.note} ${r.ownershipLabel} ${r.source}`, terms));
  const shelfItemMatches = shelfItems.filter((i) => searchHit(`${i.title} ${i.note} ${i.status} ${i.arrivalDate || ''}`, terms));
  const shelfMatches = [
    ...shelfRunMatches.map((run) => ({ kind: 'run', run })),
    ...shelfItemMatches.map((item) => ({ kind: 'item', item }))
  ];

  const sampleRuns = runs.filter((r) => !r.archived).slice(0, 4);
  const sampleIssues = [];
  for (const run of runs) {
    if (sampleIssues.length >= 4) break;
    if (run.archived) continue;
    const next = getNextIssue(run);
    if (next) sampleIssues.push({ run, issue: next });
  }

  const characterRows = (hasQuery ? runMatches : sampleRuns).slice(0, 6).map(searchRunRow);
  const issueRows = (hasQuery ? issueMatches : sampleIssues).slice(0, 6).map(({ run, issue }) => searchIssueRow(run, issue));

  const universePool = hasQuery ? runMatches : runs;
  const universeRows = CATEGORIES.filter((category) => universePool.some((r) => r.category === category)).map((category) => searchUniverseRow(category, universePool.filter((r) => r.category === category).length));
  const universeCount = hasQuery
    ? CATEGORIES.filter((category) => universePool.some((r) => r.category === category)).length
    : universeRows.length;

  const pullExtraRows = hasQuery
    ? [
      ...pullMatches.map(searchPullRow),
      ...shelfMatches.map((entry) => {
        if (entry.kind === 'run') return searchShelfRow({ kind: 'run', run: entry.run });
        return searchShelfRow(entry);
      })
    ].slice(0, 6)
    : [];

  const charactersBucket = searchBucketHTML({
    key: 'characters',
    index: '01',
    art: 'mask',
    title: 'Characters',
    description: hasQuery
      ? (runMatches.length ? `${runMatches.length} matching character run${runMatches.length === 1 ? '' : 's'} in the loaded catalog.` : 'No character or series matches this search yet.')
      : 'Series, characters and creators from your catalog appear here.',
    count: hasQuery ? runMatches.length : runs.length,
    rows: characterRows,
    more: hasQuery ? Math.max(0, runMatches.length - characterRows.length) : 0,
    empty: 'No matching characters. Try a series or creator name.'
  });

  const universesBucket = searchBucketHTML({
    key: 'universes',
    index: '02',
    art: 'globe',
    title: 'Universes',
    description: hasQuery
      ? `${universeCount} universe${universeCount === 1 ? '' : 's'} with matching titles.`
      : 'Marvel, DC and Indie shelves — tap a universe to filter Library.',
    count: universeCount,
    rows: universeRows,
    more: 0,
    empty: 'No matching universe yet.'
  });

  const storylinesBucket = searchBucketHTML({
    key: 'storylines',
    index: '03',
    art: 'bookOpen',
    title: 'Storylines',
    description: hasQuery
      ? (issueMatches.length ? `${issueMatches.length} matching arc, volume or issue row${issueMatches.length === 1 ? '' : 's'}.` : 'No storylines, arcs or issue numbers match yet.')
      : 'Arcs, crossovers, volume headers and issue checklists, including checked-off entries.',
    count: hasQuery ? issueMatches.length : allIssues,
    rows: issueRows,
    more: hasQuery ? Math.max(0, issueMatches.length - issueRows.length) : 0,
    empty: 'No matching storylines. Try an arc name or an issue number like #12.'
  });

  return `<section class="view search-view" aria-labelledby="search-title">
    <header class="view-head search-head">
      <div><p class="eyebrow">Your reading order</p><h1 id="search-title" class="display-xl">Search</h1></div>
      <span class="search-index-pill">${icon('search')} Indexed on this device</span>
    </header>
    <div class="search-hero">
      <button type="button" class="btn btn-ghost" data-action="open-auto-import">${icon('scan')} Photo import</button>
      <label class="search-box search-box-lg">${icon('search')}<span class="sr-only">Search characters, universes, storylines, pull list and TBR</span><input id="search-input" type="search" placeholder="Search characters, universes, storylines" value="${esc(query)}" autocomplete="off"></label>
      <button type="button" class="icon-btn search-mic" data-action="dictate-search" aria-label="Voice search">${icon('mic')}</button>
      ${query ? `<button type="button" class="btn btn-ghost btn-sm search-clear" data-action="search-clear">${icon('x')} Clear</button>` : ''}
    </div>
    ${hasQuery ? `<div class="view-actions"><button type="button" class="btn btn-ghost" data-action="open-search-lookup">${icon('search')} Look up online</button></div>` : ''}
    ${!hasQuery && runs.length === 0 ? `<div class="empty-state search-empty">
      ${logoMark()}
      <p class="eyebrow">Start here</p>
      <h2>Nothing to search yet.</h2>
      <p>Search covers your own reading order — characters, universes and storylines in what you track. Add your first run to begin; the catalog is secondary.</p>
      <div class="empty-actions"><button type="button" class="btn btn-primary" data-action="open-quick">${icon('plus')} Add a run</button></div>
    </div>` : ''}
    ${!hasQuery ? `<section class="search-browse" aria-label="Browse by"><p class="eyebrow">Browse by</p>
      <div class="stitch-buckets">${[
        ['Series','library'],['Issues','pull'],['Characters','home'],['Storylines','bookOpen'],['Creators','search']
      ].map(([label, symbol]) => `<button type="button" class="stitch-bucket" data-action="search-bucket" data-value="${label}">${icon(symbol)}<strong>${label}</strong><span>Browse your catalog ›</span></button>`).join('')}</div>
    </section>` : ''}
    ${!hasQuery && ui.search?.bucket ? (() => {
      const kind = ui.search.bucket;
      const values = kind === 'Series' ? runs.map(r => r.title)
        : kind === 'Issues' ? runs.flatMap(r => (r.issues || []).map(i => r.title + ' ' + issueLabel(i)))
        : kind === 'Creators' ? runs.flatMap(r => String(r.creator || '').split(/[,·]/).map(x => x.trim()))
        : kind === 'Characters' ? runs.flatMap(r => Array.isArray(r.tags) ? r.tags : [])
        : runs.flatMap(r => Array.isArray(r.tags) ? r.tags : []);
      const unique = [...new Set(values.filter(Boolean))].slice(0, 24);
      return `<section class="bucket-card"><h2>${esc(kind)}</h2><div class="bucket-results">${unique.map(value =>
        `<button type="button" class="btn btn-ghost" data-action="search-query" data-value="${esc(value)}">${esc(value)}</button>`).join('') || '<p class="bucket-empty">Nothing saved here yet.</p>'}</div></section>`;
    })() : ''}
    ${hasQuery ? `<div class="bucket-grid">${charactersBucket}${universesBucket}${storylinesBucket}</div>` : ''}
    ${pullExtraRows.length ? `<section class="search-extra" aria-labelledby="search-extra-title">
      <div class="section-head section-head-tight"><p class="eyebrow">Also matching</p><h2 class="section-title section-title-sm" id="search-extra-title">In your Pull &amp; TBR</h2></div>
      <div class="bucket-results search-extra-list">${pullExtraRows.join('')}</div>
    </section>` : ''}
    <p class="foot-note">Search reads only what is stored on this device. Covers are the real local cover files from the catalog.</p>
  </section>`;
}

export function viewHTML(state, ui) {
  if (ui.route === 'runs') return runsViewHTML(state, ui);
  if (ui.route === 'pull') return pullViewHTML(state, ui);
  if (ui.route === 'shelf') return shelfViewHTML(state, ui);
  if (ui.route === 'search') return searchViewHTML(state, ui);
  if (ui.route === 'reader') return readerViewHTML();
  if (ui.route === 'stats') return statsViewHTML(state, ui);
  return homeViewHTML(state, ui);
}

// ---------- Overlays ----------

export function drawerHTML(state, runId) {
  const run = getRun(state, runId);
  if (!run) return '';
  const p = runProgress(run);
  const next = getNextIssue(run);
  const locked = run.neverResurrect && run.lane === 'finished';
  const siblings = linkedRuns(state, run);
  const combined = run.linkGroup && siblings.length ? combinedGroupProgress(state, run.linkGroup) : null;
  const candidates = linkCandidates(state, run);
  const laneOptions = LANE_KEYS.map((k) => `<option value="${k}" ${run.lane === k ? 'selected' : ''} ${locked && k !== 'finished' ? 'disabled' : ''}>${esc(LANES[k].label)}</option>`).join('');
  return `<div class="drawer-layer" data-overlay="drawer">
    <div class="drawer-backdrop" data-action="close-drawer"></div>
    <aside class="series-drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" data-drawer>
      <header class="drawer-head">
        <span class="drawer-grip" aria-hidden="true"></span>
        <p class="eyebrow">Series drawer</p>
        <button type="button" class="icon-btn" data-action="close-drawer" aria-label="Close series drawer">${icon('x')}</button>
      </header>
      <div class="drawer-scroll" data-drawer-scroll>
        <div class="drawer-hero">
          ${coverBox(run.cover, run.title, 'cover-drawer')}
          <div class="drawer-hero-info">
            <div class="status-tag-row">${categoryChip(run)}${laneChip(run)}${run.mainLine && !run.archived ? '<span class="status-tag status-tag-line">Main line</span>' : ''}</div>
            <h2 id="drawer-title">${esc(run.title)}</h2>
            <p class="drawer-creator">${esc(run.creator || 'Creator not recorded')}${run.publisher && run.publisher !== run.category ? ` · ${esc(run.publisher)}` : ''}</p>
            <p class="drawer-meta-line">${esc(run.format || 'Digital')}${run.source ? ` · ${esc(run.source)}` : ''}${run.ownershipLabel ? ` · ${esc(run.ownershipLabel)}` : ''}</p>
            ${run.tags?.length ? `<div class="tag-row">${run.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
          </div>
        </div>
        <div class="drawer-progress">
          <div class="hero-progress-row"><span>${esc(p.label)}</span><span>${p.percent}%</span></div>
          ${progressLine(run)}
          <p class="drawer-next">${run.archived ? 'Archived — restore to return it to its lane.' : combined ? (combined.complete ? 'All issues checked across linked editions.' : combined.nextLabel ? `Next in the linked series: ${esc(combined.nextLabel)}` : `Combined progress: ${esc(combined.label)}`) : p.complete ? (run.lane === 'finished' ? 'Finished. Completed runs are kept out of active lanes.' : 'All issues checked. Its lane is preserved.') : next ? `Next up: ${esc(issueLabel(next))}` : p.unknown ? 'Progress is not tracked yet — no issue rows in this run.' : 'No unchecked issue.'}</p>
        </div>
        <section class="drawer-section drawer-read" aria-labelledby="drawer-read-label">
          <h3 id="drawer-read-label" class="drawer-label">Read</h3>
          <p class="field-hint">Search this title in your reading apps, or read a DRM-free CBZ, PDF or EPUB file you own in the Reader.</p>
          ${readLinksHTML(run.title)}
          <button type="button" class="btn btn-ghost btn-sm" data-action="open-reader">Open Reader</button>
        </section>
        ${isFinishedRun(run) ? `<section class="drawer-section drawer-next-reads">${nextReadsHTML(state, { run, limit: 8, heading: 'Read next' })}</section>` : ''}
        ${(combined || candidates.length) ? `<section class="drawer-section linked-section" aria-labelledby="drawer-linked-label">
          <h3 id="drawer-linked-label" class="drawer-label">Linked editions</h3>
          ${combined ? `<div class="linked-combined">
            <div class="hero-progress-row"><span>Combined series progress</span><span>${combined.percent}%</span></div>
            <div class="progress-line" role="progressbar" aria-label="Combined linked series progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${combined.percent}"><span style="width:${combined.percent}%"></span></div>
            <p class="drawer-next">${esc(combined.label)} checked${combined.nextLabel ? ` · next ${esc(combined.nextLabel)}` : combined.complete ? ' · complete' : ''}. Check-offs stay in step across linked editions.</p>
          </div>
          <div class="linked-list">
            ${siblings.map((s) => `<div class="linked-row">
              ${coverBox(s.cover, s.title, 'cover-xs')}
              <div class="linked-main"><strong>${esc(s.title)}</strong><span>${esc(LANES[s.lane]?.label || s.lane)} · ${esc(runProgress(s).label)}${s.archived ? ' · Archive' : ''}</span></div>
              <button type="button" class="btn btn-ghost btn-sm" data-action="open-run" data-run="${esc(s.id)}">Open</button>
            </div>`).join('')}
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-action="unlink-run" data-run="${esc(run.id)}">${icon('x')} Unlink editions</button>` : ''}
          ${candidates.length ? `<details class="link-editor" ${combined ? '' : 'open'}>
            <summary>${combined ? 'Link another edition' : 'Link an edition'}</summary>
            <label class="form-field"><span>Link with</span>
              <select data-change="link-run" data-run="${esc(run.id)}">
                <option value="">Choose a run…</option>
                ${candidates.map((c) => `<option value="${esc(c.id)}">${esc(c.title)} · ${esc(c.category)}</option>`).join('')}
              </select>
            </label>
            <p class="field-hint">Linked editions share issue check-offs and report one combined progress total in Stats.</p>
          </details>` : ''}
          ${!combined && !candidates.length ? '<p class="field-hint">No matching edition candidates found in this category.</p>' : ''}
        </section>` : ''}
        <section class="drawer-section" aria-labelledby="drawer-rating-label">
          <h3 id="drawer-rating-label" class="drawer-label">Rating</h3>
          ${ratingWidget(run.rating, run.id)}
        </section>
        <section class="drawer-section" aria-labelledby="drawer-review-label">
          <h3 id="drawer-review-label" class="drawer-label">Review</h3>
          <label class="sr-only" for="run-review-${esc(run.id)}">Review note for ${esc(run.title)}</label>
          <textarea id="run-review-${esc(run.id)}" class="note-area" data-review-input="${esc(run.id)}" rows="2" placeholder="Review note…">${esc(run.reviewNote || '')}</textarea>
          <p class="field-hint">Saved automatically on this device.</p>
        </section>
        <section class="drawer-section" aria-labelledby="drawer-notes-label">
          <div class="drawer-label-row"><h3 id="drawer-notes-label" class="drawer-label">Notes</h3><button type="button" class="btn btn-ghost btn-sm" data-action="dictate-note" data-run="${esc(run.id)}">${icon('mic')} Dictate</button></div>
          <label class="sr-only" for="run-note-${esc(run.id)}">Notes for ${esc(run.title)}</label>
          <textarea id="run-note-${esc(run.id)}" class="note-area" data-note-input="${esc(run.id)}" rows="3" placeholder="Private reading notes…">${esc(run.note || '')}</textarea>
          <p class="field-hint" id="note-voice-status" role="status" aria-live="polite">Saved automatically on this device.</p>
        </section>
        <section class="drawer-section" aria-labelledby="drawer-issues-label">
          <h3 id="drawer-issues-label" class="drawer-label">Issue checklist</h3>
          ${issueChecklistHTML(run, {})}
        </section>
        <section class="drawer-section drawer-manage" aria-labelledby="drawer-manage-label">
          <h3 id="drawer-manage-label" class="drawer-label">Manage</h3>
          <div class="manage-row">
            <label class="select-wrap"><span class="sr-only">Lane for ${esc(run.title)}</span><select data-change="run-lane" data-run="${esc(run.id)}" aria-label="Lane for ${esc(run.title)}" ${locked ? 'disabled' : ''}>${laneOptions}</select></label>
            ${run.archived
              ? `<button type="button" class="btn btn-ghost btn-sm" data-action="restore-run" data-run="${esc(run.id)}">${icon('undo')} Restore from archive</button>`
              : `<button type="button" class="btn btn-ghost btn-sm" data-action="archive-run" data-run="${esc(run.id)}">${icon('archive')} Archive</button>`}
            <button type="button" class="btn btn-danger btn-sm" data-action="delete-run" data-run="${esc(run.id)}">${icon('trash')} Delete</button>
          </div>
          ${locked ? `<p class="field-hint">${icon('lock')} Locked in Finished — this run is never resurrected in active lanes.</p>` : ''}
          ${run.archived ? '<p class="field-hint">Archived runs keep all check-offs, ratings and notes. Restore any time.</p>' : ''}
        </section>
      </div>
    </aside>
  </div>`;
}

function ratingWidget(value, runId) {
  const n = value === null || value === undefined ? 0 : Math.max(0, Math.min(5, Number(value)));
  const pct = (n / 5) * 100;
  const hits = [];
  for (let i = 1; i <= 5; i += 1) {
    const base = (i - 1) * 20;
    hits.push(`<button type="button" class="rating-hit" style="left:${base}%;width:10%" data-action="rate-run" data-run="${esc(runId)}" data-rating="${i - 0.5}" aria-label="Rate ${i - 0.5} out of 5 stars"></button>`);
    hits.push(`<button type="button" class="rating-hit" style="left:${base + 10}%;width:10%" data-action="rate-run" data-run="${esc(runId)}" data-rating="${i}" aria-label="Rate ${i} out of 5 stars"></button>`);
  }
  return `<div class="rating-widget" role="group" aria-label="Rating">
    <div class="rating-visual" aria-hidden="true"><span class="stars-base">${starsRow()}</span><span class="stars-fill" style="width:${pct}%">${starsRow()}</span></div>
    <div class="rating-hits">${hits.join('')}</div>
    <span class="rating-text">${value != null ? `${Number(value).toFixed(1)} / 5` : 'Not rated'}</span>
    ${value != null ? `<button type="button" class="text-btn" data-action="clear-rating" data-run="${esc(runId)}">Clear</button>` : ''}
  </div>`;
}

function quickCoverPreview(ui, title) {
  const q = ui.quick || {};
  return `<div class="quick-cover-preview" id="quick-cover-preview">${coverBox(q.coverData || '', q.prefillTitle || title || 'New cover', 'cover-md', { alt: 'Selected cover preview', showTitle: true })}<div><span class="field-hint">${q.coverData ? 'Cover ready on this device.' : 'No cover chosen — a typographic fallback keeps every card unbroken.'}</span><label class="btn btn-ghost btn-sm file-btn">${icon('image')} Choose cover<input type="file" accept="image/*" data-cover-input id="quick-cover-file"></label></div></div>`;
}

export function quickAddHTML(state, ui) {
  const q = ui.quick || {};
  const mode = q.mode || 'run';
  const pre = q.prefill || {};
  const inferred = pre.category || inferCategoryForTemplate(pre.title || '');
  const modeTab = (m, label) => `<button type="button" role="tab" class="seg-tab ${mode === m ? 'is-active' : ''}" data-action="quick-mode" data-mode="${m}" aria-selected="${mode === m}">${label}</button>`;
  return `<div class="sheet-layer" data-overlay="quick">
    <div class="sheet-backdrop" data-action="close-quick"></div>
    <section class="sheet quick-sheet" role="dialog" aria-modal="true" aria-labelledby="quick-title">
      <header class="sheet-head"><div><p class="eyebrow">Add something new</p><h2 id="quick-title">Quick add</h2></div><button type="button" class="icon-btn" data-action="close-quick" aria-label="Close quick add">${icon('x')}</button></header>
      <div class="seg-tabs" role="tablist" aria-label="What to add">${modeTab('run', 'Run')}${modeTab('pull', 'Pull')}${modeTab('shelf', 'Shelf')}</div>
      <form class="quick-form" data-form="quick-add" novalidate>
        <div class="quick-voice-row"><button type="button" class="btn btn-ghost btn-sm" data-action="dictate-quick">${icon('mic')} Dictate</button><span class="field-hint" id="quick-voice-status" role="status" aria-live="polite">${q.voiceStatus || 'Try: “Add a series to pull list” or “Add a book to my shelf”.'}</span></div>
        <p class="form-error" id="quick-error" role="alert">${esc(q.error || '')}</p>
        ${mode === 'run' ? `
          <label class="form-field"><span>Title <em>*</em></span><input id="quick-title-input" name="title" type="text" value="${esc(pre.title || '')}" required autocomplete="off" placeholder="e.g. Saga"></label>
          <div class="form-grid-2">
            <label class="form-field"><span>Creator / publisher</span><input name="creator" type="text" value="${esc(pre.creator || '')}" autocomplete="off" placeholder="e.g. Rick Remender"></label>
            <label class="form-field"><span>Category</span><select name="category" id="quick-category">${CATEGORIES.map((c) => `<option value="${c}" ${inferred === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
          </div>
          <div class="form-grid-3">
            <label class="form-field"><span>Lane</span><select name="lane">${LANE_KEYS.map((k) => `<option value="${k}" ${(pre.lane || 'next') === k ? 'selected' : ''}>${esc(LANES[k].label)}</option>`).join('')}</select></label>
            <label class="form-field"><span>Total issues</span><input name="totalIssues" type="number" inputmode="numeric" min="0" step="1" value="${esc(pre.totalIssues || '')}" placeholder="optional"></label>
            <label class="form-field"><span>Next issue #</span><input name="nextIssue" type="number" inputmode="numeric" min="1" step="1" value="${esc(pre.nextIssue || '')}" placeholder="optional"></label>
          </div>
          <p class="field-hint">Total + next issue builds a numbered checklist and marks earlier issues as legacy-done. Leave blank if you don't want issue rows invented.</p>
          <label class="form-field"><span>Note</span><textarea name="note" rows="2" placeholder="Why it's on your radar…">${esc(pre.note || '')}</textarea></label>
          ${pre.barcode ? `<input type="hidden" name="barcode" value="${esc(pre.barcode)}"><p class="field-hint">Scanned code: ${esc(pre.barcode)}</p>` : ''}
          ${quickCoverPreview(ui, pre.title)}
        ` : ''}
        ${mode === 'pull' ? `
          <div class="form-grid-2">
            <label class="form-field"><span>Title <em>*</em></span><input id="quick-title-input" name="title" type="text" value="${esc(pre.title || '')}" required autocomplete="off" placeholder="e.g. Saga"></label>
            <label class="form-field"><span>Issue #</span><input name="issueLabel" type="text" value="${esc(pre.issueLabel || '')}" autocomplete="off" placeholder="1"></label>
          </div>
          <div class="form-grid-2">
            <label class="form-field"><span>Variant / cover note</span><input name="variant" type="text" value="${esc(pre.variant || '')}" autocomplete="off" placeholder="Variant cover"></label>
            <label class="form-field"><span>Status</span><select name="status"><option value="pull" ${(pre.status || 'pull') === 'pull' ? 'selected' : ''}>On pull</option><option value="preordered" ${pre.status === 'preordered' ? 'selected' : ''}>Preordered</option><option value="watch" ${pre.status === 'watch' ? 'selected' : ''}>Watch</option></select></label>
          </div>
          <div class="form-grid-2">
            <label class="form-field"><span>Release date</span><input name="releaseDate" type="date" value="${esc(pre.releaseDate || '')}"></label>
            <label class="form-field"><span>FOC date</span><input name="focDate" type="date" value="${esc(pre.focDate || '')}"></label>
          </div>
          <div class="form-grid-3">
            <label class="form-field"><span>Unit price $</span><input name="amount" type="number" inputmode="decimal" min="0" step="0.01" value="${esc(pre.amount || '')}" placeholder="optional"></label>
            <label class="form-field"><span>Price is</span><select name="priceBasis"><option value="cover" ${(pre.priceBasis || 'cover') === 'cover' ? 'selected' : ''}>Cover price</option><option value="pickup" ${pre.priceBasis === 'pickup' ? 'selected' : ''}>Pickup estimate</option></select></label>
            <label class="form-field"><span>Quantity</span><input name="quantity" type="number" inputmode="numeric" min="1" step="1" value="${esc(pre.quantity || 1)}"></label>
          </div>
          <p class="field-hint">Subscriber discount: ${esc(state.settings.store.discountPct)}% at ${esc(state.settings.store.name)}. Pickup total = unit price × quantity × ${(1 - state.settings.store.discountPct / 100).toFixed(2)}.</p>
          <label class="form-field"><span>Creator / publisher</span><input name="creator" value="${esc(pre.creator || pre.publisher || '')}"></label>
          <label class="check-field"><input name="variantWatch" type="checkbox" ${pre.variantWatch ? 'checked' : ''}><span>Flag as a variant watch (cover variant)</span></label>
          <label class="check-field"><input name="remindFoc" type="checkbox" ${pre.remindFoc ? 'checked' : ''}><span>Remind me about FOC</span></label>
          <label class="form-field"><span>Note</span><textarea name="note" rows="2" placeholder="Pickup notes…">${esc(pre.note || '')}</textarea></label>
          ${pre.barcode ? `<input type="hidden" name="barcode" value="${esc(pre.barcode)}"><p class="field-hint">Scanned code: ${esc(pre.barcode)}</p>` : ''}
          ${quickCoverPreview(ui, pre.title)}
        ` : ''}
        ${mode === 'shelf' ? `
          <label class="form-field"><span>Title <em>*</em></span><input id="quick-title-input" name="title" type="text" value="${esc(pre.title || '')}" required autocomplete="off" placeholder="e.g. Saga Vol. 1"></label>
          <div class="form-grid-2">
            <label class="form-field"><span>Status</span><select name="status"><option value="owned" ${(pre.status || 'owned') === 'owned' ? 'selected' : ''}>Owned</option><option value="arriving" ${pre.status === 'arriving' ? 'selected' : ''}>Arriving</option></select></label>
            <label class="form-field"><span>Arrival date</span><input name="arrivalDate" type="date" value="${esc(pre.arrivalDate || '')}"></label>
          </div>
          <label class="form-field"><span>Note</span><textarea name="note" rows="2" placeholder="Where it is, condition, why it's on the shelf…">${esc(pre.note || '')}</textarea></label>
          ${pre.barcode ? `<input type="hidden" name="barcode" value="${esc(pre.barcode)}"><p class="field-hint">Scanned code: ${esc(pre.barcode)}</p>` : ''}
          ${quickCoverPreview(ui, pre.title)}
        ` : ''}
        <div class="lookup-box" aria-label="Find it online"><label class="form-field"><span>UPC (optional)</span><input id="lookup-upc" type="text" inputmode="numeric" autocomplete="off" placeholder="Enter barcode digits"></label><p class="field-hint"><strong>Find it online</strong> — type a title/UPC, look it up, confirm before adding. Issue One checks behind the scenes and fills in what it finds.</p><div class="lookup-links"><button type="button" class="btn btn-ghost btn-sm" data-action="lookup-title">Look up cover &amp; details</button></div><p class="field-hint" id="lookup-status" role="status" aria-live="polite"></p></div><div class="sheet-actions">
          <button type="button" class="btn btn-ghost" data-action="close-quick">Cancel</button>
          <button type="submit" class="btn btn-primary">${icon('plus')} ${mode === 'pull' ? 'Add to pull list' : mode === 'shelf' ? 'Add to shelf' : 'Add run'}</button>
        </div>
        <p class="field-hint">Covers are resized and kept on this device. Existing check-offs, ratings and notes are never overwritten.</p>
      </form>
    </section>
  </div>`;
}

function inferCategoryForTemplate(text) {
  const s = String(text || '').toLowerCase();
  if (/\b(marvel|x-men|avengers|spider|fantastic four|black panther|doom|secret warriors|hulk|thor|wolverine|daredevil)\b/.test(s)) return 'Marvel';
  if (/\b(dc|batman|superman|static|vixen|wonder woman|flash|green lantern|justice league|nightwing)\b/.test(s)) return 'DC';
  return 'Indie';
}

export function dataHTML(state, ui) {
  const d = ui.data || {};
  const b = state.catalogBaseline;
  const sortedRuns = state.runs.length;
  const issueRows = state.runs.reduce((n, r) => n + (r.issues?.length || 0), 0);
  const merge = d.mergePreview;
  const saved = state.meta?.updatedAt ? formatDateTime(state.meta.updatedAt) : 'just now';
  return `<div class="sheet-layer" data-overlay="data">
    <div class="sheet-backdrop" data-action="close-data"></div>
    <section class="sheet data-sheet" role="dialog" aria-modal="true" aria-labelledby="data-title">
      <header class="sheet-head"><div><p class="eyebrow">Local-first</p><h2 id="data-title">Data &amp; sync</h2></div><button type="button" class="icon-btn" data-action="close-data" aria-label="Close data and sync">${icon('x')}</button></header>
      <div class="data-status">
        <div class="status-row"><span class="signal-dot" aria-hidden="true"></span><span>Saved on this device${saved ? ` · ${esc(saved)}` : ''}</span></div>
        <div class="status-row"><span>Device</span><code>${esc(state.sync?.deviceId || 'not set')}</code></div>
        <div class="status-row"><span>Loaded now</span><span>${state.runs.length} runs · ${issueRows} issue rows · ${state.pullItems.length} pull items · ${physicalRuns(state).length + (state.physicalTbr?.items?.length || 0)} physical TBR books</span></div>
        ${ui.storageError ? `<div class="form-error" role="alert">${icon('alert')} Storage is full or blocked, so the latest change may not persist after reload. Export a backup now.</div>` : ''}
        ${ui.loadError ? `<div class="form-error" role="alert">${icon('alert')} The saved data was unreadable, so the known snapshot opened. An unreadable copy was kept in local storage.</div>` : ''}
      </div>
      <section class="data-section sync-section" aria-labelledby="sync-title">
        <h3 class="drawer-label" id="sync-title">Sync</h3>
        <p class="field-hint">Replace this device's library, pull list and TBR with the latest published blank starter data (reset).</p>
        <div class="data-actions"><button type="button" class="btn btn-primary" data-action="sync-replace">${icon('sync')} Sync</button>
        ${d.backupAt ? `<button type="button" class="btn btn-ghost" data-action="sync-undo">Undo last sync</button><span class="field-hint">Backup: ${esc(d.backupAt)}</span>` : ''}</div>
        <p class="field-hint">${d.lastSync ? 'Last synced: ' + esc(d.lastSync) : 'Never synced on this device'}</p>
        ${d.syncReport ? `<p role="status">${esc(d.syncReport)}</p>` : ''}
      </section>
      <section class="data-section cover-search-section" aria-labelledby="covers-title">
        <h3 class="drawer-label" id="covers-title">Covers</h3>
        <p class="field-hint">Find missing covers by searching public cover sources. Existing covers are never replaced.</p>
        <div class="data-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="find-missing-covers" ${ui.covers?.running ? 'disabled' : ''}>Find missing covers</button>
          ${ui.covers?.running ? '<button type="button" class="btn btn-ghost btn-sm" data-action="cancel-cover-search">Cancel</button>' : ''}
        </div>
        <div role="status" aria-live="polite">${ui.covers?.progress ? `<p>${esc(ui.covers.progress)}</p>` : ''}
          ${ui.covers?.report ? `<p>${esc(ui.covers.report)}</p>` : ''}
        </div>
        ${(ui.covers?.errors || []).map(e => `<p class="field-hint">${esc(e)}</p>`).join('')}
        ${(ui.covers?.pending || []).map((p, i) => `<article class="cover-confirm"><div><strong>${esc(p.item.title)}</strong>
          ${(p.candidates || []).map((c,j) => `<div class="cover-option"><img src="${esc(c.cover)}" alt="" loading="lazy">
          <p>${esc([c.title,c.seriesCover ? 'Series cover' : '',c.publisher,c.source].filter(Boolean).join(' · '))}</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="cover-use" data-index="${i}" data-candidate="${j}">Use</button></div>`).join('')}
          <button type="button" class="btn btn-ghost btn-sm" data-action="cover-skip" data-index="${i}">Skip</button></div></article>`).join('')}
      </section>
      <section class="data-section" aria-labelledby="baseline-title">
        <div class="section-head section-head-tight"><p class="eyebrow">Never lowered by a merge</p><h3 class="section-title section-title-sm" id="baseline-title">Legacy snapshot preserved</h3></div>
        <div class="baseline-grid">
          <div><strong>${esc(b.runs)}</strong><span>runs</span></div>
          <div><strong>${esc(b.issueRows)}</strong><span>issue rows</span></div>
          <div><strong>${esc(b.pullItems)}</strong><span>pull items</span></div>
          <div><strong>${esc(b.physicalTbr)}</strong><span>physical TBR</span></div>
          <div><strong>${esc(b.threeW3mEntries)}</strong><span>Trial entries</span></div>
        </div>
        <p class="field-hint">Source: ${esc(b.source)}. These totals are this device's baseline and are never lowered by a merge.</p>
      </section>
      <section class="data-section" aria-labelledby="backup-title">
        <h3 class="drawer-label" id="backup-title">Backup &amp; move between devices</h3>
        <div class="data-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="export-data">${icon('download')} Back up to iCloud / Drive</button>
          <label class="btn btn-ghost btn-sm file-btn">${icon('upload')} Restore backup<input type="file" accept="application/json,.json,text/plain" data-import-file></label>
          <button type="button" class="btn btn-ghost btn-sm" data-action="copy-merge">${icon('copy')} Copy merge code</button>
        </div>
        <p class="field-hint">One-tap backup includes library, pull, TBR, your uploaded panels and reader progress (reader book files stay on this device). On iPhone choose <strong>Save to Files → iCloud Drive</strong>; on Android choose <strong>Drive</strong>. Restore picks the file back from iCloud Drive, Drive or Files and merges — local check-offs always win, nothing is overwritten.${d.lastBackup ? ` Last backup: ${esc(d.lastBackup)}.` : ''}</p>
      </section>
      <section class="data-section" aria-labelledby="import-title">
        <h3 class="drawer-label" id="import-title">Import &amp; merge safely</h3>
        <div class="import-row">
          <label class="btn btn-ghost btn-sm file-btn">${icon('upload')} Choose JSON backup<input type="file" accept="application/json,.json,text/plain" data-import-file></label>
          <span class="field-hint">Reads Issue One backup files (new envelope or old JSON).</span>
        </div>
        <label class="form-field"><span>Or paste a merge code / backup JSON</span><textarea id="merge-text" rows="3" placeholder="Paste JSON here…">${esc(d.mergeText || '')}</textarea></label>
        <div class="data-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-action="preview-merge">${icon('sync')} Preview merge</button>
          ${merge ? `<button type="button" class="btn btn-primary btn-sm" data-action="apply-merge">${icon('check')} Apply safe merge</button><button type="button" class="btn btn-ghost btn-sm" data-action="discard-merge">Discard</button>` : ''}
        </div>
        ${d.error ? `<p class="form-error" role="alert">${icon('alert')} ${esc(d.error)}</p>` : ''}
        ${merge ? `<div class="merge-preview" role="status"><p class="eyebrow">Merge preview</p><h4>Local check-offs, ratings, notes and archive decisions win.</h4><ul>
          <li>${merge.runsAdded} run${merge.runsAdded === 1 ? '' : 's'} added · ${merge.runsUpdated} updated</li>
          <li>${merge.issuesAdded} issue row${merge.issuesAdded === 1 ? '' : 's'} added · ${merge.issuesPreserved} local check-off${merge.issuesPreserved === 1 ? '' : 's'} preserved</li>
          <li>${merge.pullsAdded} pull item${merge.pullsAdded === 1 ? '' : 's'} added · ${merge.pullsUpdated} updated</li>
          <li>${merge.shelfAdded} shelf book${merge.shelfAdded === 1 ? '' : 's'} added · ${merge.shelfUpdated} updated</li>
          <li>${merge.panelsAdded || 0} panel${(merge.panelsAdded || 0) === 1 ? '' : 's'} added · ${merge.progressCount || 0} reader progress entr${(merge.progressCount || 0) === 1 ? 'y' : 'ies'} (max page wins)</li>
        </ul>
        ${Array.isArray(merge.changes) ? (merge.changes.length ? `<div class="merge-changes" role="list" aria-label="Row-by-row merge preview">
          <p class="eyebrow">Row by row</p>
          ${merge.changes.slice(0, 120).map((c) => `<div class="merge-change" role="listitem"><span class="status-tag merge-${esc(c.effect)}">${c.effect === 'add' ? 'Add' : c.effect === 'fill' ? 'Fill' : 'Keep'}</span><div><strong>${esc(c.label)}</strong><span>${esc(c.detail)}</span></div></div>`).join('')}
          ${merge.changes.length > 120 ? `<p class="field-hint">+${merge.changes.length - 120} more rows — applying the merge completes all of them.</p>` : ''}
        </div>` : '<p class="field-hint">No row-level changes — local data already covers every row in this backup.</p>') : ''}
        </div>` : ''}
      </section>
      <p class="field-hint">Sync rule: remote never overwrites a local check-off, rating, note or archive decision. Missing local fields are filled from remote; new remote runs and items are added. A merge can be undone once with Undo.</p>
    </section>
  </div>`;
}

export function scanHTML(state, ui) {
  const s = ui.scan || { mode: 'cover', status: 'idle', message: '', busy: false };
  const modeLabel = s.mode === 'upc' ? 'UPC' : s.mode === 'spine' ? 'Spine' : 'Cover';
  const statusText = s.message || (s.status === 'starting' ? 'Starting camera…' : s.status === 'ready' ? 'Camera ready.' : 'Camera is off. Tap Start camera or choose a photo.');
  return `<div class="sheet-layer" data-overlay="scan">
    <div class="sheet-backdrop" data-action="close-scan"></div>
    <section class="sheet scan-sheet" role="dialog" aria-modal="true" aria-labelledby="scan-title">
      <header class="sheet-head"><div><p class="eyebrow">Camera · auto-categorize</p><h2 id="scan-title">Scan to add</h2></div><button type="button" class="icon-btn" data-action="close-scan" aria-label="Close scanner">${icon('x')}</button></header>
      <div class="seg-tabs" role="tablist" aria-label="Scan type">
        <button type="button" role="tab" class="seg-tab ${s.mode === 'cover' ? 'is-active' : ''}" data-action="scan-mode" data-mode="cover" aria-selected="${s.mode === 'cover'}">Cover</button>
        <button type="button" role="tab" class="seg-tab ${s.mode === 'upc' ? 'is-active' : ''}" data-action="scan-mode" data-mode="upc" aria-selected="${s.mode === 'upc'}">UPC</button>
        <button type="button" role="tab" class="seg-tab ${s.mode === 'spine' ? 'is-active' : ''}" data-action="scan-mode" data-mode="spine" aria-selected="${s.mode === 'spine'}">Spine</button>
      </div>
      <div class="camera-frame ${s.status === 'error' ? 'has-error' : ''}">
        <video id="scan-video" class="scan-video" playsinline muted aria-label="Camera preview for scanning a comic ${esc(modeLabel.toLowerCase())}"></video>
        <div class="scan-reticle" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
        <div class="scan-status" id="scan-status" role="status" aria-live="polite">${esc(statusText)}</div>
      </div>
      <div class="scan-actions">
        <button type="button" class="btn btn-primary btn-sm" data-action="scan-start">${icon('camera')} Start camera</button>
        <button type="button" class="btn btn-ghost btn-sm" data-action="scan-capture" ${s.status === 'ready' ? '' : 'disabled'}>${icon('scan')} Capture</button>
        <label class="btn btn-ghost btn-sm file-btn">${icon('image')} Take photo<input type="file" accept="image/*" capture="environment" data-scan-photo></label>
      </div>
      <div class="lookup-box"><label class="form-field"><span>Enter UPC or ISBN</span><input id="scan-upc" inputmode="numeric" placeholder="12, 13 or 17 digits"></label><button type="button" class="btn btn-ghost btn-sm" data-action="scan-lookup">Look up UPC</button></div>
      <div class="scan-tips">
        <p><strong>${esc(modeLabel)} mode.</strong> ${s.mode === 'cover' ? 'Center the cover; if the browser can read on-device text we prefill the title and category, otherwise review the photo in Quick add.' : s.mode === 'spine' ? 'Center the spine; the captured photo is saved as a cover candidate for the physical shelf.' : 'Point at the UPC barcode and hold steady. Capture or choose a photo if needed, or enter the digits below.'}</p>
        <p class="field-hint">Cover → collection · UPC → pull list · Spine → physical shelf. Camera needs permission; photos are processed on this device.</p>
      </div>
    </section>
  </div>`;
}

export function confirmHTML(ui) {
  const c = ui.confirm;
  if (!c) return '';
  return `<div class="modal-layer" data-overlay="confirm">
    <div class="modal-backdrop" data-action="confirm-cancel"></div>
    <div class="modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body">
      <p class="eyebrow">${esc(c.eyebrow || 'Confirm')}</p>
      <h2 id="confirm-title">${esc(c.title || 'Are you sure?')}</h2>
      <p id="confirm-body">${esc(c.body || '')}</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-action="confirm-cancel">Cancel</button>
        <button type="button" class="btn ${c.danger === false ? 'btn-primary' : 'btn-danger'}" data-action="confirm-ok">${esc(c.label || 'Confirm')}</button>
      </div>
    </div>
  </div>`;
}

export function notificationsHTML(state) {
  const summary = computePullSummary(state);
  const pulls = (state.pullItems || [])
    .filter((p) => !p.archived)
    .slice()
    .sort((a, b) => String(a.releaseDate || '9999').localeCompare(String(b.releaseDate || '9999')));
  const arriving = physicalRuns(state).filter((r) => !r.archived && shelfStatusOfRun(r) === 'arriving');
  const focRows = summary.focItems.map((x) => `<a class="notify-row" href="#pull">
    <span class="notify-icon">${icon('bell')}</span>
    <span class="notify-main"><strong>${esc(x.item.title)}${x.item.issueLabel ? ` ${esc(x.item.issueLabel)}` : ''}</strong><small>FOC ${x.days < 0 ? `${Math.abs(x.days)} day${Math.abs(x.days) === 1 ? '' : 's'} overdue` : x.days === 0 ? 'today' : `in ${x.days} day${x.days === 1 ? '' : 's'}`}</small></span>
  </a>`);
  const pullRows = pulls.map((p) => `<a class="notify-row" href="#pull">
    <span class="notify-icon">${icon('calendar')}</span>
    <span class="notify-main"><strong>${esc(p.title)}${p.issueLabel ? ` ${esc(p.issueLabel)}` : ''}</strong><small>${esc(statusTextForBell(p))}${p.releaseDate ? ` · ${esc(formatDate(p.releaseDate))} (${esc(formatRelativeDay(p.releaseDate))})` : ''}</small></span>
  </a>`);
  const arrivingRows = arriving.map((r) => `<a class="notify-row" href="#shelf">
    <span class="notify-icon">${icon('clock')}</span>
    <span class="notify-main"><strong>${esc(r.title)}</strong><small>Physical TBR · arriving${r.note ? ` · ${esc(r.note)}` : ''}</small></span>
  </a>`);
  const rows = [...focRows, ...arrivingRows, ...pullRows].slice(0, 12);
  return `<div class="sheet-layer" data-overlay="notify">
    <div class="sheet-backdrop" data-action="close-notifications"></div>
    <section class="sheet notify-sheet" role="dialog" aria-modal="true" aria-labelledby="notify-title">
      <header class="sheet-head"><div><p class="eyebrow">Reminders</p><h2 id="notify-title">Notifications</h2></div><button type="button" class="icon-btn" data-action="close-notifications" aria-label="Close notifications">${icon('x')}</button></header>
      <div class="notify-list">
        ${rows.length ? rows.join('') : `<div class="info-strip">${icon('bell')}<span>No FOC reminders, arriving books or active pull items right now.</span></div>`}
      </div>
      <p class="field-hint">FOC dates, preorders and arriving books are read from the data on this device. Nothing is sent to a server.</p>
    </section>
  </div>`;
}

function statusTextForBell(p) {
  if (p.status === 'preordered') return 'Preordered';
  if (p.status === 'watch') return 'Watching';
  return 'On pull';
}

export function overlayHTML(state, ui) {
  if (ui.overlay?.type === 'drawer') return drawerHTML(state, ui.overlay.runId);
  if (ui.overlay?.type === 'quick') return quickAddHTML(state, ui);
  if (ui.overlay?.type === 'data') return dataHTML(state, ui);
  if (ui.overlay?.type === 'scan') return scanHTML(state, ui);
  if (ui.overlay?.type === 'notify') return notificationsHTML(state);
  if (ui.overlay?.type === 'confirm') return confirmHTML(ui);
  return '';
}
