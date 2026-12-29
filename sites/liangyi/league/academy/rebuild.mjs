// Reassemble exclusively from completed stage-seven experiments. No score,
// policy result or continuation from the previous release is retained.
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {timeline,engine,readBranches,handRating,SAMPLE_COUNT,PILOT_COUNT} from '../../dist/study/analysis.js';
import {impactIndex,logGap,relativeSupport} from '../../dist/study/metrics.js';
import {framesFor} from '../../dist/study/archive.js';
import {assetTag,SHARD_SIZE,unpack} from '../../dist/study/snapshot.js';
const root=resolve(import.meta.dirname,'../..'),web=root+'/dist/study';
const cache=resolve(process.env.BUILD||root+'/outputs/academy')+'/v12';
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const config=await json(web+'/model.json'),bytes=await readFile(web+'/engine.wasm');
const tag=assetTag(bytes,config),model=await engine(bytes,config);
const getKey=a=>a.type+(a.tiles?'-'+a.tiles.join('-'):a.tile!=null?'-'+a.tile:'');
const source=await json(web+'/results.json'),archive=await json(web+'/archive.json');
const {groups,unique,tag:planned,rounds,pilot}=await json(cache+'/cases.json');
assert(planned===tag&&rounds===SAMPLE_COUNT&&pilot===PILOT_COUNT);
// Freeze a point-in-time view while the background workers keep writing.
// The default path still requires every experiment and every complete hand.
const partial=process.argv.includes('--partial');
const output=cache+(partial?'/interim-':'/release-')+tag;
const shots=cache+'/samples-'+tag;
const completed=partial?new Set((await readdir(shots)).filter(s=>/^\d+\.json$/.test(s)).map(s=>parseInt(s,10))):null;
if(partial)assert(completed.size>0&&completed.size<unique.length);

await mkdir(output+'/precalc',{recursive:true});
const summary={tag,hands:0,cuts:0,offers:0,graded:0,byType:{},available:{},distinct:completed?.size??unique.length,archive:0,partial,planned:unique.length,plannedHands:groups.length,
 pool:config.pool.map(({no,first,pt,digest,revision})=>({no,first,pt,digest,revision}))};
