import {lookupCoverTitle} from './cover-catalog.js?v=32';
import {titleSimilarity} from './title-match.js?v=32';
// Barcode interpretation and public catalog lookup.
const publishers = [
  ['759606','Marvel'], ['761941','DC'], ['709853','Image'],
  ['761568','Dark Horse'], ['827714','IDW'], ['844284','BOOM! Studios']
];
export function normalizeCode(value) {
  let s=String(value||'').replace(/[\s-]/g,'');
  if(s.length===13 && s.startsWith('0')) s=s.slice(1);
  if(s.length===18 && s.startsWith('0')) s=s.slice(1);
  return /^(?:\d{12}|\d{13}|\d{17})$/.test(s)?s:'';
}
export function parseCode(value) {
  const barcode=normalizeCode(value);
  if(!barcode) return {};
  const base=barcode.slice(0,12);
  const publisher=publishers.find(([prefix])=>base.startsWith(prefix))?.[1]||'';
  const addon=barcode.length===17?barcode.slice(12):'';
  const issueLabel=addon?String(Number(addon.slice(0,3))):'';
  const cover=addon && Number(addon[3])>0?'Cover '+String.fromCharCode(64+Number(addon[3])):'';
  const printing=addon && Number(addon[4])>0?['','1st','2nd','3rd'][Number(addon[4])]||Number(addon[4])+'th':'';
  const variant=[cover,printing?printing+' printing':''].filter(Boolean).join(' · ');
  return {barcode,upc:barcode,publisher,issueLabel,variant,category:publisher==='Marvel'?'Marvel':publisher==='DC'?'DC':publisher?'Indie':barcode.startsWith('978')||barcode.startsWith('979')?'Indie':'',note:publisher};
}
export function mergeDetails(local, matches) {
  const out={...local};
  for(const match of matches.filter(Boolean)) {
    for(const key of ['title','creator','cover','publisher','issueLabel','variant','releaseDate','volume','series','characters','storyline','coverPrice','pageCount','categories']) {
      if(!out[key] && typeof match[key]==='string' && match[key].trim()) out[key]=match[key].trim();
      else if(!out[key] && (key==='pageCount'||key==='categories') && match[key]) out[key]=match[key];
    }
  }
  const creators=[...new Set([local,...matches].filter(Boolean).flatMap(m=>String(m.creator||'').split(',').map(n=>n.trim()).filter(Boolean)))];
  if(creators.length)out.creator=creators.join(', ');
  out.note=[out.publisher,out.releaseDate].filter(Boolean).join(' · ');
  return out;
}
export function parseSource(source,data) {
  if(!data) return null;
  if(source==='upc') {
    const i=data.items?.[0]; if(!i?.title) return null;
    return {title:cleanUpcTitle(i.title), publisher:i.brand||'',cover:i.images?.[0]||'',creator:i.author||'',series:i.series||'',volume:i.volume||'',releaseDate:i.releaseDate||'',coverPrice:i.coverPrice||'',characters:i.characters||'',storyline:i.storyline||''};
  }
  if(source==='google') {
    const v=data.items?.[0]?.volumeInfo; if(!v?.title) return null;
    return {title:v.title,creator:(v.authors||[]).join(', '),publisher:v.publisher||'',releaseDate:/^\d{4}(?:-\d\d(?:-\d\d)?)?$/.test(v.publishedDate||'')?v.publishedDate:'',cover:(v.imageLinks?.thumbnail||'').replace(/^http:/,'https:'),series:v.series||'',volume:v.volume||'',pageCount:v.pageCount||0,categories:v.categories||[]};
  }
  if(source==='openlibrary') {
    const v=data; if(!v.title) return null;
    return {title:v.title,publisher:v.publishers?.[0]||'',releaseDate:v.publish_date||'',authors:v.authors||[],contributors:v.contributors||[],works:v.works||[],pageCount:v.number_of_pages||0,categories:v.subjects||[],cover:v.covers?.[0]?'https://covers.openlibrary.org/b/id/'+v.covers[0]+'-L.jpg':''};
  }
  if(source==='archive') {
    const v=data.response?.docs?.[0]; if(!v?.title) return null;
    return {title:Array.isArray(v.title)?v.title[0]:v.title,creator:Array.isArray(v.creator)?v.creator.join(', '):v.creator||''};
  }
  return null;
}
export function cleanUpcTitle(title) {
  return String(title||'').replace(/^(?:Marvel Comics|DC Comics|Image Comics|Marvel|DC)\s*:\s*/i,'')
    .replace(/\s*[-–]\s*(?:bn\s*[-–]\s*)?(?:bagged\s*(?:and|&)\s*boarded|bagged|boarded).*$/i,'')
    .replace(/\s*\(\d{4}\)\s*$/,'').replace(/\s+\d+\s*$/,'').trim()
    .replace(/\bX-men\b/gi,'X-Men');
}
export function isISBN(code) {
  return /^(?:978|979)\d{10}$/.test(code);
}
export function sourceUrls(code) {
  const base=code.length===17?code.slice(0,12):code;
  const q=encodeURIComponent(base);
  return isISBN(base) ? [
    ['openlibrary','https://openlibrary.org/isbn/'+q+'.json'],
    ['google','https://www.googleapis.com/books/v1/volumes?q='+encodeURIComponent('isbn:'+base)]
  ] : [['upc','https://api.upcitemdb.com/prod/trial/lookup?upc='+q]];
}
const CACHE_PREFIX='issue-one-tester:lookup:v22:';
async function requestJSON(url,fetcher,delay) {
  for(let attempt=0;attempt<2;attempt++){
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),6500);
    try {
      const r=await fetcher(url,{signal:controller.signal});
      if(r.status===429 && attempt===0){await delay(800);continue;}
      if(!r.ok)return {limited:r.status===429};
      return {data:await r.json()};
    } catch {return {};} finally {clearTimeout(timer);}
  }
  return {};
}
export async function lookupBarcodeDetails(value,fetcher=globalThis.fetch,storage=globalThis.localStorage,delay=ms=>new Promise(r=>setTimeout(r,ms))) {
  const code=normalizeCode(value); if(!code)return {status:'invalid',details:null};
  const key=CACHE_PREFIX+code;
  try {const saved=JSON.parse(storage?.getItem(key)||'null');if(saved?.details?.title && Date.now()-saved.timestamp<30*86400000)return {status:'match',details:saved.details};} catch {}
  const results=await Promise.all(sourceUrls(code).map(async ([source,url])=>{
    const result=await requestJSON(url,fetcher,delay);
    let details=parseSource(source,result.data);
    if(source==='openlibrary' && details){
      let authors=[...(Array.isArray(details.authors)?details.authors:[]),...(Array.isArray(details.contributors)?details.contributors:[])];
      if(!authors.length){
        for(const work of details.works||[]){
          if(!/^\/works\/OL\d+W$/.test(work.key||''))continue;
          const response=await requestJSON('https://openlibrary.org'+work.key+'.json',fetcher,delay);
          authors.push(...(response.data?.authors||[]));
        }
      }
      const names=await Promise.all(authors.map(async entry=>{
        const a=entry.author||entry;
        if(a.name)return a.name;
        if(!/^\/authors\/OL\d+A$/.test(a.key||''))return '';
        const author=await requestJSON('https://openlibrary.org'+a.key+'.json',fetcher,delay);
        return author.data?.name||'';
      }));
      details.creator=[...new Set(names.filter(Boolean))].join(', ');
      delete details.authors;delete details.contributors;delete details.works;
    }
    return {details,limited:result.limited};
  }));
  const found=results.map(r=>r.details).filter(x=>x?.title);
  if(!found.length)return {status:results.length && results.every(r=>r.limited)?'limited':'no-match',details:null};
  const local=parseCode(code);
  const details=mergeDetails(isISBN(code)?{...local,publisher:''}:local,found);
  if(!details.series && !isISBN(code))details.series=details.title;
  if(!isISBN(code) && (!details.creator || !details.cover || !details.releaseDate)){
    const extra=await lookupCoverTitle(details.title,fetcher,delay);
    if(extra.details && titleSimilarity(details.title,extra.details.title)>=.85){
      const d=extra.details;
      for(const k of ['cover','publisher','releaseDate','series'])if(!details[k] && d[k])details[k]=d[k];
      if(!details.creator && d.author)details.creator=d.author;
    }
  }
  try {storage?.setItem(key,JSON.stringify({details,timestamp:Date.now()}));} catch {}
  return {status:'match',details};
}
export async function lookupBarcodeOnline(value,fetcher=globalThis.fetch) {
  return (await lookupBarcodeDetails(value,fetcher)).details;
}
