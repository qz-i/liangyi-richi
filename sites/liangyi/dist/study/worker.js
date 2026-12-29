import {engine, SAMPLE_COUNT, summarize, PILOT_COUNT, packBranches, readBranches} from './analysis.js';
import {assetTag,pack,unpack,SHARD_SIZE} from './snapshot.js';

async function get(path, format) {
  const response=await fetch(new URL(path,import.meta.url));
  if (!response.ok) throw new Error('分析引擎加载失败');
  return response[format]();
}
// Warm no extra WASM instances for a hand with ready-made results.
// A spare core stays available for drawing the board on larger devices.
let source,helpers;
const lanes=typeof Worker!=='function'?1:Math.max(1,Math.min(
  (self.navigator?.hardwareConcurrency||2)-1,
  self.navigator?.deviceMemory<=2?1:self.navigator?.deviceMemory<=4?2:4));
function stopHelpers(){
  for(const w of helpers||[])w.terminate();
  helpers=[];
}
function helper(i){
  if(!helpers[i]){
    const w=new Worker(new URL('./continuation.js',import.meta.url),{type:'module'});
    helpers[i]=w;w.postMessage(source);
  }
  return helpers[i];
}
function segment(w,message){
  return new Promise((resolve,reject)=>{
    w.onmessage=({data})=>data.error?reject(new Error(data.error)):resolve(data);
    w.onerror=event=>{event.preventDefault();reject(new Error('并行推演不可用'));};
    w.postMessage(message);
  });
}
async function compute(model,job,limit,token){
  const menu=!!job.result.menu;
  const run=(n,seed)=>menu?model.alternatives(n,seed):model.batch(n,seed);
  const unit=Math.min(job.slice||8,limit);
  if(lanes===1||helpers?.length===0||!model.advance||limit<=unit)return run(unit,job.seed);
  helpers??=[];
  try{
    const width=menu?job.result.items.length:3;
    const count=Math.min(lanes,Math.ceil(limit/unit));
    const requests=[];
    let next=job.seed;
    // Advance just the sampling stream. Each worker independently resolves
    // all options on its group of identical hidden hands and seat draws.
    for(let i=1;i<count;i++){
      next=model.advance(unit,next);
      const n=Math.min(unit,limit-unit*i);
      requests.push(segment(helper(i-1),{id:token+'-'+job.index,position:job.position,menu,n,seed:next}));
    }
    const results=await Promise.all([run(unit,job.seed),...requests]);
    const n=Math.min(count*unit,limit),scores=new Int32Array(width*n);
    let offset=0;
    for(const piece of results){
      if(piece.scores.length!==width*piece.n)throw new Error('分组样本不完整');
      scores.set(piece.scores,offset);offset+=piece.scores.length;
    }
    if(offset!==scores.length)throw new Error('分组数量不一致');
    return {n,seed:results.at(-1).seed,scores};
  }catch{
    // No partial group is committed on a lane failure.
    stopHelpers();
    return run(unit,job.seed);
  }
}

let tag;
const ready=Promise.all([get('engine.wasm','arrayBuffer'),get('model.json','json')])
  .then(([bytes,model])=>{tag=assetTag(bytes,model);source={bytes,config:model};return engine(bytes,model);});
ready.then(model=>postMessage({type:'ready',id:model.id}),error=>postMessage({type:'failed',message:error.message}));

