import {sourceUrls,parseSource} from '../js/lookup.js';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const run=promisify(execFile);
const codes=['75960609134800311','76194136888700311','9781401245252'];
await Promise.all(codes.flatMap(code=>sourceUrls(code).map(async ([source,url])=>{
 try {
  const {stdout}=await run('curl',['-L','-s','--max-time','12','-w','\\n%{http_code}',url]);
  const lines=stdout.split('\n'); const status=lines.pop();
  let hit=null;try{hit=parseSource(source,JSON.parse(lines.join('\n')));}catch{}
  console.log(JSON.stringify({code,source,status,hit}));
 } catch(e){console.log(JSON.stringify({code,source,error:e.message.slice(0,100)}));}
})));
