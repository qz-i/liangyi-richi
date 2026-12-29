import { tile, tileLabel } from './tiles.js';
import { doraKind } from '../core/tiles.js';
import { mountRefraction } from './refraction.js';
import { mountPalette } from './palette.js';

const wind = (view, seat) => '东南西北'[(seat - view.dealer + 4) % 4];
const relative = (view,seat) => ['自家','下家','对家','上家'][(seat-view.seat+4)%4];
const number = n => n.toLocaleString('en-US');
const compact = Object.freeze({slow:'舒缓', normal:'标准', fast:'快速'});
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const glyph = paths => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
const iconSpeed = glyph('<path d="M4 18.5a9.2 9.2 0 1 1 16 0zM12 13.7 17 8M5.5 12h1.6M12 5v1.7M16.9 12h1.6"/><circle cx="12" cy="14" r="1.45"/>');
const iconCall = glyph('<rect x="4" y="4" width="7" height="15" rx="1.3"/><path d="m14 6 3-1 4 13-7 2-1.2-4.4M7 8h1M7 11h1M4 21h7"/>');

function seen(view, id){
  const copies = new Set();
  function see(n){ if (Number.isInteger(n) && (n >> 2) === (id >> 2)) copies.add(n); }
  for (const t of view.doraIndicators || []) see(t);
  for (const [index,p] of view.players.entries()){
    if (index === view.seat) p.hand?.forEach(see);
    p.discards.forEach(d=>see(d.tile));
    for (const m of p.melds) m.tiles.forEach(see);
  }
  return 4-copies.size;
}

function scoring(view) {
  const viewer = view.players[view.seat], indicators = view.doraIndicators || [];
  const standings = view.players.map((p,i)=>({p,i})).sort((a,b)=>b.p.points-a.p.points);
  return '<header><b>四家点差</b><small>与我相比</small></header>'+
    standings.map(({p,i})=>{
      const delta=p.points-viewer.points;
      return '<div class="ly-ledger-row"'+(i===view.seat?' data-me':'')+'><i>'+wind(view,i)+'</i><span>'+
        escape(p.name ?? relative(view,i))+'</span><b>'+number(p.points)+'</b><em data-sign="'+Math.sign(delta)+'">'+
        (i===view.seat?'本席':delta===0?'同点':(delta>0?'+':'')+number(delta))+'</em></div>';
    }).join('')+
    '<footer>指示牌'+indicators.map(id=>tile(id)).join('')+'<span>→</span>宝牌'+
     indicators.map(id=>tile(doraKind(id)*4+1)).join('')+'</footer>';
}

