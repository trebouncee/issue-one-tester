import {parseReceipt} from './receipt.js?v=35';
import {decodeBarcode, decodeCoverBarcode, recognizeCover, recognizeImage} from './decode.js?v=35';
import {normalizeCode, parseCode, lookupBarcodeDetails} from './lookup.js?v=35';
import {parseCoverText, lookupCoverTitle} from './cover-catalog.js?v=35';
import {titleSimilarity} from './title-match.js?v=35';
import { lookupBarcodeOnline } from './scanner.js?v=35';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export {titleSimilarity};
const sameTitle=(a,b)=>titleSimilarity(a,b)>=0.88;
export function completeness(q) {
  const missing=['title','issueLabel','publisher','author','cover','releaseDate','amount','series','volume','upc'].filter(k=>!q[k] && !(k==='author'&&q.creator) && !(k==='amount'&&q.coverPrice));
  return {percent:Math.round((10-missing.length)*10),missing};
}
function spineViews(part) {
  return [0,Math.PI].map(angle=>{
    const c=document.createElement('canvas'),scale=Math.min(3,Math.max(1,100/part.height));
    c.width=Math.round(part.width*scale);c.height=Math.round(part.height*scale);
    const ctx=c.getContext('2d');ctx.filter='grayscale(1) contrast(1.7)';
    if(angle){ctx.translate(c.width,c.height);ctx.rotate(angle);}
    ctx.drawImage(part,0,0,c.width,c.height);return c;
  });
}

export function detectSplits(imageData, width, height) {
  const data = imageData.data, scores = new Float64Array(width);
  const gray = i => (data[i] * .299 + data[i+1] * .587 + data[i+2] * .114);
  for (let x=2; x<width-2; x++) {
    let sum=0;
    for (let y=0; y<height; y+=2) {
      const i=(y*width+x)*4;
      sum+=Math.abs(gray(i)-gray(i-4));
    }
    scores[x]=sum;
  }
  const min=Math.max(12,Math.round(width/90));
  const ranked=Array.from(scores,(v,x)=>({v,x})).filter(a=>a.x>min && a.x<width-min && a.v>=scores[a.x-1] && a.v>=scores[a.x+1]).sort((a,b)=>b.v-a.v);
  const selected=[0,width];
  const average=scores.reduce((a,b)=>a+b,0)/width;
  for (const {v,x} of ranked) {
    if (v<average*1.35 || selected.length>=81) break;
    if (selected.every(y=>Math.abs(y-x)>=min)) selected.push(x);
  }
  return selected.sort((a,b)=>a-b).slice(1,-1).map(x=>x/width);
}

export function parseCandidate(text, confidence=0) {
  const lines=String(text||'').split(/\n/).map(s=>s.replace(/[|_]+/g,' ').replace(/\s+/g,' ').trim()).filter(s=>s.length>2 && /[a-z]/i.test(s));
  const title=lines[0] || '';
  const volume=(String(text).match(/\b(?:vol(?:ume)?\.?|book|part)\s*\d+/i)||[])[0]||'';
  const author=(lines.find(s=>/^by\s+/i.test(s))||'').replace(/^by\s+/i,'') || lines[1] || '';
  return {title, author, volume, confidence:Math.round(confidence||0)};
}

async function fetchJSON(url) {
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),7000);
  try { const r=await fetch(url,{signal:controller.signal}); return r.ok?await r.json():null; }
  catch { return null; } finally { clearTimeout(timer); }
}

