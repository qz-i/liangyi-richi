import {replay} from './replay.mjs';
import {scoreHand} from '../dist/core/score.js';
import {tile,tileBack,tileLabel} from '../dist/ui/tiles.js';
const $=id=>document.getElementById(id);
const {rows,summary:S,names}=window.READINGS;
const art=Array.from({length:136},(_,t)=>tile(t)),back=tileBack();
const fmt=n=>Number(n).toLocaleString('zh-CN'), signed=n=>(n>0?'+':'')+fmt(n);
const f=t=>art[t]||'', suit=t=>Math.floor(t/4);
const who=(r,s)=>'东南西北'[(s-r.d+4)%4]+'家 · '+r.ids[s]+' 号';
const textWind=r=>'东南'[Math.floor(r.rd/4)]+'一二三四'[r.rd%4]+'局';
const wname={tanki:'单骑',ryanmen:'两面',penchan:'边张',kanchan:'嵌张',shanpon:'双碰'};
const mname={ankan:'暗杠',kakan:'加杠',minkan:'大明杠',chi:'吃',pon:'碰'};
const verdict=r=>r.type==='six'?'六役同和':r.type==='four'?'四杠子':r.type==='double'?'双立直复合':BigInt(r.mask)&8192n?'只差自摸':'只差平和';
const timeline=rows.filter(r=>r.type==='six'||r.type==='four');
const doubles=rows.filter(r=>r.type==='double');
const near=rows.filter(r=>r.type==='near'&&((BigInt(r.mask)&8193n)===8193n||(BigInt(r.mask)&9n)===9n));
let chosen=[],r,frames,out,w,n=0,auto=0;
$('top').textContent='累计 '+fmt(S.hands)+' 局';
$('desc').textContent=!S.six?'四杠子已达成。六役同和仍在续跑，下面也收录了只差一个役的对照局。':'共 '+fmt(S.hands)+' 局。六役同和 '+S.six+' 手，四杠子 '+S.four+' 手。另选 '+near.length+' 手只差一个役的牌例，供逐巡对照。';

