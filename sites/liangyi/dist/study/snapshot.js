import {estimatedLoss} from './metrics.js';
// Exact sufficient statistics make the public hands small enough to
// cache in shards. No personal hand is ever serialized by this module.
export const SHARD_SIZE=32;
export function assetTag(bytes,config){
  let a=2166136261;
  for(const buf of [new Uint8Array(bytes),new TextEncoder().encode(JSON.stringify(config))]) {
    for(const byte of buf)a=Math.imul(a^byte,0x01000193);
  }
  return 'p2-'+(a>>>0).toString(16);
}
const move=a=>a.tile+(a.type==='riichi'?136:0);
export function pack(result,stats){
  const {seed,actual,items}=result,{n,paths,ab,ac,bc}=stats;
  const sums=paths.map(p=>Math.round(p.mean*n));
  const out=[seed,move(items[0]),move(items[1]),actual,move(items[actual]),n,...sums];
  for(const pair of [ab,ac,bc]){
    out.push(Math.round(pair.se*pair.se*n*(n-1)+pair.mean*pair.mean*n),
             Math.round(n*pair.swing),Math.round(n*pair.changed));
    if(actual<2)break;
  }
  return out;
}
export function unpack(row,result,limit){
  if(!Array.isArray(row)||!row.every(Number.isSafeInteger))return;
  const {seed,actual,items}=result;
  const [token,top,second,played,choice,n,a,b,c]=row;
  if(seed!==token||top!==move(items[0])||second!==move(items[1])||
     actual!==played||choice!==move(items[actual])||n!==limit||
     row.length!==(actual<2?12:18))return;
  const pair=(x,y,i)=>{
    const total=x-y,mean=total/n;
    return {mean,se:Math.sqrt(Math.max(0,row[i]-total*mean)/(n*(n-1))),swing:row[i+1]/n,changed:row[i+2]/n};
  };
  const ab=pair(a,b,9),zero={mean:0,se:0,changed:0,swing:0};
  const ac=actual===0?zero:actual===1?ab:pair(a,c,12);
  const bc=actual===0?{...ab,mean:-ab.mean}:actual===1?zero:pair(b,c,15);
  const regret=estimatedLoss(ac,bc);
  return {n,paths:[a,b,c].map(x=>({mean:x/n})),ab,ac,bc,actual,regret,impact:Math.max(ab.swing,ac.swing,bc.swing)};
}
