// Parse plain-text order lines into editable candidates. No network access here.
export function parseReceipt(text) {
  const rows=[], seen=new Set();
  let current=null;
  const flush=()=>{
    if(!current?.title) return;
    const key=[current.title,current.issueLabel,current.variant].join('|').toLowerCase().replace(/\s+/g,' ').trim();
    if(!seen.has(key)){seen.add(key);rows.push(current);}
    current=null;
  };
  for(let line of String(text||'').split(/\r?\n/)){
    line=line.trim().replace(/^[•*]\s*/, '');
    if(!line) continue;
    if(/^(?:beyond comics|order (?:confirmation|number|#|date)|receipt|thank you|subtotal|sub-total|tax\b|sales tax|total\b|shipping\b|payment\b|billing\b|shipping address|date\b|\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b|(?:mon|tue|wed|thu|fri|sat|sun)(?:day)?[,\s])/i.test(line)) continue;
    const qty=line.match(/\b(?:qty|quantity|x)\s*[:x]?\s*(\d+)\b/i);
    const price=line.match(/\$\s*(\d+(?:\.\d{2})?)/);
    const issue=line.match(/(?:#\s*|\bissue\s+)(\d+(?:\.\d+)?)/i);
    const variant=line.match(/\b(?:cover|variant)\s+[A-Za-z0-9]+(?:\s+variant)?\b/i);
    if(!issue && !price && !/\b(?:TPB|HC|trade paperback|hardcover|graphic novel)\b/i.test(line)){
      if(current && (qty || variant)){if(qty)current.quantity=Number(qty[1]);if(variant)current.variant=variant[0];}
      continue;
    }
    let title=line.replace(/\$\s*\d+(?:\.\d{2})?/g,'').replace(/\b(?:qty|quantity|x)\s*[:x]?\s*\d+\b/ig,'')
      .replace(/(?:#\s*|\bissue\s+)\d+(?:\.\d+)?/ig,'').replace(/\b(?:cover|variant)\s+[A-Za-z0-9]+(?:\s+variant)?\b/ig,'')
      .replace(/[|–—]+/g,' ').replace(/\s+/g,' ').trim().replace(/\s*[-,:]+$/,'').trim();
    if(!title){if(current){if(price)current.amount=price[1];if(qty)current.quantity=Number(qty[1]);if(variant)current.variant=variant[0];}continue;}
    flush();
    current={title,issueLabel:issue?.[1]||'',variant:variant?.[0]||'',amount:price?.[1]||'',quantity:Math.max(1,Number(qty?.[1]||1))};
  }
  flush();return rows;
}
