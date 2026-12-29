// Prepare the shared AI trials and featured replays. --all also materialises
// every archive seat used by default. All other views run locally on demand.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {framesFor} from '../../dist/study/archive.js';
import {timeline,SAMPLE_COUNT,PILOT_COUNT} from '../../dist/study/analysis.js';
import {assetTag} from '../../dist/study/snapshot.js';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'../..'),dir=root+'/dist/study';
const build=resolve(process.env.BUILD||root+'/outputs/academy');
const dest=build+'/v12';
const get=async path=>JSON.parse(await readFile(path,'utf8'));
const tag=assetTag(await readFile(dir+'/engine.wasm'),await get(dir+'/model.json'));
await mkdir(dest,{recursive:true});
const groups=[],lookup=new Map(),unique=[];
function collect(r,key) {
 const {frames,decisions}=timeline(framesFor(r));
 assert.deepEqual(frames.at(-1).view.result.deltas,r.delta);
 const rows={};
 for (const i of decisions){
  const p=frames[i].position,signature=JSON.stringify(p);
  if(!lookup.has(signature)){lookup.set(signature,unique.length);unique.push(p);}
  rows[i]=lookup.get(signature);
 }
 groups.push({key,rows});
}
const archive=await get(dir+'/archive.json');
const featured=[36,3,1013,1112,0,9,1,2,4,5,6,7,8,10,11,12,13,14,15,16,17,18,19,20,244,523];
const trials=(await get(dir+'/results.json')).tests;
for(const i of featured.slice(0,6))collect(archive[i],'p'+i);
for(const t of [trials.at(-1),...trials.slice(0,-1)])for(const [j,c]of t.cases.entries())collect(c.sample,'t'+t.id+'-'+j);
for(const i of featured.slice(6))collect(archive[i],'p'+i);
if(process.argv.includes('--all'))for(const r of archive)if(!featured.includes(r.idx))collect(r,'p'+r.idx);
console.log({tag,hands:groups.length,decisions:groups.reduce((n,g)=>n+Object.keys(g.rows).length,0),unique:unique.length,menus:unique.filter(p=>p.extra).length});
await writeFile(dest+'/cases.json',JSON.stringify({tag,groups,unique,rounds:SAMPLE_COUNT,pilot:PILOT_COUNT}));
