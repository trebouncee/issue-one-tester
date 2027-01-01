import {titleSimilarity} from './title-match.js?v=35';

const boiler=/\b(?:marvel comics|dc comics|image comics|all in|webtoon|rated|parental advisory|direct edition|barcode|variant cover|have the magic touch)\b|^\s*(?:marvel|dc|image|\$\s*\d|\d+[\s\d-]*$)/i;
const credit=/^(?:by\s+|(?:written|art|letters|colors|cover|writer|artist)\s*(?:by|:)\s*)/i;
const nameLike=s=>/^[A-Z][a-z]+(?:[-'][A-Z]?[a-z]+)?(?:\s+[A-Z][a-z]+(?:[-'][A-Z]?[a-z]+)?){1,3}$/.test(s);
const givenNames=/^(?:grant|jasmine|manou|kelly|alan|dave|scott|tom|james|jane|john|jenny|jason|brian|mark|matt|dan|david|steve|jim|jill)\s+/i;
const creatorLine=s=>nameLike(s) || (givenNames.test(s) && /^[a-z]+(?:\s+[a-z]+){1,3}$/i.test(s));
export function scoreOcrLine(line) {
  const s=String(line||'').trim(), letters=s.match(/[a-z]/gi)||[], words=s.match(/[a-z]+/gi)||[];
  if(!s || boiler.test(s) || credit.test(s) || /["“”]|\b(?:vol(?:ume)?\.?|book)\s+\w+|^#\s*\d/i.test(s))return 0;
  if(letters.length<4 || letters.length/s.length<.65 || words.some(w=>w.length>18))return 0;
  const substantial=words.filter(w=>w.length>=3);
  const vowels=(s.match(/[aeiouy]/gi)||[]).length/letters.length;
  if(!substantial.length || vowels<.22 || vowels>.78 || words.filter(w=>w.length===1 && !/^[aAiI]$/.test(w)).length)return 0;
  if(/\d/.test(s) || /\.{2}|[^a-z\s:&!.'’?-]/i.test(s))return 0;
  if(creatorLine(s))return 0;
  const caps=s===s.toUpperCase();
  if(!caps && !/^[A-Z]/.test(s))return 0;
  return Math.min(100,substantial.reduce((n,w)=>n+w.length,0)*3)+(caps?25:0);
}
export function parseCoverText(text) {
  const lines=String(text||'').split(/\n/).map(s=>s.replace(/[|_]+/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean);
  const volumeText=String(text||'').match(/\b(?:vol(?:ume)?\.?|book)\s*(\d+|one|two|three|four|five)\b/i);
  const words={one:1,two:2,three:3,four:4,five:5};
  const volume=volumeText?String(words[volumeText[1].toLowerCase()]||Number(volumeText[1])):'';
  const issue=String(text||'').match(/#\s*(\d{1,4})\b/);
  const unique=[...new Set(lines.map(s=>s.toUpperCase()))];
  const ranked=unique.map((s,i)=>({s:s.replace(/\s*#\s*\d+\s*$/,'').trim(),i})).map(x=>({...x,score:scoreOcrLine(x.s)}))
    .filter(x=>x.score>0).sort((a,b)=>Math.abs(b.score-a.score)<=15?a.i-b.i:b.score-a.score);
  let title=ranked[0]?.s||'';
  if(title){
    const i=unique.findIndex(s=>s.replace(/\s*#\s*\d+\s*$/,'').trim()===title), next=unique[i+1];
    if(next && (scoreOcrLine(next)>0 || /^[A-Z]{3}$/.test(next)) && (title.endsWith(':') || (title.includes('&') && next.length<=24)))
      title=title.replace(/:$/,'')+': '+next;
  }
  const authors=lines.filter(s=>credit.test(s)||creatorLine(s)).filter(s=>!boiler.test(s))
    .map(s=>s.replace(credit,'').trim()).filter(s=>creatorLine(s));
  return {title,author:[...new Set(authors)].join(', '),volume,issueLabel:issue?.[1]||''};
}
async function getJSON(url,fetcher,delay) {
  for(let i=0;i<2;i++){
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),7000);
    try {
      const r=await fetcher(url,{signal:controller.signal});
      if(r.status===429 && !i){await delay(800);continue;}
      if(!r.ok)return {limited:r.status===429};
      return {data:await r.json()};
    } catch {return {};} finally {clearTimeout(timer);}
  }
  return {};
}
export async function lookupCoverTitle(query,fetcher=globalThis.fetch,delay=ms=>new Promise(r=>setTimeout(r,ms)),storage=globalThis.localStorage) {
  const title=String(query||'').trim();
  if(!title || !parseCoverText(title).title)return {status:'no-match',details:null,confidence:0};
  const key='issue-one-tester:title:v22:'+title.toLowerCase();
  try {const saved=JSON.parse(storage?.getItem(key)||'null');if(saved?.details && Date.now()-saved.timestamp<30*86400000)return saved.result;} catch {}
  const variants=[...new Set([title,title+' comic',title.replace(/\bvol(?:ume)?\.?\s*(\d+)/i,'').trim()+' volume'])];
  let best=null,score=0,attempted=0,limited=0;
  function consider(c){
    if(!c.title)return;
    const similarity=titleSimilarity(title,c.title);
    if(similarity>score){score=similarity;best=c;}
  }
  for(const q of variants){
    const ol=await getJSON('https://openlibrary.org/search.json?q='+encodeURIComponent(q)+'&limit=5&fields=title,author_name,publisher,first_publish_year,cover_i,series',fetcher,delay);
    attempted++;if(ol.limited)limited++;
    for(const v of ol.data?.docs||[])consider({title:v.title,author:(v.author_name||[]).join(', '),publisher:v.publisher?.[0]||'',releaseDate:String(v.first_publish_year||''),cover:v.cover_i?'https://covers.openlibrary.org/b/id/'+v.cover_i+'-L.jpg':'',series:v.series?.[0]||''});
    if(score>=.95)break;
  }
  if(score<.6){
    for(const q of variants){
      const gb=await getJSON('https://www.googleapis.com/books/v1/volumes?q='+encodeURIComponent(q)+'&maxResults=5',fetcher,delay);
      attempted++;if(gb.limited)limited++;
      for(const item of gb.data?.items||[]){const v=item.volumeInfo||{};consider({title:v.title,author:(v.authors||[]).join(', '),publisher:v.publisher||'',releaseDate:v.publishedDate||'',cover:(v.imageLinks?.thumbnail||'').replace(/^http:/,'https:'),series:v.series||''});}
      if(score>=.95)break;
    }
  }
  const confidence=Math.round(score*100);
  const result=score>=.6?{status:'match',details:best,confidence}:{status:attempted && limited===attempted?'limited':'no-match',details:null,confidence};
  if(result.details)try{storage?.setItem(key,JSON.stringify({details:result.details,result,timestamp:Date.now()}));}catch {}
  return result;
}
