import {mountBoard} from '../ui/board.js';
import {createSound} from '../ui/sound.js';
import {loadArchive,framesFor} from './archive.js';
import {readRecord,listRecords,saveAnalysis} from './record.js';
import {impactIndex} from './metrics.js';
import {timeline,handRating} from './analysis.js';
import {esc,icon,fmt,signed,roundName,wind,cutSheet,scoreSheet,scoreText,actionWord,phaseName} from './visuals.js';
import {methodPage,trainingPage,benchmarks} from './research.js';

const $=id=>document.getElementById(id);
const state={frames:[],decisions:[],analyses:new Map(),at:0,tab:'cut',stamp:0,expanded:false,
  error:'',playing:false,jumping:false,speed:1,hidden:false,muted:true,worker:null};
const cache=new Map();
const audio=createSound();
audio.mute(true);
const dialog=$('dialog');
let serial=0,playTimer,noticeTimer,loading=0,dialogSerial=0,changed=0;
const speedSteps=[.5,1,1.5,2,3];
for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML=icon(el.dataset.icon);

function notice(text) {
  clearTimeout(noticeTimer);$('notice').hidden=false;$('notice').textContent=text;
  noticeTimer=setTimeout(()=>$('notice').hidden=true,3600);
}
function goHome(){location.href='./';}
const board=mountBoard($('board'),{
  onSound(){state.muted=!state.muted;audio.mute(state.muted);paintBoard(false);},
  playSound:key=>audio.play(key),
  onMenu(){openLibrary('archive');},
  onRules(){openMethod();}
});
const brand=$('board').querySelector('.ly-board-brand');
brand.title='返回两仪立直';brand.setAttribute('role','link');brand.tabIndex=0;
brand.addEventListener('click',goHome);
brand.addEventListener('keydown',e=>{if (e.key==='Enter')goHome();});
const deckMenu=$('board').querySelector('[data-command="menu"]');
deckMenu.title='牌谱库';deckMenu.lastElementChild.textContent='牌谱';
$('board').querySelector('[data-command="rules"]').hidden=true;
function paintBoard(animate) {
  const f=state.frames[state.at]; if (!f) return;
  const v=f.view;
  // The live board drops stale network frames. Give it a display sequence
  // independent of the source event so that backward seeks also repaint.
  const display={...v, stage:v.result?'review':v.stage,actions:[],result:null,standings:null,
    event:{...v.event,serial:++serial}};
  board.update(display,{muted:state.muted||!animate,hints:false,reducedMotion:!animate,speed:state.speed>=2?'fast':'normal'});
  const speaker=$('board').querySelector('[data-command="sound"]');
  if (!animate&&!state.muted) {
    board.update(display,{muted:false,hints:false,reducedMotion:true});
  }
  speaker.title=state.muted?'开启回放音效':'关闭回放音效';
  $('board').querySelector('.ly-board-mode').textContent='牌桌复盘';
  const banner=$('floating');
  if (v.result) {
    const wins=v.result.winners||[];
    banner.hidden=false;
    banner.innerHTML='<b>'+esc(wins.length?wins.map(w=>wind(w.seat,v.dealer)+'家'+(w.from==null?'自摸':'荣和')).join(' · '):v.result.type==='kyuushu'?'九种九牌':'荒牌流局')+
      '</b><span>本席 '+signed(v.result.deltas[v.seat])+' 点</span>';
  } else {
    banner.hidden=true;
  }
  markChoices();
}
function markChoices() {
  const board=$('board'),hand=board.querySelector('.ly-seat--self .ly-hand');
  if (!hand)return;
  for (const el of board.querySelectorAll('[data-review],[data-group],[data-offer]')) {
    delete el.dataset.review;delete el.dataset.group;delete el.dataset.offer;
  }
  const f=state.frames[state.at];
  if (!f?.position || state.hidden) return;
  if (f.view.stage==='claim') {
    const trigger=board.querySelector('[data-river-id="'+f.view.claim.tile+'"]');
    if(trigger) trigger.dataset.offer='true';
  }
  const mark=(action,title)=>{
    if(!action)return;
    const ids=action.tiles??[action.type==='tsumo'?f.view.players[f.view.seat].draw:action.tile];
    let tagged=false;
    for(const id of ids){
      if(!Number.isInteger(id))continue;
      const el=hand.querySelector('[data-hand-id="'+id+'"]');
      if(!el||el.dataset.group)continue;
      el.dataset.group=title;
      if(!tagged){el.dataset.review=title;tagged=true;}
    }
  };
  mark(f.action,'实战');
  const a=state.analyses.get(state.at);
  if(a?.items&&a.actual!==0)mark(a.items[0],'首选');
}
function updateNotes() {
  if (!state.frames.length) return;
  const summary=handRating([...state.analyses.values()]);
  const complete=state.decisions.every(i=>state.analyses.get(i)?.stats||state.analyses.get(i)?.message);
  $('rating').textContent=complete&&summary?scoreText(summary):'';
  if (state.hidden)return;
  const rail=document.querySelector('.rail-body');
  const y=rail.scrollTop;
  $('sheet').innerHTML=state.tab==='cut'?cutSheet(state):scoreSheet(state);
  rail.scrollTop=y;
}
function setTab(tab) {
  state.tab=tab;
  document.querySelectorAll('.switcher button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.tab===tab)));
  updateNotes();document.querySelector('.rail-body').scrollTop=0;
}
function updateMarkers() {
  const max=state.frames.length-1;
  $('markers').innerHTML=state.decisions.map(i=>{
    const a=state.analyses.get(i);
    const strength=impactIndex(a?.stats?.impact??0)/100;
    return '<b style="left:'+i/Math.max(1,max)*100+'%;--weight:'+strength+'" class="'+(i===state.at?'now':'')+'"></b>';
  }).join('');
}
function failEngine(text) {
  state.error=text||'分析引擎暂时不可用，仍可回放牌局。';
  $('teacher').textContent='分析不可用';
  updateNotes();
}
function keepAnalysis() {
  const s=state.source;
  if(s?.kind!=='record'||!s.unsaved||!s.record.study)return;
  const {tag,rows}=s.record.study;
  s.unsaved=false;
  saveAnalysis(s.record.id,s.record.date,tag,{...rows}).catch(()=>{s.unsaved=true;});
}
// Bounded cache for public replays only. Personal records stay in their
// own IndexedDB object, where normal hand eviction removes their scores.
const localReview='liangyi.public.review.12';
function publicKey(){
  const {source,frames}=state;
  if(!source||source.kind==='record')return null;
  return [source.kind,source.key,source.deal,frames[0]?.view.seat].join('.');
}
function readPublic(){
  try{return JSON.parse(localStorage.getItem(localReview)||'{}')||{};}catch{return {};}
}
function cachePublic(index,value){
  const key=publicKey();if(!key)return;
  try{
    const table=readPublic(),prev=table[key];
    delete table[key];
    const entry=prev?.tag===value.tag?prev:{tag:value.tag,rows:{}};
    entry.rows[index]=value.packed;table[key]=entry;
    for(const old of Object.keys(table).slice(0,-40))delete table[old];
    localStorage.setItem(localReview,JSON.stringify(table));
  }catch{/* Storage is optional. */}
}
function startWorker() {
  try {
    const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data:m})=>{
      if (m.type==='failed') {failEngine(m.message);return;}
      if (m.type==='ready') {state.model=m.id;$('teacher').textContent=m.id+' 号分析';return;}
      if (m.stamp!==state.stamp)return;
      const prior=state.analyses.get(m.index)||{};
      state.analyses.set(m.index,{...prior,...m});
      if (m.type==='progress') {
        if(m.index===state.at&&state.tab==='cut'){markChoices();updateNotes();}
        return;
      }
      if(m.cache&&state.source?.kind==='record'){
        const r=state.source.record;
        if(r.study?.tag!==m.cache.tag)r.study={tag:m.cache.tag,rows:{}};
        r.study.rows[m.index]=m.cache.packed;
        state.source.unsaved=true;keepAnalysis();
      }else if(m.cache)cachePublic(m.index,m.cache);
      if(m.type!=='choice'&&state.decisions.every(i=>state.analyses.get(i)?.stats||state.analyses.get(i)?.message))keepAnalysis();
      if (m.index===state.at)markChoices();
      if (m.type!=='choice')updateMarkers();
      if (m.index===state.at||state.tab==='score'||m.type!=='choice'&&
        state.decisions.every(i=>state.analyses.get(i)?.stats||state.analyses.get(i)?.message))updateNotes();
    };
    worker.onerror=()=>failEngine();
    state.worker=worker;
  } catch {failEngine();}
}
function queueAnalysis() {
  const key=publicKey(),local=key?readPublic()[key]:null;
  const jobs=state.decisions.filter(i=>!state.analyses.get(i)?.stats).map(index=>{
    const source=state.source;
    const cached=source.kind==='record'?{packed:source.record.study?.rows?.[index],tag:source.record.study?.tag}:
      source.kind==='ai'&&source.r.seat===state.frames[index].view.seat?source.previews?.[index]:null;
    return {index,position:state.frames[index].position,cached:cached??(local?.rows?.[index]?{tag:local.tag,packed:local.rows[index]}:null)};
  });
  const archiveIndex=state.source.kind==='hand'&&state.source.r.seat===state.frames[0].view.seat
    ?state.source.r.idx:null;
  state.worker?.postMessage({type:'begin',stamp:state.stamp,index:state.at,jobs,archiveIndex,personal:state.source.kind==='record'});
}
function stepTarget(delta,byCut=false) {
  const {at,decisions,frames}=state;
  if (byCut) return delta<0?decisions.filter(i=>i<at).at(-1)??0:decisions.find(i=>i>at)??frames.length-1;
  return Math.max(0,Math.min(frames.length-1,at+delta));
}
function seek(i,animate=false,user=true) {
  if (!state.frames.length)return;
  if (user)pause();
  const prev=state.at;
  state.at=Math.max(0,Math.min(state.frames.length-1,i));
  state.expanded=false;
  const total=state.frames.length;
  const f=state.frames[state.at];
  $('seek').value=state.at;
  $('seek').setAttribute('aria-valuetext',(state.at+1)+' / '+total+'，'+phaseName(f));
  $('track').style.setProperty('--through',(100*state.at/Math.max(1,total-1))+'%');
  $('frameNo').textContent=state.at+1;
  $('frameCount').textContent=total;
  $('prev').disabled=$('lastCut').disabled=$('restart').disabled=state.at===0;
  $('next').disabled=$('nextCut').disabled=state.at===total-1;
  updateMarkers();
  paintBoard(animate&&state.at===prev+1);
  if (state.tab==='cut')document.querySelector('.rail-body').scrollTop=0;
  updateNotes();
  state.worker?.postMessage({type:'prioritize',index:state.at,stamp:state.stamp});
  if (state.at===total-1)pause();
}
function step(delta,byCut=state.jumping,user=true) {
  if (!state.frames.length)return;
  const target=stepTarget(delta,byCut);
  seek(target,true,user);
}
function pause() {
  if (!state.playing)return;
  clearTimeout(playTimer);state.playing=false;
  $('play').innerHTML=icon('play');$('play').setAttribute('aria-label','播放');
}
function cycle() {
  if (!state.playing)return;
  clearTimeout(playTimer);
  const delay=state.jumping?1900:state.frames[state.at].position?1450:720;
  playTimer=setTimeout(()=>{step(1,state.jumping,false);cycle();},delay/state.speed);
}
function playToggle() {
  if (!state.frames.length)return;
  if (state.playing){pause();return;}
  if (state.at===state.frames.length-1)seek(0);
  state.playing=true;
  $('play').innerHTML=icon('pause');$('play').setAttribute('aria-label','暂停');cycle();
}
function toggleNotes() {
  state.hidden=!state.hidden;
  $('studio').classList.toggle('table-only',state.hidden);
  $('notes').hidden=state.hidden;
  $('panelToggle').setAttribute('aria-pressed',String(!state.hidden));
  markChoices();updateNotes();
}
function recommendIndex(decisions,frames,open) {
  if (open==='start'||!decisions.length)return 0;
  if (Number.isInteger(open))return Math.min(frames.length-1,open);
  if (open==='first')return decisions[0];
  const candidates=decisions.filter(i=>{
    const p=frames[i].position;
    return p.turn>=5 && p.turn<=10 && frames[i].action.type==='discard';
  });
  return candidates[Math.floor(candidates.length/2)]??decisions[Math.floor(decisions.length/2)];
}
function setFrames(source,seat,initial) {
  keepAnalysis();
  const isMine=source.kind==='record';
  const raw=isMine?source.record.frames:framesFor(source.r,seat);
  const {frames,decisions}=timeline(raw);
  if (!frames.length)throw new Error('这局没有可回放的画面。');
  const key=JSON.stringify([source.kind,source.key,source.deal,seat]);
  if (!cache.has(key))cache.set(key,new Map());
  const analyses=cache.get(key);
  cache.delete(key);cache.set(key,analyses);if(cache.size>16)cache.delete(cache.keys().next().value);
  const view=frames[0].view;
  Object.assign(state,{frames,decisions,analyses,source,stamp:state.stamp+1,at:0});
  $('caseName').innerHTML='<strong>'+esc(roundName(view))+'</strong> <span>'+view.honba+' 本场</span><em></em>'+esc(source.name);
  $('copyStep').hidden=isMine;
  $('caseName').title=isMine?'本机保存的对局':source.kind==='ai'?'共同试局 · 同一组起手':'原牌谱编号 '+source.key;
  const choices=isMine?[seat]:[0,1,2,3];
  $('perspective').innerHTML=choices.map(i=>'<option value="'+i+'">'+wind(i,view.dealer)+'家 · '+esc(view.players[i].name)+'</option>').join('');
  $('perspective').value=seat;$('perspective').disabled=isMine;
  $('seek').max=frames.length-1;
  state.at=recommendIndex(decisions,frames,initial);
  state.tab='cut';
  const url=new URL(location.href);url.search='';url.hash='';
  url.searchParams.set(source.kind,source.key);
  if (!isMine) url.searchParams.set('seat',seat);
  if (source.kind==='ai') url.searchParams.set('deal',source.deal);
  if (Number.isInteger(initial)) url.searchParams.set('frame',state.at+1);
  history.replaceState(null,'',url);
  document.title=roundName(view)+' · '+source.name+'｜两仪立直复盘';
  seek(state.at);setTab('cut');queueAnalysis();
}
async function openCase(kind,key,seat,initial='first',deal=1) {
  pause();
  const request=++loading;
  try {
    let source;
    if (kind==='record') {
      const record=await readRecord(key);
      if (!record)throw new Error('这局没有保存在当前浏览器中。');
      source={kind,key,record,name:'我的牌谱'};seat=record.seat;
    } else if (kind==='ai') {
      const data=await benchmarks();const row=data.tests.find(t=>t.id===+key);
      const item=row?.cases?.[deal-1];
      if (!item?.sample)throw new Error('没有找到这名 AI 的试局。');
      const previews=Object.fromEntries(Object.entries(item.ready||{}).map(([index,ref])=>[index,{packed:data.precomputed?.[ref],tag:data.engineTag}]));
      source={kind,key,r:item.sample,deal,previews,name:row.id+' 号 · 试局 '+deal};
    } else {
      const r=(await loadArchive()).find(r=>r.sourceIdx===Number(key)-1);
      if (!r)throw new Error('未收录这个牌谱编号。');
      source={kind:'hand',key,r,name:r.title};
    }
    if(request!==loading)return;
    const pov=Number.isInteger(seat)&&seat>=0&&seat<=3?seat:source.r?.seat??0;
    setFrames(source,pov,initial);
    if(dialog.open)dialog.close();
  } catch (e) {
    if(request!==loading)return;
    notice(e.message);
    if(!state.frames.length)openLibrary(kind==='record'?'mine':'archive');
  }
}
function showDialog(title,view,layout='') {
  pause();
  const stamp=++dialogSerial;
  $('dialog-title').textContent=title;
  dialog.className=layout;$('contents').innerHTML=view;$('contents').scrollTop=0;
  if (!dialog.open)dialog.showModal();
  return stamp;
}
function openMethod(){showDialog('如何读懂复盘',methodPage(state.model),'methods');}
function listButton(kind,id,title,desc,right,deal=1) {
  return `<button class="record" data-deal="${deal}" data-kind="${kind}" data-key="${esc(id)}"><div><b>${esc(title)}</b><span>${esc(desc)}</span></div><strong>${esc(right)}</strong>${icon('next')}</button>`;
}
async function openLibrary(tab='archive') {
  const nav='<nav class="switcher library-tabs">'+[['archive','精选牌例'],['mine','我的牌谱'],['tests','AI 试局']].map(([t,label])=>'<button data-library="'+t+'" aria-pressed="'+(tab===t)+'">'+label+'</button>').join('')+'</nav>';
  const stamp=showDialog('牌谱库',nav+'<div id="catalogue">正在读取牌谱…</div>','library');
  try {
    let data;
    if (tab==='mine')data=await listRecords();
    else if(tab==='tests')data=await benchmarks();
    else data=await loadArchive();
    if(stamp!==dialogSerial)return;
    const node=$('catalogue');
    if (tab==='mine') {
      node.innerHTML='<p class="scope">仅保存在当前浏览器，最多保留最近 80 条席位记录。</p>'+
       (data.length?data.map(r=>listButton('record',r.id,r.title+' · 第'+(r.seat+1)+'席',new Date(r.date).toLocaleString('zh-CN'),r.delta==null?'':signed(r.delta)+' 点')).join(''):
       '<div class="waiting"><b>还没有自己的牌谱</b><p>新对局结算后会自动保存。也可以从对局内的菜单进入这里。</p><a href="./">去对局 '+icon('arrow')+'</a></div>');
    } else if (tab==='tests') {
      node.innerHTML='<button class="jump" data-training="tests">切换 12 组共同开局 '+icon('arrow')+'</button><p class="scope">以下是第 1 组起手。选择任一程序，查看这局的实战选择。</p>'+data.tests.map(r=>{
        const sample=r.cases[0];
        return listButton('ai',r.id,r.id+' 号 · 同题试局',(sample.decisions+(sample.pending||0))+' 次决策',sample.pending?'待补齐':sample.score==null?'未评分':scoreText(sample)+' 分');
      }).join('');
    } else {
      node.innerHTML='<div class="find">'+icon('search')+'<input type="search" id="query" placeholder="搜索牌例名或编号" aria-label="搜索牌例名或编号"><select id="theme" aria-label="筛选牌例类型"><option value="">全部牌例</option>'+
        [...new Set(data.map(r=>r.title))].map(t=>'<option>'+esc(t)+'</option>').join('')+'</select></div><div id="hits"></div><div id="case-list"></div>';
      const sort=data.slice().sort((a,b)=>{
        const order=r=>r.sourceIdx===43809501?0:r.sourceIdx===5588239?1:2;
        return order(a)-order(b)||a.sourceIdx-b.sourceIdx;
      });
      let matches=[],offset=0;
      const more=()=>{
        $('more')?.remove();
        $('case-list').insertAdjacentHTML('beforeend',matches.slice(offset,offset+40).map(r=>{
          const who='东南西北'[Math.floor(r.rd/4)]+'一二三四'[r.rd%4]+'局 · '+r.h+' 本场 · '+r.ids[r.seat]+' 号';
          return listButton('hand',r.sourceIdx+1,r.title+' · '+who,'牌谱 '+(r.sourceIdx+1),fmt(r.high)+' 点');
        }).join(''));
        offset+=40;
        if(offset<matches.length) {
          $('case-list').insertAdjacentHTML('beforeend','<button id="more" class="jump">继续加载 '+icon('down')+'</button>');
          $('more').onclick=more;
        }
      };
      function search() {
        const q=$('query').value.trim().replace(/^#/,'');const theme=$('theme').value;
        matches=sort.filter(r=>(!theme||theme===r.title)&&(!q||r.title.includes(q)||String(r.sourceIdx+1).includes(q)||r.ids.some(id=>id+'号'===q)));
        $('hits').textContent=matches.length+' 局';$('case-list').innerHTML='';offset=0;more();
      }
      $('query').oninput=search;$('theme').onchange=search;search();
    }
  }catch(e){if(stamp===dialogSerial)$('catalogue').textContent='读取失败。'+e.message;}
}
async function openTraining(tab='line',deal=1) {
  const stamp=showDialog('训练与实测','正在载入记录…','research');
  try {
    const obj=await benchmarks();
    if(stamp!==dialogSerial)return;
    $('contents').innerHTML=trainingPage(obj,tab,deal);
  }catch(e){if(stamp===dialogSerial)$('contents').textContent=e.message;}
}
$('board').addEventListener('click',event=>{
  if(event.target.closest('.ly-board-header,.ly-palette-layer,.ly-compass,.ly-table-ledger,[data-command],.ly-result-layer'))return;
  step(1);
});
$('seek').oninput=()=>{
  pause();cancelAnimationFrame(changed);changed=requestAnimationFrame(()=>seek(+$('seek').value));
};
$('play').onclick=playToggle;
$('next').onclick=()=>step(1);$('prev').onclick=()=>step(-1);
$('nextCut').onclick=()=>step(1,true);$('lastCut').onclick=()=>step(-1,true);
$('restart').onclick=()=>seek(0);
$('panelToggle').onclick=toggleNotes;
$('speed').onclick=()=>{state.speed=speedSteps[(speedSteps.indexOf(state.speed)+1)%speedSteps.length];$('speed').textContent=state.speed+'×';cycle();};
$('jumpMode').onclick=()=>{state.jumping=!state.jumping;$('jumpMode').setAttribute('aria-pressed',String(state.jumping));cycle();};
$('library').onclick=()=>openLibrary();$('method').onclick=openMethod;$('instructions').onclick=openMethod;
$('experiments').onclick=()=>openTraining();
$('perspective').onchange=()=>{
  pause();const from=state.frames[state.at].view;
  const at=state.at;
  try {
    setFrames(state.source,+$('perspective').value,at);
    const index=state.frames.findIndex(f=>f.view.event?.serial===from.event?.serial&&f.view.stage===from.stage);
    if(index>=0&&index!==state.at)seek(index);
  } catch(e){notice(e.message);}
};
$('notes').addEventListener('click',e=>{
  const b=e.target.closest('[data-tab],[data-seek]');
  if(!b)return;
  if(b.dataset.tab)setTab(b.dataset.tab);
  else if(b.dataset.seek!=null){setTab('cut');seek(+b.dataset.seek);$('studio').scrollTop=0;}
});
$('sheet').addEventListener('toggle',e=>{
  if(e.target.matches('details')&&e.target.isConnected)state.expanded=e.target.open;
},true);
dialog.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(b?.dataset.kind)openCase(b.dataset.kind,b.dataset.key,null,b.dataset.frame?Number(b.dataset.frame)-1:b.dataset.kind==='record'?'start':b.dataset.kind==='ai'?'first':'mid',+(b.dataset.deal||1));
  else if(b?.hasAttribute('data-close'))dialog.close();
  else if(b?.dataset.library)openLibrary(b.dataset.library);
  else if(b?.dataset.training)openTraining(b.dataset.training);
  else if(e.target===dialog) {const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}
});
dialog.addEventListener('change',e=>{
  if(e.target.id!=='deal')return;
  const deal=Number(e.target.value);
  benchmarks().then(data=>{
    if(!dialog.open||!$('deal'))return;
    $('contents').innerHTML=trainingPage(data,'tests',deal);
    $('deal').focus({preventScroll:true});
  });
});
$('copyStep').onclick=async()=>{
  if(!state.frames.length || state.source.kind==='record')return;
  const link=new URL(location.href);
  link.searchParams.set('frame',state.at+1);
  history.replaceState(null,'',link);
  try{await navigator.clipboard.writeText(link.href);notice('已复制第 '+(state.at+1)+' 步的链接');}
  catch {showDialog('本步链接','<input id="manualLink" aria-label="本步链接" readonly value="'+esc(link.href)+'">');$('manualLink').select();}
};
dialog.addEventListener('close',()=>{dialogSerial++;if(!state.frames.length)openCase('hand',43809502,null,'mid');});
document.addEventListener('keydown',e=>{
  if(dialog.open||e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,select,textarea,details,.ly-palette-layer'))return;
  if (e.code==='Space'&&e.target.closest('button'))return;
  const key={ArrowRight:()=>step(1),ArrowLeft:()=>step(-1),ArrowUp:()=>step(-1,true),ArrowDown:()=>step(1,true),
    Home:()=>seek(0),End:()=>seek(state.frames.length-1),Space:playToggle,KeyA:toggleNotes}[e.code];
  if (key){e.preventDefault();key();}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();keepAnalysis();}});
window.addEventListener('pagehide',keepAnalysis);
startWorker();
const params=new URLSearchParams(location.search);
const which=params.get('record')?'record':params.get('ai')?'ai':'hand';
const seat=params.has('seat')?Number(params.get('seat')):null;
const start=Number.isInteger(+params.get('frame'))&&+params.get('frame')>0?+params.get('frame')-1:params.get('start')==='1'||which==='record'?'start':which==='ai'?'first':'mid';
(async()=>{
  await openCase(which,params.get(which)||43809502,seat,start,+(params.get('deal')||1));
  if(params.get('mine')==='1')openLibrary('mine');
  if(params.get('training')==='1')openTraining(params.get('tab')==='tests'?'tests':'line',+(params.get('deal')||1));
})();
