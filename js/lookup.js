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
  return {barcode,publisher,issueLabel,variant,category:publisher==='Marvel'?'Marvel':publisher==='DC'?'DC':publisher?'Indie':barcode.startsWith('978')||barcode.startsWith('979')?'Indie':'',note:publisher};
}
export function mergeDetails(local, matches) {
  const out={...local};
  for(const match of matches.filter(Boolean)) {
    for(const key of ['title','creator','cover','publisher','issueLabel','variant','releaseDate','volume','series','characters','storyline','coverPrice']) {
      if(!out[key] && typeof match[key]==='string' && match[key].trim()) out[key]=match[key].trim();
    }
  }
  out.note=[out.publisher,out.releaseDate].filter(Boolean).join(' · ');
  return out;
}
export function parseSource(source,data) {
  if(!data) return null;
  if(source==='upc') {
    const i=data.items?.[0]; if(!i?.title) return null;
    return {title:i.title, publisher:i.brand||'',cover:i.images?.[0]||'',creator:i.author||'',series:i.series||'',volume:i.volume||'',releaseDate:i.releaseDate||'',coverPrice:i.coverPrice||'',characters:i.characters||'',storyline:i.storyline||''};
  }
  if(source==='google') {
    const v=data.items?.[0]?.volumeInfo; if(!v?.title) return null;
    return {title:v.title,creator:(v.authors||[]).join(', '),publisher:v.publisher||'',releaseDate:/^\d{4}-\d\d-\d\d$/.test(v.publishedDate||'')?v.publishedDate:'',cover:(v.imageLinks?.thumbnail||'').replace(/^http:/,'https:'),series:v.series||'',volume:v.volume||''};
  }
  if(source==='openlibrary') {
    const v=data; if(!v.title) return null;
    return {title:v.title,publisher:v.publishers?.[0]||'',cover:v.covers?.[0]?'https://covers.openlibrary.org/b/id/'+v.covers[0]+'-L.jpg':''};
  }
  if(source==='archive') {
    const v=data.response?.docs?.[0]; if(!v?.title) return null;
    return {title:Array.isArray(v.title)?v.title[0]:v.title,creator:Array.isArray(v.creator)?v.creator.join(', '):v.creator||''};
  }
  return null;
}
export function sourceUrls(code) {
  const base=code.length===17?code.slice(0,12):code;
  const q=encodeURIComponent(base);
  return [
    ['upc','https://api.upcitemdb.com/prod/trial/lookup?upc='+q],
    ['google','https://www.googleapis.com/books/v1/volumes?q='+encodeURIComponent('isbn:'+base)],
    ['openlibrary','https://openlibrary.org/isbn/'+q+'.json']
  ];
}
export async function lookupBarcodeOnline(value, fetcher=globalThis.fetch) {
  const code=normalizeCode(value); if(!code) return null;
  const results=await Promise.all(sourceUrls(code).map(async ([source,url])=>{
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),6500);
    try {const r=await fetcher(url,{signal:controller.signal}); return r.ok?parseSource(source,await r.json()):null;}
    catch {return null;} finally {clearTimeout(timer);}
  }));
  const found=results.filter(x=>x?.title);
  return found.length?mergeDetails(parseCode(code),found):null;
}