export async function lookupCandidate(query, upc='') {
  return upc?(await lookupBarcodeDetails(upc)).details:(await lookupCoverTitle(query)).details;
}
const outcome = status => ({
  match:'Catalog match. Review before accepting.',
  limited:'Rate-limited. Retry later or enter details.',
  'no-match':'No free catalog match. Enter details or retry.',
  invalid:'Enter a valid UPC or ISBN.'
}[status]||'Lookup unavailable. Enter details or retry.');
async function readCover(image) {
  let raw='';
  try {raw=await recognizeCover(image);}
  catch {try {raw=await recognizeImage(image);} catch {}}
  return {...parseCoverText(raw),raw};
}
let ocrModule;
async function recognize(canvas) {
  if ('TextDetector' in window) {
    try {
      const results=await new window.TextDetector().detect(canvas);
      if(results.length) return {text:results.map(r=>r.rawValue).join('\n'),confidence:65};
    } catch {}
  }
  if (!navigator.onLine) throw new Error('Offline. Enter details manually.');
  ocrModule ||= import('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js').catch(e=>{ocrModule=null;throw e;});
  const mod=await ocrModule;
  const result=await (mod.default||mod).recognize(canvas,'eng');
  return result.data;
}

export function openAutoImport(onAdd, initialPhoto=null) {
  const dialog=document.createElement('dialog');
  dialog.className='import-dialog';
  document.body.append(dialog);
  let receiptText='', image=null, splits=[], queue=[], mode='cover', busy=false, drag=-1, message='', serial=0, top=0, bottom=1;
  const canvas=document.createElement('canvas');
  const close=()=>{dialog.close();dialog.remove();};
  const render=()=>{
    dialog.innerHTML='<header class="sheet-head"><div><p class="eyebrow">Search / Add</p><h2>Photo import</h2></div><button type="button" data-i="close" class="btn btn-ghost">Close</button></header>'+
      '<p>One cover or UPC at a time works best. Single spine is optional; bulk shelf scanning is experimental.</p>'+
      '<p class="field-hint">Free catalogs may lack single issues or rate-limit requests. OCR reads text only. Covers without a masthead need a title or UPC.</p>'+
      '<div class="import-actions"><label>Photo type <select id="import-mode"><option value="cover">Cover</option><option value="upc">UPC</option><option value="spine">Single spine</option><option value="bulk">Bulk spines (experimental)</option></select></label>'+
      '<label class="btn btn-ghost file-btn">Upload photo<input id="import-file" type="file" accept="image/*"></label><label class="btn btn-ghost file-btn">Camera<input id="import-camera" type="file" accept="image/*" capture="environment"></label></div>'+
      '<label class="form-field"><span>Paste receipt</span><textarea id="receipt-text" rows="5" placeholder="Paste order email text">'+esc(receiptText)+'</textarea></label><button type="button" class="btn btn-ghost" data-i="receipt">Parse</button>'+
      '<div id="import-image"></div><div id="import-controls"></div>'+
      '<label class="form-field"><span>Manual UPC or title</span><input id="import-query" placeholder="Enter a title or UPC"></label>'+
      '<button type="button" class="btn btn-ghost" data-i="manual">Add candidate</button>'+
      '<p role="status" id="import-status">'+esc(message)+'</p><div id="import-queue"></div>';
    dialog.querySelector('#import-mode').value=mode;
    if(image) {
      const holder=dialog.querySelector('#import-image');
      canvas.className='import-canvas'; holder.append(canvas);
      const controls=dialog.querySelector('#import-controls');
      if(mode!=='cover' && mode!=='upc') controls.innerHTML='<p>Drag split lines to adjust. Click the photo to add a line. Remove selected lines below.</p>'+
        '<label>Crop top <input id="crop-top" type="range" min="0" max="90" value="'+Math.round(top*100)+'"></label>'+
        '<label>Crop bottom <input id="crop-bottom" type="range" min="10" max="100" value="'+Math.round(bottom*100)+'"></label>'+
        '<div class="import-actions">'+splits.map((x,i)=>'<button class="btn btn-ghost" data-i="remove-line" data-index="'+i+'">Remove '+(i+1)+'</button>').join('')+
        '<button class="btn btn-primary" data-i="ocr" '+(busy?'disabled':'')+'>Read '+(splits.length+1)+' segment(s)</button></div>';
      draw();
    }
    renderQueue();
  };
  function draw() {
    if(!image) return;
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,canvas.width,canvas.height);
    ctx.strokeStyle='#ff503b';ctx.lineWidth=Math.max(2,canvas.width/350);
    for(const x of splits){ctx.beginPath();ctx.moveTo(x*canvas.width,0);ctx.lineTo(x*canvas.width,canvas.height);ctx.stroke();}
    for(const y of [top,bottom]){ctx.beginPath();ctx.moveTo(0,y*canvas.height);ctx.lineTo(canvas.width,y*canvas.height);ctx.stroke();}
  }
  function duplicate(q) {
    return queue.some(other=>other.id!==q.id && other.decision!=='Rejected' && norm(other.title)===norm(q.title) && norm(q.title)) ||
      document.dispatchEvent(new CustomEvent('issue-one-check-duplicate',{detail:q,cancelable:true})) === false;
  }
  function renderQueue() {
    const el=dialog.querySelector('#import-queue');
    el.innerHTML=queue.length?'<h3>Confirm queue</h3><div class="import-actions"><button class="btn btn-ghost" data-i="high">Accept high confidence</button><button class="btn btn-primary" data-i="commit">Add accepted</button></div>'+
      queue.map(q=>'<article class="import-card" data-id="'+q.id+'">'+
        (q.cover?'<img class="import-cover" src="'+esc(q.cover)+'" alt="Cover preview">':'')+
        '<p>'+esc(q.lookupStatus||('Reading confidence '+q.confidence+'%'))+' '+(duplicate(q)?' · Possible duplicate':'')+' · '+esc(q.decision||'Pending')+'</p>'+
        '<p>Details '+completeness(q).percent+'% · Missing: '+esc(completeness(q).missing.join(', ')||'none')+'</p>'+
        (q.raw?'<p>OCR: '+esc(q.raw)+'</p>':'')+
        (q.matchConfidence!==undefined?'<p>Match confidence: '+esc(q.matchConfidence)+'%</p>':'')+
        '<label>Title<input data-field="title" value="'+esc(q.title)+'"></label>'+
        '<label>Author<input data-field="author" value="'+esc(q.author)+'"></label>'+
        '<label>Series<input data-field="series" value="'+esc(q.series)+'"></label>'+
        '<label>Issue #<input data-field="issueLabel" value="'+esc(q.issueLabel)+'"></label>'+
        '<label>Publisher<input data-field="publisher" value="'+esc(q.publisher)+'"></label>'+
        '<label>Variant<input data-field="variant" value="'+esc(q.variant)+'"></label>'+
        '<label>Release date<input type="text" placeholder="YYYY or YYYY-MM-DD" data-field="releaseDate" value="'+esc(q.releaseDate)+'"></label>'+
        '<label>Price<input type="number" min="0" step="0.01" data-field="amount" value="'+esc(q.amount)+'"></label>'+
        '<label>Quantity<input type="number" min="1" data-field="quantity" value="'+esc(q.quantity||1)+'"></label>'+
        '<label>Volume<input data-field="volume" value="'+esc(q.volume)+'"></label>'+
        '<label>UPC / ISBN<input data-field="upc" value="'+esc(q.upc)+'"></label>'+
        (q.segment?'<details><summary>Crop this segment</summary>'+['Left','Top','Right','Bottom'].map((side,i)=>'<label>'+side+' <input type="range" min="0" max="100" data-crop="'+i+'" value="'+(q.crop?.[i] ?? (i<2?0:100))+'"></label>').join('')+'<button class="btn btn-ghost" data-i="crop-read">Read crop</button></details>':'')+
        '<label>Destination<select data-field="dest">'+['Library','TBR','Pull'].map(d=>'<option '+(q.dest===d?'selected':'')+'>'+d+'</option>').join('')+'</select></label>'+
        '<div class="import-actions"><button class="btn btn-ghost" data-i="lookup">Look up</button>'+(q.segment?'<button class="btn btn-ghost" data-i="reread">Read rotated</button>':'')+'<button class="btn btn-ghost" data-i="accept">Accept</button><button class="btn btn-ghost" data-i="reject">Reject</button></div>'+
        '</article>').join(''):'';
  }
  function addCandidate(c) {queue.push({...c,id:++serial,dest:'Library',decision:'Pending'});}
  async function load(file) {
    if(!file || busy) return;
    try {
      const bmp=await createImageBitmap(file);
      const scale=Math.min(1,1800/bmp.width,1400/bmp.height);
      canvas.width=Math.round(bmp.width*scale);canvas.height=Math.round(bmp.height*scale);
      image=document.createElement('canvas');
      image.width=canvas.width;image.height=canvas.height;
      image.getContext('2d').drawImage(bmp,0,0,image.width,image.height);
      bmp.close();
      top=0;bottom=1;
      const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,canvas.width,canvas.height);
      splits=mode==='bulk'?detectSplits(ctx.getImageData(0,0,canvas.width,canvas.height),canvas.width,canvas.height):[];
      message='Decoding…';render();
      busy=true;
      let code='';
      try {code=await (mode==='cover'?decodeCoverBarcode(image):decodeBarcode(image));} catch {}
      const preview=image.toDataURL('image/jpeg',.78);
      if(code) {
        const item={title:'',upc:code,cover:preview,confidence:95,...parseCode(code)};
        addCandidate(item);message='UPC '+code+' read — looking up…';render();
        const result=await lookupBarcodeDetails(code);
        const q=queue[queue.length-1];
        Object.assign(q,result.details||{});
        q.author=q.creator||q.author||'';
        q.cover ||= preview;
        q.lookupStatus=outcome(result.status);
        message=q.lookupStatus;
      } else if(mode==='cover' || mode==='upc') {
        message=mode==='cover'?'Reading cover text…':'No barcode found. Enter the UPC manually.';
        render();
        const candidate=mode==='cover'?await readCover(image):{title:'',author:'',raw:''};
        const q={...candidate,cover:preview,confidence:candidate.title?65:0};
        if(candidate.title){
          const result=await lookupCoverTitle(candidate.title);
          if(result.details) {
            const original=candidate.title;
            Object.assign(q,result.details,{title:result.details.title||original});
            q.author=result.details.author||candidate.author;
            q.cover=preview;
          }
          q.matchConfidence=result.confidence;
          q.lookupStatus=outcome(result.status);
        } else q.lookupStatus='No readable title on this cover. Type the title or scan the UPC.';
        addCandidate(q);message=q.lookupStatus;
      } else message='No barcode found. Review split lines and read text.';
      busy=false;render();
    } catch {busy=false;message='Could not open this image.';render();}
  }
  dialog.addEventListener('change',e=>{
    if(e.target.id==='import-mode'){mode=e.target.value;if(mode!=='bulk') splits=[];render();return;}
    if(e.target.type==='file') load(e.target.files[0]);
    const card=e.target.closest('.import-card');
    if(card && e.target.dataset.field){const q=queue.find(x=>x.id===Number(card.dataset.id));q[e.target.dataset.field]=e.target.value;q.decision='Pending';}
  });
  dialog.addEventListener('input',e=>{
    if(e.target.id==='receipt-text') receiptText=e.target.value;
    if(e.target.id==='crop-top'){top=Math.min(Number(e.target.value)/100,bottom-.1);draw();}
    if(e.target.id==='crop-bottom'){bottom=Math.max(Number(e.target.value)/100,top+.1);draw();}
    const card=e.target.closest('.import-card');
    if(card && e.target.dataset.crop!==undefined){const q=queue.find(x=>x.id===Number(card.dataset.id));q.crop ||= [0,0,100,100];q.crop[Number(e.target.dataset.crop)]=Number(e.target.value);}
    if(card && e.target.dataset.field){const q=queue.find(x=>x.id===Number(card.dataset.id));q[e.target.dataset.field]=e.target.value;q.decision='Pending';}
  });
  canvas.addEventListener('pointerdown',e=>{
    if(mode!=='bulk') return;
    const r=canvas.getBoundingClientRect(), x=Math.max(.01,Math.min(.99,(e.clientX-r.left)/r.width));
    drag=splits.findIndex(s=>Math.abs(s-x)<.025);
    if(drag<0){splits.push(x);drag=splits.length-1;}
    canvas.setPointerCapture(e.pointerId);draw();
  });
  canvas.addEventListener('pointermove',e=>{
    if(drag<0)return;
    const r=canvas.getBoundingClientRect();splits[drag]=Math.max(.01,Math.min(.99,(e.clientX-r.left)/r.width));draw();
  });
  canvas.addEventListener('pointerup',()=>{if(drag>=0){splits.sort((a,b)=>a-b);drag=-1;render();}});
  dialog.addEventListener('click',async e=>{
    e.stopPropagation();
    const button=e.target.closest('[data-i]');if(!button || busy && button.dataset.i!=='close') return;
    const action=button.dataset.i, card=button.closest('.import-card'), q=card && queue.find(x=>x.id===Number(card.dataset.id));
    if(action==='close'){close();return;}
    if(action==='remove-line') splits.splice(Number(button.dataset.index),1);
    if(action==='receipt'){
      const rows=parseReceipt(dialog.querySelector('#receipt-text').value);
      if(!rows.length){message='No order items found. Check the pasted text and retry.';render();return;}
      busy=true;message='Looking up receipt items…';render();
      for(let i=0;i<rows.length;i++){
        message='Looking up item '+(i+1)+' of '+rows.length+'…';
        const status=dialog.querySelector('#import-status');if(status)status.textContent=message;
        const row=rows[i], hit=await lookupCandidate(row.title);
        addCandidate({...hit,...row, title:row.title,author:hit?.author||hit?.creator||'',confidence:0,
          lookupStatus:hit?'Catalog details available. Review before accepting.':'No catalog match. Edit or retry lookup.'});
        queue[queue.length-1].dest='Pull';
      }
      busy=false;message='Receipt parsed. Review each candidate before accepting.';
    }
    if(action==='manual'){
      const value=dialog.querySelector('#import-query').value.trim();if(!value)return;
      const upc=normalizeCode(value);
      const item={title:upc?'':value,upc,confidence:0,...(upc?parseCode(upc):{})};
      addCandidate(item);
      busy=true;message='Looking up candidate…';render();
      const result=upc?await lookupBarcodeDetails(upc):await lookupCoverTitle(item.title);
      const hit=result.details;
      Object.assign(queue[queue.length-1],hit||{});
      queue[queue.length-1].author=hit?.creator||hit?.author||'';
      queue[queue.length-1].lookupStatus=outcome(result.status);
      queue[queue.length-1].matchConfidence=result.confidence||0;
      busy=false;message=outcome(result.status);
    }
    if(action==='ocr'){
      busy=true; message='Reading segments. First use may download OCR data.';render();
      const points=[0,...splits.slice().sort((a,b)=>a-b),1];
      for(let i=0;i<points.length-1;i++){
        const status=dialog.querySelector('#import-status');
        if(status) status.textContent='Reading segment '+(i+1)+' of '+(points.length-1)+'…';
        const part=document.createElement('canvas'), x=Math.round(points[i]*canvas.width), w=Math.max(1,Math.round(points[i+1]*canvas.width)-x);
        const y=Math.round(top*canvas.height), h=Math.max(1,Math.round(bottom*canvas.height)-y);
        const vertical=(mode==='bulk'||mode==='spine') && w<h*.65;
        part.width=vertical?h:w;part.height=vertical?w:h;
        const ctx=part.getContext('2d');
        if(vertical){ctx.translate(0,w);ctx.rotate(-Math.PI/2);}
        ctx.drawImage(image,x,y,w,h,0,0,w,h);
        let result={text:'',confidence:0};
        try {
          let code='';
          try {code=await decodeBarcode(part);} catch {}
          if(code) result={text:code,confidence:95};
          else {
            const readings=[];
            for(const view of spineViews(part)) {
              const text=await recognizeImage(view);
              readings.push(text);
            }
            readings.sort((a,b)=>(b.match(/[a-z]{3,}/gi)||[]).length-(a.match(/[a-z]{3,}/gi)||[]).length);
            result={text:readings[0]||'',confidence:65};
          }
        } catch { message='OCR unavailable. Enter details manually.'; }
        const candidate=parseCandidate(result.text,result.confidence);
        const upc=normalizeCode(result.text) || String(result.text||'').match(/\b(?:\d{17}|\d{13}|\d{12})\b/)?.[0]||'';
        if(mode==='upc' && upc) candidate.title='';
        const item={...candidate,raw:result.text,upc,segment:part,...(upc?parseCode(upc):{})};
        if(candidate.title || upc){
          const hit=await lookupCandidate(candidate.title,upc);
          if(hit) Object.assign(item,{...hit,title:hit.title||candidate.title,author:hit.author||hit.creator||candidate.author,matchConfidence:Math.round(titleSimilarity(candidate.title,hit.title)*100)});
          else if(!upc) {item.title='';item.lookupStatus='No confident match. Edit the title or retry.';}
        }
        addCandidate(item);
      }
      busy=false;if(!message.startsWith('OCR unavailable'))message='Review every candidate before adding.';
    }
    if(action==='lookup' && q){
      busy=true; message='Looking up candidate…';render();
      const hit=await lookupCandidate(q.title,q.upc);
      if(hit) Object.assign(q,{...hit,title:hit.title||q.title,author:hit.author||hit.creator||q.author,decision:'Pending'});
      q.lookupStatus=outcome(hit?'match':'no-match');
      message=hit?'Match found. Review the details.':'No match. Edit details or retry lookup.';busy=false;
    }
    if(action==='reread' && q?.segment){
      busy=true;message='Reading rotated segment…';render();
      const rotated=document.createElement('canvas');rotated.width=q.segment.width;rotated.height=q.segment.height;
      const ctx=rotated.getContext('2d');ctx.translate(rotated.width,rotated.height);ctx.rotate(Math.PI);ctx.drawImage(q.segment,0,0);
      try {const result=await recognize(rotated);Object.assign(q,parseCandidate(result.text,result.confidence),{decision:'Pending'});message='Review the new reading.';}
      catch {message='OCR unavailable. Edit manually.';} busy=false;
    }
    if(action==='crop-read' && q?.segment){
      const [l,t,r,b]=q.crop||[0,0,100,100], src=q.segment;
      if(r<=l || b<=t){message='Crop edges must leave a positive area.';render();return;}
      const crop=document.createElement('canvas');
      crop.width=Math.max(1,Math.round(src.width*(r-l)/100));
      crop.height=Math.max(1,Math.round(src.height*(b-t)/100));
      crop.getContext('2d').drawImage(src,src.width*l/100,src.height*t/100,crop.width,crop.height,0,0,crop.width,crop.height);
      busy=true;message='Reading crop…';render();
      try {const result=await recognize(crop);Object.assign(q,parseCandidate(result.text,result.confidence),{decision:'Pending'});message='Review the cropped reading.';}
      catch {message='OCR unavailable. Edit manually.';} busy=false;
    }
    if(action==='accept' && q && q.title.trim()) q.decision='Accepted';
    if(action==='reject' && q) q.decision='Rejected';
    if(action==='high') for(const item of queue) if(item.confidence>=85 && item.title && item.decision==='Pending' && !duplicate(item)) item.decision='Accepted';
    if(action==='commit'){
      const accepted=queue.filter(item=>item.decision==='Accepted' && item.title.trim());
      if(accepted.length){onAdd(accepted);queue=queue.filter(item=>!accepted.includes(item));message=accepted.length+' candidate(s) added.';}
    }
    render();
  });
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  render();dialog.showModal();
  if(initialPhoto) fetch(initialPhoto).then(r=>r.blob()).then(load).catch(()=>{message='Could not open this image.';render();});
}