const shards=Array.from({length:Math.ceil(archive.length/SHARD_SIZE)},()=>({tag,rows:{}}));
const stability=['id,hand,frame,menu,d1024a,se1024a,d1024b,se1024b,d4096a,se4096a,d4096b,se4096b,d8192,se8192'];
const samples=new Map(),measures=[];
const dealRows=['group,hand,frame,turn,actual,first,second,actualEV,firstEV,secondEV,logGap,impactPoints,impactScore,adjustedLoss,samples,actualGap,actualSupport,firstMinusSecond,firstVsSecondSE,firstVsActualSE,secondVsActualSE,offer,sampleId,replayPath'];
const trialRows=['id,deal,decisions,score,meanImpact,weightedLoss'];
const allRatings=['group,hand,seat,player,decisions,score,meanImpact,weightedLoss,adoptedFirst'];
const options=['group,hand,frame,turn,choice,action,played,pilotEV,meanEV,pointsBehind,logGap,relativeSupport'];
const seen=new Map(),bundles=[];
for(const t of source.tests)for(const c of t.cases){delete c.ready;delete c.pending;c.score=null;c.decisions=0;}
for(const {key,rows:indices}of groups){
  const trial=key[0]==='t',idx=trial?-1:Number(key.slice(1));
  const [id,j]=key.slice(1).split('-').map(Number);
  const which=trial?source.tests[id-1].cases[j]:null;
  const r=trial?which.sample:archive[idx];
  const {frames,decisions}=timeline(framesFor(r));
  assert.deepEqual(frames.at(-1).view.result.deltas,r.delta);
  assert.deepEqual(decisions,Object.keys(indices).map(Number));
  const packed={},hand=[];
  const route=trial?'ai='+id+'&deal='+(j+1):'hand='+(r.sourceIdx+1);
  for(const [frame,index] of Object.entries(indices)){
   if(partial&&!completed.has(index))continue;
   const pos=frames[frame].position;
   assert.deepEqual(unique[index],pos);
   const result=model.evaluate(pos);
   if(!samples.has(index)){
    const item=await json(shots+'/'+index+'.json');
    assert.equal(item.signature,JSON.stringify(pos));
    samples.set(index,item);
    measures.push(item.audit);
    stability.push([index,key,Number(frame)+1,Number(!!pos.extra),...item.audit.flat()].join(','));
   }
   const {row,audit}=samples.get(index);
   const decoded=pos.extra?readBranches(row,result):{...result,stats:unpack(row,result,SAMPLE_COUNT)};
   assert(decoded?.stats,'invalid response snapshot '+key+' '+frame);
   const {stats,actual,items}=decoded;
   assert(Math.abs(stats.ab.mean-audit[4][0])<1e-5);
   assert(Math.abs(stats.ab.se-audit[4][1])<1e-5);
   const first=getKey(items[0]),second=getKey(items[1]),played=getKey(pos.action),turn=pos.turn;
   const branches=pos.extra?items:null,offered=pos.extra?.tile>=0?pos.extra.tile:'';
   if(pos.extra){
    for(const type of new Set(pos.extra.options.map(a=>a.type)))summary.available[type]=(summary.available[type]||0)+1;
    summary.offers++;
   }else summary.cuts++;
   assert.equal(stats.n,SAMPLE_COUNT);hand.push({actual,stats});summary.graded++;
   const type=played.split('-')[0];summary.byType[type]=(summary.byType[type]||0)+1;
   const [a,b,c]=stats.paths.map(t=>t.mean);
   const best=Math.max(...(stats.means??[a,b,c])),gap=best-c;
   const common=[trial?'common':'archive',key,Number(frame)+1,turn];
   dealRows.push([...common,played,first,second,c,a,b,logGap(gap),stats.impact,impactIndex(stats.impact),stats.regret,stats.n,
     gap,relativeSupport(gap),stats.ab.mean,stats.ab.se,stats.ac.se,stats.bc.se,offered,index,
     '/study.html?'+route+'&seat='+r.seat+'&frame='+(Number(frame)+1)].join(','));
   const list=branches??[first,second,...(actual>1?[played]:[])];
   list.forEach((action,i)=>{
    const mean=branches?stats.means[i]:stats.paths[i].mean;
    const choice=action.extraCut?'control':i>1&&!branches?'actual':i+1;
    options.push([...common,choice,branches?getKey(action):action,Number(branches?i===actual:i===Math.min(actual,2)),
      action.pilot??'',mean,best-mean,logGap(best-mean),relativeSupport(best-mean)].join(','));
   });
   if(trial){
    const signature=JSON.stringify(row);
    if(!seen.has(signature)){seen.set(signature,bundles.length);bundles.push(row);}
    packed[frame]=seen.get(signature);
   }else packed[frame]=row;
  }
  const finished=hand.length===decisions.length;
  const grade=finished?handRating(hand):null;
  if(finished)allRatings.push([trial?'common':'archive',key,r.seat,r.ids[r.seat],hand.length,grade?.score??'',grade?.impact??'',grade?.mean??'',grade?.top??0].join(','));
  if(trial){
   if(!finished)which.pending=decisions.length-hand.length;
   which.ready=packed;which.score=grade?.score??null;which.decisions=hand.length;
   trialRows.push([id,j+1,hand.length,which.score,grade?.impact??'',grade?.mean??''].join(','));
  }else{
   if(hand.length)shards[Math.floor(idx/SHARD_SIZE)].rows[idx]=packed;
   if(finished)summary.archive++;
  }
  if(finished)summary.hands++;
}
assert.equal(samples.size,summary.distinct);
assert.equal(summary.hands,summary.archive+source.tests.reduce((n,t)=>n+t.cases.filter(c=>!c.pending).length,0));
assert(source.tests.every(t=>t.cases.every(c=>c.ready&&(partial||!c.pending))));
for(const [i,shard]of shards.entries())await writeFile(output+'/precalc/'+i+'.json',JSON.stringify(shard));
const median=s=>s.sort((a,b)=>a-b)[Math.floor(s.length/2)];
function disagreement(k){
 const signs=measures.map(row=>Math.sign(row[k][0])*Math.sign(row[k+1][0]));
 return {opposite:signs.filter(x=>x<0).length,tied:signs.filter(x=>x===0).length,same:signs.filter(x=>x>0).length};
}
summary.stability={first1024:disagreement(0),half4096:disagreement(2),
 medianSE1024:median(measures.map(a=>a[0][1])),medianSE8192:median(measures.map(a=>a[4][1]))};
await writeFile(output+'/stability.csv',stability.join('\n')+'\n');
 source.precomputed=bundles;source.engineTag=tag;source.paired=SAMPLE_COUNT;
 source.decisions=source.tests.reduce((n,t)=>n+t.cases.reduce((s,c)=>s+c.decisions,0),0);
 source.sourceHash=createHash('sha256').update(bytes).update(JSON.stringify(config)).update(await readFile(web+'/analysis.js')).update(await readFile(web+'/metrics.js')).digest('hex');
 source.review={version:3,paired:SAMPLE_COUNT,pilot:PILOT_COUNT,...summary};
 await writeFile(output+'/results.json',JSON.stringify(source));
 await writeFile(output+'/decisions.csv',dealRows.join('\n')+'\n');
 await writeFile(output+'/ratings.csv',trialRows.join('\n')+'\n');
 await writeFile(output+'/all-ratings.csv',allRatings.join('\n')+'\n');
 await writeFile(output+'/options.csv',options.join('\n')+'\n');
console.log(JSON.stringify(summary));
