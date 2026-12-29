import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {framesFor} from '../../dist/study/archive.js';
import {engine,timeline,SAMPLE_COUNT,PILOT_COUNT,readBranches,packBranches} from '../../dist/study/analysis.js';
import {assetTag,pack,unpack,SHARD_SIZE} from '../../dist/study/snapshot.js';
import {driver} from './native.mjs';
const root=resolve(import.meta.dirname,'../..'),dir=root+'/dist/study';
const build=resolve(process.env.BUILD||root+'/outputs/academy');
const get=async path=>JSON.parse(await readFile(path,'utf8'));
const archive=await get(dir+'/archive.json');
const auditOnly=process.argv.includes('--check');
const bytes=await readFile(dir+'/engine.wasm'),config=await get(dir+'/model.json'),tag=assetTag(bytes,config);
const cache=build+'/archive-'+tag;
const workers=+(process.env.PARTS||1),slot=+(process.env.SLOT||0);
const packageOnly=process.argv.includes('--pack');
assert(workers>=1&&slot>=0&&slot<workers);
const model=await engine(bytes,config);
const cpu=packageOnly||auditOnly?null:driver(build+'/rate-driver',config,model,SAMPLE_COUNT);
await mkdir(cache,{recursive:true});
let played=0,choices=0,total=0,elapsed=Date.now();
const shards=[];
try {
 for(const r of archive) {
   if(!packageOnly&&r.idx%workers!==slot)continue;
   const dest=cache+'/'+r.idx+'.json';
   let cached=null;
   if(!auditOnly)try{cached=await get(dest);}catch{}
   if(cached&&(cached.key!==r.sourceIdx||cached.tag!==tag))cached=null;
   if(packageOnly){
     assert(cached,'Missing public hand '+r.idx);
     const key=Math.floor(r.idx/SHARD_SIZE);
     shards[key]??={tag,rows:{}};
     shards[key].rows[r.idx]=cached.rows;choices+=Object.keys(cached.rows).length;
     continue;
   }
   if(cached)continue;
   const {frames,decisions}=timeline(framesFor(r));
   assert.deepEqual(frames.at(-1).view.result.deltas,r.delta,'settlement '+r.sourceIdx);
   const rows={};
   for(const i of decisions) {
     const pos=frames[i].position;
     const result=model.evaluate(pos);
     if(pos.extra){
       if(!auditOnly){
         const outcomes=await cpu.branches(pos,result,SAMPLE_COUNT+PILOT_COUNT);
         rows[i]=packBranches(result,outcomes,SAMPLE_COUNT);
         assert(readBranches(rows[i],result));
       }
       choices++;
       continue;
     }
     assert.equal(result.items.reduce((a,b)=>a+b.votes,0),64);
     if(!auditOnly){
       const stats=await cpu.compare(pos,result);
       const row=pack(result,stats),check=unpack(row,result,SAMPLE_COUNT);
       for(const k of ['impact','regret'])assert(Math.abs(stats[k]-check[k])<1e-6);
       for(const q of ['ab','ac','bc'])for(const k of ['mean','se','swing','changed'])
          assert(Math.abs(stats[q][k]-check[q][k])<1e-6);
       rows[i]=row;
     }
     choices++;
   }
   if(!auditOnly) {
     await writeFile(dest+'.tmp',JSON.stringify({tag,key:r.sourceIdx,rows}));
     await rename(dest+'.tmp',dest);
   }
   played++;
   if(played%20===1)console.log(slot,r.idx,played,'hands',choices,'decisions',Math.round((Date.now()-elapsed)/1000),'s');
 }
} finally {cpu?.close();}
if(packageOnly){
 const output=dir+'/precalc';await mkdir(output,{recursive:true});
 for(const [i,shard]of shards.entries()) {
   const json=JSON.stringify(shard);total+=json.length;
   await writeFile(output+'/'+i+'.json',json);
 }
 console.log('cached archive',archive.length,'hands',choices,'decisions',total,'bytes',tag);
} else console.log('checked',played,'hands',choices,'actions');
