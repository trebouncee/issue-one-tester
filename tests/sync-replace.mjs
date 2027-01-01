import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL(p,import.meta.url),'utf8');
const seed=JSON.parse(read('../seed.json'));
assert.ok(Array.isArray(seed.runs) && Array.isArray(seed.pullItems) && Array.isArray(seed.physicalTbr.items));
assert.equal(seed.sync.deviceId,'');
if (seed.catalogBaseline.source === 'Blank tester seed') {
  assert.deepEqual([seed.runs.length,seed.pullItems.length,seed.physicalTbr.items.length],[0,0,0]);
  assert.ok(!/vision/i.test(JSON.stringify(seed)));
}
assert.match(read('../js/templates.js'),/data-action="sync-replace">\$\{icon\('sync'\)\}/);
assert.match(read('../sw.js'),/endsWith\('\/seed.json'\)/);
assert.ok(!read('../sw.js').includes("'./seed.json"));
assert.ok(!read('../js/app.js').includes('HTTP '));
console.log('sync-replace v35: PASS');
