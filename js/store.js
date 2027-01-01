import {
  SCHEMA_VERSION, createSeedState, normalizeState, mergeStates, createId,
  getRun, LANE_KEYS, CATEGORIES, inferCategory, sanitizeCoverUrl
} from './data.js?v=34';

export const STORAGE_KEY = 'issue-one-tester:v1';

function clone(v) {
  return typeof structuredClone === 'function' ? structuredClone(v) : JSON.parse(JSON.stringify(v));
}

function nowISO() {
  return new Date().toISOString();
}

function normalizeIssueId(runId, number) {
  return `${runId}-i${number}`;
}

function ensureIssueIds(run) {
  for (const issue of run.issues || []) {
    if (!issue.id) issue.id = normalizeIssueId(run.id, issue.number);
  }
}

export class Store {
  constructor() {
    this.listeners = new Set();
    this.undoStack = [];
    this.redoStack = [];
    this.storageError = null;
    this.loadError = null;
    this.channel = null;
    this.applyRemote = false;
    this.state = this.load();
    if (!this.state.sync.deviceId) {
      this.state.sync.deviceId = createId('device');
      this.persist({ broadcast: false });
    }
    this.setupChannel();
  }

  load() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const state = normalizeState(parsed);
        if (!state.sync.deviceId) state.sync.deviceId = createId('device');
        return state;
      }
    } catch (err) {
      this.loadError = err;
      try {
        if (raw) localStorage.setItem(`${STORAGE_KEY}:unreadable:${Date.now()}`, raw);
      } catch (_) { /* storage may be unavailable */ }
    }
    const seed = createSeedState();
    seed.sync.deviceId = createId('device');
    return seed;
  }

  setupChannel() {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      this.channel = new BroadcastChannel('issue-one-tester-sync');
      this.channel.onmessage = (event) => {
        if (!event.data || event.data.type !== 'state') return;
        this.receiveRemote(event.data.state);
      };
    } catch (_) {
      this.channel = null;
    }
    window.addEventListener('storage', (event) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try { this.receiveRemote(JSON.parse(event.newValue)); } catch (_) { /* ignore malformed */ }
    });
  }

  receiveRemote(remote) {
    if (this.applyRemote) return;
    let incoming;
    try { incoming = normalizeState(remote); } catch (_) { return; }
    let result;
    try { result = mergeStates(this.state, incoming); } catch (_) { return; }
    if (JSON.stringify(result.state) === JSON.stringify(this.state)) return;
    this.applyRemote = true;
    this.state = result.state;
    this.persist({ broadcast: false });
    this.applyRemote = false;
    this.emit();
  }

  persist({ broadcast = true } = {}) {
    this.state.meta = { ...(this.state.meta || {}), updatedAt: nowISO() };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      this.storageError = null;
    } catch (err) {
      this.storageError = err;
    }
    if (broadcast && this.channel) {
      try { this.channel.postMessage({ type: 'state', state: this.state }); } catch (_) { /* ignore */ }
    }
  }

  getState() {
    return this.state;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of [...this.listeners]) {
      try { fn(this.state); } catch (err) { console.error('Store listener failed', err); }
    }
  }

  commit(mutator, { notify = true, keepUndo = false } = {}) {
    const before = clone(this.state);
    const draft = clone(this.state);
    const result = mutator(draft);
    if (result === false) return false;
    draft.meta = { ...(draft.meta || {}), updatedAt: nowISO() };
    this.state = draft;
    if (!keepUndo) {
      this.undoStack.push(before);
      if (this.undoStack.length > 25) this.undoStack.shift();
      this.redoStack.length = 0;
    }
    this.persist();
    if (notify) this.emit();
    return true;
  }

  canUndo() {
    return this.undoStack.length > 0;
  }

  canRedo() {
    return this.redoStack.length > 0;
  }

  undo() {
    if (!this.undoStack.length) return false;
    const current = clone(this.state);
    const previous = this.undoStack.pop();
    this.redoStack.push(current);
    if (this.redoStack.length > 25) this.redoStack.shift();
    this.state = previous;
    this.persist();
    this.emit();
    return true;
  }

  redo() {
    if (!this.redoStack.length) return false;
    const current = clone(this.state);
    const next = this.redoStack.pop();
    this.undoStack.push(current);
    this.state = next;
    this.persist();
    this.emit();
    return true;
  }

  replaceState(nextState, { resetUndo = false, notify = true } = {}) {
    const normalized = normalizeState(nextState);
    if (!normalized.sync.deviceId) normalized.sync.deviceId = this.state.sync?.deviceId || createId('device');
    const before = clone(this.state);
    this.state = normalized;
    if (resetUndo) {
      this.undoStack = [];
      this.redoStack = [];
    } else {
      this.undoStack.push(before);
      if (this.undoStack.length > 25) this.undoStack.shift();
      this.redoStack.length = 0;
    }
    this.persist();
    if (notify) this.emit();
  }

  mergeRemoteState(remoteRaw) {
    const result = mergeStates(this.state, remoteRaw);
    const before = clone(this.state);
    this.state = result.state;
    this.state.sync.deviceId = before.sync?.deviceId || this.state.sync?.deviceId || createId('device');
    this.undoStack.push(before);
    if (this.undoStack.length > 25) this.undoStack.shift();
    this.redoStack.length = 0;
    this.persist();
    this.emit();
    return result.summary;
  }

  setCover(kind, id, url) {
    return this.applyCovers([{kind, id, url}]);
  }

  applyCovers(entries) {
    return this.commit(s => {
      let changed = false;
      for (const {kind, id, url} of entries || []) {
        const list = kind === 'run' ? s.runs : kind === 'pull' ? s.pullItems : kind === 'shelf' ? s.physicalTbr.items : null;
        const item = list?.find(x => x.id === id);
        const clean = sanitizeCoverUrl(url);
        if (!item || item.cover || item.coverKey || !/^https?:\/\//i.test(clean)) continue;
        item.cover = clean;
        item.updatedAt = nowISO();
        changed = true;
      }
      return changed;
    });
  }

  // ---------- Runs ----------

  setIssueDone(runId, issueId, done = true) {
    return this.commit((s) => {
      const run = s.runs.find((r) => r.id === runId);
      if (!run) return false;
      const issues = run.issues || [];
      const issue = issues.find((i) => i.id === issueId);
      if (!issue) return false;
      const stamp = Date.now();
      const iso = new Date(stamp).toISOString();
      const children = issues.filter((i) => i.parentId === issue.id);
      const targets = children.length ? [issue, ...children] : [issue];
      const unitKey = (i) => {
        const num = String(i?.number ?? '').trim();
        return num ? `n:${num.replace(/\s+/g, '').toLowerCase()}` : `t:${String(i?.title || '').trim().toLowerCase()}`;
      };
      const changed = new Map();
      for (const target of targets) {
        if (done) {
          if (!target.done) {
            target.done = true;
            target.doneAt = iso;
            target.doneUpdatedAt = stamp;
            target.legacy = false;
          }
        } else {
          target.done = false;
          target.doneAt = null;
          target.doneUpdatedAt = stamp;
          target.legacy = false;
        }
        target.updatedAt = stamp;
        changed.set(unitKey(target), done);
      }
      if (issue.parentId) {
        const parent = issues.find((i) => i.id === issue.parentId);
        if (parent) {
          parent.done = issues.filter((i) => i.parentId === parent.id).every((i) => i.done);
          parent.doneUpdatedAt = stamp;
          parent.updatedAt = stamp;
        }
      }
      // Linked editions share the same story issue numbers: keep their check-offs in step.
      if (run.linkGroup) {
        for (const sibling of s.runs) {
          if (sibling.id === run.id || sibling.linkGroup !== run.linkGroup) continue;
          let siblingTouched = false;
          for (const sibIssue of sibling.issues || []) {
            if (sibIssue.parentId) continue;
            const key = unitKey(sibIssue);
            if (!changed.has(key)) continue;
            const want = changed.get(key);
            if (want) {
              if (!sibIssue.done) { sibIssue.done = true; sibIssue.doneAt = iso; sibIssue.doneUpdatedAt = stamp; sibIssue.legacy = false; sibIssue.updatedAt = stamp; siblingTouched = true; }
            } else {
              sibIssue.done = false; sibIssue.doneAt = null; sibIssue.doneUpdatedAt = stamp; sibIssue.legacy = false; sibIssue.updatedAt = stamp; siblingTouched = true;
            }
          }
          if (siblingTouched) {
            for (const parent of (sibling.issues || []).filter((i) => !i.parentId)) {
              const kids = (sibling.issues || []).filter((i) => i.parentId === parent.id);
              if (kids.length) parent.done = kids.every((k) => k.done);
            }
            sibling.updatedAt = iso;
          }
        }
      }
      run.updatedAt = iso;
      // Progress counts child issues when this run has volume groups; otherwise every row.
      const childRows = issues.filter((i) => i.parentId);
      const counted = childRows.length ? childRows : issues;
      const allDone = counted.length > 0 && counted.every((i) => i.done);
      if (done && allDone && run.lane !== 'finished') {
        run.autoFinishedFrom = run.lane;
        run.lane = 'finished';
        run.fieldUpdatedAt = { ...(run.fieldUpdatedAt || {}), lane: stamp };
      } else if (!done && run.lane === 'finished' && run.autoFinishedFrom && LANE_KEYS.includes(run.autoFinishedFrom)) {
        run.lane = run.autoFinishedFrom;
        run.autoFinishedFrom = null;
        run.fieldUpdatedAt = { ...(run.fieldUpdatedAt || {}), lane: stamp };
      }
      return true;
    });
  }

  toggleIssue(runId, issueId) {
    const run = getRun(this.state, runId);
    const issue = run?.issues?.find((i) => i.id === issueId);
    if (!issue) return false;
    const children = (run.issues || []).filter((i) => i.parentId === issue.id);
    const allChildrenDone = children.length > 0 && children.every((i) => i.done);
    const current = children.length ? allChildrenDone : Boolean(issue.done);
    return this.setIssueDone(runId, issueId, !current);
  }

  rateRun(runId, rating) {
    return this.commit((s) => {
      const run = s.runs.find((r) => r.id === runId);
      if (!run) return false;
      const value = rating === null || rating === undefined ? null : Math.max(0, Math.min(5, Number(rating)));
      run.rating = Number.isFinite(value) ? value : null;
      run.fieldUpdatedAt = { ...(run.fieldUpdatedAt || {}), rating: Date.now() };
      run.updatedAt = nowISO();
      return true;
    });
  }

  setRunNote(runId, note, { notify = true } = {}) {
    return this.commit((s) => {
      const run = s.runs.find((r) => r.id === runId);
      if (!run) return false;
      run.note = String(note ?? '');
      run.fieldUpdatedAt = { ...(run.fieldUpdatedAt || {}), note: Date.now() };
      run.updatedAt = nowISO();
      return true;
    }, { notify });
  }

  setRunReviewNote(runId, reviewNote, { notify = true } = {}) {
    return this.commit((s) => {
      const run = s.runs.find((r) => r.id === runId);
      if (!run) return false;
      run.reviewNote = String(reviewNote ?? '');
      run.fieldUpdatedAt = { ...(run.fieldUpdatedAt || {}), review: Date.now() };
      run.updatedAt = nowISO();
      return true;
    }, { notify });
  }

  setRunLane(runId, lane) {
    if (!LANE_KEYS.includes(lane)) return false;
    return this.commit((s) => {
      const run = s.runs.find((r) => r.id === runId);
      if (!run) return false;
      if (run.neverResurrect && run.lane === 'finished' && lane !== 'finished') return false;
      run.lane = lane;
      run.autoFinishedFrom = null;
      run.fieldUpdatedAt = { ...(run.fieldUpdatedAt || {}), lane: Date.now() };
      run.updatedAt = nowISO();
      return true;
    });
  }

  linkRun(runId, targetRunId) {
    if (!runId || !targetRunId || runId === targetRunId) return false;
    return this.commit((s) => {
      const run = s.runs.find((r) => r.id === runId);
      const target = s.runs.find((r) => r.id === targetRunId);
      if (!run || !target) return false;
      const group = target.linkGroup || run.linkGroup || `link-${run.id}`;
      const groups = new Set([run.linkGroup, target.linkGroup].filter(Boolean));
      for (const r of s.runs) {
        if (r.id === run.id || r.id === target.id || (r.linkGroup && groups.has(r.linkGroup))) {
          r.linkGroup = group;
          r.updatedAt = nowISO();
        }
      }
      return true;
    });
  }

  unlinkRun(runId) {
    return this.commit((s) => {
      const run = s.runs.find((r) => r.id === runId);
      if (!run || !run.linkGroup) return false;
      const group = run.linkGroup;
      run.linkGroup = null;
      run.updatedAt = nowISO();
      const remaining = s.runs.filter((r) => r.linkGroup === group);
      if (remaining.length <= 1) {
        for (const r of remaining) { r.linkGroup = null; r.updatedAt = nowISO(); }
      }
      return true;
    });
  }

  archiveRun(runId, archived = true) {
    return this.commit((s) => {
      const run = s.runs.find((r) => r.id === runId);
      if (!run) return false;
      if (run.archived === archived) return false;
      run.archived = archived;
      run.fieldUpdatedAt = { ...(run.fieldUpdatedAt || {}), archived: Date.now() };
      run.updatedAt = nowISO();
      return true;
    });
  }

  bulkArchive(ids, archived = true) {
    const set = new Set(ids);
    return this.commit((s) => {
      let changed = false;
      for (const run of s.runs) {
        if (set.has(run.id) && run.archived !== archived) {
          run.archived = archived;
          run.fieldUpdatedAt = { ...(run.fieldUpdatedAt || {}), archived: Date.now() };
          run.updatedAt = nowISO();
          changed = true;
        }
      }
      return changed;
    });
  }

  bulkMoveLane(ids, lane) {
    if (!LANE_KEYS.includes(lane)) return false;
    const set = new Set(ids);
    return this.commit((s) => {
      let changed = false;
      for (const run of s.runs) {
        if (!set.has(run.id)) continue;
        if (run.neverResurrect && run.lane === 'finished' && lane !== 'finished') continue;
        run.lane = lane;
        run.autoFinishedFrom = null;
        run.fieldUpdatedAt = { ...(run.fieldUpdatedAt || {}), lane: Date.now() };
        run.updatedAt = nowISO();
        changed = true;
      }
      return changed;
    });
  }

  deleteRun(runId) {
    return this.commit((s) => {
      const idx = s.runs.findIndex((r) => r.id === runId);
      if (idx === -1) return false;
      s.runs.splice(idx, 1);
      for (const seq of s.sequences || []) {
        seq.items = (seq.items || []).filter((it) => !(it.kind === 'run' && it.runId === runId));
      }
      return true;
    });
  }

  bulkDeleteRuns(ids) {
    const set = new Set(ids);
    return this.commit((s) => {
      const before = s.runs.length;
      const removed = new Set(s.runs.filter((r) => set.has(r.id)).map((r) => r.id));
      s.runs = s.runs.filter((r) => !set.has(r.id));
      for (const seq of s.sequences || []) {
        seq.items = (seq.items || []).filter((it) => !(it.kind === 'run' && removed.has(it.runId)));
      }
      return s.runs.length !== before;
    });
  }

  addRun(data) {
    const title = String(data.title || '').trim();
    if (!title) return null;
    const id = createId('run');
    let total = Number(data.totalIssues);
    if (!Number.isFinite(total) || total <= 0) total = null;
    let nextNum = Number(data.nextIssue);
    if (!Number.isFinite(nextNum) || nextNum < 1) nextNum = null;
    if (total === null && nextNum !== null && nextNum > 1) total = nextNum;
    const lane = LANE_KEYS.includes(data.lane) ? data.lane : 'next';
    const stamp = Date.now();
    const issues = [];
    if (total !== null) {
      const count = Math.min(Math.floor(total), 2000);
      for (let n = 1; n <= count; n += 1) {
        const done = Boolean(data.lane === 'finished' || (nextNum !== null && n < nextNum));
        issues.push({
          id: normalizeIssueId(id, n),
          number: String(n),
          label: null,
          title: '',
          parentId: '',
          isGroup: false,
          sort: n - 1,
          done,
          doneAt: null,
          doneUpdatedAt: 0,
          rating: null,
          note: '',
          legacy: done,
          updatedAt: 0
        });
      }
    }
    const category = CATEGORIES.includes(data.category) ? data.category : inferCategory(title);
    const format = data.format === 'Physical' ? 'Physical' : 'Digital';
    const run = {
      id,
      title,
      creator: String(data.creator || '').trim(),
      category,
      tab: data.tab || (format === 'Physical' ? 'Physical TBR' : category),
      format,
      lane,
      mainLine: Boolean(data.mainLine),
      sequenceId: null,
      sequenceOrder: 0,
      queueOrder: 0,
      cover: sanitizeCoverUrl(data.cover),
      altCover: null,
      coverKey: '',
      totalIssues: total,
      legacyTotal: null,
      legacyRead: null,
      nextIssueLabel: '',
      progressMode: data.lane === 'finished' && issues.length === 0 ? 'complete' : 'issues',
      issues,
      rating: null,
      note: String(data.note || '').trim(),
      reviewNote: String(data.reviewNote || '').trim(),
      archived: false,
      neverResurrect: false,
      autoFinishedFrom: null,
      barcode: data.barcode ? String(data.barcode) : null,
      tags: [],
      source: String(data.source || ''),
      publisher: String(data.publisher || ''),
      ownershipLabel: String(data.ownershipLabel || ''),
      linkGroup: data.linkGroup ? String(data.linkGroup) : null,
      fieldUpdatedAt: { lane: stamp, rating: 0, note: data.note ? stamp : 0, review: data.reviewNote ? stamp : 0, archived: 0 },
      createdAt: new Date(stamp).toISOString(),
      updatedAt: new Date(stamp).toISOString()
    };
    const ok = this.commit((s) => { s.runs.push(run); return true; });
    return ok ? run : null;
  }

  // ---------- Pull list ----------

  addPull(data) {
    const title = String(data.title || '').trim();
    if (!title) return null;
    const stamp = Date.now();
    let issueLabelValue = String(data.issueLabel || '').trim();
    if (issueLabelValue && !issueLabelValue.startsWith('#')) issueLabelValue = `#${issueLabelValue.replace(/^#/, '')}`;
    let priceBasis = null;
    let price = null;
    let pickupEstimate = null;
    const amount = Number(data.amount);
    if (Number.isFinite(amount) && amount >= 0) {
      if (data.priceBasis === 'pickup') { priceBasis = 'pickup'; pickupEstimate = Math.round(amount * 100) / 100; }
      else { priceBasis = 'cover'; price = Math.round(amount * 100) / 100; }
    }
    const item = {
      id: createId('pull'),
      title,
      issueLabel: issueLabelValue,
      variant: String(data.variant || '').trim(),
      details: String(data.details || '').trim(),
      status: ['pull', 'preordered', 'watch'].includes(data.status) ? data.status : 'pull',
      sourceStatus: '',
      releaseDate: data.releaseDate || null,
      focDate: data.focDate || null,
      reminderDate: data.focDate || null,
      cover: sanitizeCoverUrl(data.cover),
      coverKey: '',
      store: String(data.store || this.state.settings?.store?.name || '') + (this.state.settings?.store?.city ? ` ${this.state.settings.store.city}` : ''),
      priceBasis,
      price,
      pickupEstimate,
      quantity: Math.max(1, Math.floor(Number(data.quantity) || 1)),
      checkEveryDays: Number.isFinite(Number(data.checkEveryDays)) && Number(data.checkEveryDays) > 0 ? Number(data.checkEveryDays) : null,
      variantWatch: Boolean(data.variantWatch),
      remindFoc: Boolean(data.remindFoc),
      note: String(data.note || '').trim(),
      archived: false,
      barcode: data.barcode ? String(data.barcode) : null,
      createdAt: new Date(stamp).toISOString(),
      updatedAt: new Date(stamp).toISOString()
    };
    const ok = this.commit((s) => { s.pullItems.push(item); return true; });
    return ok ? item : null;
  }

  updatePull(id, patch) {
    return this.commit((s) => {
      const item = s.pullItems.find((p) => p.id === id);
      if (!item) return false;
      const before = JSON.stringify(item);
      Object.assign(item, patch);
      item.updatedAt = nowISO();
      return JSON.stringify(item) !== before;
    });
  }

  setPullStatus(id, status) {
    if (!['pull', 'preordered', 'watch'].includes(status)) return false;
    return this.updatePull(id, { status });
  }

  setFocDate(id, focDate) {
    return this.updatePull(id, { focDate: focDate || null });
  }

  archivePull(id, archived = true) {
    return this.updatePull(id, { archived });
  }

  deletePull(id) {
    return this.commit((s) => {
      const idx = s.pullItems.findIndex((p) => p.id === id);
      if (idx === -1) return false;
      s.pullItems.splice(idx, 1);
      return true;
    });
  }

  // ---------- Physical shelf ----------

  addShelf(data) {
    const title = String(data.title || '').trim();
    if (!title) return null;
    const stamp = Date.now();
    const item = {
      id: createId('book'),
      title,
      status: data.status === 'arriving' ? 'arriving' : 'owned',
      arrivalDate: data.arrivalDate || null,
      cover: sanitizeCoverUrl(data.cover),
      note: String(data.note || '').trim(),
      barcode: data.barcode ? String(data.barcode) : null,
      createdAt: new Date(stamp).toISOString(),
      updatedAt: new Date(stamp).toISOString()
    };
    const ok = this.commit((s) => { s.physicalTbr.items.push(item); return true; });
    return ok ? item : null;
  }

  updateShelf(id, patch) {
    return this.commit((s) => {
      const item = s.physicalTbr.items.find((i) => i.id === id);
      if (!item) return false;
      const before = JSON.stringify(item);
      Object.assign(item, patch);
      item.updatedAt = nowISO();
      return JSON.stringify(item) !== before;
    });
  }

  setShelfStatus(id, status) {
    return this.updateShelf(id, { status: status === 'arriving' ? 'arriving' : 'owned' });
  }

  deleteShelf(id) {
    return this.commit((s) => {
      const idx = s.physicalTbr.items.findIndex((i) => i.id === id);
      if (idx === -1) return false;
      s.physicalTbr.items.splice(idx, 1);
      return true;
    });
  }

  // ---------- Legacy import safety ----------

  findCatalogMatch(query) {
    const q = String(query || '').toLowerCase().trim();
    if (!q) return null;
    const barcode = q.replace(/[^0-9]/g, '');
    if (barcode.length >= 8) {
      const run = this.state.runs.find((r) => r.barcode && String(r.barcode).replace(/[^0-9]/g, '') === barcode);
      if (run) return { kind: 'run', item: run };
      const pull = this.state.pullItems.find((p) => p.barcode && String(p.barcode).replace(/[^0-9]/g, '') === barcode);
      if (pull) return { kind: 'pull', item: pull };
      const shelf = this.state.physicalTbr.items.find((i) => i.barcode && String(i.barcode).replace(/[^0-9]/g, '') === barcode);
      if (shelf) return { kind: 'shelf', item: shelf };
    }
    const run = this.state.runs.find((r) => r.title.toLowerCase() === q || r.title.toLowerCase().includes(q));
    if (run) return { kind: 'run', item: run };
    const pull = this.state.pullItems.find((p) => `${p.title} ${p.issueLabel}`.toLowerCase().includes(q));
    if (pull) return { kind: 'pull', item: pull };
    const shelf = this.state.physicalTbr.items.find((i) => i.title.toLowerCase().includes(q));
    if (shelf) return { kind: 'shelf', item: shelf };
    return null;
  }
}

export { SCHEMA_VERSION };
