import { newGame, actions, act } from '../dist/core/game.js';
import { label } from '../dist/core/tiles.js';
const typeNames=['','chi','pon','minkan','ankan','kakan','discard','riichi','tsumo'];
const cname=['','吃','碰','明杠','暗杠','加杠','切','立直','自摸'];
function same(tiles,a,b){return tiles?.length===2&&tiles.includes(a)&&tiles.includes(b)}
export function replay(r,collect=true){
 const st=newGame({seed:r.seed,dealer:r.d,length:'south',names:r.ids.map(id=>'#'+id)});
 st.roundIndex=Math.floor(r.rd/4);st.roundWind=27+st.roundIndex;st.handNumber=r.rd%4+1;st.honba=r.h;st.kyotaku=r.pot;
 st.players.forEach((p,j)=>p.points=r.before[j]);st.handStartPoints=r.before;
 let pos=0;const log=r.actions,frames=[];
 function snap(text,s=-1){
  if(!collect)return;
  frames.push({text,s,remaining:st.wall.length,dora:st.doraIndicators[0],players:st.players.map(p=>({hand:[...p.hand],draw:p.draw,points:p.points,ri:p.riichi,melds:p.melds.map(m=>[m.type,...m.tiles]),discards:p.discards.map(t=>[t.tile,+t.riichi,t.calledBy!=null])}))});
 }
 function step(){
  const tag=log[pos],s=tag>>4,t=tag&15,id=log[pos+1],a=log[pos+2],b=log[pos+3];
  const legal=actions(st,s);
  const action=legal.find(x=>x.type===typeNames[t]&&(t<=2?same(x.tiles,a,b):t===4?x.tiles.includes(id):t===3||t===8||x.tile===id));
  if(!action)throw new Error([r.idx,pos,st.stage,s,t,id,a,b,JSON.stringify(legal)].join(' '));
  pos+=t<=2?4:2;
  act(st,s,action);
  return [s,'#'+r.ids[s]+' '+cname[t]+' '+label(id)];
 }
 snap('配牌 · 庄家起手',r.d);
 let guard=0;
 while(st.stage!=='result'){
  if(++guard>290)throw Error('loop '+r.idx);
  let desc,who;
  if(st.stage==='turn'){
   [who,desc]=step();
   if(st.stage==='claim'){
    const c=st.claim,ts=c.nextSeats.filter(s=>actions(st,s).some(a=>a.type==='ron'));
    const caller=!ts.length&&pos<log.length&&(log[pos]&15)<=3?log[pos]>>4:-1;
    if(caller>=0)snap(desc,who);
    for(const s of c.nextSeats){
     if(st.stage!=='claim'||!actions(st,s).length)continue;
     if(caller===s){[who,desc]=step();}
     else act(st,s,{type:ts.includes(s)?'ron':'pass'});
    }
    if(ts.length){desc+=' → '+ts.map(s=>'#'+r.ids[s]).join('、')+' 荣和';who=ts[0];}
   }
   if(st.stage==='turn'&&st.players[st.turn].draw!=null)desc+='　·　#'+r.ids[st.turn]+' 摸 '+label(st.players[st.turn].draw);
   snap(desc,who);
  }else if(st.stage==='draw'){
   for(let s=0;s<4&&st.stage==='draw';s++)if(actions(st,s).length)act(st,s,{type:'tenpai'});
  }else throw Error(st.stage);
 }
 const out=st.result;
 const awarded=out.winners.map(w=>[w.seat,w.score.fu,w.score.han,w.score.plus,w.score.base,w.score.yakuman,w.tile]);
 if(pos!==log.length||JSON.stringify(r.delta)!==JSON.stringify(out.deltas)||JSON.stringify(r.awarded)!==JSON.stringify(awarded))
  throw Error('mismatch '+r.idx+' / '+JSON.stringify([r.awarded,awarded,r.delta,out.deltas,pos,log.length]));
 return {frames,out};
}
