import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {gzipSync} from 'node:zlib';
const here=path.dirname(fileURLToPath(import.meta.url));
const dir=path.resolve(process.argv[2]||'report'),root=path.resolve(here,'../..');
const read=p=>fs.readFileSync(p,'utf8'), parsed=p=>JSON.parse(read(path.join(dir,p)));
const data=parsed('stats.json');
data.examples=parsed('examples.json');
if(fs.existsSync(path.join(dir,'highlights.html'))&&fs.existsSync(path.join(dir,'selection.json'))){
 const meta=parsed('selection.json'),games=parsed('picks.json');
 if(data.info.raw.rareSeats!==meta.indexSize||games.length!==meta.groups.length)throw Error('mismatched selection');
 if(games[0].idx===393825526&&games[0].awarded[0][2]===24){
  data.info.album={count:games.length,counts:meta.counts,show:Object.keys(meta.counts).map(k=>{
   const v=games.find((r,i)=>meta.groups[i].includes(k));
   return [k,meta.counts[k],v.idx+1,v.turn,v.high]
  })};
 }
}
const keys=data.examples.filter(x=>x.type==='six'||x.type==='four');
if(keys.length!==data.info.p.six+data.info.p.four)throw Error('replay and report counts differ');
if(data.info.end<36||!data.info.audit.verified)throw Error('missing historical prefix');
const entry=path.resolve(here,'research.js');
const js=(await build({entryPoints:[entry],write:false,bundle:true,minify:true,format:'iife',target:'es2020'})).outputFiles[0].text;
const css=read(path.join(root,'dist/ui/tiles.css'))+'\n'+read(path.join(here,'research.css'))+'\n'+read(path.join(here,'print.css'));
let html=read(path.join(here,'research.html'));
const values={CSS:css,JS:js,DATA:JSON.stringify(data).replaceAll('<','\\u003c'),GARDEN:'data:image/webp;base64,'+fs.readFileSync(path.join(root,'dist/art/verdant.webp')).toString('base64')};
for(const k of ['CSS','GARDEN','DATA','JS'])html=html.replaceAll('@@'+k+'@@',()=>values[k]);
if(/@@[A-Z]+@@/.test(html))throw Error('unresolved template');
fs.writeFileSync(path.join(dir,'league.html'),html);
console.log('league.html',Buffer.byteLength(html),'bytes,',gzipSync(html).length,'compressed,',keys.length,'linked records');
