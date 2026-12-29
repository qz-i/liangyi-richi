import { replay } from '../replay.mjs';
import { tile, tileBack, tileLabel } from '../../dist/ui/tiles.js';

const ROLE_NAMES = '立直 双立直 一发 门前清自摸和 岭上开花 海底摸月 抢杠 河底捞鱼 两仪和 断幺九 混老头 混一色 清一色 平和 一般高 两般高 自风 场风 役牌白 役牌发 役牌中 对对和 三暗刻 小三元 三色同顺 三色同刻 一气通贯 全带幺九 纯全带幺九 七对子 天和 地和 字一色 清老头 绿一色 九莲宝灯 纯正九莲宝灯 四暗刻 四暗刻单骑 三杠子 四杠子 大三元 小四喜 大四喜 国士无双 国士无双十三面 表宝牌 赤宝牌 里宝牌 副露平和加符 副露一般高加符 附一翻 附二翻 累计役满 重复对七对子'.split(' ');
const YAKUMAN_BIT = 30n;
const KAZOE_BIT = 53n;
const TWoyi_BIT = 8n;
const SIX_MASK = [0,3,11,13,15,27].reduce((m,i)=>m|(1n<<BigInt(i)),0n);
const $ = id => document.getElementById(id);
const fmt = n => Number(n).toLocaleString('zh-CN');
const signed = n => (n>0?'+':'')+fmt(n);
const museum=document.getElementById('collection');
const collection=museum?JSON.parse(museum.textContent):null;
const typeLabels = collection?collection.labels:{six:'六役同和',four:'四杠子',double:'双立直复合',near:'近似牌例',shape:'牌型组合',natural:'天然役满',kazoe:'累计役满',twoyi:'两仪和',rare:'其它稀有牌例'};
const typeName = t => Object.hasOwn(typeLabels,t)?typeLabels[t]:'稀有牌例';
const seatName = (r,s) => '东南西北'[(s-r.d+4)%4]+'家 · '+r.ids[s]+' 号';
const fmtWind = r => '东南'[Math.floor(r.rd/4)]+'一二三四'[r.rd%4]+'局';
const mname = {chi:'吃',pon:'碰',minkan:'明杠',ankan:'暗杠',kakan:'加杠'};
let archiveBlob=null,index=null,filtered=new Uint32Array(),page=0,pageSize=50,selected=-1,selectedPos=-1;
let record=null,frames=[],out=null,step=0,timer=0;

