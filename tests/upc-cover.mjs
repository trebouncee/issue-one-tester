import assert from 'node:assert/strict';
import {normalizeCode,parseCode,cleanUpcTitle,parseSource,lookupBarcodeDetails,sourceUrls} from '../js/lookup.js';
import {parseCoverText,lookupCoverTitle} from '../js/cover-catalog.js';
import {createSeedState} from '../js/data.js';

assert.equal(normalizeCode('9781401245252'),'9781401245252');
assert.deepEqual([parseCode('75960609134800311').publisher,parseCode('75960609134800311').issueLabel,parseCode('75960609134800311').variant],['Marvel','3','Cover A · 1st printing']);
assert.deepEqual([parseCode('76194136888700311').publisher,parseCode('76194136888700311').issueLabel],['DC','3']);
assert.equal(parseCode('9781401245252').issueLabel,'');
assert.equal(cleanUpcTitle('Marvel Comics: Uncanny X-men 3 (2019) - Bn - Bagged And Boarded'),'Uncanny X-Men');
assert.equal(parseCoverText('DC COMICS\nVIXEN:\nNYC\nVOLUME ONE\nBy Example Writer').title,'VIXEN: NYC');
assert.equal(parseCoverText('VIXEN:\nNYC\nVOLUME ONE').volume,'1');
assert.equal(parseCoverText('MARVEL\nAbsolute Wonder Woman\n#1').issueLabel,'1');
assert.equal(parseCoverText('BATMAN & ROBIN\nBATMAN REBORN\nDC COMICS').title,'BATMAN & ROBIN: BATMAN REBORN');
assert.equal(parseCoverText('').title,'');
assert.equal(parseCoverText('DC COMICS\n$3.99\nRATED T').title,'');
const response=data=>({ok:true,json:async()=>data});
const no={ok:false,status:404};
const isbn=await lookupBarcodeDetails('9781401245252',async url=>{
 if(url.includes('/isbn/'))return response({title:'Watchmen',publishers:['DC'],publish_date:'2014',covers:[123],number_of_pages:416,authors:[{key:'/authors/OL1A'}]});
 if(url.includes('/authors/'))return response({name:'Alan Moore'});
 if(url.includes('googleapis'))return response({items:[{volumeInfo:{title:'Watchmen',authors:['Alan Moore'],publishedDate:'2014',publisher:'DC'}}]});
 return no;
},null);
assert.equal(isbn.details.creator,'Alan Moore');
assert.equal(isbn.details.releaseDate,'2014');
assert.equal(isbn.details.publisher,'DC');
assert.ok(isbn.details.cover.includes('/123-'));
assert.equal(parseSource('google',{items:[{volumeInfo:{title:'Book',publishedDate:'1990'}}]}).releaseDate,'1990');
const dc=await lookupBarcodeDetails('76194136888700311',async()=>no,null);
assert.equal(dc.status,'no-match');assert.equal(dc.details,null);
let calls=0;
const storage=new Map();
const adapter={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
const fetcher=async url=>{
 if(url.includes('upcitemdb')){calls++;return calls===1?{ok:false,status:429}:response({items:[{title:'Marvel Comics: Uncanny X-men 3 (2019) - Bn - Bagged And Boarded'}]});}
 return no;
};
const hit=await lookupBarcodeDetails('75960609134800311',fetcher,adapter,async()=>{});
assert.equal(hit.details.title,'Uncanny X-Men');assert.equal(hit.details.issueLabel,'3');
await lookupBarcodeDetails('75960609134800311',fetcher,adapter,async()=>{});
assert.equal(calls,2);
const weak=await lookupCoverTitle('Vixen NYC',async()=>response({docs:[{title:'Unrelated Book'}]}),async()=>{});
assert.equal(weak.status,'no-match');assert.equal(weak.details,null);
const seed=createSeedState();
assert.deepEqual([seed.runs.length,seed.pullItems.length,seed.physicalTbr.items.length],[0,0,0]);
assert.equal(sourceUrls('9781401245252')[0][0],'openlibrary');
console.log('v21 UPC, cover, source fixtures, retry/cache and blank seed passed.');
