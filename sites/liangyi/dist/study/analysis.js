import {estimatedLoss,impactIndex} from './metrics.js';
import { kind, red } from '../core/tiles.js';

const meldTypes = {chi: 1, pon: 2, minkan: 3, ankan: 4, kakan: 5};
const cut = a => a && (a.type === 'discard' || a.type === 'riichi');
const face = t=>kind(t)+34*Number(red(t));
const actionKey = a=>[a.type,...(a.tiles??(a.tile!=null?[a.tile]:[])).map(face).sort((x,y)=>x-y)].join('/');
export const visibleKey = (a, b) => !!a && !!b && actionKey(a)===actionKey(b);
export const SAMPLE_COUNT = 8192;
export const PILOT_COUNT = 512;
const moveCodes={pass:0,...meldTypes,discard:6,riichi:7,tsumo:8,ron:9,kyuushu:10};
const compactAction=a=>({type:a.type,...(a.tile!=null?{tile:a.tile}:{}),...(a.tiles?{tiles:[...a.tiles]}:{})});

// Single pass over history in chronological order. Only state already seen
// by this seat can be used for temporary safety or double riichi.
export function timeline(raw) {
  const frames = [], decisions = [];
  const before = [0,0,0,0], ri = [false,false,false,false], turn = [false,false,false,false];
  const ippatsu = [false,false,false,false];
  const safe = Array.from({length:4}, () => new Set());
  let meldCount = 0;
  for (const {view:v, action} of raw) {
    if (!v?.players || v.seat == null) continue;
    const used = v.players.reduce((n,p) => n+p.melds.length+p.melds.filter(m=>m.type==='kakan').length, 0);
    for (let i=0;i<4;i++) {
      const p = v.players[i];
      for (const d of p.discards.slice(before[i])) {
        ippatsu[i] = false;
        for (let j=0;j<4;j++) if (ri[j]) safe[j].add(kind(d.tile));
      }
      before[i] = p.discards.length;
    }
    if (used>meldCount) ippatsu.fill(false);
    for (let i=0;i<4;i++) {
      const p=v.players[i];
      if (!ri[i] && p.riichi) {
        ri[i]=true;
        turn[i]=p.discards.length===1 && meldCount===0;
        ippatsu[i]=used===meldCount && !!p.discards.at(-1)?.riichi;
      }
    }
    meldCount=used;
    const f={view:v, action, position:null, index:frames.length};
    // Other seats' simultaneous pass prompts reveal no additional action.
    const last=frames.at(-1);
    if (last && last.view.event?.serial===v.event?.serial && last.view.stage===v.stage) {
      if (!action) continue;
      if (!last.action) {frames.pop(); f.index--;}
    }
    const own=v.players[v.seat];
    const choices=[...new Map((v.actions||[]).filter(a=>Object.hasOwn(moveCodes,a.type)).map(a=>[actionKey(a),a])).values()];
    const legal=(v.actions||[]).filter(cut);
    const offer=v.stage==='claim'&&v.claim;
    const special=choices.some(a=>!cut(a));
    if (action && (offer || v.stage==='turn' && v.turn===v.seat) &&
        choices.length>=2 && choices.some(a=>visibleKey(a,action))) {
      const state=[v.seat, (v.roundWind-27)*4+v.handNumber-1, v.dealer, v.honba, v.kyotaku, v.remaining,
        v.doraIndicators[0], Number(!used), own.draw??-1, own.hand.length, ...own.hand,
        legal.length, ...legal.map(a=>a.tile+(a.type==='riichi'?136:0)), Number(v.furiten==='riichi'), Number(v.furiten==='temporary')];
      for (let i=0;i<4;i++) {
        const p=v.players[i];
        const calls=p.melds.filter(m=>m.type==='chi'||m.type==='pon'||m.type==='kakan').length;
        const kan=p.melds.filter(m=>m.tiles.length===4).length;
        state.push(p.points, Number(!!p.riichi), +turn[i], +ippatsu[i], p.discards.length+(!offer&&i===v.seat)-calls+kan, p.melds.length);
        for (const m of p.melds) state.push(meldTypes[m.type],m.from??-1,m.called??-1,...[...m.tiles].sort((a,b)=>a-b));
        state.push(p.discards.length,...p.discards.map(d=>d.tile),p.riichi?p.discards.findIndex(d=>d.riichi)+1:0,safe[i].size,...safe[i]);
      }
      if (state.length>640||!state.every(Number.isInteger)) throw new Error('牌谱中的公开牌面不完整');
      f.position={data:state,action:compactAction(action),turn:own.discards.length+1};
      if(special) {
        const flags=Number(!offer&&v.event?.type==='meld')+2*Number(offer?.type==='kakan')+4*Number(!!offer?.declaringRiichi);
        f.position.extra={from:offer?offer.seat:-1,tile:offer?offer.tile:own.draw??-1,flags,
          options:choices.filter(a=>!cut(a)).map(compactAction),
          forced:own.riichi&&legal.length?compactAction(legal[0]):null};
      }
      decisions.push(f.index);
    }
    frames.push(f);
  }
  return {frames,decisions};
}

