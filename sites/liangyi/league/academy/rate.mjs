// Rate every decision with the very same engine used by the page.
// Individual hands do not share model state, player profiles, or scores.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {framesFor} from '../../dist/study/archive.js';
import {engine,timeline,handRating,SAMPLE_COUNT,PILOT_COUNT,readBranches,packBranches} from '../../dist/study/analysis.js';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'../..');
const build=resolve(process.env.BUILD||root+'/outputs/academy');
const dataPath=build+'/common/';
const config=JSON.parse(await readFile(process.env.STUDY_MODEL||root+'/dist/study/model.json','utf8'));
const bytes=await readFile(process.env.STUDY_WASM||root+'/dist/study/engine.wasm');
const hash=createHash('sha256').update(bytes).update(JSON.stringify(config)).update(await readFile(root+'/dist/study/analysis.js')).update(await readFile(root+'/dist/study/metrics.js')).digest('hex');
const model=await engine(bytes,config);
const cpu=process.env.NATIVE_RATE==='1'?(await import('./native.mjs')).driver(build+'/rate-driver',config,model,SAMPLE_COUNT):null;
const dir=build+'/rated-'+model.id+'/';
await mkdir(dir,{recursive:true});
const count=Number(process.env.TRIAL_HANDS||12);
const ids=process.argv.slice(2).length?process.argv.slice(2).map(Number):Array.from({length:37},(_,i)=>i+1);
const known=new Map();
let requests=0;
for(const i of ids){
 const {samples}=JSON.parse(await readFile(dataPath+i+'.json','utf8'));
 const dest=dir+i+'.json';
 try{
   const old=JSON.parse(await readFile(dest,'utf8'));
   if(old.hash===hash&&old.rounds===SAMPLE_COUNT&&old.games.length===count)continue;
 }catch{}
 const games=[];
 for(const sample of samples.slice(0,count)){
  const {frames,decisions}=timeline(framesFor(sample,sample.seat));
  const end=frames.at(-1).view.result;
  if(JSON.stringify(end.deltas)!==JSON.stringify(sample.delta))throw new Error('score mismatch '+i+' '+sample.idx);
  const steps=[];
  for(const index of decisions){
   const {action,position}=frames[index];
   const key=JSON.stringify(position);
   requests++;
   if(!known.has(key)){
     const result=model.evaluate(position);
     if(position.extra){
       const n=SAMPLE_COUNT+PILOT_COUNT;
       const values=cpu?await cpu.branches(position,result,n):model.alternatives(n).scores;
       known.set(key,readBranches(packBranches(result,values,SAMPLE_COUNT),result));
     }else{
       const stats=cpu?await cpu.compare(position,result):model.compare(SAMPLE_COUNT);
       known.set(key,{items:result.items,actual:result.actual,stats});
     }
   }
   const {items,actual,stats}=known.get(key);
   if(!position.extra&&model.id===i && actual!==0)throw new Error('engine mismatch '+i+' '+sample.idx+' '+index);
   steps.push({index,turn:position.turn,action,actual,top:items[0],next:items[1],played:items[actual],stats});
  }
  games.push({id:sample.idx,seat:sample.seat,steps,rating:handRating(steps)});
 }
 console.log(i,games.map(g=>g.rating?.score.toFixed(1)||'—').join(' '));
 await writeFile(dest,JSON.stringify({model:model.id,hash,id:i,rounds:SAMPLE_COUNT,games}));
}

cpu?.close();
console.log('decisions',requests,'distinct',known.size);
