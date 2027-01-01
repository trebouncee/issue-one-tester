// Data model, seed snapshot and pure selectors for Issue One.
// Everything the UI shows is derived from this state; nothing is invented at render time.


export const SCHEMA_VERSION = 2;
export const APP_NAME = 'Issue One';

export const CATEGORIES = ['Marvel', 'DC', 'Indie'];

export const LANES = {
  now: { label: 'Now Reading', short: 'Now' },
  next: { label: 'Up Next', short: 'Next' },
  side: { label: 'Side Lane', short: 'Side' },
  finished: { label: 'Finished', short: 'Finished' }
};
export const LANE_KEYS = Object.keys(LANES);

const DAY_MS = 86400000;

export function createId(prefix = 'id') {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return `${prefix}-${c.randomUUID().slice(0, 8)}`;
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function nowISO() {
  return new Date().toISOString();
}

function clone(v) {
  if (typeof structuredClone === 'function') return structuredClone(v);
  return JSON.parse(JSON.stringify(v));
}

function fieldStamp(initial = 0) {
  return { lane: initial, rating: initial, note: initial, archived: initial };
}

function makeIssue(runId, number, opts = {}) {
  const done = Boolean(opts.done);
  return {
    id: `${runId}-i${number}`,
    number,
    label: opts.label || null,
    done,
    doneAt: opts.doneAt || null,
    doneUpdatedAt: opts.doneUpdatedAt || 0,
    rating: opts.rating ?? null,
    note: opts.note || '',
    legacy: done && !opts.doneAt,
    updatedAt: opts.updatedAt || 0
  };
}

function makeNumberedIssues(runId, count, doneUpTo = 0, start = 1) {
  const out = [];
  for (let n = start; n < start + count; n += 1) {
    out.push(makeIssue(runId, n, { done: n < start + doneUpTo }));
  }
  return out;
}

export function createSeedState() {
  const now = nowISO();
  return { schemaVersion: SCHEMA_VERSION, app: APP_NAME, runs: [], sequences: [], pullItems: [],
    physicalTbr: { legacyCount: 0, legacyLabel: '', items: [] },
    settings: { readerName: '', store: { name: 'My comic shop', city: '', discountPct: 0, subscriber: false }, trial: null },
    catalogBaseline: { runs: 0, issueRows: 0, pullItems: 0, physicalTbr: 0, threeW3mEntries: 0, source: 'Blank tester seed' },
    sync: { deviceId: null, lastMergedAt: null }, extra: {}, meta: { createdAt: now, updatedAt: now } };
}

// ---------- Date helpers (local calendar days, never UTC-shifted) ----------

export function parseDateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value) ? null : new Date(value.getFullYear(), value.getMonth(), value.getDate());
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return isNaN(d) ? null : d;
  }
  const d = new Date(value);
  if (isNaN(d)) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function toDateKey(value) {
  const d = parseDateOnly(value);
  if (!d) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(value, delta) {
  const d = parseDateOnly(value);
  if (!d) return null;
  d.setDate(d.getDate() + delta);
  return d;
}

export function dayNumber(dateKey) {
  const d = parseDateOnly(dateKey);
  if (!d) return NaN;
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}

export function daysUntil(value, now = new Date()) {
  const target = parseDateOnly(value);
  if (!target) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.UTC(target.getFullYear(), target.getMonth(), target.getDate()) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / DAY_MS);
}

export function formatDate(value, opts = {}) {
  const d = parseDateOnly(value);
  if (!d) return 'Date not recorded';
  const base = { month: 'short', day: 'numeric' };
  if (opts.year !== false && d.getFullYear() !== new Date().getFullYear()) base.year = 'numeric';
  if (opts.year === true) base.year = 'numeric';
  return d.toLocaleDateString(undefined, base);
}