function stableSeed(data) {
  // Deliberately excludes the selected action, all later frames and the
  // historic shuffle seed. Identical public decisions have common samples.
  let hash=0x811c9dc5;
  for (const n of data) hash=Math.imul(hash^n,0x01000193);
  return hash>>>0;
}

export async function engine(bytes,config) {
  const {instance}=await WebAssembly.instantiate(bytes,{});
  const e=instance.exports;
  const peers=config.pool??[];
  if((config.id===37||peers.length) && (peers.length!==8 || new Set(peers.map(p=>p.no)).size!==8 ||
     peers.some(p=>!Number.isInteger(p.revision)||p.v?.length!==32||!p.v.every(Number.isFinite))))throw new Error('第七批策略池不完整');
  if(config.weights?.length!==1583||!config.weights.every(Number.isFinite))throw new Error('复盘模型参数不完整');
  const flat=[...config.weights,...peers.flatMap(p=>[p.revision,...p.v])];
  new Float64Array(e.memory.buffer,e.weights(),flat.length).set(flat);
  e.initialize(config.id,config.revision,peers.length);
  let current=null;
  function evaluateCuts(position) {
    let {data,action}=position;
    if(config.revision<5){
      // Read the first four generations' unchanged wire format as well.
      data=data.slice();
      let offset=10+data[9];offset+=1+data[offset]+2;
      for(let i=0;i<4;i++){
        const size=data[offset+5];offset+=6;
        for(let j=0;j<size;j++) offset+=data[offset]>=3?7:6;
        offset+=1+data[offset];data.splice(offset,1);
        offset+=1+data[offset];
      }
    }
    const input=new Int32Array(e.memory.buffer,e.source(),640);
    if (data.length>640 || !data.every(Number.isInteger)) throw new Error('牌面数据有误');
    input.set(data);
    const seed=stableSeed(data);
    const n=e.evaluate(seed);
    const numbers=new Float64Array(e.memory.buffer,e.output(),10*n);
    const items=[];
    for (let i=0;i<n;i++) {
      const [code,shanten,outs,faces,furiten,merit,danger,votes,mask]=numbers.subarray(10*i,10*i+9);
      const improving=[];
      for (let k=0;k<34;k++) if (Math.floor(mask/2**k)%2) improving.push(k);
      items.push({tile:code%136,type:code>=136?'riichi':'discard',shanten,outs,faces,furiten:!!furiten,
        merit,danger,votes,support:votes/64,improving});
    }
    const actual=items.findIndex(a=>visibleKey(a,action));
    if (!position.extra&&(actual<0 || n<2)) throw new Error('本手缺少可对照的合法切牌');
    current={items,actual,seed};
    return current;
  }
  function evaluate(position){
    const x=position.extra;
    if(!x)return evaluateCuts(position);
    const input=new Int32Array(e.memory.buffer,e.source(),640);
    input.set(position.data);
    const items=x.options.map(a=>({...a,offered:x.tile}));
    let extraCut=-1;
    if(x.from<0){
      const best=x.forced??evaluateCuts(position).items[0];
      if(!best)throw new Error('无法还原继续打牌的方案');
      items.push(best);
      if(cut(position.action)&&!visibleKey(best,position.action)){
        extraCut=items.length;
        items.push(position.action);
      }
    }
    const actual=items.findIndex(a=>visibleKey(a,position.action));
    if(actual<0||items.length<2||items.length>16)throw new Error('本次选择无法还原');
    const menu=[x.from,x.tile,x.flags,items.length,...items.flatMap(a=>[moveCodes[a.type],a.tile??a.tiles?.[0]??x.tile,a.tiles?.[0]??-1,a.tiles?.[1]??-1])];
    const seed=stableSeed([...position.data,...menu.slice(0,3),...menu.slice(4,extraCut<0?undefined:4+extraCut*4)]);
    new Int32Array(e.memory.buffer,e.menu(),68).set(menu);
    current={items,actual,seed,menu,extraCut};
    return current;
  }
  function alternatives(rounds,seed=current.seed){
    const width=current.items.length;
    const n=e.branches(rounds,seed);
    if(n<=0)throw new Error(n===-2?'和牌条件或杠牌记录不一致':'可行的未知牌样本不足');
    return {n,seed:e.stream()>>>0,scores:new Int32Array(e.memory.buffer,e.outcomes(),n*width).slice()};
  }
  function advance(rounds,seed=current.seed) {
    if(e.advance(rounds,seed,Number(!!current.menu))!==rounds)throw new Error('无法分配完整推演样本');
    return e.stream()>>>0;
  }
  function batch(rounds,seed=current.seed,chosen=current.actual) {
    const n=e.compare(chosen,rounds,seed);
    if (n<=0) throw new Error('可行的未知牌样本不足，本手不评分');
    const scores=new Int32Array(e.memory.buffer,e.outcomes(),3*n).slice();
    return {scores,n,seed:e.stream?.()>>>0};
  }
  function compare(rounds=SAMPLE_COUNT,chosen=current.actual) {
    const n=e.compare(chosen,rounds,current.seed);
    if (n!==rounds) throw new Error('可行的未知牌样本不足，本手不评分');
    const scores=new Int32Array(e.memory.buffer,e.outcomes(),3*n);
    return summarize(scores,n,chosen);
  }
  return {evaluate,compare,batch,alternatives,advance,chunkable:!!e.stream,id:config.id};
}