function setStatus(text,kind=''){$('status').className='status '+kind;$('status').textContent=text}
function roleText(mask){const names=[];for(let i=0;i<ROLE_NAMES.length;i++)if(mask&(1n<<BigInt(i)))names.push(ROLE_NAMES[i]);return names}
function allocIndex(n){return {count:n,offset:new Float64Array(n),length:new Uint32Array(n),idx:new Uint32Array(n),match:new Uint32Array(n),ordinal:new Uint32Array(n),seat:new Uint8Array(n),turn:new Uint8Array(n),from:new Uint8Array(n),tile:new Uint8Array(n),fu:new Uint8Array(n),han:new Uint8Array(n),yak:new Uint8Array(n),high:new Int32Array(n),mask:new BigUint64Array(n),ids:new Uint8Array(n*4),types:new Uint8Array(n),typeNames:[]}}
function ascii(view,start,n){let s='';for(let i=0;i<n;i++)s+=String.fromCharCode(view.getUint8(start+i));return s}
function need(end,p,label){if(p>end)throw new Error('记录字段越界：'+label)}
async function parseArchive(blob){
 const bytes=await blob.arrayBuffer(),v=new DataView(bytes),u=new Uint8Array(bytes);
 if(bytes.byteLength<12||ascii(v,0,4)!=='LYR1')throw new Error('文件头不是 LYR1；请选取完整牌谱卷。');
 const version=v.getUint16(4,true),reserved=v.getUint16(6,true),count=v.getUint32(8,true);
 if(version!==1||reserved!==0)throw new Error('暂不支持这个牌谱版本。');
 if(!count||count>Math.floor((bytes.byteLength-12)/95))throw new Error('分卷中的记录数与文件长度不符。');
 const ix=allocIndex(count);let p=12;
 for(let n=0;n<count;n++){
  const start=p;if(p+4>bytes.byteLength)throw new Error('牌谱记录不完整。');
  const payload=v.getUint32(p,true);p+=4;const end=p+payload;
  if(end>bytes.byteLength)throw new Error('第 '+(n+1)+' 条记录被截断。');
  let q=p;const typeLen=v.getUint8(q++);need(end,q+typeLen,'类别');const type=ascii(v,q,typeLen);q+=typeLen;
  const code=ix.typeNames.indexOf(type);let tc=code;if(code<0){tc=ix.typeNames.length;ix.typeNames.push(type)}ix.types[n]=tc;
  ix.idx[n]=v.getUint32(q,true);q+=4;ix.match[n]=v.getUint32(q,true);q+=4;ix.ordinal[n]=v.getUint32(q,true);q+=4;
  q+=4; // matchSeed
  q+=1; // first
  q+=4; // hand seed
  const d=v.getUint8(q++),rd=v.getUint8(q++),h=v.getUint8(q++),pot=v.getUint8(q++),seat=v.getUint8(q++),turn=v.getUint8(q++),from=v.getUint8(q++);q+=2; // left, under
  const mask=v.getBigUint64(q,true);q+=8;const high=v.getInt32(q,true);q+=4;
  q+=16; // before[4]
  const idBase=q;need(end,q+4,'座位程序');q+=4;
  q+=16; // delta[4]
  const actionCount=v.getUint32(q,true);q+=4;need(end,q+actionCount,'行动序列');q+=actionCount;
  const awardedCount=v.getUint8(q++);let target=null;
  for(let a=0;a<awardedCount;a++){
   need(end,q+10,'赢家结算');const as=v.getUint8(q),afu=v.getUint8(q+1),ahan=v.getUint8(q+2);q+=4;
   q+=4;const ayak=v.getUint8(q++),atile=v.getUint8(q++);
   if(as===seat)target={fu:afu,han:ahan,yak:ayak,tile:atile};
  }
  if(q!==end)throw new Error('第 '+(n+1)+' 条记录长度与字段不符。');
  ix.offset[n]=start;ix.length[n]=4+payload;ix.seat[n]=seat;ix.turn[n]=turn;ix.from[n]=from;ix.high[n]=high;ix.mask[n]=mask;
  ix.ids.set(u.subarray(idBase,idBase+4),n*4);
  if(target){ix.fu[n]=target.fu;ix.han[n]=target.han;ix.yak[n]=target.yak;ix.tile[n]=target.tile}else{ix.yak[n]=0;ix.tile[n]=255}
  p=end;
  if((n+1)%12000===0){$('loadbar').style.width=((n+1)/count*100).toFixed(1)+'%';setStatus('正在建立索引：'+fmt(n+1)+' / '+fmt(count)+' 条');await new Promise(requestAnimationFrame)}
 }
 if(p!==bytes.byteLength)throw new Error('文件末尾有 '+(bytes.byteLength-p)+' 字节未识别数据。');
 return ix;
}
function loadOptions(){
 for(const t of Object.keys(typeLabels))$('category').add(new Option(typeLabels[t],t));
 ROLE_NAMES.forEach((n,i)=>$('role').add(new Option(n,String(i))));
}
function labelType(i){return typeName(index.typeNames[index.types[i]])}
function applyFilters(){
 if(!index){setStatus('请先载入一个 `.lyr.gz` 文件。','error');return}
 const hand=Number($('handSearch').value.trim()),program=Number($('program').value.trim()),min=Number($('minPoints').value.trim()),max=Number($('maxPoints').value.trim());
 const hasHand=$('handSearch').value.trim()!=='';const hasProgram=$('program').value.trim()!=='';
 const cat=$('category').value,role=$('role').value,lo=$('minPoints').value.trim(),hi=$('maxPoints').value.trim();
 if(hasHand&&(!Number.isSafeInteger(hand)||hand<1)){setStatus('局号请填正整数。','error');return}
 if(hasProgram&&(!Number.isInteger(program)||program<1||program>24)){setStatus('程序号范围是 1 到 24。','error');return}
 if($('minPoints').value.trim()!==''&&!Number.isFinite(min)||$('maxPoints').value.trim()!==''&&!Number.isFinite(max)){setStatus('打点筛选请填写有效数字。','error');return}
 if($('minPoints').value.trim()!==''&&$('maxPoints').value.trim()!==''&&min>max){setStatus('最低打点不能高于最高打点。','error');return}
 const roleBit=role===''?0n:1n<<BigInt(role);const temp=[];
 for(let i=0;i<index.count;i++){
  if(hasHand&&index.idx[i]+1!==hand)continue;
  if(hasProgram){let found=false;for(let s=0;s<4;s++)if(index.ids[i*4+s]===program){found=true;break}if(!found)continue}
  if(cat&&(collection?!collection.groups[i].includes(cat):labelType(i)!==typeName(cat)))continue;
  if(role!==''&&!(index.mask[i]&roleBit))continue;
  if(lo!==''&&index.high[i]<min)continue;if(hi!==''&&index.high[i]>max)continue;
  temp.push(i);
 }
 stop();filtered=Uint32Array.from(temp);page=0;selected=-1;selectedPos=-1;renderList();$('matchCount').textContent=fmt(filtered.length)+' 条命中';$('record').innerHTML='<div class="empty">从结果中选一条牌例，即可逐打回放。</div>';
}
function renderList(){
 const pages=Math.ceil(filtered.length/pageSize);if(page>=pages)page=Math.max(0,pages-1);
 $('pageLabel').textContent='第 '+(pages?page+1:0)+' / '+pages+' 页';$('prevPage').disabled=page===0;$('nextPage').disabled=page>=pages-1;
 const list=$('list');list.replaceChildren();if(!filtered.length){list.innerHTML='<div class="empty">没有符合条件的牌例。调整筛选后再试。</div>';return}
 const lo=page*pageSize,hi=Math.min(filtered.length,lo+pageSize),frag=document.createDocumentFragment();
 for(let pos=lo;pos<hi;pos++){
  const i=filtered[pos],names=roleText(index.mask[i]),seat=index.seat[i],el=document.createElement('button');
  el.type='button';el.className='row'+(i===selected?' active':'');el.dataset.entry=String(i);
  const left=document.createElement('span'),right=document.createElement('strong');
  const upper=document.createElement('span');upper.innerHTML='<strong>第 '+fmt(index.idx[i]+1)+' 局</strong>　'+labelType(i)+'　·　'+(index.from[i]===255?'自摸':'荣和')+tileLabel(index.tile[i]);
  const lower=document.createElement('small');lower.textContent=names.slice(0,4).join('、')+(names.length>4?' 等':'')+'　·　'+index.ids[i*4+seat]+' 号';left.append(upper,lower);right.textContent=fmt(index.high[i])+' 点';
  if(collection){const badge=document.createElement('small');badge.textContent=index.yak[i]?index.yak[i]+' 倍役满':index.han[i]+' 牌翻';right.append(badge)}
  el.append(left,right);el.onclick=()=>selectEntry(i,pos);frag.append(el);
 }
 list.append(frag);
}
function readEntry(i){
 if(collection)return Promise.resolve(collection.games[i]);
 const bytes=archiveBlob.slice(index.offset[i],index.offset[i]+index.length[i]);return bytes.arrayBuffer().then(buf=>{
  const v=new DataView(buf),u=new Uint8Array(buf);let p=4;const len=v.getUint32(0,true),end=4+len,typeLen=v.getUint8(p++),type=ascii(v,p,typeLen);p+=typeLen;
  const r={type,idx:v.getUint32(p,true)};p+=4;r.match=v.getUint32(p,true);p+=4;r.ordinal=v.getUint32(p,true);p+=4;r.matchSeed=v.getUint32(p,true);p+=4;r.first=v.getUint8(p++);r.seed=v.getUint32(p,true);p+=4;
  r.d=v.getUint8(p++);r.rd=v.getUint8(p++);r.h=v.getUint8(p++);r.pot=v.getUint8(p++);r.seat=v.getUint8(p++);r.turn=v.getUint8(p++);r.from=v.getUint8(p++);r.left=v.getUint8(p++);r.under=v.getUint8(p++);r.mask=v.getBigUint64(p,true).toString();p+=8;r.high=v.getInt32(p,true);p+=4;
  r.before=Array.from({length:4},()=>{const x=v.getInt32(p,true);p+=4;return x});r.ids=Array.from(u.subarray(p,p+4));p+=4;r.delta=Array.from({length:4},()=>{const x=v.getInt32(p,true);p+=4;return x});
  const count=v.getUint32(p,true);p+=4;r.actions=Array.from(u.subarray(p,p+count));p+=count;const nw=v.getUint8(p++);r.awarded=[];
  for(let j=0;j<nw;j++){const s=v.getUint8(p),fu=v.getUint8(p+1),han=v.getUint8(p+2),plus=v.getUint8(p+3),base=v.getInt32(p+4,true),yak=v.getUint8(p+8),tileId=v.getUint8(p+9);p+=10;r.awarded.push([s,fu,han,plus,base,yak,tileId])}
  if(p!==end)throw new Error('所选牌例字段校验失败。');return r;
 });
}
async function selectEntry(i,pos){
 stop();selected=i;selectedPos=pos;renderList();$('record').innerHTML='<div class="empty">正在逐打回放牌例…</div>';
 try{record=await readEntry(i);const played=replay(record);frames=played.frames;out=played.out;step=frames.length-1;paintRecord()}catch(err){$('record').innerHTML='<div class="empty">回放失败：'+String(err?.message||err)+'</div>';setStatus('所选记录无法通过原游戏回放核验。','error')}
}
function stop(){clearInterval(timer);timer=0;const button=$('playStep');if(button)button.textContent='播放'}
function paintRecord(){
 const target=out.winners.find(w=>w.seat===record.seat);if(!target)throw new Error('回放未找到归档中的赢家');
 const roles=target.score.yaku.map(y=>'<span class="'+(y.name.includes('宝牌')?'bonus':'')+'">'+y.name+' <b>'+(y.yakuman?y.yakuman+' 倍':y.han+' 翻')+'</b></span>').join('');
 const kind=collection?rankText(target.score):typeName(record.type),venue=fmtWind(record)+' '+record.h+' 本场 · '+record.pot+' 供托';
 $('record').innerHTML='<div class="summary"><div><h2>'+kind+'　'+(target.from===null?'自摸':'荣和')+tileLabel(target.tile)+'</h2><div class="who">第 '+fmt(record.idx+1)+' 局　·　'+seatName(record,record.seat)+'　·　第 '+record.turn+' 巡　·　'+venue+'</div></div><div><strong class="price">'+fmt(record.high)+' 点</strong><div class="thin">'+(target.score.limit||'')+'</div></div></div>'+ (collection?'<div class="studyLink"><a href="./study.html?hand='+(record.idx+1)+'&seat='+record.seat+'">牌桌复盘 ↗</a></div>':'') +'<div class="shape" id="shape"></div><div class="scoreline">'+roles+'</div><div class="stage"><div><div id="seats"></div><div class="event" id="event"></div><div class="wall" id="wall"></div><div class="controls" style="margin-top:8px"><button id="firstStep">起手</button><button id="prevStep">上一步</button><button id="playStep" class="primary">播放</button><button id="nextStep">下一步</button><button id="winStep">跳至和牌</button><select id="speed"><option value="1400">慢速</option><option value="750" selected>常速</option><option value="350">快速</option></select><span id="progress" class="thin"></span></div><input id="seek" type="range" min="0" max="'+(frames.length-1)+'" value="'+(frames.length-1)+'" step="1" style="width:100%;accent-color:#a5efb4;margin:10px 0 0"><div class="final" id="final"></div></div><aside><h3>关键巡目</h3><div class="actions" id="jumps" style="margin-top:8px"></div><div class="calc" id="calc"></div></aside></div>';
 $('shape').innerHTML=target.score.yaku.map(y=>'<span class="thin">'+y.name+'</span>').join(' · ');
 const calc=[...(target.score.yakuman?[['役满倍数',target.score.yakuman+' 倍']]:[['进位后符数',target.score.fu+' 符'],['牌翻',target.score.han+' 翻'],['附翻','+'+target.score.plus]]),['本手打点',fmt(record.high)],...record.delta.map((v,s)=>[seatName(record,s),signed(v)])];$('calc').innerHTML=calc.map(([a,b])=>'<span>'+a+'</span><b>'+b+'</b>').join('');
 if(collection)presentGame(target);
 buildJumps(target);paintStep(frames.length-1,target);
 $('firstStep').onclick=()=>showStep(0);$('prevStep').onclick=()=>showStep(step-1);$('nextStep').onclick=()=>showStep(step+1);$('winStep').onclick=()=>showStep(frames.length-1);$('playStep').onclick=togglePlay;$('seek').oninput=()=>showStep(+$('seek').value);$('speed').onchange=()=>{if(timer){stop();togglePlay()}};
}
function buildJumps(target){
 const jumps=[[0,'起手']];for(let j=1;j<frames.length-1;j++){
  const p=frames[j].players[record.seat],before=frames[j-1].players[record.seat];
  if(p.ri&&!before.ri)jumps.push([j,'立直宣言']);
  p.melds.forEach((m,k)=>{if(mname[m[0]]&&m[0]!==before.melds[k]?.[0])jumps.push([j,mname[m[0]]+' '+tileLabel(m[1])])});
 }
 if(!jumps.some(x=>x[0]===frames.length-2))jumps.push([Math.max(1,frames.length-2),'和牌前一步']);jumps.push([frames.length-1,'和牌结算']);
 $('jumps').replaceChildren(...jumps.map(([i,name])=>{const b=document.createElement('button');b.textContent=name;b.dataset.step=i;b.onclick=()=>showStep(i);return b}));
}
function paintStep(n){
 step=Math.max(0,Math.min(frames.length-1,n));const f=frames[step],last=step===frames.length-1;$('progress').textContent=step+' / '+(frames.length-1)+' 步';$('seek').value=step;$('event').textContent=f.text;$('wall').textContent='牌山余 '+f.remaining+' 张 · 表指示 '+tileLabel(f.dora)+(last&&out.uraIndicators.length?' · 里指示 '+tileLabel(out.uraIndicators[0]):'');
 $('seats').innerHTML=Array.from({length:4},(_,j)=>{const s=(j+record.d)%4,p=f.players[s],winner=last&&out.winners.find(w=>w.seat===s),hand=p.hand.filter(t=>t!==p.draw).map(t=>tile(t)).join(''),draw=p.draw!=null?tile(p.draw):winner?tile(winner.tile,{className:'win'}):'',melds=p.melds.map(m=>'<div class="meld" title="'+(mname[m[0]]||m[0])+'">'+m.slice(1).map((t,k)=>m[0]==='ankan'&&(k===0||k===3)?tileBack():tile(t)).join('')+'</div>').join(''),pond=p.discards.map(([t,ri,called])=>tile(t,{className:(ri?'dec ':'')+(called?'taken':'')})).join('');return '<div class="seat '+(f.s===s?'active':'')+'"><div class="whoLine"><strong><span class="wind">'+'东南西北'[j]+'</span>　'+record.ids[s]+' 号</strong><span>'+fmt(p.points)+' 点</span>'+(p.ri?'<span>立直</span>':'')+(last?'<b>'+signed(record.delta[s])+'</b>':'')+'</div><div class="rack"><div class="hand">'+hand+'</div>'+draw+melds+'</div><div class="pond">'+pond+'</div></div>'}).join('');
 $('final').innerHTML=last?out.winners.map(w=>'<p><b>'+seatName(record,w.seat)+' '+(w.from===null?'自摸':'荣和')+'　'+(w.score.limit||'')+'　'+fmt(record.delta[w.seat])+' 点</b>　'+(w.score.yakuman?'':w.score.fu+' 符 '+w.score.han+' 翻 ')+' '+w.score.yaku.map(y=>y.name).join(' · ')+'</p>').join(''):'最终和牌与打点会显示在这里。';$('firstStep').disabled=step===0;$('prevStep').disabled=step===0;$('nextStep').disabled=last;$('winStep').disabled=last;
 for(const b of $('jumps').children)b.classList.toggle('primary',Number(b.dataset.step)===step);if(last)stop();
}
function showStep(n){stop();paintStep(n)}
function togglePlay(){if(timer)return stop();if(step>=frames.length-1)paintStep(0);$('playStep').textContent='暂停';timer=setInterval(()=>paintStep(step+1),Number($('speed').value))}
function moveResult(delta){if(!filtered.length)return;let p=selectedPos;if(p<0)p=0;else p=Math.max(0,Math.min(filtered.length-1,p+delta));const i=filtered[p],newPage=Math.floor(p/pageSize);if(newPage!==page){page=newPage;renderList()}selectEntry(i,p)}
function changePage(d){page=Math.max(0,Math.min(Math.ceil(filtered.length/pageSize)-1,page+d));renderList()}
function init(){
 loadOptions();$('pageSize').onchange=()=>{pageSize=Number($('pageSize').value);page=selectedPos<0?0:Math.floor(selectedPos/pageSize);renderList()};$('search').onclick=applyFilters;$('handSearch').onkeydown=e=>{if(e.key==='Enter')applyFilters()};$('prevPage').onclick=()=>changePage(-1);$('nextPage').onclick=()=>changePage(1);$('prevResult').onclick=()=>moveResult(-1);$('nextResult').onclick=()=>moveResult(1);$('random').onclick=()=>{if(filtered.length)moveResult(Math.floor(Math.random()*filtered.length)-(selectedPos<0?0:selectedPos))};
 if(collection){openCollection();return}
 $('archive').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;stop();index=null;filtered=new Uint32Array();archiveBlob=null;selected=-1;$('list').innerHTML='<div class="empty">正在读取本地牌谱…</div>';$('loadbar').style.width='2%';setStatus('正在本地解压 '+file.name+'…');
  try{if(!('DecompressionStream'in window))throw new Error('此浏览器没有 DecompressionStream，请使用新版 Chrome、Edge 或 Safari。');const stream=file.stream().pipeThrough(new DecompressionStream('gzip')),reader=stream.getReader(),parts=[];let readBytes=0;while(true){const {done,value}=await reader.read();if(done)break;parts.push(value);readBytes+=value.byteLength;$('loadbar').style.width='12%';if(readBytes%8388608<value.byteLength)setStatus('已解压 '+(readBytes/1048576).toFixed(1)+' MiB，继续建立索引…')}archiveBlob=new Blob(parts);$('loadbar').style.width='18%';setStatus('正在校验文件头并建立轻量索引…');index=await parseArchive(archiveBlob);pageSize=Number($('pageSize').value);$('loadbar').style.width='100%';$('filemeta').textContent=file.name+' · '+fmt(index.count)+' 条';setStatus('载入完成。可按局号、程序、役种和点数筛选。','good');applyFilters()}catch(err){index=null;archiveBlob=null;$('loadbar').style.width='0';$('list').innerHTML='<div class="empty">无法读取该文件。</div>';setStatus(String(err?.message||err),'error')}};
}