export function formatDateTime(value) {
  const d = value ? new Date(value) : null;
  if (!d || isNaN(d)) return '';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function formatRelativeDay(value, now = new Date()) {
  const days = daysUntil(value, now);
  if (days === null) return '';
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  if (days > 0) return `in ${days} days`;
  return `${Math.abs(days)} days ago`;
}

export function formatTimestampShort(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

// ---------- Category inference (used by scan + quick add, never to overwrite a user's choice) ----------

export function inferCategory(text = '') {
  const s = String(text).toLowerCase();
  const dc = /\b(dc|batman|superman|wonder woman|static|vixen|flash|green lantern|justice league|wonder girl|teen titans|nightwing|harley quinn|aquaman|shazam)\b/;
  const marvel = /\b(marvel|x-men|avengers|spider-man|spiderman|fantastic four|black panther|doom|secret warriors|hulk|thor|captain america|iron man|wolverine|daredevil|venom|deadpool|miles morales|avengers vs)\b/;
  const indie = /\b(image|boom|dark horse|idw|oni press|invincible|saga|something is killing|radiant black)\b/;
  if (marvel.test(s)) return 'Marvel';
  if (dc.test(s)) return 'DC';
  if (indie.test(s)) return 'Indie';
  return 'Indie';
}

export function normalizeCategory(value, fallbackText = '') {
  const s = String(value || '').toLowerCase();
  if (s.includes('marvel')) return 'Marvel';
  if (s === 'dc' || s.includes('dc comics')) return 'DC';
  if (s.includes('indie') || s.includes('image') || s.includes('boom') || s.includes('dark horse')) return 'Indie';
  return inferCategory(fallbackText);
}

export function normalizeLane(value) {
  const s = String(value || '').toLowerCase().replace(/[_-]+/g, ' ').trim();
  if (['now', 'now reading', 'reading', 'current', 'currently reading'].includes(s)) return 'now';
  if (['next', 'up next', 'upnext', 'plan', 'planned'].includes(s)) return 'next';
  if (['side', 'side lane', 'sidelane', 'side reading'].includes(s)) return 'side';
  if (['finished', 'done', 'complete', 'completed', 'archive', 'archived'].includes(s)) return 'finished';
  return 'next';
}

const LEGACY_COVER_ALIASES = {
};

export function sanitizeCoverUrl(url) {
  if (!url) return '';
  let s = String(url).trim();
  if (LEGACY_COVER_ALIASES[s]) s = LEGACY_COVER_ALIASES[s];
  if (/^(assets\/|data:image\/|blob:|https?:\/\/)/i.test(s)) return s;
  return '';
}

// ---------- Selectors ----------

export function getRun(state, id) {
  return state.runs.find((r) => r.id === id) || null;
}

export function getPull(state, id) {
  return state.pullItems.find((p) => p.id === id) || null;
}

export function getShelfItem(state, id) {
  return state.physicalTbr.items.find((i) => i.id === id) || null;
}

export function activeRuns(state) {
  return state.runs.filter((r) => !r.archived);
}

export function archivedRuns(state) {
  return state.runs.filter((r) => r.archived);
}

export function runsByLane(state, lane) {
  return state.runs.filter((r) => !r.archived && r.lane === lane);
}

export function issueLabel(issue) {
  if (!issue) return '';
  if (issue.title) return issue.title;
  if (issue.label) return issue.label;
  return issue.number !== '' && issue.number !== undefined && issue.number !== null ? `#${issue.number}` : '';
}

export function childIssues(run, parentId) {
  return (run?.issues || []).filter((i) => i.parentId === parentId);
}

// Imported backups can store volume / arc headers beside their child issue rows. Progress and
// "next issue" always count the child issue rows when a run has them; a flat run counts all rows.
export function countedIssues(run) {
  const issues = run?.issues || [];
  const children = issues.filter((i) => i.parentId);
  return children.length ? children : issues;
}

export function isPhysicalRun(run) {
  return run?.tab === 'Physical TBR' || run?.format === 'Physical';
}

export function physicalRuns(state, includeArchived = true) {
  return (state.runs || []).filter((r) => isPhysicalRun(r) && (includeArchived || !r.archived));
}

export function shelfStatusOfRun(run) {
  const hay = `${run?.ownershipLabel || ''} ${run?.source || ''} ${run?.note || ''}`.toLowerCase();
  if (hay.includes('arriving') || hay.includes('preorder') || hay.includes('in transit')) return 'arriving';
  return 'owned';
}

export function linkedRuns(state, run) {
  if (!run?.linkGroup) return [];
  return (state.runs || []).filter((r) => r.id !== run.id && r.linkGroup === run.linkGroup);
}

function issueUnitKey(issue) {
  const num = String(issue?.number ?? '').trim();
  if (num) return `n:${num.replace(/\s+/g, '').toLowerCase()}`;
  return `t:${String(issue?.title || '').trim().toLowerCase()}`;
}

export function combinedGroupProgress(state, group, runsOverride = null) {
  const members = (runsOverride || state.runs || []).filter((r) => r.linkGroup === group);
  const map = new Map();
  for (const run of members) {
    for (const issue of countedIssues(run)) {
      const key = issueUnitKey(issue);
      const prev = map.get(key);
      if (!prev) {
        map.set(key, { key, done: Boolean(issue.done), title: issueLabel(issue), number: String(issue.number || ''), runId: run.id });
      } else if (issue.done) {
        prev.done = true;
        if (!prev.title) prev.title = issueLabel(issue);
      }
    }
  }
  const units = [...map.values()].sort((a, b) => {
    const na = parseFloat(a.number);
    const nb = parseFloat(b.number);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return String(a.title).localeCompare(String(b.title));
  });
  const total = units.length;
  const done = units.filter((u) => u.done).length;
  const next = units.find((u) => !u.done) || null;
  const nextLabel = next ? (next.number ? `#${next.number}` : next.title) : '';
  return {
    total,
    done,
    percent: total ? Math.round((done / total) * 100) : 0,
    complete: total > 0 && done >= total,
    label: total ? `${done} / ${total}` : 'Not tracked',
    next,
    nextLabel,
    members,
    units
  };
}

export function progressEntities(state, runsOverride = null) {
  const runs = runsOverride || activeRuns(state);
  const seenGroups = new Set();
  const out = [];
  for (const run of runs) {
    if (run.linkGroup) {
      if (seenGroups.has(run.linkGroup)) continue;
      const members = runs.filter((r) => r.linkGroup === run.linkGroup);
      if (members.length > 1) {
        seenGroups.add(run.linkGroup);
        const primary = members.slice().sort((a, b) => countedIssues(b).length - countedIssues(a).length || a.title.localeCompare(b.title))[0];
        const progress = combinedGroupProgress(state, run.linkGroup, runs);
        out.push({
          key: `linked-${run.linkGroup}`,
          kind: 'group',
          id: run.linkGroup,
          title: primary.title,
          primary,
          members,
          progress,
          lane: primary.lane,
          complete: progress.complete,
          nextLabel: progress.nextLabel ? `next ${progress.nextLabel}` : ''
        });
        continue;
      }
    }
    const p = runProgress(run);
    const next = getNextIssue(run);
    out.push({
      key: run.id,
      kind: 'run',
      id: run.id,
      title: run.title,
      primary: run,
      members: [run],
      progress: p,
      lane: run.lane,
      complete: p.complete,
      nextLabel: next ? `next ${issueLabel(next)}` : ''
    });
  }
  return out;
}

function linkTitleTokens(title) {
  const stop = new Set(['vols', 'volume', 'compendium', 'edition', 'collector', 'collection', 'year', 'part', 'book', 'deluxe', 'complete', 'omnibus', 'premier', 'marvel', 'comics', 'comic', 'absolute', 'worlds', 'finest', 'leads', 'lead', 'one']);
  return String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(/\s+/).filter((t) => t.length >= 4 && !stop.has(t));
}

export function linkCandidates(state, run) {
  if (!run) return [];
  const mine = new Set(linkTitleTokens(run.title));
  if (!mine.size) return [];
  return (state.runs || [])
    .filter((r) => r.id !== run.id && r.category === run.category && (!run.linkGroup || r.linkGroup !== run.linkGroup))
    .filter((r) => {
      const theirs = new Set(linkTitleTokens(r.title));
      if (!theirs.size) return false;
      const shared = [...mine].filter((t) => theirs.has(t)).length;
      return shared >= Math.min(2, mine.size, theirs.size);
    })
    .slice(0, 12);
}

function allIssueUnits(runs) {
  const map = new Map();
  for (const run of runs || []) {
    const group = run.linkGroup || run.id;
    countedIssues(run).forEach((issue, idx) => {
      const key = run.linkGroup ? `${group}|${issueUnitKey(issue)}` : `${group}|${idx}|${issueUnitKey(issue)}`;
      let unit = map.get(key);
      if (!unit) {
        unit = { done: false, doneAt: null, title: issueLabel(issue), runId: run.id, runTitle: run.title, issue };
        map.set(key, unit);
      }
      if (issue.done) {
        unit.done = true;
        if (issue.doneAt) {
          const t = new Date(issue.doneAt).getTime();
          if (Number.isFinite(t) && (!unit.doneAt || t < new Date(unit.doneAt).getTime())) unit.doneAt = issue.doneAt;
        }
      }
    });
  }
  return [...map.values()];
}

export function getNextIssue(run) {
  if (!run || run.archived) return null;
  if (run.lane === 'finished') return null;
  const counted = countedIssues(run);
  if (!counted.length) return null;
  const override = String(run.nextIssueLabel || '').trim().toLowerCase();
  if (override) {
    const matched = counted.find((i) => !i.done && (issueLabel(i).toLowerCase() === override || issueLabel(i).toLowerCase().endsWith(override)));
    if (matched) return matched;
  }
  return counted.find((i) => !i.done) || null;
}

export function runProgress(run) {
  const counted = countedIssues(run);
  const issues = counted;
  const done = issues.filter((i) => i.done).length;
  let total = issues.length;
  if (!total && typeof run?.totalIssues === 'number' && run.totalIssues > 0) total = run.totalIssues;
  if (run?.progressMode === 'complete' && total === 0) {
    return { complete: true, unknown: false, done: 0, total: null, hasIssues: false, percent: 100, label: 'Complete run' };
  }
  if (run?.progressMode === 'complete') {
    const allDone = issues.length === 0 || done === issues.length;
    if (allDone) {
      return {
        complete: true,
        unknown: false,
        done,
        total,
        hasIssues: issues.length > 0,
        percent: 100,
        label: issues.length ? `Complete · ${done} checked` : 'Complete run'
      };
    }
  }
  if (!total) {
    return { complete: false, unknown: true, done: 0, total: null, hasIssues: false, percent: 0, label: 'Not tracked yet' };
  }
  const complete = done >= total && total > 0;
  return {
    complete,
    unknown: false,
    done,
    total,
    hasIssues: issues.length > 0,
    percent: Math.min(100, Math.round((done / total) * 100)),
    label: `${done} / ${total}`
  };
}

export function nextMainRun(state) {
  const main = state.runs
    .filter((r) => !r.archived && r.mainLine && r.lane !== 'finished' && !runProgress(r).complete && getNextIssue(r))
    .sort((a, b) => (a.sequenceOrder || 0) - (b.sequenceOrder || 0) || a.title.localeCompare(b.title))[0];
  if (main) return main;

  // Walk the sequence spine: the next run unlocks only after every earlier run on the spine is finished.
  for (const seq of state.sequences || []) {
    let priorComplete = true;
    for (const item of seq.items || []) {
      if (item.kind !== 'run') continue;
      const run = getRun(state, item.runId);
      if (!run || run.archived) { priorComplete = false; continue; }
      const p = runProgress(run);
      const finished = run.lane === 'finished' || p.complete;
      if (priorComplete && !finished && getNextIssue(run)) return run;
      if (!finished) priorComplete = false;
    }
  }

  const fallback = state.runs
    .filter((r) => !r.archived && r.lane === 'now' && !runProgress(r).complete && getNextIssue(r))
    .sort((a, b) => (a.queueOrder || 0) - (b.queueOrder || 0) || (a.sequenceOrder || 0) - (b.sequenceOrder || 0) || a.title.localeCompare(b.title));
  return fallback[0] || null;
}

export function nextPlannedSequenceItem(state) {
  for (const seq of state.sequences || []) {
    let priorComplete = true;
    for (const item of seq.items || []) {
      if (item.kind === 'run') {
        const run = getRun(state, item.runId);
        const p = run ? runProgress(run) : null;
        const finished = run && !run.archived && (run.lane === 'finished' || p?.complete);
        if (!finished) priorComplete = false;
      } else if (item.kind === 'planned' && priorComplete) {
        return { sequence: seq, item };
      }
    }
  }
  return null;
}

export function sideLaneRuns(state) {
  return state.runs
    .filter((r) => !r.archived && r.lane === 'side' && !runProgress(r).complete && getNextIssue(r))
    .sort((a, b) => (a.queueOrder || 0) - (b.queueOrder || 0) || (a.sequenceOrder || 0) - (b.sequenceOrder || 0) || a.title.localeCompare(b.title));
}

export function upNextRuns(state) {
  return state.runs
    .filter((r) => !r.archived && r.lane === 'next' && !runProgress(r).complete)
    .sort((a, b) => (a.queueOrder || 0) - (b.queueOrder || 0) || a.title.localeCompare(b.title));
}

export function finishedRuns(state) {
  return state.runs.filter((r) => !r.archived && (r.lane === 'finished' || runProgress(r).complete));
}


// ---------- Next-read recommendations ----------
// When a run is finished, suggest what to read next in the same character /
// storyline / universe. Two layers:
//   1. Curated story paths: ordered chains, so finishing one event points at
//      the direct follow-up and the road to the next major event.
//   2. Generic matching: unread runs already in the library that share a
//      character, creator or universe, plus canonical entry points for the
//      franchise the finished run belongs to.
// Suggestions already finished, on pull or on the TBR shelf are dropped;
// unread library matches are surfaced as "already in your library" instead
// of an add button. Nothing here writes state.

const REC_PATHS = [
  {
    id: 'x-men-messiah-to-avx',
    label: 'X-Men · Messiah era → Avengers vs. X-Men',
    steps: [
      { title: 'House of M', detail: 'Event · 2005', creator: 'Brian Michael Bendis', category: 'Marvel', why: 'M-Day leaves mutantkind nearly extinct — the crisis every later X-Men story answers.', match: /house of m/ },
      { title: 'X-Men: Messiah Complex', detail: 'Event · 2007–08', creator: 'Ed Brubaker, Mike Carey, Peter David, Craig Kyle & Christopher Yost', category: 'Marvel', why: 'The first mutant birth since M-Day, and the fight over Hope begins.', match: /messiah complex/ },
      { title: 'X-Men: Messiah War', detail: 'Event · 2009', creator: 'Craig Kyle, Christopher Yost & Duane Swierczynski', category: 'Marvel', why: 'Cable and Hope in the future, with Bishop still hunting them.', match: /messiah war/ },
      { title: 'X-Men: Second Coming', detail: 'Event · 2010', creator: 'Kyle, Yost, Matt Fraction, Mike Carey & Zeb Wells', category: 'Marvel', why: 'Hope returns to the present. The Messiah trilogy closes — and the Five Lights ignite.', match: /second coming/ },
      { title: 'Generation Hope', detail: '#1–17 · 2010–12', creator: 'Kieron Gillen', category: 'Marvel', why: 'Direct follow-up: Hope leads the Five Lights, the first new mutants born after Second Coming.', match: /generation hope/ },
      { title: 'Uncanny X-Men: The Five Lights / Quarantine', detail: 'Uncanny X-Men #526–534 · 2010–11', creator: 'Matt Fraction & Kieron Gillen', category: 'Marvel', why: 'The main X-Men title in the same months: new mutants appearing, Utopia under pressure.', match: /five lights|quarantine|uncanny x-men.*52[6-9]|uncanny x-men.*53[0-4]/ },
      { title: 'X-Men: Schism', detail: 'Event · 2011', creator: 'Jason Aaron', category: 'Marvel', why: 'Cyclops and Wolverine split over what young mutants should be asked to do — Hope’s generation is the fault line.', match: /\bschism\b/ },
      { title: 'X-Men: Regenesis', detail: 'One-shot · 2011', creator: 'Kieron Gillen & Jason Aaron', category: 'Marvel', why: 'The roster split made official: who stays on Utopia, who goes back to Westchester.', match: /regenesis/ },
      { title: 'Wolverine and the X-Men', detail: '#1–18 · 2011–12', creator: 'Jason Aaron', category: 'Marvel', why: 'Wolverine’s school reopens. Read alongside Uncanny for the full Regenesis picture.', match: /wolverine and the x-men/ },
      { title: 'Uncanny X-Men (2011)', detail: '#1–20 · 2011–12', creator: 'Kieron Gillen', category: 'Marvel', why: 'Cyclops’ Extinction Team on Utopia, hardening toward the Phoenix’s return.', match: /uncanny x-men.*2011|extinction team/ },
      { title: 'Avengers: X-Sanction', detail: '#1–4 · 2011–12', creator: 'Jeph Loeb & Ed McGuinness', category: 'Marvel', why: 'Cable returns with a warning about Hope. The direct prelude to Avengers vs. X-Men.', match: /x-sanction/ },
      { title: 'Avengers vs. X-Men', detail: 'Event · 2012', creator: 'Bendis, Aaron, Brubaker, Fraction & Hickman', category: 'Marvel', why: 'The Phoenix comes for Hope. Everything since Second Coming has been building to this.', match: /avengers vs\.? x-men|\bavx\b/ },
      { title: 'All-New X-Men', detail: '#1–15 · 2012–13', creator: 'Brian Michael Bendis', category: 'Marvel', why: 'The fallout: the original five X-Men are pulled into the present to confront what Cyclops became.', match: /all-new x-men/ },
      { title: 'Uncanny Avengers', detail: '#1–11 · 2012–13', creator: 'Rick Remender', category: 'Marvel', why: 'A unity team tries to heal the Avengers/X-Men rift AvX left behind.', match: /uncanny avengers/ }
    ]
  },
  {
    id: 'marvel-events-2004-2012',
    label: 'Marvel events · Avengers Disassembled → Siege',
    steps: [
      { title: 'Avengers Disassembled', detail: 'Event · 2004', creator: 'Brian Michael Bendis', category: 'Marvel', why: 'The Avengers break apart; the modern Marvel event era starts here.', match: /avengers disassembled|disassembled/ },
      { title: 'Civil War', detail: 'Event · 2006–07', creator: 'Mark Millar', category: 'Marvel', why: 'Registration splits the heroes — Iron Man vs. Captain America.', match: /^civil war|marvel.*civil war/ },
      { title: 'Secret Invasion', detail: 'Event · 2008', creator: 'Brian Michael Bendis', category: 'Marvel', why: 'Skrulls have replaced heroes for years. Trust no one.', match: /secret invasion/ },
      { title: 'Dark Reign / Siege', detail: 'Event · 2009–10', creator: 'Brian Michael Bendis', category: 'Marvel', why: 'Norman Osborn runs the Marvel Universe — until Asgard falls.', match: /dark reign|\bsiege\b/ },
      { title: 'Fear Itself', detail: 'Event · 2011', creator: 'Matt Fraction', category: 'Marvel', why: 'The Serpent’s hammers fall; the road from Siege to AvX.', match: /fear itself/ },
      { title: 'Avengers vs. X-Men', detail: 'Event · 2012', creator: 'Bendis, Aaron, Brubaker, Fraction & Hickman', category: 'Marvel', why: 'The Phoenix returns for Hope Summers.', match: /avengers vs\.? x-men|\bavx\b/ }
    ]
  },
  {
    id: 'batman-early',
    label: 'Batman · Year One → Knightfall',
    steps: [
      { title: 'Batman: Year One', detail: 'Batman #404–407 · 1987', creator: 'Frank Miller & David Mazzucchelli', category: 'DC', why: 'Bruce Wayne and Jim Gordon arrive in Gotham.', match: /year one/ },
      { title: 'Batman: The Long Halloween', detail: '#1–13 · 1996–97', creator: 'Jeph Loeb & Tim Sale', category: 'DC', why: 'A year of holiday murders; Harvey Dent’s fall.', match: /long halloween/ },
      { title: 'Batman: Dark Victory', detail: '#0–13 · 1999–2000', creator: 'Jeph Loeb & Tim Sale', category: 'DC', why: 'The Hangman killer, and Dick Grayson becomes Robin.', match: /dark victory/ },
      { title: 'Batman: Knightfall', detail: 'Event · 1993–94', creator: 'Chuck Dixon & Doug Moench', category: 'DC', why: 'Bane breaks the Bat.', match: /knightfall/ },
      { title: 'Batman: Hush', detail: 'Batman #608–619 · 2002–03', creator: 'Jeph Loeb & Jim Lee', category: 'DC', why: 'A mystery enemy who knows Bruce’s secrets.', match: /\bhush\b/ }
    ]
  },
  {
    id: 'dc-crisis',
    label: 'DC · Crisis line',
    steps: [
      { title: 'Crisis on Infinite Earths', detail: 'Event · 1985–86', creator: 'Marv Wolfman & George Pérez', category: 'DC', why: 'The multiverse collapses into one Earth.', match: /crisis on infinite/ },
      { title: 'Identity Crisis', detail: '#1–7 · 2004', creator: 'Brad Meltzer', category: 'DC', why: 'A murder inside the Justice League’s families.', match: /identity crisis/ },
      { title: 'Infinite Crisis', detail: 'Event · 2005–06', creator: 'Geoff Johns', category: 'DC', why: 'The heroes of the old Earth return to judge the new one.', match: /infinite crisis/ },
      { title: 'Final Crisis', detail: 'Event · 2008–09', creator: 'Grant Morrison', category: 'DC', why: 'Darkseid wins. Evil takes the Earth.', match: /final crisis/ },
      { title: 'Blackest Night', detail: 'Event · 2009–10', creator: 'Geoff Johns', category: 'DC', why: 'The dead rise across the DC Universe.', match: /blackest night/ },
      { title: 'Flashpoint', detail: 'Event · 2011', creator: 'Geoff Johns', category: 'DC', why: 'Barry Allen rewrites history — and the New 52 begins.', match: /flashpoint/ }
    ]
  },
  {
    id: 'miles-morales',
    label: 'Miles Morales · Ultimate → 616',
    steps: [
      { title: 'Ultimate Comics: Spider-Man (Miles Morales)', detail: '#1–28 · 2011–13', creator: 'Brian Michael Bendis', category: 'Marvel', why: 'Miles takes up the mask after Peter Parker’s death.', match: /ultimate.*spider-man|miles morales.*ultimate/ },
      { title: 'Miles Morales: Ultimate Spider-Man', detail: '#1–12 · 2014–15', creator: 'Brian Michael Bendis', category: 'Marvel', why: 'Miles’ world ends — Secret Wars is coming.', match: /miles morales: ultimate/ },
      { title: 'Secret Wars (2015)', detail: 'Event · 2015', creator: 'Jonathan Hickman', category: 'Marvel', why: 'The multiverse dies; Miles crosses into the main Marvel Universe.', match: /secret wars/ },
      { title: 'Spider-Man (2016)', detail: '#1–21 · 2016–17', creator: 'Brian Michael Bendis', category: 'Marvel', why: 'Miles in the 616, balancing Brooklyn and the Avengers.', match: /^spider-man \(2016\)|spider-man.*bendis.*2016/ },
      { title: 'Miles Morales: Spider-Man (2018)', detail: '#1–42 · 2018–22', creator: 'Saladin Ahmed', category: 'Marvel', why: 'Miles comes into his own as Brooklyn’s Spider-Man.', match: /miles morales: spider-man/ }
    ]
  }
];

// Canonical entry points by franchise keyword, for finished runs that are not
// on a curated path. Matched against title + tags + note.
const REC_FRANCHISES = [
  { keys: ['x-men', 'x men', 'mutant', 'wolverine', 'cyclops', 'storm', 'jean grey', 'magneto'], category: 'Marvel', picks: [
    { title: 'X-Men: God Loves, Man Kills', detail: 'Graphic novel · 1982', creator: 'Chris Claremont', why: 'The defining X-Men story about fear of mutants.' },
    { title: 'New X-Men (Grant Morrison)', detail: '#114–154 · 2001–04', creator: 'Grant Morrison', why: 'The X-Men reinvented for the 2000s.' },
    { title: 'Astonishing X-Men (Joss Whedon)', detail: '#1–24 · 2004–08', creator: 'Joss Whedon', why: 'A tight, cinematic X-Men run.' },
    { title: 'House of X / Powers of X', detail: '2019', creator: 'Jonathan Hickman', why: 'Krakoa: the modern X-Men era begins.' }
  ] },
  { keys: ['avengers', 'iron man', 'captain america', 'thor', 'hulk'], category: 'Marvel', picks: [
    { title: 'Avengers: The Korvac Saga', detail: 'Avengers #167–177 · 1978', creator: 'Jim Shooter', why: 'A classic cosmic Avengers epic.' },
    { title: 'New Avengers (2005)', detail: '#1–64 · 2005–10', creator: 'Brian Michael Bendis', why: 'The team rebuilt after Disassembled.' },
    { title: 'Avengers (Jonathan Hickman)', detail: '#1–44 · 2012–15', creator: 'Jonathan Hickman', why: '“Everything dies.” The road to Secret Wars.' }
  ] },
  { keys: ['spider-man', 'spiderman', 'peter parker'], category: 'Marvel', picks: [
    { title: 'Spider-Man: Kraven’s Last Hunt', detail: '1987', creator: 'J.M. DeMatteis', why: 'The darkest, best-regarded Spider-Man story.' },
    { title: 'Ultimate Spider-Man', detail: '#1–133 · 2000–09', creator: 'Brian Michael Bendis', why: 'Peter Parker retold for a new century.' },
    { title: 'Spider-Man: Life Story', detail: '#1–6 · 2019', creator: 'Chip Zdarsky', why: 'Peter ages in real time, decade by decade.' }
  ] },
  { keys: ['batman', 'gotham', 'joker', 'nightwing', 'robin'], category: 'DC', picks: [
    { title: 'Batman: The Killing Joke', detail: 'Graphic novel · 1988', creator: 'Alan Moore', why: 'One bad day: Joker’s origin and Barbara Gordon.' },
    { title: 'Batman: The Dark Knight Returns', detail: '#1–4 · 1986', creator: 'Frank Miller', why: 'An older Bruce Wayne comes back.' },
    { title: 'Batman (Scott Snyder)', detail: '#1–52 · 2011–16', creator: 'Scott Snyder', why: 'The Court of Owls and the New 52 Batman.' }
  ] },
  { keys: ['superman', 'krypton', 'metropolis'], category: 'DC', picks: [
    { title: 'All-Star Superman', detail: '#1–12 · 2005–08', creator: 'Grant Morrison', why: 'The definitive Superman story.' },
    { title: 'Superman: Birthright', detail: '#1–12 · 2003–04', creator: 'Mark Waid', why: 'A modern origin for Clark Kent.' },
    { title: 'Superman: For All Seasons', detail: '#1–4 · 1998', creator: 'Jeph Loeb & Tim Sale', why: 'Smallville to Metropolis, one year.' }
  ] },
  { keys: ['static', 'milestone', 'dakota'], category: 'DC', picks: [
    { title: 'Static: Season One', detail: '#1–6 · 2021–22', creator: 'Vita Ayala', why: 'Virgil Hawkins retold for a new generation.' },
    { title: 'Milestone Compendium One', detail: 'Collection', creator: 'Dwayne McDuffie et al.', why: 'The original Dakotaverse: Static, Hardware, Icon.' },
    { title: 'Icon vs. Hardware', detail: '#1–5 · 2023', creator: 'Reginald Hudlin', why: 'Milestone’s two heavyweights collide.' }
  ] },
  { keys: ['saga', 'brian k. vaughan', 'vaughan'], category: 'Indie', picks: [
    { title: 'Paper Girls', detail: '#1–30 · 2015–19', creator: 'Brian K. Vaughan', why: 'Same writer: paper girls vs. time itself.' },
    { title: 'Y: The Last Man', detail: '#1–60 · 2002–08', creator: 'Brian K. Vaughan', why: 'Every male mammal dies at once — except one.' },
    { title: 'Monstress', detail: '#1– · 2015–', creator: 'Marjorie Liu & Sana Takeda', why: 'Epic fantasy with the same “one more issue” pull.' }
  ] },
  { keys: ['invincible', 'kirkman'], category: 'Indie', picks: [
    { title: 'The Walking Dead', detail: '#1–193 · 2003–19', creator: 'Robert Kirkman', why: 'Same writer, long-form survival epic.' },
    { title: 'Radiant Black', detail: '#1– · 2021–', creator: 'Kyle Higgins', why: 'A new indie superhero universe to grow with.' },
    { title: 'Something Is Killing the Children', detail: '#1– · 2019–', creator: 'James Tynion IV', why: 'Horror with a monster-hunter lead.' }
  ] },
  { keys: ['deadly class', 'remender', 'black science', 'low'], category: 'Indie', picks: [
    { title: 'Black Science', detail: '#1–43 · 2013–19', creator: 'Rick Remender', why: 'Dimension-hopping pulp sci-fi, same writer.' },
    { title: 'Deadly Class', detail: '#1–56 · 2014–22', creator: 'Rick Remender', why: 'A school for assassins in 1987 San Francisco.' },
    { title: 'Tokyo Ghost', detail: '#1–10 · 2015–16', creator: 'Rick Remender', why: 'Tech-addicted future, one last analog place.' }
  ] }
];

function recNorm(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function recTitleMatch(a, b) {
  const na = recNorm(a);
  const nb = recNorm(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  // "Generation Hope" vs "Generation Hope Vol. 1" / "X-Men: Second Coming" vs "Second Coming"
  const core = (s) => s.replace(/\b(vol|volume|book|part|complete collection|omnibus|deluxe|edition)\b.*$/, '').trim();
  const ca = core(na);
  const cb = core(nb);
  return ca.length >= 6 && cb.length >= 6 && (ca.includes(cb) || cb.includes(ca));
}

function recHaystack(run) {
  return recNorm(`${run?.title || ''} ${(run?.tags || []).join(' ')} ${run?.note || ''} ${run?.creator || ''}`);
}

export function isFinishedRun(run) {
  return Boolean(run && !run.archived && (run.lane === 'finished' || runProgress(run).complete));
}

export function mostRecentlyFinished(state) {
  const finished = (state.runs || []).filter(isFinishedRun);
  if (!finished.length) return null;
  const stamp = (run) => Math.max(0, ...countedIssues(run).map((i) => Date.parse(i.doneAt) || 0), Date.parse(run.updatedAt) || 0);
  return finished.slice().sort((a, b) => stamp(b) - stamp(a))[0];
}

// recommendationsForRun(state, run, limit) -> { source, pathLabel, items }
// Each item: { title, detail, creator, category, why, kind, step, inLibrary }
// kind: 'path' (curated next step), 'library' (already owned, unread),
//       'franchise' (canonical entry point). inLibrary = run id when owned.
export function recommendationsForRun(state, run, limit = 6) {
  if (!run) return { source: null, pathLabel: '', items: [] };
  const runs = (state.runs || []).filter((r) => !r.archived);
  const pullTitles = (state.pullItems || []).filter((p) => !p.archived).map((p) => p.title);
  const shelfTitles = (state.physicalTbr?.items || []).map((i) => i.title);
  const ownedUnread = (title) => runs.find((r) => r.id !== run.id && !isFinishedRun(r) && recTitleMatch(r.title, title)) || null;
  const alreadyDoneOrQueued = (title) =>
    runs.some((r) => r.id !== run.id && isFinishedRun(r) && recTitleMatch(r.title, title)) ||
    pullTitles.some((t) => recTitleMatch(t, title)) ||
    shelfTitles.some((t) => recTitleMatch(t, title));

  const items = [];
  const seen = new Set([recNorm(run.title)]);
  const push = (item) => {
    const key = recNorm(item.title);
    if (!key || seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  // 1) Curated story path: everything after the finished step, in order.
  let pathLabel = '';
  const hay = recHaystack(run);
  for (const path of REC_PATHS) {
    const idx = path.steps.findIndex((s) => s.match.test(hay) || recTitleMatch(run.title, s.title));
    if (idx === -1) continue;
    pathLabel = path.label;
    path.steps.slice(idx + 1).forEach((step, i) => {
      if (alreadyDoneOrQueued(step.title)) return;
      const owned = ownedUnread(step.title);
      push({
        title: step.title, detail: step.detail, creator: step.creator || '',
        category: step.category || run.category, why: step.why,
        kind: 'path', step: i + 1, inLibrary: owned ? owned.id : null
      });
    });
    break;
  }

  // 2) Already in the library: unread runs sharing character/creator/universe.
  const franchise = REC_FRANCHISES.find((f) => f.keys.some((k) => hay.includes(recNorm(k))));
  const creatorTokens = recNorm(run.creator).split(' ').filter((t) => t.length >= 4);
  const libraryMatches = runs
    .filter((r) => r.id !== run.id && !isFinishedRun(r))
    .map((r) => {
      const rh = recHaystack(r);
      let score = 0;
      const reasons = [];
      if (franchise && franchise.keys.some((k) => rh.includes(recNorm(k)))) { score += 3; reasons.push('same characters / storyline'); }
      if (creatorTokens.length && creatorTokens.some((t) => rh.includes(t))) { score += 2; reasons.push('same creator'); }
      if (r.category === run.category) { score += 1; reasons.push(`same ${run.category} universe`); }
      if (r.lane === 'now') score += 1;
      return { run: r, score, reasons };
    })
    .filter((m) => m.score >= 3)
    .sort((a, b) => b.score - a.score || a.run.title.localeCompare(b.run.title))
    .slice(0, 3);
  for (const m of libraryMatches) {
    push({
      title: m.run.title,
      detail: `${LANES[m.run.lane]?.label || m.run.lane} · ${runProgress(m.run).label}`,
      creator: m.run.creator || '', category: m.run.category,
      why: `Already in your library — ${m.reasons.join(', ')}.`,
      kind: 'library', step: null, inLibrary: m.run.id
    });
  }

  // 3) Franchise entry points not already owned/finished/queued.
  if (franchise) {
    for (const pick of franchise.picks) {
      if (alreadyDoneOrQueued(pick.title)) continue;
      const owned = ownedUnread(pick.title);
      push({
        title: pick.title, detail: pick.detail, creator: pick.creator || '',
        category: franchise.category, why: pick.why,
        kind: 'franchise', step: null, inLibrary: owned ? owned.id : null
      });
    }
  }

  // Path steps first (in reading order), then library, then franchise picks.
  const rank = { path: 0, library: 1, franchise: 2 };
  items.sort((a, b) => rank[a.kind] - rank[b.kind] || (a.step || 99) - (b.step || 99));
  return { source: run, pathLabel, items: items.slice(0, Math.max(1, limit)) };
}

export function nextReads(state, limit = 6) {
  const source = mostRecentlyFinished(state);
  if (!source) return { source: null, pathLabel: '', items: [] };
  return recommendationsForRun(state, source, limit);
}

export function pickupMath(amount, basis = 'cover', discountPct = 10) {
  const n = Number(amount);
  if (!Number.isFinite(n) || n < 0) return null;
  const pct = Math.min(100, Math.max(0, Number(discountPct) || 0));
  if (basis === 'pickup') return { pickup: Math.round(n * 100) / 100, savings: null, cover: null, pct };
  const pickup = Math.round(n * (1 - pct / 100) * 100) / 100;
  const savings = Math.round((n - pickup) * 100) / 100;
  return { pickup, savings, cover: n, pct };
}

export function itemPickup(item, discountPct = 10) {
  if (!item) return null;
  const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
  if (item.priceBasis === 'pickup' && typeof item.pickupEstimate === 'number') {
    return { pickup: item.pickupEstimate, savings: null, cover: null, pct: discountPct, basis: 'pickup', quantity, unitPrice: null };
  }
  if (item.priceBasis === 'cover' && typeof item.price === 'number') {
    const unit = pickupMath(item.price, 'cover', discountPct);
    if (!unit) return null;
    const listTotal = Math.round(item.price * quantity * 100) / 100;
    const pickup = Math.round(unit.pickup * quantity * 100) / 100;
    const savings = Math.round((listTotal - pickup) * 100) / 100;
    return { pickup, savings, cover: listTotal, unitPrice: item.price, quantity, pct: unit.pct, basis: 'cover' };
  }
  return null;
}

export function computePullSummary(state, now = new Date()) {
  const active = state.pullItems.filter((p) => !p.archived);
  const discountPct = state.settings?.store?.discountPct ?? 10;
  const dated = active
    .filter((p) => p.releaseDate)
    .slice()
    .sort((a, b) => String(a.releaseDate).localeCompare(String(b.releaseDate)));
  const upcoming = dated.filter((p) => (daysUntil(p.releaseDate, now) ?? -1) >= 0);
  const nextRelease = upcoming[0] || dated[dated.length - 1] || null;
  let pickupTotal = 0;
  let pickupKnownCount = 0;
  const preorders = active.filter((p) => p.status === 'preordered');
  for (const p of preorders) {
    const m = itemPickup(p, discountPct);
    if (m) {
      pickupTotal += m.pickup;
      pickupKnownCount += 1;
    }
  }
  const focItems = active
    .filter((p) => p.focDate && p.status !== 'preordered')
    .map((p) => ({ item: p, days: daysUntil(p.focDate, now) }))
    .filter((x) => x.days !== null && x.days <= 7)
    .sort((a, b) => a.days - b.days);
  return {
    active,
    total: active.length,
    pulls: active.filter((p) => p.status === 'pull').length,
    preorders,
    preorderCount: preorders.length,
    watches: active.filter((p) => p.status === 'watch').length,
    variantWatchCount: active.filter((p) => p.variantWatch).length,
    pickupTotal: Math.round(pickupTotal * 100) / 100,
    pickupKnownCount,
    nextRelease,
    focItems,
    discountPct
  };
}

export function computeStats(state, now = new Date()) {
  const runs = state.runs || [];
  const active = runs.filter((r) => !r.archived);
  const archived = runs.filter((r) => r.archived);
  const issueRows = runs.reduce((n, r) => n + (r.issues?.length || 0), 0);
  const units = allIssueUnits(runs);
  const doneIssues = units.filter((u) => u.done).length;
  const legacyChecks = units.filter((u) => u.done && !u.doneAt).length;
  const completedRunsNoRows = active.filter((r) => r.progressMode === 'complete' && countedIssues(r).length === 0).length;
  const finished = active.filter((r) => r.lane === 'finished' || runProgress(r).complete).length;

  let trackedDone = 0;
  let trackedTotal = 0;
  for (const entity of progressEntities(state, active)) {
    if (!entity.progress.total) continue;
    trackedTotal += entity.progress.total;
    trackedDone += entity.progress.done;
  }

  const dated = [];
  const dateCounts = {};
  for (const unit of units) {
    if (!unit.done || !unit.doneAt) continue;
    const d = new Date(unit.doneAt);
    if (isNaN(d)) continue;
    const key = toDateKey(d);
    if (!key) continue;
    dateCounts[key] = (dateCounts[key] || 0) + 1;
    dated.push({ key, at: unit.doneAt, runId: unit.runId, runTitle: unit.runTitle, issue: unit.title });
  }

  const todayKey = toDateKey(now);
  const yesterdayKey = toDateKey(addDays(now, -1));
  let cursor = dateCounts[todayKey] ? todayKey : (dateCounts[yesterdayKey] ? yesterdayKey : null);
  let currentStreak = 0;
  while (cursor && dateCounts[cursor]) {
    currentStreak += 1;
    cursor = toDateKey(addDays(cursor, -1));
  }
  const keys = Object.keys(dateCounts).sort();
  let longestStreak = 0;
  let running = 0;
  let prev = null;
  for (const k of keys) {
    if (prev !== null && dayNumber(k) - dayNumber(prev) === 1) running += 1;
    else running = 1;
    if (running > longestStreak) longestStreak = running;
    prev = k;
  }

  const last14 = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const d = addDays(now, -offset);
    const key = toDateKey(d);
    last14.push({
      key,
      count: dateCounts[key] || 0,
      weekday: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
      day: d.getDate()
    });
  }

  const rated = runs.filter((r) => typeof r.rating === 'number' && r.rating > 0);
  const avgRating = rated.length ? rated.reduce((s, r) => s + r.rating, 0) / rated.length : null;
  const ratingDistribution = {};
  for (const r of rated) {
    const k = String(r.rating);
    ratingDistribution[k] = (ratingDistribution[k] || 0) + 1;
  }
  const notesCount = runs.reduce((n, r) => n + ((String(r.note || '').trim() || String(r.reviewNote || '').trim()) ? 1 : 0), 0);

  const categoryCounts = { Marvel: 0, DC: 0, Indie: 0 };
  for (const r of active) categoryCounts[r.category] = (categoryCounts[r.category] || 0) + 1;

  return {
    totalRuns: runs.length,
    activeRuns: active.length,
    archivedRuns: archived.length,
    finishedRuns: finished,
    issueRows,
    doneIssues,
    legacyChecks,
    datedChecks: dated.length,
    completedRunsNoRows,
    trackedDone,
    trackedTotal,
    currentStreak,
    longestStreak,
    last14,
    ratedRuns: rated,
    avgRating,
    ratingDistribution,
    notesCount,
    categoryCounts,
    dated
  };
}

// ---------- Import / migration ----------

function num(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function str(value) {
  return value === null || value === undefined ? '' : String(value);
}

function money(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  const m = /-?\d+(?:\.\d+)?/.exec(String(value).replace(/,/g, ''));
  return m ? Number(m[0]) : fallback;
}

function normalizeIssue(rawIssue, runId, index) {
  if (typeof rawIssue === 'number' || typeof rawIssue === 'string') {
    const n = Number(rawIssue);
    const number = Number.isFinite(n) ? n : index + 1;
    return makeIssue(runId, number, {});
  }
  const o = rawIssue && typeof rawIssue === 'object' ? rawIssue : {};
  const rawNum = o.number ?? o.issue ?? o.issueNumber ?? o.num;
  const number = rawNum !== null && rawNum !== undefined && String(rawNum) !== '' ? String(rawNum) : String(index + 1);
  const done = Boolean(o.done ?? o.read ?? o.checked ?? o.completed ?? false);
  const doneAt = o.doneAt || o.readAt || o.completedAt || null;
  const id = str(o.id) || `${runId}-i${index + 1}`;
  const known = new Set(['id', 'number', 'label', 'title', 'parentId', 'isGroup', 'sort', 'done', 'doneAt', 'doneUpdatedAt', 'rating', 'note', 'legacy', 'updatedAt', 'extra']);
  const extra = { ...(o.extra && typeof o.extra === 'object' ? o.extra : {}) };
  for (const k of Object.keys(o)) if (!known.has(k)) extra[k] = o[k];
  return {
    id,
    number,
    label: o.label ? str(o.label) : null,
    title: str(o.title ?? o.name ?? ''),
    parentId: str(o.parentId ?? ''),
    isGroup: Boolean(o.isGroup),
    sort: num(o.sort, index) || 0,
    done,
    doneAt: doneAt && !isNaN(new Date(doneAt)) ? new Date(doneAt).toISOString() : null,
    doneUpdatedAt: num(o.doneUpdatedAt, done && doneAt ? new Date(doneAt).getTime() : 0) || 0,
    rating: num(o.rating ?? o.stars, null),
    note: str(o.note ?? o.notes ?? ''),
    legacy: Boolean(o.legacy ?? (done && !doneAt)),
    updatedAt: num(o.updatedAt, 0) || 0,
    extra
  };
}

function normalizeRun(raw, index) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const title = str(o.title || o.name || `Untitled run ${index + 1}`);
  const id = str(o.id) || `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'run'}-${index + 1}`;
  const rawLane = str(o.lane || o.status || '');
  const isArchived = Boolean(o.archived) || /archive/i.test(rawLane);
  const lane = isArchived && /archive/i.test(rawLane) ? normalizeLane(o.previousLane || o.laneBeforeArchive || 'finished') : normalizeLane(rawLane);
  const rawIssues = Array.isArray(o.issues) ? o.issues : (Array.isArray(o.issueList) ? o.issueList : []);
  const issues = rawIssues.map((it, idx) => normalizeIssue(it, id, idx));
  const progressMode = (o.progressMode === 'complete' || o.complete === true || o.completedRun === true || (lane === 'finished' && issues.length === 0 && rawIssues.length === 0))
    ? 'complete'
    : 'issues';
  const total = num(o.totalIssues ?? o.total ?? o.issueCount ?? o.count, null);
  const known = new Set([
    'id', 'title', 'name', 'creator', 'author', 'creators', 'category', 'publisher', 'lane', 'status', 'mainLine', 'sequenceId',
    'sequenceOrder', 'cover', 'altCover', 'coverKey', 'totalIssues', 'legacyTotal', 'legacyRead', 'nextIssueLabel', 'nextLabel',
    'total', 'issueCount', 'count', 'progressMode', 'complete', 'completedRun', 'issues', 'issueList', 'rating', 'stars',
    'note', 'notes', 'reviewNote', 'review', 'archived', 'neverResurrect', 'autoFinishedFrom', 'barcode', 'upc', 'tags',
    'source', 'fieldUpdatedAt', 'createdAt', 'updatedAt', 'previousLane', 'laneBeforeArchive', 'extra', 'tab', 'format',
    'ownershipLabel', 'ownership', 'queueOrder', 'linkGroup'
  ]);
  const extra = { ...(o.extra && typeof o.extra === 'object' ? o.extra : {}) };
  for (const k of Object.keys(o)) if (!known.has(k)) extra[k] = o[k];
  const editedAt = num(o.updatedAt, 0) || 0;
  const fu = o.fieldUpdatedAt && typeof o.fieldUpdatedAt === 'object' ? o.fieldUpdatedAt : {};
  const format = str(o.format || ((o.tab === 'Physical TBR' || o.ownershipLabel) ? 'Physical' : 'Digital'));
  return {
    id,
    title,
    creator: str(o.creator || o.creators || o.author || ''),
    category: normalizeCategory(o.category || o.publisher, `${title} ${o.creator || o.creators || ''} ${o.publisher || ''}`),
    tab: str(o.tab || (format === 'Physical' ? 'Physical TBR' : (o.category || 'Indie'))),
    format,
    lane,
    mainLine: Boolean(o.mainLine ?? o.mainNext),
    sequenceId: o.sequenceId ? str(o.sequenceId) : null,
    sequenceOrder: num(o.sequenceOrder, 0) || 0,
    queueOrder: num(o.queueOrder, 0) || 0,
    cover: sanitizeCoverUrl(o.cover),
    altCover: sanitizeCoverUrl(o.altCover),
    coverKey: str(o.coverKey || ''),
    totalIssues: total,
    legacyTotal: num(o.legacyTotal, null),
    legacyRead: num(o.legacyRead, null),
    nextIssueLabel: str(o.nextIssueLabel ?? o.nextLabel ?? ''),
    progressMode,
    issues,
    rating: (() => { const v = num(o.rating ?? o.stars, null); return v !== null && v > 0 ? v : null; })(),
    note: str(o.note ?? o.notes ?? ''),
    reviewNote: str(o.reviewNote ?? o.review ?? ''),
    archived: isArchived,
    neverResurrect: Boolean(o.neverResurrect),
    autoFinishedFrom: o.autoFinishedFrom ? str(o.autoFinishedFrom) : null,
    barcode: o.barcode || o.upc ? str(o.barcode || o.upc) : null,
    tags: Array.isArray(o.tags) ? o.tags.map(str).filter(Boolean) : [],
    source: str(o.source || o.publisher || ''),
    publisher: str(o.publisher || ''),
    ownershipLabel: str(o.ownershipLabel ?? o.ownership ?? ''),
    linkGroup: o.linkGroup ? str(o.linkGroup) : null,
    fieldUpdatedAt: {
      lane: num(fu.lane, editedAt) || 0,
      rating: num(fu.rating, o.rating != null ? editedAt : 0) || 0,
      note: num(fu.note, o.note != null ? editedAt : 0) || 0,
      review: num(fu.review, o.reviewNote != null ? editedAt : 0) || 0,
      archived: num(fu.archived, o.archived != null ? editedAt : 0) || 0
    },
    createdAt: o.createdAt || nowISO(),
    updatedAt: o.updatedAt || nowISO(),
    extra
  };
}

function normalizeDate(value) {
  if (!value) return null;
  return toDateKey(value);
}

function normalizePull(raw, index) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const title = str(o.title || o.name || `Pull item ${index + 1}`);
  const id = str(o.id) || createId('pull');
  const rawStatus = str(o.status || '').toLowerCase();
  const status = /watch/.test(rawStatus) ? 'watch' : ((/preorder|pre-order|pre ordered/.test(rawStatus) && !/no preorder/.test(rawStatus)) ? 'preordered' : 'pull');
  let issueLabelValue = o.issueLabel ?? o.issue ?? o.number ?? '';
  issueLabelValue = str(issueLabelValue);
  if (issueLabelValue && !issueLabelValue.startsWith('#')) issueLabelValue = `#${issueLabelValue}`;
  const priceBasisRaw = str(o.priceBasis);
  let priceBasis = null;
  let price = money(o.price ?? o.coverPrice, null);
  let pickupEstimate = money(o.pickupEstimate ?? o.pickup ?? o.estimatedPickup, null);
  if (priceBasisRaw === 'cover' || priceBasisRaw === 'pickup') priceBasis = priceBasisRaw;
  else if (pickupEstimate !== null) priceBasis = 'pickup';
  else if (price !== null) priceBasis = 'cover';
  if (priceBasis === 'pickup') price = null;
  if (priceBasis === 'cover') pickupEstimate = null;
  const known = new Set([
    'id', 'title', 'name', 'issueLabel', 'issue', 'number', 'variant', 'details', 'status', 'sourceStatus', 'releaseDate', 'release',
    'focDate', 'foc', 'reminderDate', 'cover', 'coverKey', 'store', 'priceBasis', 'price', 'coverPrice', 'pickupEstimate', 'pickup',
    'estimatedPickup', 'quantity', 'variantWatch', 'remindFoc', 'checkEveryDays', 'note', 'notes', 'archived', 'barcode', 'upc',
    'createdAt', 'updatedAt', 'extra'
  ]);
  const extra = { ...(o.extra && typeof o.extra === 'object' ? o.extra : {}) };
  for (const k of Object.keys(o)) if (!known.has(k)) extra[k] = o[k];
  return {
    id,
    title,
    issueLabel: issueLabelValue,
    variant: str(o.variant),
    details: str(o.details ?? ''),
    status,
    sourceStatus: str(o.sourceStatus ?? ''),
    releaseDate: normalizeDate(o.releaseDate ?? o.release),
    focDate: normalizeDate(o.focDate ?? o.foc ?? o.reminderDate),
    reminderDate: normalizeDate(o.reminderDate ?? o.focDate ?? o.foc),
    cover: sanitizeCoverUrl(o.cover),
    coverKey: str(o.coverKey || ''),
    store: str(o.store || ''),
    priceBasis,
    price,
    pickupEstimate,
    quantity: Math.max(1, Math.floor(num(o.quantity, 1) || 1)),
    variantWatch: Boolean(o.variantWatch),
    remindFoc: Boolean(o.remindFoc ?? o.reminderDate),
    checkEveryDays: num(o.checkEveryDays, null),
    note: str(o.note ?? o.notes ?? ''),
    archived: Boolean(o.archived),
    barcode: o.barcode || o.upc ? str(o.barcode || o.upc) : null,
    createdAt: o.createdAt || nowISO(),
    updatedAt: o.updatedAt || nowISO(),
    extra
  };
}

function normalizeShelf(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const statusRaw = str(o.status).toLowerCase();
  const known = new Set(['id', 'title', 'status', 'arrivalDate', 'arrival', 'cover', 'note', 'notes', 'barcode', 'upc', 'createdAt', 'updatedAt', 'extra']);
  const extra = { ...(o.extra && typeof o.extra === 'object' ? o.extra : {}) };
  for (const k of Object.keys(o)) if (!known.has(k)) extra[k] = o[k];
  return {
    id: str(o.id) || createId('book'),
    title: str(o.title || o.name || 'Untitled book'),
    status: statusRaw === 'arriving' || statusRaw === 'preordered' || statusRaw === 'ordered' ? 'arriving' : 'owned',
    arrivalDate: normalizeDate(o.arrivalDate ?? o.arrival),
    cover: sanitizeCoverUrl(o.cover),
    note: str(o.note ?? o.notes ?? ''),
    barcode: o.barcode || o.upc ? str(o.barcode || o.upc) : null,
    createdAt: o.createdAt || nowISO(),
    updatedAt: o.updatedAt || nowISO(),
    extra
  };
}

function normalizeSequence(raw, index) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const items = Array.isArray(o.items) ? o.items.map((it, idx) => {
    if (!it || typeof it !== 'object') return null;
    if (it.kind === 'run' || it.runId) {
      return { id: str(it.id) || `${o.id || 'seq'}-run-${idx}`, kind: 'run', runId: str(it.runId), label: str(it.label) };
    }
    if (it.kind === 'planned' || it.title) {
      return {
        id: str(it.id) || `${o.id || 'seq'}-planned-${idx}`,
        kind: 'planned',
        title: str(it.title),
        cover: sanitizeCoverUrl(it.cover),
        note: str(it.note)
      };
    }
    return null;
  }).filter(Boolean) : [];
  return {
    id: str(o.id) || `seq-${index + 1}`,
    title: str(o.title || 'Sequence'),
    note: str(o.note),
    items
  };
}

export function normalizeState(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('That file does not contain an Issue One backup.');
  let source = raw;
  if (!Array.isArray(source.runs) && source.library && typeof source.library === 'object') source = source.library;
  if (!Array.isArray(source.runs) && source.state && typeof source.state === 'object') source = source.state;
  if (!Array.isArray(source.runs) && source.data && typeof source.data === 'object') source = source.data;
  if (Array.isArray(source)) source = { runs: source };
  if (!Array.isArray(source.runs)) throw new Error('That file has no runs list. Export a backup from Issue One and try again.');

  const seed = createSeedState();
  const runs = source.runs.map(normalizeRun);
  const pullItems = Array.isArray(source.pullItems) ? source.pullItems.map(normalizePull) : [];
  const rawTbr = source.physicalTbr;
  let physicalTbr;
  if (Array.isArray(rawTbr)) {
    physicalTbr = { legacyCount: 0, legacyLabel: 'Imported shelf', items: rawTbr.map(normalizeShelf) };
  } else if (rawTbr && typeof rawTbr === 'object') {
    physicalTbr = {
      legacyCount: num(rawTbr.legacyCount, 0) || 0,
      legacyLabel: str(rawTbr.legacyLabel || 'Legacy shelf snapshot'),
      items: Array.isArray(rawTbr.items) ? rawTbr.items.map(normalizeShelf) : []
    };
  } else {
    physicalTbr = { legacyCount: 0, legacyLabel: 'Imported shelf', items: [] };
  }

  const settings = {
    readerName: str(source.settings?.readerName || seed.settings.readerName),
    store: {
      name: str(source.settings?.store?.name || seed.settings.store.name),
      city: str(source.settings?.store?.city || seed.settings.store.city),
      discountPct: Math.min(100, Math.max(0, num(source.settings?.store?.discountPct, seed.settings.store.discountPct))),
      subscriber: Boolean(source.settings?.store?.subscriber)
    },
    trial: source.settings?.trial && typeof source.settings.trial === 'object' ? {
      service: str(source.settings.trial.service || ''),
      entries: num(source.settings.trial.entries, 0) || 0,
      cancelBy: normalizeDate(source.settings.trial.cancelBy) || null,
      active: Boolean(source.settings.trial.active),
      note: str(source.settings.trial.note || '')
    } : null
  };

  const baseRaw = source.catalogBaseline && typeof source.catalogBaseline === 'object' ? source.catalogBaseline : {};
  const catalogBaseline = {
    runs: Math.max(seed.catalogBaseline.runs, num(baseRaw.runs, 0) || 0),
    issueRows: Math.max(seed.catalogBaseline.issueRows, num(baseRaw.issueRows, 0) || 0),
    pullItems: Math.max(seed.catalogBaseline.pullItems, num(baseRaw.pullItems, 0) || 0),
    physicalTbr: Math.max(seed.catalogBaseline.physicalTbr, num(baseRaw.physicalTbr, 0) || 0),
    threeW3mEntries: Math.max(seed.catalogBaseline.threeW3mEntries, num(baseRaw.threeW3mEntries, 0) || 0),
    source: str(baseRaw.source || seed.catalogBaseline.source)
  };

  const knownTop = new Set([
    'schemaVersion', 'app', 'runs', 'sequences', 'pullItems', 'physicalTbr', 'settings', 'catalogBaseline', 'sync', 'meta', 'extra'
  ]);
  const extra = source.extra && typeof source.extra === 'object' ? clone(source.extra) : {};
  for (const k of Object.keys(source)) if (!knownTop.has(k)) extra[k] = clone(source[k]);

  return {
    schemaVersion: SCHEMA_VERSION,
    app: APP_NAME,
    runs,
    sequences: Array.isArray(source.sequences) ? source.sequences.map(normalizeSequence) : [],
    pullItems,
    physicalTbr,
    settings,
    catalogBaseline,
    sync: {
      deviceId: source.sync?.deviceId ? str(source.sync.deviceId) : null,
      lastMergedAt: source.sync?.lastMergedAt || null
    },
    extra,
    meta: {
      createdAt: source.meta?.createdAt || nowISO(),
      updatedAt: source.meta?.updatedAt || nowISO()
    }
  };
}

// Merge two states without ever overwriting local check-offs, ratings, notes or archive decisions.
export function mergeStates(localRaw, remoteRaw) {
  const local = normalizeState(localRaw);
  const remote = normalizeState(remoteRaw);
  const localById = new Map(local.runs.map((r) => [r.id, r]));
  const mergedRuns = local.runs.map((lr) => clone(lr));
  const byId = new Map(mergedRuns.map((r) => [r.id, r]));
  const summary = { runsAdded: 0, runsUpdated: 0, issuesAdded: 0, issuesPreserved: 0, pullsAdded: 0, pullsUpdated: 0, shelfAdded: 0, shelfUpdated: 0 };
  const changes = [];
  const noteChange = (effect, label, detail) => {
    if (changes.length < 400) changes.push({ effect, label, detail });
  };

  for (const rr of remote.runs) {
    let lr = byId.get(rr.id);
    if (!lr) {
      // Also match imported snapshots by normalized title when the other side had no id.
      const matchByTitle = mergedRuns.find((r) => r.title.toLowerCase() === rr.title.toLowerCase() && r.category === rr.category);
      if (matchByTitle) lr = matchByTitle;
    }
    if (!lr) {
      const added = clone(rr);
      mergedRuns.push(added);
      byId.set(added.id, added);
      summary.runsAdded += 1;
      noteChange('add', rr.title, `New run · ${rr.issues.length} issue rows`);
      continue;
    }
    let touched = false;
    let issuesAdded = 0;
    let issuesFilled = 0;
    let issuesKept = 0;
    // Archive is user intent: local archived stays archived; remote archive is adopted only when local has not touched it.
    if (rr.archived && !lr.archived && !(lr.fieldUpdatedAt?.archived > 0)) {
      lr.archived = true;
      lr.fieldUpdatedAt = { ...(lr.fieldUpdatedAt || {}), archived: Date.now() };
      touched = true;
      noteChange('fill', lr.title, 'Archive flag filled from backup');
    } else if (lr.archived && !rr.archived) {
      noteChange('keep', lr.title, 'Local archive decision kept');
    }
    if (!lr.lane || lr.lane === 'next' && rr.lane === 'finished' && !lr.mainLine) {
      // Do not move local active lanes based on remote; only fill a missing lane.
    }
    // Ratings: local wins unless local never rated.
    if ((lr.rating === null || lr.rating === undefined) && typeof rr.rating === 'number') {
      lr.rating = rr.rating;
      lr.fieldUpdatedAt = { ...(lr.fieldUpdatedAt || {}), rating: Date.now() };
      touched = true;
      noteChange('fill', lr.title, `Rating filled: ${rr.rating.toFixed(1)} / 5`);
    } else if (typeof lr.rating === 'number' && typeof rr.rating === 'number' && lr.rating !== rr.rating) {
      noteChange('keep', lr.title, `Local rating kept: ${lr.rating.toFixed(1)} / 5 (backup had ${rr.rating.toFixed(1)})`);
    }
    // Notes: local non-empty wins; remote only fills an empty note.
    if (!String(lr.note || '').trim() && String(rr.note || '').trim()) {
      lr.note = rr.note;
      lr.fieldUpdatedAt = { ...(lr.fieldUpdatedAt || {}), note: Date.now() };
      touched = true;
      noteChange('fill', lr.title, 'Note filled from backup');
    } else if (String(lr.note || '').trim() && String(rr.note || '').trim() && lr.note !== rr.note) {
      noteChange('keep', lr.title, 'Local note kept');
    }
    if (!String(lr.reviewNote || '').trim() && String(rr.reviewNote || '').trim()) {
      lr.reviewNote = rr.reviewNote;
      lr.fieldUpdatedAt = { ...(lr.fieldUpdatedAt || {}), review: Date.now() };
      touched = true;
      noteChange('fill', lr.title, 'Review note filled from backup');
    } else if (String(lr.reviewNote || '').trim() && String(rr.reviewNote || '').trim() && lr.reviewNote !== rr.reviewNote) {
      noteChange('keep', lr.title, 'Local review note kept');
    }
    // Metadata fills only when local is empty.
    const filledKeys = [];
    for (const key of ['creator', 'cover', 'altCover', 'coverKey', 'barcode', 'source', 'publisher', 'ownershipLabel', 'nextIssueLabel', 'tab', 'format', 'linkGroup']) {
      if (!lr[key] && rr[key]) { lr[key] = rr[key]; filledKeys.push(key); touched = true; }
    }
    if (filledKeys.length) noteChange('fill', lr.title, `Filled missing ${filledKeys.join(', ')}`);
    if ((lr.totalIssues === null || lr.totalIssues === undefined) && typeof rr.totalIssues === 'number') {
      lr.totalIssues = rr.totalIssues; touched = true;
    }
    if ((lr.legacyTotal === null || lr.legacyTotal === undefined) && typeof rr.legacyTotal === 'number') {
      lr.legacyTotal = rr.legacyTotal; touched = true;
    }
    if ((lr.legacyRead === null || lr.legacyRead === undefined) && typeof rr.legacyRead === 'number') {
      lr.legacyRead = rr.legacyRead; touched = true;
    }
    if (rr.progressMode === 'complete' && lr.progressMode !== 'complete' && lr.lane === 'finished') {
      lr.progressMode = 'complete'; touched = true;
    }
    if (rr.neverResurrect && !lr.neverResurrect) { lr.neverResurrect = true; touched = true; }
    if (!Array.isArray(lr.tags) || !lr.tags.length) {
      if (Array.isArray(rr.tags) && rr.tags.length) { lr.tags = [...rr.tags]; touched = true; }
    }
    // Issues: union. Local check-offs always win; remote check-offs can fill gaps.
    const localIssues = new Map((lr.issues || []).map((i) => [i.id, i]));
    const localParentTitles = new Map((lr.issues || []).map((i) => [i.id, i.title || '']));
    const issueKey = (item, parentTitles) => `${parentTitles.get(item.parentId) || ''}||${item.title || ''}||${item.number || ''}`;
    const localByKey = new Map((lr.issues || []).map((i) => [issueKey(i, localParentTitles), i]));
    const localByNumber = new Map((lr.issues || []).filter((i) => !i.parentId).map((i) => [String(i.number), i]));
    const remoteParentTitles = new Map((rr.issues || []).map((i) => [i.id, i.title || '']));
    const mergedIssues = (lr.issues || []).map((i) => clone(i));
    const mergedIssueMap = new Map(mergedIssues.map((i) => [i.id, i]));
    for (const ri of rr.issues || []) {
      const key = issueKey(ri, remoteParentTitles);
      const li = localIssues.get(ri.id) || localByKey.get(key) || (!ri.parentId ? localByNumber.get(String(ri.number)) : null);
      if (!li) {
        const added = clone(ri);
        mergedIssues.push(added);
        mergedIssueMap.set(added.id, added);
        summary.issuesAdded += 1;
        issuesAdded += 1;
        touched = true;
        continue;
      }
      const target = mergedIssueMap.get(li.id);
      if (!target) continue;
      const localDoneWins = target.done === true;
      const localExplicitUndone = target.done === false && (target.doneUpdatedAt || 0) > (ri.doneUpdatedAt || 0) && (target.doneUpdatedAt || 0) > 0;
      if (!localDoneWins && !localExplicitUndone && ri.done === true) {
        target.done = true;
        target.doneAt = target.doneAt || ri.doneAt;
        target.doneUpdatedAt = Math.max(target.doneUpdatedAt || 0, ri.doneUpdatedAt || 0);
        target.legacy = target.legacy || !target.doneAt;
        touched = true;
        issuesFilled += 1;
      } else if (localDoneWins) {
        if (!target.doneAt && ri.doneAt) target.doneAt = ri.doneAt;
        summary.issuesPreserved += 1;
        issuesKept += 1;
      }
      if (target.rating == null && typeof ri.rating === 'number') { target.rating = ri.rating; touched = true; }
      if (!String(target.note || '').trim() && String(ri.note || '').trim()) { target.note = ri.note; touched = true; }
    }
    lr.issues = mergedIssues;
    if (issuesAdded) noteChange('add', lr.title, `+${issuesAdded} issue row${issuesAdded === 1 ? '' : 's'} added`);
    if (issuesFilled) noteChange('fill', lr.title, `${issuesFilled} check-off${issuesFilled === 1 ? '' : 's'} filled from backup`);
    if (issuesKept) noteChange('keep', lr.title, `${issuesKept} local check-off${issuesKept === 1 ? '' : 's'} preserved`);
    if (touched) {
      lr.updatedAt = nowISO();
      summary.runsUpdated += 1;
    }
  }

  const mergeById = (localArr, remoteArr, normalize, kind) => {
    const out = localArr.map(clone);
    const byId = new Map(out.map((x) => [x.id, x]));
    for (const rawRemote of remoteArr) {
      const rr = normalize(rawRemote);
      const lr = byId.get(rr.id);
      if (!lr) {
        out.push(clone(rr));
        summary[`${kind}Added`] += 1;
        noteChange('add', rr.title, kind === 'pulls' ? 'New pull item' : 'New shelf book');
        continue;
      }
      let touched = false;
      const filled = [];
      if (kind === 'pulls') {
        // Local status, variant watch, pickup estimate, notes and archive decision win.
        for (const key of ['variant', 'details', 'sourceStatus', 'releaseDate', 'focDate', 'reminderDate', 'cover', 'coverKey', 'store', 'priceBasis', 'price', 'pickupEstimate', 'quantity', 'checkEveryDays', 'note', 'barcode']) {
          if ((lr[key] === null || lr[key] === undefined || lr[key] === '') && rr[key] !== null && rr[key] !== undefined && rr[key] !== '') {
            lr[key] = rr[key]; touched = true; filled.push(key);
          }
        }
        if (!lr.variantWatch && rr.variantWatch) { lr.variantWatch = true; touched = true; filled.push('variantWatch'); }
        if (!lr.remindFoc && rr.remindFoc) { lr.remindFoc = true; touched = true; filled.push('remindFoc'); }
        if (rr.archived && !lr.archived) { lr.archived = true; touched = true; filled.push('archive'); }
        if (filled.length) noteChange('fill', lr.title, `Filled ${filled.join(', ')}`);
        if (lr.status && rr.status && lr.status !== rr.status) noteChange('keep', lr.title, `Local status kept (${lr.status}; backup had ${rr.status})`);
        if (String(lr.note || '').trim() && String(rr.note || '').trim() && lr.note !== rr.note) noteChange('keep', lr.title, 'Local pull note kept');
        if (typeof lr.quantity === 'number' && typeof rr.quantity === 'number' && lr.quantity !== rr.quantity) noteChange('keep', lr.title, `Local quantity kept (${lr.quantity}; backup had ${rr.quantity})`);
      } else {
        for (const key of ['arrivalDate', 'cover', 'note', 'barcode']) {
          if ((lr[key] === null || lr[key] === undefined || lr[key] === '') && rr[key] !== null && rr[key] !== undefined && rr[key] !== '') {
            lr[key] = rr[key]; touched = true; filled.push(key);
          }
        }
        if (filled.length) noteChange('fill', lr.title, `Filled ${filled.join(', ')}`);
        if (lr.status && rr.status && lr.status !== rr.status) noteChange('keep', lr.title, `Local shelf status kept (${lr.status}; backup had ${rr.status})`);
        if (String(lr.note || '').trim() && String(rr.note || '').trim() && lr.note !== rr.note) noteChange('keep', lr.title, 'Local shelf note kept');
      }
      if (touched) {
        lr.updatedAt = nowISO();
        summary[`${kind}Updated`] += 1;
      }
    }
    return out;
  };

  const mergedPullRaw = mergeById(local.pullItems, remote.pullItems, (x) => normalizePull(x, 0), 'pulls');
  const mergedShelfRaw = mergeById(local.physicalTbr.items, remote.physicalTbr.items, (x) => normalizeShelf(x), 'shelf');

  const merged = {
    ...local,
    runs: mergedRuns,
    pullItems: mergedPullRaw,
    physicalTbr: {
      legacyCount: Math.max(local.physicalTbr.legacyCount || 0, remote.physicalTbr.legacyCount || 0),
      legacyLabel: local.physicalTbr.legacyLabel || remote.physicalTbr.legacyLabel,
      items: mergedShelfRaw
    },
    sequences: mergeSequences(local.sequences, remote.sequences),
    settings: clone(local.settings),
    catalogBaseline: {
      runs: Math.max(local.catalogBaseline.runs || 0, remote.catalogBaseline.runs || 0),
      issueRows: Math.max(local.catalogBaseline.issueRows || 0, remote.catalogBaseline.issueRows || 0),
      pullItems: Math.max(local.catalogBaseline.pullItems || 0, remote.catalogBaseline.pullItems || 0),
      physicalTbr: Math.max(local.catalogBaseline.physicalTbr || 0, remote.catalogBaseline.physicalTbr || 0),
      threeW3mEntries: Math.max(local.catalogBaseline.threeW3mEntries || 0, remote.catalogBaseline.threeW3mEntries || 0),
      source: local.catalogBaseline.source || remote.catalogBaseline.source
    },
    sync: {
      deviceId: local.sync.deviceId,
      lastMergedAt: nowISO()
    },
    meta: {
      createdAt: local.meta.createdAt,
      updatedAt: nowISO()
    }
  };
  // Deep-freeze no; but ensure merged is normalized to fill any gaps.
  return { state: normalizeState(merged), summary, changes };
}

function mergeSequences(localSeqs, remoteSeqs) {
  const out = (localSeqs || []).map(clone);
  for (const rs of remoteSeqs || []) {
    const existing = out.find((s) => s.id === rs.id || s.title === rs.title);
    if (!existing) {
      out.push(clone(rs));
      continue;
    }
    for (const item of rs.items || []) {
      const found = existing.items.find((i) => i.id === item.id || (i.kind === 'run' && item.kind === 'run' && i.runId === item.runId) || (i.kind === 'planned' && item.kind === 'planned' && i.title === item.title));
      if (!found) existing.items.push(clone(item));
    }
  }
  return out;
}