export function summarize(scores,n,actual) {
  const paths=[];
  for (let j=0;j<3;j++) {
    let sum=0,wins=0,losses=0;
    for (let i=j;i<3*n;i+=3) {
      const value=scores[i];sum+=value;
      if (value>0) wins++;
      if (value<0) losses++;
    }
    paths.push({mean:sum/n,positive:wins/n,negative:losses/n});
  }
  function pair(a,b) {
    let total=0,squares=0,abs=0,changed=0,large=0;
    for (let i=0;i<3*n;i+=3) {
      const d=scores[i+a]-scores[i+b];
      total+=d;squares+=d*d;abs+=Math.abs(d);
      changed+=Number(d!==0);large+=Number(Math.abs(d)>=3900);
    }
    const mean=total/n;
    const se=Math.sqrt(Math.max(0,squares-total*mean)/(n*Math.max(1,n-1)));
    return {mean,se,swing:abs/n,changed:changed/n,large:large/n};
  }
  const ab=pair(0,1),ac=pair(0,2),bc=pair(1,2);
  const regret=estimatedLoss(ac,bc);
  const impact=Math.max(ab.swing,ac.swing,bc.swing);
  return {n,paths,ab,ac,bc,actual,regret,impact};
}

export function handRating(analyses) {
  const ok=analyses.filter(r=>r?.stats?.n>1);
  if (!ok.length) return null;
  const cost=ok.reduce((n,a)=>n+a.stats.regret,0);
  let weight=0,weighted=0,importance=0;
  for(const {stats} of ok){
    const f=impactIndex(stats.impact)/100;
    weight+=1+f;weighted+=stats.regret*(1+f);importance+=f;
  }
  const mean=weighted/weight;
  return {score:100/(1+mean/300),count:ok.length,cost,mean,weight,
    top:ok.filter(a=>a.actual===0).length,impact:100*importance/ok.length};
}

// Compact integer sufficient statistics for all legal response branches.
// The pilot ranks alternatives on a separate sample from the rating.
export function packBranches(result,scores,n,pilot=PILOT_COUNT) {
  const width=result.items.length;
  if(n<1||scores.length<(n+pilot)*width)throw new Error('推演未完成');
  const warm=Array(width).fill(0),sum=Array(width).fill(0);
  const totals=Array(width*(width-1)/2*3).fill(0);
  for(let row=0;row<pilot+n;row++) {
    let k=0;
    for(let i=0;i<width;i++){
      const a=scores[row*width+i];
      if(row<pilot){warm[i]+=a;continue;}
      sum[i]+=a;
      for(let j=0;j<i;j++){
        const d=a-scores[row*width+j];
        totals[k++]+=d*d;totals[k++]+=Math.abs(d);totals[k++]+=+(d!==0);
      }
    }
  }
  return [-11,stableSeed([result.seed,...result.menu]),result.actual,n,pilot,...warm,...sum,...totals];
}
export function readBranches(row,result,limit=SAMPLE_COUNT){
  const width=result.items.length;
  if(!Array.isArray(row)||row[0]!==-11||row.length!==5+width*2+width*(width-1)/2*3||
    !row.every(Number.isSafeInteger)||row[1]!==stableSeed([result.seed,...result.menu])||
    row[2]!==result.actual||row[3]!==limit||row[4]!==PILOT_COUNT)return;
  const n=row[3],warm=row.slice(5,5+width),sum=row.slice(5+width,5+width*2);
  const order=sum.map((_,i)=>i).sort((i,j)=>i===result.extraCut?1:j===result.extraCut?-1:warm[j]-warm[i]||i-j);
  const items=order.map(i=>({...result.items[i],pilot:warm[i]/row[4],extraCut:i===result.extraCut}));
  const actual=order.indexOf(result.actual),means=order.map(i=>sum[i]/n);
  function pair(i,j){
    if(i===j)return {mean:0,se:0,swing:0,changed:0};
    const a=Math.max(order[i],order[j]),b=Math.min(order[i],order[j]);
    const t=5+width*2+(a*(a-1)/2+b)*3;
    const mean=means[i]-means[j];
    return {mean,se:Math.sqrt(Math.max(0,row[t]-n*mean*mean)/(n*(n-1))),swing:row[t+1]/n,changed:row[t+2]/n};
  }
  const ab=pair(0,1),ac=pair(0,actual),bc=pair(1,actual);
  let peak=[0,1],largest=ab;
  for(let i=1;i<width;i++)for(let j=0;j<i;j++){
    const p=pair(j,i);if(p.swing>largest.swing){peak=[j,i];largest=p;}
  }
  const paths=[0,1,actual].map(i=>({mean:means[i]}));
  return {items,actual,stats:{n,paths,means,ab,ac,bc,actual,impact:largest.swing,peak,largest,
    regret:estimatedLoss(ac,bc)}};
}