// The overlay reads only the player's own view. Nothing is written to storage.
export function mountDesk(state) {
  const {table, stage, compass, actions} = state.elements;
  const doc = table.ownerDocument;
  const query=q=>table.querySelector(q);
  const speed=query('.ly-speed'), calls=query('.ly-call-policy');
  const playback=query('.ly-current-play'), ledger=query('.ly-table-ledger');
  const guide=query('.ly-finger-guide');
  const refraction=mountRefraction(state);
  const palette=mountPalette(state,refraction);
  const handle=new doc.defaultView.AbortController();
  const on=(el,event,fn,opts={})=>el.addEventListener(event,fn,{...opts,signal:handle.signal});
  let contextKey='', focusKey='', inspected=null, timer, lastEvent, priorSeat;
  // Render each face once per kind, with a separate template for each red five.
  // Templates stay private; callers only receive clones for insertion.
  const faceNodes=new Map();
  function faceNode(id){
    if(!Number.isInteger(id)||id<0||id>=136){const t=doc.createElement('template');t.innerHTML=tile(id,{decorative:true});return t.content.firstElementChild.cloneNode(true);}
    const kind=Math.floor(id/4), red=[16,52,88].includes(id);
    const key=kind+':'+(red?'red':'plain');
    let node=faceNodes.get(key);
    if(!node){
      const template=doc.createElement('template');
      template.innerHTML=tile(id,{decorative:true});
      node=template.content.firstElementChild;
      faceNodes.set(key,node);
    }
    return node.cloneNode(true);
  }
  let emphasized=[];
  function hideLedger(){
    ledger.hidden=true;
    ledger.replaceChildren();
    compass.setAttribute('aria-expanded','false');
  }
  function showLedger(){
    if(!state.view?.players[state.view.seat] || stage.closest('[inert]'))return;
    if(!ledger.hidden)return hideLedger();
    ledger.innerHTML=scoring(state.view);
    ledger.hidden=false;
    compass.setAttribute('aria-expanded','true');
  }
  function lightChoice(button) {
    const group=state.groups[button?.dataset.type];
    const entry=group?.[button?.dataset.option ?? (group?.length===1?0:-1)];
    const wanted=entry?.tiles || (entry && ['kakan','ankan'].includes(entry.type) ? [entry.tile] : []);
    for(const b of emphasized)b.classList.remove('ly-in-call');
    emphasized=[];
    for(const id of wanted) {
      const node=query('[data-hand-id="'+id+'"]');
      if(node){ node.classList.add('ly-in-call');emphasized.push(node); }
    }
  }
  function focus(id) {
    const view=state.view;
    if (!view || !['turn','claim'].includes(view.stage)) {
      playback.replaceChildren(); guide.hidden=true;focusKey='';return;
    }
    const self=view.players[view.seat];
    const chosen = state.settings.hints!==false && self?.hand?.includes(id) ? id : null;
    const recent=view.claim || view.lastDiscard;
    const inspecting=inspected!==null && state.settings.hints!==false;
    const piece=inspecting ? inspected : chosen ?? recent?.tile;
    const label=inspecting?'牌河':chosen!=null?(state.riichiMode?'宣言牌':'手牌'):
      recent ? relative(view,recent.seat)+(recent.type==='kakan'?'加杠':recent.riichi?'立直':recent.tsumogiri?'摸切':'打出'):'';
    const travelling=state.drag?.scrubbing;
    const key=[piece,label,view.event?.serial,travelling].join('/');
    if(focusKey===key)return;
    focusKey=key;
    const showInfo=chosen!=null || inspecting;
    const hasPiece=Number.isInteger(piece);
    playback.replaceChildren();
    if(hasPiece){
      const name=doc.createElement('span');name.textContent=label;
      const title=doc.createElement('b');title.textContent=tileLabel(piece);
      playback.append(name,faceNode(piece),title);
      if(showInfo){const note=doc.createElement('small');note.textContent='未见 '+seen(view,piece)+' 张';playback.append(note);}
    }
    guide.hidden=true;
    if (!hasPiece || !state.settings.hints || !travelling || chosen==null)return;
    const slot=query('[data-hand-id="'+chosen+'"]');
    const bounds=stage.getBoundingClientRect(), rect=slot?.getBoundingClientRect();
    if(!rect?.width || !bounds.width)return;
    guide.replaceChildren(faceNode(chosen));
    const guideLabel=doc.createElement('span');guideLabel.textContent=tileLabel(chosen);guide.append(guideLabel);
    guide.hidden=false;
    guide.style.left=Math.min(bounds.width-38,Math.max(38,rect.left+rect.width/2-bounds.left))+'px';
    guide.style.top=Math.max(90,rect.top-bounds.top-14)+'px';
  }
  function paint() {
    const {view,settings,callbacks}=state;
    const value=settings.speed || 'normal';
    const key=[value,settings.noCalls].join('/');
    if(key!==contextKey){
      speed.hidden=!callbacks.onSpeed;
      speed.innerHTML=iconSpeed+'<span>'+compact[value]+'</span>';
      speed.dataset.tempo=value;
      speed.title='电脑节奏 · '+compact[value]+'，点击切换';
      speed.setAttribute('aria-label',speed.title);
      calls.hidden=!callbacks.onCalls;
      calls.setAttribute('aria-pressed',String(!!settings.noCalls));
      calls.innerHTML=iconCall+'<span>'+(settings.noCalls?'不鸣':'鸣牌')+'</span>';
      calls.title=settings.noCalls?'已跳过吃碰和大明杠，仍可荣和。点此恢复鸣牌':'自动跳过吃、碰与大明杠，仍可荣和';
      calls.setAttribute('aria-label',settings.noCalls?'恢复鸣牌':'本局不鸣，保留荣和');
      contextKey=key;
    }
    if(lastEvent!==view.event?.serial || priorSeat!==view.seat) {
      hideLedger();
      inspected=null;
      clearTimeout(timer);
      lastEvent=view.event?.serial; priorSeat=view.seat;
      focusKey='';
      lightChoice(null);
    }
    const dealer=view.players[view.dealer];
    compass.setAttribute('aria-label',(dealer?.name || relative(view,view.dealer))+'坐庄，余牌'+view.remaining+'张，查看点差和宝牌');
    palette.paint();
    refraction.paint();
  }
  on(compass,'click',showLedger);
  on(table,'keydown',event=>{
    if(!ledger.hidden && event.key==='Escape'){
      event.preventDefault();event.stopImmediatePropagation();
      hideLedger();compass.focus({preventScroll:true});
    }else if(event.target===compass && ['Enter',' '].includes(event.key)&&!event.repeat){
      event.preventDefault();event.stopImmediatePropagation();showLedger();
    }
  },{capture:true});
  on(table,'pointerdown',e=>{
    if(!ledger.hidden && !compass.contains(e.target) && !ledger.contains(e.target))hideLedger();
    if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
    if(e.target.closest('[data-hand-id]')){clearTimeout(timer);inspected=null;return;}
    const hit=e.target.closest('[data-river-id]');
    if (!hit || stage.closest('[inert]'))return;
    inspected=+hit.dataset.riverId;focus(null);
    clearTimeout(timer);
    timer=setTimeout(()=>{inspected=null;focus(state.selected);},1250);
  },{capture:true});
  on(table,'pointerover',e=>{
    const hand=e.target.closest('[data-hand-id]');
    if(hand && inspected!==null){clearTimeout(timer);timer=null;inspected=null;focus(+(hand.dataset.handId));return;}
    if(e.pointerType==='touch'||state.drag)return;
    const hit=e.target.closest('[data-river-id]');
    const next=hit?+hit.dataset.riverId:null;
    if(inspected!==next){ inspected=next;focus(state.selected ?? state.hover); }
  });
  on(table,'pointerleave',()=>{if(inspected!=null){inspected=null;focus(state.selected);}});
  for(const name of ['pointerover','focusin']) on(actions,name,e=>lightChoice(e.target.closest('[data-type]')));
  for(const name of ['pointerleave','focusout']) on(actions,name,()=>lightChoice(null));
  return {paint,focus,destroy(){clearTimeout(timer);handle.abort();faceNodes.clear();palette.destroy();refraction.destroy();}};
}
