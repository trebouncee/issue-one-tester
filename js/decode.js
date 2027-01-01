import {normalizeCode} from './lookup.js?v=20';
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
export async function decodeBarcode(image) {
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
    const reader=new z.BrowserMultiFormatReader();
    const result=reader.decodeFromCanvas(canvas);
    const raw=result.getText();
    const addon=result.getResultMetadata?.()?.get(z.ResultMetadataType.UPC_EAN_EXTENSION);
    return normalizeCode(normalizeCode(raw).length===12 && addon?.length===5 ? normalizeCode(raw)+addon : raw);
  } catch {return '';}
}
export async function recognizeImage(image) {
  if('TextDetector' in window) {
    try {const blocks=await new window.TextDetector().detect(image); if(blocks.length) return blocks.map(b=>b.rawValue).join(' ');} catch {}
  }
  const mod=await import('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.esm.min.js');
  const worker=await (mod.default||mod).createWorker('eng');
  try {return (await worker.recognize(image)).data.text;} finally {await worker.terminate();}
}
