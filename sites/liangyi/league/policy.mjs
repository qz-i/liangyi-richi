import { kind, red, doraKind } from '../dist/core/tiles.js';

export const BASE = Object.freeze({noise:4.9,pair:3.2,near:1.55,gap:.82,center:.42,honor:.48,dora:1.65,defense:.3,call:.55,riichi:.45,kan:.65,mirror:.06});
function rand(view,salt=0){let x=Math.imul(view.event?.serial??0,0x9e3779b1)^(view.seat*0x85ebca6b)^salt; x^=x>>>16;x=Math.imul(x,0x7feb352d);x^=x>>>15;x=Math.imul(x,0x846ca68b);x^=x>>>16;return (x>>>0)/4294967296;}
function valHonor(k,seat,dealer,round){let score=0;if(k>=31)score++;if(k===round)score++;if(k===27+(seat-dealer+4)%4)score++;return score;}
function meldIsHonor(m,seat,dealer,round){return valHonor(kind(m.tiles[0]),seat,dealer,round)>0;}
function mirror(k){if(k<27){const n=k%9;if(n===4)return null;return Math.floor(k/9)*9+(8-n);}if(k<=30)return 27+((k-27+2)%4);return k===32?33:k===33?32:null;}
function policy(view,w=BASE){
 const {actions,players,seat}=view; if(!actions.length)return null;
 for(const t of ['ron','tsumo']){const a=actions.find(x=>x.type===t);if(a)return a;}
 const p=players[seat];
 if(view.stage==='draw') return actions.find(a=>a.type==='tenpai')||actions[0];
 if(view.stage==='claim'){
  const claimKind=kind(view.claim.tile), hasHonor=p.melds.some(m=>meldIsHonor(m,seat,view.dealer,view.roundWind));
  const role=valHonor(claimKind,seat,view.dealer,view.roundWind)||hasHonor;
  const allMiddle=[...p.hand, ...p.melds.flatMap(m=>m.tiles), view.claim.tile].every(id=>kind(id)<27&&kind(id)%9>0&&kind(id)%9<8);
  if(rand(view,117)<w.call && (role||allMiddle)){
   const pon=actions.find(a=>a.type==='pon'); if(pon)return pon;
   const chi=actions.find(a=>a.type==='chi');if(chi)return chi;
   const kan=actions.find(a=>a.type==='minkan');if(kan)return kan;
  }
  return actions.find(a=>a.type==='pass')||actions[0];
 }
 if(actions.some(a=>a.type==='kyuushu')) return actions.find(a=>a.type==='discard')||actions[0];
 const dora=new Set(view.doraIndicators.map(doraKind));
 const disc=actions.filter(a=>a.type==='discard'); if(!disc.length)return actions[0];
 const counts=Array(34).fill(0); for(const id of p.hand)counts[kind(id)]++;
 const riichiSeats=players.map((pl,i)=>pl.riichi?i:-1).filter(i=>i>=0);
 function score(a){const k=kind(a.tile);let s=0,c=counts[k];if(c>=3)s+=2.35*w.pair;else if(c===2)s+=w.pair;
  if(k<27){const n=k%9;if(n>0&&counts[k-1])s+=w.near;if(n<8&&counts[k+1])s+=w.near;if(n>1&&counts[k-2])s+=w.gap;if(n<7&&counts[k+2])s+=w.gap;s+=w.center*(4-Math.abs(n+1-5))/4;}
  s+=valHonor(k,seat,view.dealer,view.roundWind)*w.honor;
  if(dora.has(k))s+=w.dora;if(red(a.tile))s+=w.dora;
  const mk=mirror(k);if(mk!==null&&counts[mk])s+=w.mirror;
  for(const enemy of riichiSeats)if(players[enemy].discards.some(d=>kind(d.tile)===k))s-=w.defense;
  return s+rand(view,k)*w.noise;
 }
 const ready=actions.filter(a=>a.type==='riichi');
 if(ready.length&&rand(view,211)<w.riichi){return ready.reduce((x,y)=>score(y)<score(x)?y:x);}
 const kan=actions.filter(a=>['ankan','kakan'].includes(a.type)); if(kan.length&&rand(view,307)<w.kan)return kan[0];
 const by=new Map();for(const a of disc){const k=kind(a.tile),old=by.get(k);if(!old||(red(old.tile)&&!red(a.tile)))by.set(k,a);}
 return [...by.values()].reduce((x,y)=>score(y)<score(x)?y:x);
}
export function makePolicy(weights={}){const w={...BASE,...weights};return view=>policy(view,w);}
export default makePolicy;