function grp(cards,name,win,closed=false){
 return '<div class="group"><div class="tiles">'+cards.map((t,i)=>'<span class="'+(t===win?'win':'')+'">'+(closed&&(i===0||i===3)?back:f(t))+'</span>').join('')+'</div><small>'+name+'</small></div>';
}
function shape(){
 const g=[];
 if(r.type==='four'){
  for(const m of w.melds)g.push(grp(m.tiles,mname[m.type]+' · '+tileLabel(m.tiles[1]),-1,m.type==='ankan'));
  g.push(grp(w.hand,'雀头 · 单骑',w.tile));
 }else{
  const h=w.hand.filter(t=>suit(t)<27).sort((a,b)=>a-b),eyes=w.hand.filter(t=>suit(t)>=27);
  const all=[];
  while(h.length){
   const x=suit(h[0]),seq=[];
   for(const i of [0,1,2]){
    const k=h.findIndex(t=>suit(t)===x+i);if(k<0)throw Error('missing sequence');seq.push(h.splice(k,1)[0]);
   }
   all.push(seq);
  }
  all.forEach((seq,j)=>g.push(grp(seq,seq.includes(w.tile)?wname[w.score.wait]+'和牌':(j<2?'第一组':'第二组')+'同顺',w.tile)));
  g.push(grp(eyes,eyes.includes(w.tile)?'单骑和牌':(guest(eyes[0])?'客风雀头':'有符雀头'),w.tile));
 }
 return g.join('');
}
function guest(t){const k=suit(t);return k>=27&&k<=30&&k!==27+Math.floor(r.rd/4)&&k!==27+(w.seat+4-r.d)%4}
function explain(){
 const a=w.score, ts=w.from===null, z=w.hand.find(t=>suit(t)>=27),eyes=tileLabel(z),wait=wname[a.wait];
 if(r.type==='four')return '四副杠都属于 '+r.ids[w.seat]+' 号。最后单骑等'+tileLabel(w.tile)+'，'+(ts?'自摸和牌。':'由 '+r.ids[w.from]+' 号放铳。')+'四杠子取代三杠子，计双倍役满。';
 if(r.type==='six'||r.type==='double')return textWind(r)+'，'+who(r,w.seat).slice(0,2)+'。'+eyes+'既不是自风，也不是场风，作雀头计 0 符。两面自摸'+tileLabel(w.tile)+'，四副顺子都带幺九，平和与全带幺九同时成立。';
 const why=[];
 if(!(BigInt(r.mask)&1n))why.push('没有普通立直');
 if(!ts)why.push('接了 '+r.ids[w.from]+' 号的弃牌，属于荣和');
 if(!guest(z))why.push(eyes+'是有符雀头');
 if(a.wait!=='ryanmen')why.push('和'+tileLabel(w.tile)+'时是'+wait+'听');
 return '对照手，未计入目标。'+why.join('，')+'。';
}
function compareWait(){
 const active=r.type==='six'&&r.idx===43809501;
 $('choice').hidden=!active;$('choice').open=false;
 if(!active)return;
 const before=w.hand.filter(t=>t!==w.tile),replacement=56;
 const counter=scoreHand({hand:[...before,replacement],winTile:replacement,tsumo:true,riichi:true,seatWind:27+(w.seat+4-r.d)%4,roundWind:27+Math.floor(r.rd/4),doraIndicators:[frames[0].dora],uraIndicators:out.uraIndicators});
 if(!counter||counter.base!==4000||counter.fu!==20||counter.han!==9)throw Error('Unexpected alternative score');
 const tail=before.filter(t=>suit(t)>=15&&suit(t)<=17).sort((a,b)=>a-b);
 const seven=tail.slice(0,2),eight=tail.slice(2,4),nine=tail[4];
 function panel(title,score,sets,mark,msg){
  return '<div><h3>'+title+' · '+fmt(4*score.base)+' 点</h3><div class="tiles">'+sets.map(set=>'<span class="set">'+set.map(t=>'<span class="'+(t===mark?'win':'')+'">'+f(t)+'</span>').join('')+'</span>').join('')+'</div><p>'+msg+' 本手 '+score.han+' 翻，'+score.limit+'。</p></div>';
 }
 $('variants').innerHTML=panel('实战自摸九筒',w.score,[[seven[0],eight[0],nine],[seven[1],eight[1],w.tile]],w.tile,'两副七八九都有幺九牌，与另两副一二三组成两般高，还能算全带幺九。')+panel('若改摸六筒',counter,[[replacement,seven[0],eight[0]],[seven[1],eight[1],nine]],replacement,'六七八不带幺九，七八九只剩一副。一二三有两副，可算一般高。');
}
function setup(){
 const sc=w.score,seat=w.seat;
 $('title').textContent=verdict(r)+'　'+(w.from===null?'自摸':'荣和')+tileLabel(w.tile);
 $('subtitle').textContent='第 '+fmt(r.idx+1)+' 局　·　'+who(r,seat)+' '+(names[r.ids[seat]]||'')+'　·　第 '+r.turn+' 巡';
 $('points').textContent=fmt(r.high)+' 点';$('limit').textContent=sc.limit||'';
 $('hero').innerHTML=shape();
 $('roles').innerHTML=sc.yaku.map(q=>'<span class="'+(q.name.includes('宝牌')?'bonus':'')+'">'+q.name+'<b>'+(q.yakuman?q.yakuman+' 倍':q.han+' 翻')+'</b></span>').join('');
 $('note').textContent=explain();
 if(r.idx===43809501)$('note').textContent='东场西家，南南是客风雀头，计 0 符。表指示牌恰好是东，所以两张南又各值一翻。六个役共 12 翻，加两张表宝牌为 14 翻，另加翻底 2 翻，达到累计役满。';
 compareWait();
 $('round').textContent=textWind(r)+'　'+r.h+' 本场　'+r.pot+' 供托';
 $('dora').innerHTML=f(frames[0].dora);
 const detail=sc.yakuman?[['役满倍数',sc.yakuman+' 倍']]:[['进位后符数',sc.fu+' 符'],['牌翻（含宝牌）',sc.han+' 翻'],['翻底与附翻','2 + '+sc.plus+' 翻'],['总翻数',sc.totalHan+' 翻']];
 detail.push(['基本点',fmt(sc.base)],['不含本场与供托',fmt(r.high)]);
 for(let j=0;j<4;j++){const i=(r.d+j)%4;detail.push([who(r,i),signed(r.delta[i])]);}
 $('calculation').innerHTML=detail.map(([k,v])=>'<div class="pair"><span>'+k+'</span><b>'+v+'</b></div>').join('');
 $('account').textContent='四家收支按本局开始时的点数计算，计入本场、立直供托和已有供托。';
 $('trace').textContent='第 '+fmt(r.match+1)+' 半庄 · 第 '+r.ordinal+' 手　　半庄种子 '+r.matchSeed+'　　牌山种子 '+r.seed;
 $('scope').textContent=S.phase==='census'?'共完成 '+fmt(S.rounds)+' 轮，每轮 10,626 组，每组 10 个半庄。先前的 43,809,502 局纳入同一份统计，每局只算一次。各轮按预定种子独立运行，局号按原定顺序连续排列。':'这是命中两项目标时保留的早期记录，第一次命中前的等待长度不等于长期概率。';
 $('stats').textContent='累计 '+fmt(S.hands)+' 局、'+fmt(S.wins)+' 手和牌。全桌合计开出四杠 '+fmt(S.all4)+' 局，其中一人开四杠 '+fmt(S.single4)+' 局，四杠子和牌 '+fmt(S.four)+' 手。六役同和 '+fmt(S.six)+' 手。';
 const jumps=[[0,'起手']];
 for(let i=1;i<frames.length-1;i++){
  const p=frames[i].players[seat],b=frames[i-1].players[seat];
  if(p.ri&&!b.ri)jumps.push([i,'立直宣言']);
  for(let k=0;k<4;k++)if(k!==seat&&frames[i].players[k].ri&&!frames[i-1].players[k].ri)jumps.push([i,r.ids[k]+' 号'+(p.ri?'追立':'立直')]);
  p.melds.forEach(([type,id],j)=>{if(mname[type]&&type!==b.melds[j]?.[0])jumps.push([i,mname[type]+' '+tileLabel(id)])});
 }
 if(!jumps.some(([i])=>i===frames.length-2))jumps.push([Math.max(1,frames.length-2),'和牌前一步']);
 jumps.push([frames.length-1,'和牌结算']);
 $('jumps').innerHTML=jumps.map(([step,label])=>'<button data-step="'+step+'">'+label+'<span>第 '+step+' 步</span></button>').join('');
 $('seek').max=frames.length-1;
 $('six').classList.toggle('chosen',r.type==='six');$('four').classList.toggle('chosen',r.type==='four');
 for(const id of ['six','four'])$(id).setAttribute('aria-pressed',String(id===r.type));
}
function paint(i){
 n=Math.max(0,Math.min(frames.length-1,i));const q=frames[n],last=n===frames.length-1;
 $('progress').textContent=n+' / '+(frames.length-1)+' 步';$('seek').value=n;
 $('event').textContent=q.text;$('remain').textContent='余 '+q.remaining+' 张';
 $('ura').innerHTML=last&&out.uraIndicators.length?'里指示 '+f(out.uraIndicators[0]):'';
 $('state').innerHTML=Array.from({length:4},(_,j)=>{
  const s=(j+r.d)%4,p=q.players[s],win=last&&out.winners.find(x=>x.seat===s);
  const amount=last?'<span class="'+(r.delta[s]>=0?'gain':'loss')+'">'+signed(r.delta[s])+'</span>':'';
  const flag=p.ri?'<span class="ri">立直</span>':'';
  const h=p.hand.filter(t=>t!==p.draw).map(f).join(''),gap=p.draw!=null?p.draw:win?win.tile:null;
  const draw=gap==null?'':'<span class="'+(win?'win':'')+'">'+f(gap)+'</span>';
  const fixed=p.melds.map(([type,...ids])=>'<div class="meld" title="'+mname[type]+'">'+ids.map((t,k)=>type==='ankan'&&(k===3||!k)?back:f(t)).join('')+'</div>').join('');
  const ponds=p.discards.map(([t,ri,used])=>'<span class="'+(ri?'dec ':'')+(used?'taken':'')+'">'+f(t)+'</span>').join('');
  return '<div class="seat '+(q.s===s?'active':'')+'"><div class="who"><strong><span class="wind">'+'东南西北'[j]+'</span>　'+r.ids[s]+' 号</strong><div>'+fmt(p.points)+'</div>'+flag+' '+amount+'</div><div class="rack"><div class="hand">'+h+'</div>'+draw+fixed+'</div><div class="pond">'+ponds+'</div></div>';
 }).join('');
 for(const el of $('jumps').children)el.classList.toggle('chosen',+el.dataset.step===n);
 $('start').disabled=$('prev').disabled=!n;$('end').disabled=$('next').disabled=last;
 if(last)stop();
}
function stop(){clearInterval(auto);auto=0;$('play').textContent='播放'}
function move(i){stop();paint(i)}
function play(){if(auto)return stop();if(n===frames.length-1)paint(0);$('play').textContent='暂停';auto=setInterval(()=>paint(n+1),Number($('speed').value))}
function select(v){
 stop();r=chosen[Number(v)];$('rec').value=v;$('studyLink').href='./study.html?hand='+(r.idx+1)+'&seat='+r.seat;
 const a=replay(r);frames=a.frames;out=a.out;w=out.winners.find(x=>x.seat===r.seat);
 setup();paint(frames.length-1);
 if($('jumpinput'))$('jumpinput').value=r.idx+1;
 try{history.replaceState(null,'','#hand='+(r.idx+1))}catch{}
 const k=chosen.indexOf(r);
 if($('earlier')){$('earlier').disabled=k<=0;$('later').disabled=k>=chosen.length-1;}
 if($('jumptip'))$('jumptip').textContent='';

}
function pick(k){let i=chosen.findIndex(x=>x.type===k);if(i>=0)select(i)}
const menu=$('rec');
function optgroup(title,arr){
 if(!arr.length)return;
 const g=document.createElement('optgroup');g.label=title;
 for(const v of arr){let i=chosen.push(v)-1;g.append(new Option(verdict(v)+' · '+fmt(v.idx+1)+' 局 · '+v.ids[v.seat]+' 号',i));}
 menu.append(g);
}
optgroup('达成目标',timeline.slice().sort((a,b)=>(b.type==='six')-(a.type==='six')||a.idx-b.idx));
optgroup('双立直替代 · 单列',doubles);
optgroup('对照局 · 已有平和，荣和',near.filter(x=>BigInt(x.mask)&8192n));
optgroup('对照局 · 已自摸，缺平和',near.filter(x=>!(BigInt(x.mask)&8192n)));
menu.onchange=()=>select(menu.value);
$('six').onclick=()=>pick('six');$('four').onclick=()=>pick('four');
$('jumps').onclick=e=>{let b=e.target.closest('button');if(b)move(+b.dataset.step)};
$('prev').onclick=()=>move(n-1);$('next').onclick=()=>move(n+1);$('start').onclick=()=>move(0);$('end').onclick=()=>move(frames.length-1);
$('play').onclick=play;$('speed').onchange=()=>{if(auto){stop();play()}};
$('seek').oninput=()=>move(+$('seek').value);
document.addEventListener('keydown',e=>{
 if(/^(SELECT|INPUT|BUTTON)$/.test(e.target.tagName)||e.altKey||e.metaKey||e.ctrlKey)return;
 if(e.code==='Space'){e.preventDefault();play()}if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(n+(e.key==='ArrowLeft'?-1:1))}
});
const anchor=()=>Number(new URLSearchParams(location.hash.slice(1)).get('hand')||new URLSearchParams(location.search).get('hand'));
function findRecord(id){return chosen.findIndex(x=>x.idx+1===id)}
$('earlier').onclick=()=>select(Math.max(0,chosen.indexOf(r)-1));
$('later').onclick=()=>select(Math.min(chosen.length-1,chosen.indexOf(r)+1));
$('jumpform').onsubmit=e=>{
 e.preventDefault();const target=findRecord(Number($('jumpinput').value.replace(/[,， ]/g,'')));
 if(target<0){$('jumptip').textContent='这局不在精选中。可用下载包内的全量牌谱库查找。';return}
 select(target);
};
$('random').onclick=()=>{const i=chosen.indexOf(r);select(chosen.length>1?(i+1+Math.floor(Math.random()*(chosen.length-1)))%chosen.length:0)};
window.addEventListener('hashchange',()=>{const i=findRecord(anchor());if(i>=0&&chosen[i]!==r)select(i)});
select(Math.max(0,findRecord(anchor())));
