// Every file is one complete, restartable experiment. Do not mix engine
// versions or sampling budgets. The two half-batches are kept for audit.
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {resolve} from 'node:path';
import {driver} from './native.mjs';
import {engine,summarize,readBranches,packBranches,SAMPLE_COUNT as N,PILOT_COUNT as P} from '../../dist/study/analysis.js';
import {assetTag,pack,unpack} from '../../dist/study/snapshot.js';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'../..'),dir=root+'/dist/study';
const dest=resolve(process.env.BUILD||root+'/outputs/academy')+'/v12';
const get=async path=>JSON.parse(await readFile(path,'utf8'));
const bytes=await readFile(dir+'/engine.wasm'),config=await get(dir+'/model.json');
const tag=assetTag(bytes,config);
const {unique,tag:planned,rounds,pilot}=await get(dest+'/cases.json');
assert(planned===tag&&rounds===N&&pilot===P);
const wasm=await engine(bytes,config);
const cpu=driver(process.env.DRIVER||dest+'/rate-driver',config,wasm,N);
const survey=process.argv.includes('--survey');
const onlyOffers=survey||process.argv.includes('--offers');
const slot=+(process.env.SLOT||0),parts=+(process.env.PARTS||1);
assert(slot>=0&&slot<parts&&Number.isInteger(slot)&&Number.isInteger(parts));
const out=dest+'/samples-'+tag;
await mkdir(out,{recursive:true});
let n=0,existing=0,start=Date.now();
console.log('tag',tag,'slot',slot,'of',parts,'decisions',unique.length,'rounds',N);
try{
 for(let i=slot;i<unique.length;i+=parts) {
  const p=unique[i],file=out+'/'+i+'.json';
  if(onlyOffers&&!p.extra)continue;
  const r=wasm.evaluate(p);
  if(survey){
   await cpu.branches(p,r,4,n%53===0);
   n++;
   continue;
  }
  const decode=row=>p.extra?readBranches(row,r,N):unpack(row,r,N);
  let cached;
  try{cached=await get(file);}catch{}
  if(cached?.signature===JSON.stringify(p)&&decode(cached.row)){existing++;continue;}
  const scores=p.extra?await cpu.branches(p,r,N+P,i%151===0):await cpu.compare(p,r,true);
  const row=p.extra?packBranches(r,scores,N):pack(r,summarize(scores,N,r.actual));
  const decoded=decode(row);
  assert(decoded);
  const w=p.extra?r.items.length:3,startAt=p.extra?P:0;
  const order=p.extra?decoded.items.slice(0,2).map(a=>r.items.findIndex(b=>a.type===b.type&&a.tile===b.tile&&String(a.tiles)===String(b.tiles))):[0,1];
  assert(order.every(v=>v>=0)&&order[0]!==order[1]);
  function segment(from,count){
   let total=0,sq=0;
   for(let j=from;j<from+count;j++){
    const k=(j+startAt)*w,d=scores[k+order[0]]-scores[k+order[1]];
    total+=d;sq+=d*d;
   }
   return [total/count,Math.sqrt(Math.max(0,sq-total*total/count)/(count*(count-1)))];
  }
  const audit=[segment(0,1024),segment(1024,1024),segment(0,N/2),segment(N/2,N/2),segment(0,N)];
  assert(Math.abs(audit.at(-1)[0]-(decoded.stats??decoded).ab.mean)<1e-6);
  await writeFile(file+'.part',JSON.stringify({signature:JSON.stringify(p),row,audit}));
  await rename(file+'.part',file);
  if(++n%10===0||n===1)console.log(i,n,'done',Math.round((Date.now()-start)/1000),'s');
 }
}finally{cpu.close();}
console.log({n,existing});