// Show recommendations first. Batches keep the worker interruptible on
// a seek, without losing an earlier hand's simulations or changing the
// independent random stream used by the command-line rating program.
let stamp, work=[], scheduled=false, active=null, focus=-1,personal=false;
// Only a public archive index can make this request. Personal replays and
// alternate perspectives never send a position or action to the server.
const shards=new Map();
async function prepare(index,token) {
  const key=Math.floor(index/SHARD_SIZE);
  try {
    if(!shards.has(key))shards.set(key,get('precalc/'+key+'.json','json'));
    const [bundle]=await Promise.all([shards.get(key),ready]);
    if(stamp!==token||bundle.tag!==tag)return;
    const rows=bundle.rows?.[index];
    if(!rows)return;
    for(const job of work){
      job.packed=rows[job.index];
      if(job.packed&&job===active)active=null;
    }
    schedule();
  } catch {
    shards.delete(key);
  }
}
function prioritize(index) {
  focus=index;
  work.sort((a,b)=>Math.abs(index-a.index)-Math.abs(index-b.index));
}
function schedule() {
  if (scheduled||!work.length) return;
  scheduled=true;
  setTimeout(async()=>{
    let model;
    try {model=await ready;} catch {scheduled=false;return;}
    // A ranking takes much less time than a full set of continuations.
    // Rank the focused cut first, then warm the rest of this hand before
    // spending seconds on any one cut. Seeking can show both choices at once.
    const job=work.find(candidate=>!candidate.started)??work[0];
    if(job){
      const {index,position}=job,token=stamp;
      let done=false;
      try {
        if(active!==job) {
          const result=model.evaluate(position);
          const {items,actual}=result;
          active=job;
          if(!job.started)postMessage(result.menu?
            {type:'choice',stamp,index,options:items}:{type:'choice',stamp,index,items,actual});
          job.started=true;job.actual=actual;job.result=result;
          const stored=job.cached?.tag===tag?job.cached.packed:job.packed;
          job.saved=result.menu?readBranches(stored,result):unpack(stored,result,SAMPLE_COUNT);
        }
        if(job.saved){
          postMessage({type:'stats',stamp,index,...(job.result.menu?job.saved:{stats:job.saved})});done=true;
        }else if(job!==work[0]||work.some(candidate=>!candidate.started)){
          // evaluate() installs this position in the shared WASM instance.
          // Reinstall the chosen position before resuming its sample stream.
          active=null;
        }else if(job.result.menu){
          const width=job.result.items.length,total=PILOT_COUNT+SAMPLE_COUNT;
          job.scores??=new Int32Array(total*width);
          job.n??=0;
          const batch=Math.min(job.slice||8,total-job.n);
          const start=performance.now();
          const piece=await compute(model,job,total-job.n,token);
          if(token!==stamp){scheduled=false;schedule();return;}
          const duration=performance.now()-start;
          job.slice=duration>240?Math.max(2,Math.floor(batch/2)):duration<70?Math.min(64,batch*2):batch;
          job.scores.set(piece.scores,width*job.n);
          job.n+=piece.n;job.seed=piece.seed;
          const n=job.n-PILOT_COUNT;
          if(index===focus&&n<64)postMessage({type:'progress',stamp,index,pilot:Math.min(job.n,PILOT_COUNT),pilotTotal:PILOT_COUNT,
            trials:Math.max(0,n),rounds:SAMPLE_COUNT});
          if(n===SAMPLE_COUNT){
            const packed=packBranches(job.result,job.scores,n);
            const final=readBranches(packed,job.result);
            if(!final)throw new Error('决策推演数据不完整');
            postMessage({type:'stats',stamp,index,...final,cache:{tag,packed}});done=true;
          }else if(index===focus&&n>=64&&(n-piece.n<64||Math.floor(n/128)>Math.floor((n-piece.n)/128))){
            const {items,actual,stats}=readBranches(packBranches(job.result,job.scores,n),job.result,n);
            postMessage({type:'progress',stamp,index,items,actual,trials:n,rounds:SAMPLE_COUNT,preview:stats});
          }
        }else if(!model.chunkable){
          postMessage({type:'stats',stamp,index,stats:model.compare(SAMPLE_COUNT)});
          done=true;
        }else{
          job.scores??=new Int32Array(SAMPLE_COUNT*3);
          job.n??=0;job.attempted??=0;
          const batch=Math.min(job.slice||8,SAMPLE_COUNT-job.n);
          const start=performance.now();
          const piece=await compute(model,job,SAMPLE_COUNT-job.n,token);
          if(token!==stamp){scheduled=false;schedule();return;}
          const duration=performance.now()-start;
          job.slice=duration>240?Math.max(2,Math.floor(batch/2)):duration<70?Math.min(64,batch*2):batch;
          job.scores.set(piece.scores,3*job.n);
          job.n+=piece.n;job.seed=piece.seed;job.attempted+=Math.max(batch,piece.n);
          if(job.n===SAMPLE_COUNT||job.attempted>=SAMPLE_COUNT*2){
            if(job.n!==SAMPLE_COUNT)throw new Error('可行的未知牌样本不足，本手不评分');
            const stats=summarize(job.scores,job.n,job.actual);
            const cache={packed:pack(job.result,stats),tag};
            postMessage({type:'stats',stamp,index,stats,cache});done=true;
          }else if(index===focus&&(job.n>=64&&job.n-piece.n<64||Math.floor(job.n/128)>Math.floor((job.n-piece.n)/128))){
            const preview=summarize(job.scores,job.n,job.actual);
            postMessage({type:'progress',stamp,index,trials:job.n,rounds:SAMPLE_COUNT,preview});
          }
        }
      }catch(error){
        if(token!==stamp){scheduled=false;schedule();return;}
        postMessage({type:'skip',stamp,index,message:error.message||'此手未能完成推演'});done=true;
      }
      if(done){work.splice(work.indexOf(job),1);active=null;}
    }
    scheduled=false;schedule();
  },0);
}
self.onmessage=({data})=>{
  if(data.type==='begin'){
    stamp=data.stamp;work=data.jobs;active=null;personal=!!data.personal;
    if(work.length&&Number.isInteger(data.archiveIndex)&&data.archiveIndex>=0)prepare(data.archiveIndex,stamp);
  }
  if(data.stamp!==stamp)return;
  prioritize(data.index);schedule();
};
