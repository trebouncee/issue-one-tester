import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { detectSplits, parseCandidate } from '../js/auto-import.js';

const width=300, height=150, data=new Uint8ClampedArray(width*height*4);
for(let y=0;y<height;y++) for(let x=0;x<width;x++){
  const i=(y*width+x)*4;
  data[i]=data[i+1]=data[i+2]=Math.floor(x/60)%2?220:35;
  data[i+3]=255;
}
assert.deepEqual(detectSplits({data},width,height),[.2,.4,.6,.8]);
assert.deepEqual(parseCandidate('Sample Series\nBy Example Author\nVolume 2',91),
  {title:'Sample Series',author:'Example Author',volume:'Volume 2',confidence:91});
const colors=['#345','#654','#465','#546','#456'];
const names=['Sample One','Sample Two','Sample Three','Sample Four','Sample Five'];
const panels=names.map((name,i)=>'<rect x="'+(i*60)+'" width="60" height="150" fill="'+colors[i]+'"/><text transform="translate('+(i*60+34)+' 135) rotate(-90)" fill="white" font-size="12" font-family="sans-serif">'+name+'</text>').join('');
writeFileSync(new URL('./shelf-spines.svg',import.meta.url),'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="150" viewBox="0 0 300 150">'+panels+'</svg>');
console.log('Synthetic boundary and candidate parsing tests passed. Sample SVG written.');