function rankText(s){return s.yakuman?s.yakuman+' 倍役满':s.han+' 牌翻'}
function presentGame(target){
 const id=record.idx+1;
 const rack=target.hand.filter(t=>t!==target.tile).map(t=>tile(t)).join('');
 const groups=target.melds.map(m=>'<div class="set" title="'+mname[m.type]+'">'+m.tiles.map(t=>tile(t)).join('')+'</div>').join('');
 const note=id===393825527?'最后一张二索补成两副二三四。另两副六七八与它们成镜像，五索作雀头。19 翻役加上表宝 2、赤宝 1、里宝 2，共 24 牌翻。':
 id===7363985?'北风开杠，东南西各一刻，白板作雀头。大四喜计两倍役满，字一色再加一倍。':
 target.score.yakuman?'天然役满按倍数计分。各项役满可复合。':'牌翻含宝牌，另加两翻底及适用的高符附翻。连底达到 15 翻时按累计役满支付。';
 $('shape').innerHTML='<div class="winrack"><div class="set">'+rack+'</div>'+groups+'<div class="finish">'+tile(target.tile)+'</div></div><p class="thin">'+note+'</p>';
 try{history.replaceState(null,'','#hand='+id)}catch{}
 const active=$('list').querySelector('.active');
 if(active){
  const top=active.offsetTop-$('list').offsetTop;
  if(top<$('list').scrollTop||top+active.offsetHeight>$('list').clientHeight+$('list').scrollTop)$('list').scrollTop=Math.max(0,top-40);
 }
}
function openCollection(){
 const games=collection.games;index=allocIndex(games.length);index.typeNames=Object.keys(typeLabels);
 games.forEach((r,i)=>{
  const hit=r.awarded.find(y=>y[0]===r.seat);
  for(const k of ['idx','match','ordinal','seat','turn','from','high'])index[k][i]=r[k];
  index.types[i]=index.typeNames.indexOf(r.type);index.ids.set(r.ids,i*4);
  index.mask[i]=BigInt(r.mask);index.fu[i]=hit[1];index.han[i]=hit[2];index.yak[i]=hit[5];index.tile[i]=hit[6];
 });
 const controls=['handSearch','program','minPoints','maxPoints','category','role'];
 const reset=()=>{for(const k of controls)$(k).value=''};
 function choose(pos=0){
  for(const b of $('collections').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.key===$('category').value));
  if(filtered.length){page=Math.floor(pos/pageSize);selectEntry(filtered[pos],pos)}
 }
 function search(){
  $('status').textContent='';applyFilters();if($('status').textContent)return;
  choose();
 }
 for(const k of ['',...index.typeNames]){
  const b=document.createElement('button');b.type='button';b.dataset.key=k;
  b.textContent=(k?typeName(k):'全部')+'　'+(k?collection.counts[k]:games.length);
  b.onclick=()=>{reset();$('category').value=k;search()};$('collections').append(b);
 }
 $('category').onchange=$('role').onchange=$('search').onclick=search;
 for(const k of controls.slice(0,4))$(k).onkeydown=e=>{if(e.key==='Enter')search()};
 $('reset').onclick=()=>{reset();search()};
 $('list').addEventListener('click',e=>{
  if(innerWidth<901&&e.target.closest('[data-entry]'))$('record').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
 });
 function anchor(){
  const id=+new URLSearchParams(location.hash.slice(1)).get('hand');
  const i=games.findIndex(r=>r.idx+1===id);
  reset();applyFilters();choose(Math.max(0,i));
 }
 pageSize=Number($('pageSize').value);anchor();
 window.addEventListener('hashchange',anchor);
}
init();
