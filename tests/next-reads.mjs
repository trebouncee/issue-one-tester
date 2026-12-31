// Next-read recommendations: finishing Second Coming must point at
// Generation Hope and the road to Avengers vs. X-Men.
import assert from 'node:assert';
import * as D from '../js/data.js';

const mk = (title, extra = {}) => ({
  id: title, title, creator: '', category: 'Marvel', lane: 'finished',
  archived: false, tags: [], note: '',
  issues: [{ id: 'i1', number: '1', done: true, doneAt: '2026-12-31T00:00:00Z' }],
  updatedAt: '2026-12-31T00:00:00Z', ...extra
});
const blank = { runs: [], pullItems: [], physicalTbr: { items: [] } };

// Blank tester: no suggestions, no source.
assert.equal(D.nextReads(blank).source, null);
assert.equal(D.nextReads(blank).items.length, 0);

// Second Coming finished -> Generation Hope first, AvX on the path.
let state = { runs: [mk('X-Men: Second Coming')], pullItems: [], physicalTbr: { items: [] } };
let rec = D.nextReads(state, 10);
assert.equal(rec.items[0].title, 'Generation Hope');
assert.equal(rec.items[0].kind, 'path');
assert.ok(rec.items.some((i) => i.title === 'Avengers vs. X-Men'), 'AvX on path');
assert.ok(rec.items.findIndex((i) => i.title === 'Generation Hope') < rec.items.findIndex((i) => i.title === 'Avengers vs. X-Men'));
assert.ok(rec.items.some((i) => /Schism/.test(i.title)) && rec.items.some((i) => /Regenesis/.test(i.title)));

// Already-owned unread follow-up is flagged, not re-added; pull items drop out.
state.runs.push(mk('Generation Hope', { lane: 'next', issues: [{ id: 'i', number: '1', done: false }] }));
state.pullItems.push({ title: 'X-Men: Schism', archived: false });
rec = D.nextReads(state, 10);
assert.equal(rec.items[0].title, 'Generation Hope');
assert.ok(rec.items[0].inLibrary, 'owned follow-up flagged inLibrary');
assert.ok(!rec.items.some((i) => /Schism/.test(i.title)), 'on-pull suggestion dropped');

// Generic franchise matching for a run off the curated paths.
state = { runs: [mk('Batman: The Court of Owls', { category: 'DC', creator: 'Scott Snyder' })], pullItems: [], physicalTbr: { items: [] } };
rec = D.nextReads(state);
assert.ok(rec.items.length >= 2 && rec.items.every((i) => i.category === 'DC'));

console.log('next-reads: all checks passed');
