import {normalizeCode} from './lookup.js?v=33';
let loading;
export function loadZXing() {
  if(window.ZXing?.BrowserMultiFormatReader) return Promise.resolve(window.ZXing);
  if(!loading) loading=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
    script.onload=()=>window.ZXing?.BrowserMultiFormatReader?resolve(window.ZXing):reject(new Error('Decoder unavailable.'));
    script.onerror=()=>reject(new Error('Decoder could not load. Check your connection.'));
    document.head.append(script);
  }).catch(e=>{loading=null;throw e;});
  return loading;
}
export async function decodeBarcode(image, harder=false) {
  if('BarcodeDetector' in window) {
    try {
      const detector=new window.BarcodeDetector({formats:['upc_a','ean_13']});
      const codes=await detector.detect(image);
      const code=codes.map(c=>normalizeCode(c.rawValue)).find(Boolean);
      if(code) return code;
    } catch {}
  }
  const z=await loadZXing();
  let canvas=image;
  if(!(image instanceof HTMLCanvasElement)) {
    const w=image.videoWidth||image.naturalWidth||image.width, h=image.videoHeight||image.naturalHeight||image.height;
    if(!w||!h) return '';
    canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    canvas.getContext('2d').drawImage(image,0,0,w,h);
  }
  try {
    const hints=harder && z.DecodeHintType ? new Map([[z.DecodeHintType.TRY_HARDER,true]]) : undefined;
    const reader=new z.BrowserMultiFormatReader(hints);
    const result=reader.decodeFromCanvas(canvas);
    const raw=result.getText();
    const addon=result.getResultMetadata?.()?.get(z.ResultMetadataType.UPC_EAN_EXTENSION);
    return normalizeCode(normalizeCode(raw).length===12 && addon?.length===5 ? normalizeCode(raw)+addon : raw);
  } catch {return '';}
}
export async function decodeCoverBarcode(image) {
  try {const code=await decodeBarcode(image,true);if(code)return code;} catch {}
  const w=image.width||image.naturalWidth,h=image.height||image.naturalHeight;
  if(!w||!h)return '';
  const regions=[[0,0,w,h],[0,h*.65,w,h*.35],[0,h*.5,w*.5,h*.5]];
  for(const [x,y,rw,rh] of regions){
    const scale=Math.min(2,2400/Math.max(rw,rh));
    const base=document.createElement('canvas');
    base.width=Math.max(1,Math.round(rw*scale));base.height=Math.max(1,Math.round(rh*scale));
    base.getContext('2d').drawImage(image,x,y,rw,rh,0,0,base.width,base.height);
    for(const angle of [Math.PI/2,-Math.PI/2,0]){
      if(x===0 && y===0 && angle===0)continue;
      const c=document.createElement('canvas'), rotated=angle!==0;
      c.width=rotated?base.height:base.width;c.height=rotated?base.width:base.height;
      const ctx=c.getContext('2d');ctx.translate(c.width/2,c.height/2);ctx.rotate(angle);
      ctx.drawImage(base,-base.width/2,-base.height/2);
      try {const code=await decodeBarcode(c,true);if(code)return code;} catch {}
    }
  }
  return '';
}
let coverOcrModule;
export async function recognizeCover(image) {
  coverOcrModule ||= import('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js').catch(e=>{coverOcrModule=null;throw e;});
  const mod=await coverOcrModule, worker=await (mod.default||mod).createWorker('eng');
  const readings=[];
  try {
    const crop=document.createElement('canvas');
    const w=image.width,h=image.height, top=Math.max(1,Math.round(h/2));
    const scale=Math.min(2,2400/Math.max(w,top));
    crop.width=Math.round(w*scale);crop.height=Math.round(top*scale);
    crop.getContext('2d').drawImage(image,0,0,w,top,0,0,crop.width,crop.height);
    const threshold=document.createElement('canvas');threshold.width=crop.width;threshold.height=crop.height;
    const ctx=threshold.getContext('2d');ctx.drawImage(crop,0,0);
    const pixels=ctx.getImageData(0,0,threshold.width,threshold.height);
    for(let i=0;i<pixels.data.length;i+=4){
      const gray=pixels.data[i]*.299+pixels.data[i+1]*.587+pixels.data[i+2]*.114;
      const v=gray>128?0:255;
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;
    }
    ctx.putImageData(pixels,0,0);
    for(const [view,psm] of [[image,'11'],[image,'6'],[crop,'11'],[threshold,'6']]){
      try {
        await worker.setParameters({tessedit_pageseg_mode:psm});
        readings.push((await worker.recognize(view)).data.text||'');
      } catch {}
    }
    const seen=new Set();
    return readings.flatMap(t=>t.split(/\n/)).filter(line=>{
      const key=line.trim().toLowerCase().replace(/\s+/g,' ');
      if(!key||seen.has(key))return false;seen.add(key);return true;
    }).join('\n');
  } finally {await worker.terminate();}
}
export async function recognizeImage(image) {
  if('TextDetector' in window) {
    try {const blocks=await new window.TextDetector().detect(image); if(blocks.length) return blocks.map(b=>b.rawValue).join('\n');} catch {}
  }
  const mod=await import('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js');
  const worker=await (mod.default||mod).createWorker('eng');
  try {return (await worker.recognize(image)).data.text;} finally {await worker.terminate();}
}
