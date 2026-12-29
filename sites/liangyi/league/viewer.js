import {replay} from './replay.mjs';
import {tile} from '../dist/ui/tiles.js';
const $=id=>document.getElementById(id);
const {tables:T,info:S}=window.DATA,R=window.RECORDS;
const corrected = window.EXAMPLES || [];
for(const e of corrected) {
 const prior = R.find(x=>x.idx===e.record.idx);
 if(!prior) R.push(e.record);
 const r=prior||e.record;
 r.comparison=e;r.labels=[...r.labels,'客风修正牌例'];
}

const fmt=(n,p=5)=>n==null?'—':typeof n=='number'?n.toLocaleString('zh-CN',{maximumFractionDigits:p}):n;
const options=(a,el)=>el.replaceChildren(...a.map(o=>new Option(o,o)));
let k='役种总览',sort=-1,order=-1;
function tab(){
 const [head,...body]=T[k],v=$('filter').value.toLowerCase().trim();
 let a=v?body.filter(row=>row.join(' ').toLowerCase().includes(v)):body;
 if(sort>=0)a.sort((a,b)=>order*(typeof a[sort]==='string'?a[sort].localeCompare(b[sort],'zh-CN'):(a[sort]??-1e9)-(b[sort]??-1e9)));
 $('grid').innerHTML='<thead><tr>'+head.map((x,i)=>'<th data-i="'+i+'">'+x+(sort===i?(order>0?' ↑':' ↓'):'')+'</th>').join('')+'</tr></thead><tbody>'+a.map(row=>'<tr>'+row.map((x,i)=>'<td>'+fmt(x)+'</td>').join('')+'</tr>').join('')+'</tbody>';
 $('n').textContent=a.length+' 行';$('scroller').scrollTop=0;
}
function section(key){k=key;sort=-1;$('sheet').value=k;$('filter').value='';$('scroller').scrollLeft=0;tab()}
options(Object.keys(T),$('sheet'));$('sheet').onchange=e=>section(e.target.value);$('filter').oninput=tab;
$('grid').onclick=e=>{if(e.target.tagName!=='TH')return;let i=+e.target.dataset.i;order=sort===i?-order:-1;sort=i;tab()};
document.querySelectorAll('[data-table]').forEach(el=>el.onclick=()=>{section(el.dataset.table);$('explore').scrollIntoView()});
$('save').onclick=()=>{let file='\ufeff'+T[k].map(row=>row.map(s=>'"'+(s??'').toString().replaceAll('"','""')+'"').join(',')).join('\r\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([file],{type:'text/csv;charset=utf-8'}));a.download=k+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
section(k);
function bars(el,rows,col,unit,den){
 $(el).innerHTML=rows.map(r=>'<div class="bar"><span>'+r[0]+'</span><div><i style="width:'+Math.min(100,r[col]*100/den)+'%"></i></div><em>'+fmt(r[col],2)+unit+'</em></div>').join('')
}
bars('fu',T.符数.slice(1,10),2,'%',50);bars('strength',T.八档对比.slice(1),12,'%',32);
let frameList=[],result,entry,timer=0,step=0;
const faces=Array.from({length:136},(_,i)=>tile(i));const draw=t=>faces[t]||'';
const titles={chi:'吃',pon:'碰',minkan:'明杠',ankan:'暗杠',kakan:'加杠'};
const round=r=>'东南'[Math.floor(r.rd/4)]+'一二三四'[r.rd%4]+'局 '+r.h+'本场';
function show(n){
 step=Math.max(0,Math.min(frameList.length-1,n));let f=frameList[step];$('seek').value=step;
 $('progress').textContent=step+' / '+(frameList.length-1);$('event').textContent=f.text;
 $('remain').textContent='余 '+f.remaining+' 张';
 $('state').innerHTML=f.players.map((p,j)=>{
 const win=result.winners.find(z=>z.seat===j),atEnd=step===frameList.length-1;
 return '<div class="seat '+(j===f.s?'active':'')+'"><div class="who"><b>'+'东南西北'[(j+4-entry.d)%4]+' · '+String(entry.ids[j]).padStart(2,'0')+'</b><span>'+fmt(p.points)+'</span>'+(p.ri?'<mark>立直</mark>':'')+'</div><div class="rack"><div class="racktiles">'+p.hand.filter(t=>t!==p.draw).map(draw).join('')+(p.draw!=null?'<b>'+draw(p.draw)+'</b>':win&&atEnd?'<b>'+draw(win.tile)+'</b>':'')+p.melds.map(([name,...tiles])=>'<b title="'+titles[name]+'">'+tiles.map(draw).join('')+'</b>').join('')+'</div><div class="pond">'+p.discards.map(([t,ri,called])=>'<span class="'+(ri?'dec ':'')+(called?'called':'')+'">'+draw(t)+'</span>').join('')+'</div></div></div>'}).join('');
 $('final').innerHTML=step===frameList.length-1?result.winners.map(x=>'<p><b>#'+entry.ids[x.seat]+' '+(x.from===null?'自摸':'荣和')+'　'+(x.score.limit||'')+'　+'+fmt(result.deltas[x.seat])+'</b>　'+(x.score.yakuman?'':x.score.fu+' 符 '+x.score.han+' 翻'+(x.score.plus?' 附 '+x.score.plus+' 翻':''))+'　'+x.score.yaku.map(y=>y.name).join(' · ')+'</p>').join('')||'流局':'';
 if(step>=frameList.length-1)stop();
}
function stop(){clearInterval(timer);timer=0;$('play').textContent='播放'}
function load(){stop();entry=R[+$('rec').value];if(!entry)return;
 const c=entry.comparison, prev=c?.previous;
 $('diffnote').hidden=!c;
 if(c) $('diffnote').textContent=c.title+'　·　'+(prev?
  '原 '+prev.old_fu+' 符 '+prev.old_han+' 翻'+(prev.old_plus?' + 附 '+prev.old_plus+' 翻':'')+'，'+fmt(prev.old_points)+' 点。修正后 '+prev.new_fu+' 符 '+prev.new_han+' 翻'+(prev.new_plus?' + 附 '+prev.new_plus+' 翻':'')+'，'+fmt(prev.new_points)+' 点。':
  '这张牌原先因无役而放过。客风不加符，平和成立，荣和有效。');
 const a=replay(entry);result=a.out;frameList=a.frames;$('seek').max=frameList.length-1;
 $('round').textContent=round(entry)+'　·　第 '+(entry.match+1)+' 半庄　·　局号 '+(entry.idx+1);
 $('dora').innerHTML='指示牌 '+draw(a.frames[0].dora);show(frameList.length-1)
}
function list(){
 const name=$('category').value;
 let a=[];R.forEach((r,i)=>{
 if(name==='全部'||name==='天然役满'&&r.awarded.some(z=>z[5])||name==='多家和'&&r.awarded.length>1||r.labels.includes(name))
 a.push(new Option('第 '+(r.idx+1)+' 局 · '+(r.labels.filter(x=>!['立直','门前清自摸和'].includes(x)).join(' / ')||'多家和')+' · '+fmt(r.high),i))});
 $('rec').replaceChildren(...a);$('total').textContent=a.length+' 局';load()
}
let cats=['客风修正牌例','两仪和','累计役满','天然役满','三杠子','纯正九莲宝灯','国士无双十三面','大三元','小四喜','天和','地和','附二翻','两般高','多家和','全部'];
options(cats.filter(c=>['全部','天然役满','多家和'].includes(c)||R.some(r=>r.labels.includes(c))),$('category'));
$('category').onchange=list;$('rec').onchange=load;
$('seek').oninput=e=>{stop();show(+e.target.value)};
$('prev').onclick=()=>{stop();show(step-1)};$('next').onclick=()=>{stop();show(step+1)};
$('first').onclick=()=>{stop();show(0)};$('last').onclick=()=>{stop();show(frameList.length-1)};
$('play').onclick=()=>{if(timer)return stop();if(step>=frameList.length-1)show(0);$('play').textContent='暂停';timer=setInterval(()=>show(step+1),+($('tempo').value))};
$('tempo').onchange=()=>{if(timer){stop();$('play').click()}};list();
