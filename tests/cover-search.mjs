import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {collectMissingCovers, normalizeTitle, coreTitle, scoreCandidate, parseOpenLibrarySearch, parseGoogleBooks, searchCoverForItem} from '../js/cover-search.js';
const item = {title:'Watchmen Deluxe',year:1986};
const doc = {title:'Watchmen Deluxe',cover_i:123,first_publish_year:1986};
const response = data => ({ok:true,status:200,json:async()=>data});
const lookup = (i,docs,gb=[]) => searchCoverForItem(i,{fetcher:async url=>response(url.includes('openlibrary') ? {docs} : {items:gb}),delay:async()=>{}});
assert.equal(normalizeTitle('Café: Hero'), 'cafe hero');
assert.equal(coreTitle('Saga Vol. 2 (2014)'), 'saga');
assert.equal((await lookup(item,[doc])).status,'confident');
assert.equal((await lookup({title:'Other',isbn:'9781401245252'},[{...doc,isbn:['9781401245252']}])).status,'confident');
assert.equal(scoreCandidate({title:'Saga Vol. 1'}, {title:'Saga Vol. 2',creators:[],years:[]}).confident,false);
assert.equal((await lookup({title:'Saga'},[{title:'Saga',cover_i:1},{title:'Saga',cover_i:2}])).status,'confirm');
const failed = await searchCoverForItem(item,{fetcher:async()=>{throw Error('offline')}});
assert.equal(failed.status,'error'); assert.equal(failed.errors.length,2);
assert.deepEqual(collectMissingCovers({runs:[{id:'a',title:'A',archived:true},{id:'b',cover:'x'},{id:'c',title:'C'}],pullItems:[{id:'d',coverKey:'k'}],physicalTbr:{items:[]}}).map(x=>x.id),['c']);
assert.equal(parseOpenLibrarySearch({docs:[doc]})[0].cover,'https://covers.openlibrary.org/b/id/123-L.jpg');
assert.equal(parseGoogleBooks({items:[{volumeInfo:{title:'A',imageLinks:{thumbnail:'http://example.com/a?edge=curl'}}}]})[0].cover,'https://example.com/a');
const read = p => readFileSync(new URL(p,import.meta.url),'utf8');
assert.ok(!read('../js/home.js').includes('ec-cover-label'));
assert.match(read('../stitch-v34.css'),/\.ec-badge\{top:8px;right:8px;left:auto\}/);
console.log('cover-search: all assertions passed');
const {Store} = await import('../js/store.js');
const state = {runs:[{id:'r',cover:'https://example.com/old'},{id:'empty',cover:''}],pullItems:[],physicalTbr:{items:[]}};
const fake = {commit(fn) { return fn(state); }};
assert.equal(Store.prototype.applyCovers.call(fake,[
  {kind:'run',id:'r',url:'https://example.com/new'},
  {kind:'run',id:'empty',url:'javascript:bad'}
]),false);
assert.equal(state.runs[0].cover,'https://example.com/old');
assert.equal(Store.prototype.applyCovers.call(fake,[{kind:'run',id:'empty',url:'https://example.com/new'}]),true);
assert.equal(state.runs[1].cover,'https://example.com/new');
let calls = 0, waits = 0;
const retry = await searchCoverForItem(item,{fetcher:async url=>{
  if (url.includes('openlibrary') && calls++ === 0) return {ok:false,status:429};
  return response(url.includes('openlibrary') ? {docs:[doc]} : {items:[]});
},delay:async()=>{waits++}});
assert.equal(retry.status,'confident'); assert.equal(waits,1);
console.log('cover-store and retry: all assertions passed');
assert.ok(scoreCandidate({title:'Saga',publisher:'Image'}, {title:'Saga',publisher:'Image Comics',creators:[],years:[]}).corroborated);
const isbnFallback = await searchCoverForItem({title:'Watchmen',isbn:'9781401245252'}, {fetcher:async url=>response(url.includes('openlibrary') ? {docs:[{title:'Watchmen',isbn:['9781401245252']}]} : {items:[]}), delay:async()=>{}});
assert.equal(isbnFallback.status,'confident');
assert.ok(isbnFallback.candidate.cover.includes('/b/isbn/9781401245252-L.jpg'));
assert.equal(collectMissingCovers({runs:[{id:'r',title:'Run',nextIssueLabel:'#526'}],pullItems:[{id:'p',title:'Pull',issueLabel:'#3'}],physicalTbr:{items:[]}}).map(x=>x.issueLabel).join(','),',#3');
console.log('cover-search v34 refinements: all assertions passed');
assert.equal(parseOpenLibrarySearch({docs:[{title:'Batman',subtitle:'The Long Halloween',cover_i:9}]})[0].title,'Batman: The Long Halloween');
assert.ok(scoreCandidate({title:'Batman: The Long Halloween',creator:'Jeph Loeb',publisher:'DC',year:1996},
  {title:'Batman: The Long Halloween',creators:['Jeph Loeb'],publisher:'DC Comics',years:[1996,2022]}).confident);
console.log('cover-search subtitle join: all assertions passed');
const lh = await searchCoverForItem({title:'Batman: The Long Halloween',creator:'Jeph Loeb',publisher:'DC',year:1996},
  {fetcher:async url=>response(url.includes('openlibrary') ? {docs:[{title:'Batman',subtitle:'The Long Halloween',author_name:['Jeph Loeb'],publisher:['DC Comics'],publish_year:[2011],cover_i:7}]} : {items:[]}), delay:async()=>{}});
assert.equal(lh.status,'confident');
console.log('cover-search distinctive corroborated: all assertions passed');
