import { tile, tileLabel } from '../ui/tiles.js';
import { logGap,relativeSupport,impactIndex,lossFor } from './metrics.js';
import { handRating, PILOT_COUNT } from './analysis.js';

export const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
  link:'M9.5 13.5a4.5 4.5 0 0 0 6.3 0l4-4a4.5 4.5 0 0 0-6.4-6.3l-2.2 2.2M14.5 10.5a4.5 4.5 0 0 0-6.3 0l-4 4a4.5 4.5 0 0 0 6.4 6.3l2.2-2.2',
  restart:'M3 5v6h6 M3.4 10.5A9 9 0 1 1 5 18',
  play:'M7 4 20 12 7 20Z', pause:'M6 5h4v14H6zM14 5h4v14h-4z',
  prevCut:'M5 5v14M19 5l-10 7 10 7z',nextCut:'M19 5v14M5 5l10 7-10 7z',
  prev:'m15.5 4-8 8 8 8',next:'m8.5 4 8 8-8 8',
  close:'m5 5 14 14M19 5 5 19',
  info:'M12 7v.1M12 11v6M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  library:'M4 4h4v16H4zM10 4h4v16h-4zM16 5l3-1 3 15-3 1z',
  chart:'M3 4v16h18M7 15v-4m5 4V6m5 9V8',
  panel:'M3 5h18v14H3zM15 5v14', down:'m5 9 7 7 7-7',
  check:'m4 12 5 5L20 6', home:'m3 11 9-8 9 8M5 9v11h14V9M10 20v-6h4v6',
  anchor:'M3 12h18M12 3v18M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
  search:'M18 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  history:'M3 6v5h5m-5 0a9 9 0 1 1 2 7m7-11v5l4 2',
  arrow:'M4 12h16m-6-6 6 6-6 6', diagonal:'M6 18 18 6M6 6h12v12'
};
export const icon = k => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="'+(['pause','play'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+paths[k]+'"/></svg>';
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const signed = n => (Math.round(n)>0?'+':'')+fmt(n);
export const pct = f => (100*f).toFixed(f===1||f===0?0:1)+'%';
export const roundName = v => '东南西北'[v.roundWind-27]+'一二三四'[v.handNumber-1]+'局';
export const wind=(i,d)=>'东南西北'[(i+4-d)%4];
const cuts = {riichi:'立直',discard:'切',chi:'吃',pon:'碰',minkan:'明杠',ankan:'暗杠',kakan:'加杠',ron:'荣和',tsumo:'自摸',pass:'放过',kyuushu:'九种九牌',noten:'未听',tenpai:'听牌'};
const tileWord=a=>a.type==='riichi'?'立直 · '+tileLabel(a.tile):'切'+tileLabel(a.tile);
export const actionWord = a=>a ? (['riichi','discard'].includes(a.type)?tileWord(a):cuts[a.type]||'操作') : '';
const smallName = (v,s)=>wind(s,v.dealer)+'家';
export function phaseName(f) {
  if (!f) return '';
  const {view:v,action:a}=f;
  if (v.result) return '本局结算';
  if (f.position) return '第 '+f.position.turn+' 巡'+(f.position.extra?(v.stage==='claim'?(v.claim.type==='kakan'?' · 抢杠':' · 响应舍牌'):' · 摸牌选择'):'');
  if (a) return smallName(v,v.seat)+' · '+actionWord(a);
  if (v.stage==='draw') return '荒牌流局';
  if (v.stage==='claim') return smallName(v,v.claim.seat)+'切'+tileLabel(v.claim.tile);
  if (v.event?.type==='meld') return smallName(v,v.event.seat)+(cuts[v.event.meld?.type]||'副露');
  return smallName(v,v.turn)+' · 第 '+(v.players[v.turn].discards.length+1)+' 巡';
}
const shanten=a=>a.shanten===0?(a.furiten?'振听':'听牌'):a.shanten+' 向听';
const riskText=a=>a.danger<.01?'无明显威胁':a.danger<.5?'低压':a.danger<1.1?'中压':'高压';
const precise=(v,d=1)=>Math.abs(v)>0&&Math.abs(v)<.5*10**-d?Number(v.toPrecision(3)).toString():v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const signedValue=(v,d=1)=>(v>0?'+':'')+precise(v,d);
const gapText=n=>n>0&&n<.001?n.toPrecision(3):n.toFixed(3);
const isCut=a=>a.type==='riichi'||a.type==='discard';
const label=a=>isCut(a)?tileWord(a):a.type==='pass'?'放过':
  a.type==='chi'||a.type==='pon'?cuts[a.type]+' · '+a.tiles.map(tileLabel).join(' '):
  cuts[a.type]+(a.type==='ankan'||a.type==='kakan'?' · '+tileLabel(a.tile??a.tiles[0]):'');
function moveRow(a,i,chosen,mean,best,extra) {
  const ranked=i===0?'首选':i===1?'次选':a.extraCut?'对照':'第 '+(i+1)+' 选';
  const id=a.tile??a.tiles?.[0]??a.offered;
  const faceId=['chi','pon','minkan','ron','tsumo'].includes(a.type)?a.offered:id;
  const face=['pass','kyuushu'].includes(a.type)||!Number.isInteger(faceId)?icon(a.type==='pass'?'arrow':'restart'):tile(faceId);
  let desc='';
  if(isCut(a)&&!extra)desc=shanten(a)+' · '+a.faces+' 种 '+a.outs+' 枚';
  else if(isCut(a))desc='继续打 · '+tileWord(a);
  else if(a.type==='chi'||a.type==='pon')desc='用 '+a.tiles.map(tileLabel).join('、');
  else if(a.type==='pass')desc='不响应这张牌';
  else if(a.type==='kyuushu')desc='倒牌流局';
  else desc=['tsumo','ron'].includes(a.type)?'本局结算':'开杠补牌';
  const title=isCut(a)?(a.type==='riichi'?'立直 · ':'')+tileLabel(a.tile):
    (['ankan','kakan','minkan'].includes(a.type)?cuts[a.type]+' '+tileLabel(faceId):cuts[a.type]);
  const gap=mean==null?null:Math.max(0,best-mean);
  const relative=gap==null?null:relativeSupport(gap);
  return `<div class="pick ${i===0?'primary':''} ${chosen?'chosen':''}">
    <div class="face">${face}</div>
    <div class="pick-main"><div class="pick-name"><strong>${esc(title)}</strong><span>${ranked}</span>${chosen?'<b>实战</b>':''}</div>
      <div class="shape">${esc(desc)}</div></div>
    <div class="vote" title="${gap==null?'推演中':'比最高平均收支低 '+precise(gap,2)+' 点'}"><strong>${gap==null?'…':gapText(logGap(gap))}</strong><small>${relative==null?'':precise(relative,2)}</small>
      <span><i style="width:${relative??0}%"></i></span></div>
    <div class="ev ${mean<0?'loss':''}">${mean==null?'<span class="pulse">···</span>':signedValue(mean)}</div>
  </div>`;
}
function uncertain(review) {
  const status=review?.pilotTotal?(review.pilot<review.pilotTotal?'预选 '+review.pilot+' / '+review.pilotTotal+' 组':'预选完成 · 正在独立计分'):'只使用当时可见的牌面';
  return '<div class="preparing"><i></i><div><strong>正在推演本巡</strong><small>'+status+'</small></div></div>';
}
export function scoreText(result) {
  if(result.score===100)return '100';
  if(result.score>=99.995)return '≈100';
  return result.score.toFixed(result.score>=99.9?2:1);
}
const nextJump=(frames,where)=>`<button class="jump" data-seek="${where}"><span>${phaseName(frames[where])} · 查看决策</span>${icon('arrow')}</button>`;
export function resultSection(v) {
  const r=v.result;
  const rows=v.players.map((p,i)=>`<div class="point-row ${i===v.seat?'active':''}"><b>${wind(i,v.dealer)}</b><span>${esc(p.name)}</span><span>${fmt(r.points?.[i]??p.points)}</span><strong class="${r.deltas[i]<0?'loss':''}">${signed(r.deltas[i])}</strong></div>`).join('');
  const wins=(r.winners||[]).map(w=>{
    const sc=w.score;
    const own=(w.hand||[]).filter(t=>t!==w.tile);
    const show=t=>tile(t);
    const groups=[own,...(w.melds||[]).map(m=>m.tiles)].filter(g=>g?.length);
    const line=groups.length?`<div class="made-hand" aria-label="和牌牌型">${groups.map(g=>`<span>${g.map(show).join('')}</span>`).join('')}<span class="made-last" title="和牌张">${tile(w.tile)}</span></div>`:'';
    const breakdown=sc.fuBreakdown?.length&&!sc.yakuman?`<details class="details amount"><summary>${sc.han} 翻 ＋ 翻底 2${sc.plus?' ＋ 附翻 '+sc.plus:''} ＝ ${sc.totalHan} 翻 ${icon('down')}</summary>
      ${sc.fuBreakdown.map(row=>`<div><span>${esc(row.name)}</span><b>${row.fu} 符</b></div>`).join('')}</details>`:'';
    return `<div class="award"><div>${tile(w.tile)}<div><b>${smallName(v,w.seat)}${w.from==null?'自摸':'荣和 · '+smallName(v,w.from)+'放铳'}</b>
      <span>${esc(sc.limit||'')} ${sc.yakuman?'':sc.fu+' 符 '+sc.totalHan+' 翻（含底）'}</span></div></div>${line}<p>${sc.yaku.map(y=>esc(y.name)).join(' · ')}</p>${breakdown}</div>`;
  }).join('');
  return `<section class="summary"><h3>本局结算</h3>${wins||'<p>'+(r.type==='kyuushu'?'九种九牌':'荒牌流局')+'</p>'}${rows}<button data-tab="score" class="jump">回看本局判断 ${icon('arrow')}</button></section>`;
}
export function cutSheet(state) {
  const {frames,at,decisions,analyses}=state;
  const f=frames[at],v=f.view,a=f.action;
  if (v.result) return resultSection(v);
  const head=`<div class="cut-title"><h2>${phaseName(f)}</h2><span>${v.remaining} 枚余牌</span></div>`;
  if (!f.position) {
    const reason=v.players[v.seat].riichi&&a?.type==='discard'?'立直后只能摸切，本手不计分。':
      a&&v.stage==='claim'?'这次响应没有可比较的其他选择。':
      a&&v.stage==='turn'?'本手没有其他可比较的选择。':'轮到本席切牌、鸣牌或决定是否和牌时，会显示分析。';
    const after=decisions.find(i=>i>at),prev=decisions.filter(i=>i<at).at(-1);
    const d=v.lastDiscard;
    const last=d&&Number.isInteger(d.tile)?`<div class="recent-cut">${tile(d.tile)}<div><span>最近舍牌</span><strong>${smallName(v,d.seat)}${d.riichi?'立直 · ':d.tsumogiri?'摸切':'切'}${esc(tileLabel(d.tile))}</strong></div></div>`:'';
    const current=a?`<strong>实战 · ${actionWord(a)}</strong>`:last?'':'<strong>观察牌桌</strong>';
    return head+`<div class="waiting">${last||icon('history')}${current}<p>${reason}</p></div>`+
      [prev,after].filter(i=>i!=null).map(i=>nextJump(frames,i)).join('');
  }
  const review=analyses.get(at);
  const msg=review?.message||state.error;
  const provisional=!review?.stats&&!!review?.preview&&!msg;
  const stats=review?.stats||(provisional?review.preview:null);
  const special=f.position.extra;
  const context=special&&v.claim?`<div class="recent-cut">${tile(v.claim.tile)}<div><span>${smallName(v,v.claim.seat)}${v.claim.declaringRiichi?'立直宣言':v.claim.type==='kakan'?'加杠':'舍牌'}</span><strong>${esc(tileLabel(v.claim.tile))} · 实战${esc(label(a))}</strong></div></div>`:'';
  const heading=head+context;
  if(!review?.items)return heading+(msg?`<p class="warning">${esc(msg)}</p>`:uncertain(review))+
    (review?.options?`<p class="scope">可选 · ${review.options.map(x=>esc(label(x))).join('　')}</p>`:'');
  const {items,actual}=review;
  const compare=special?items.map((_,i)=>i):actual>1?[0,1,actual]:[0,1];
  const means=stats?.means??stats?.paths.map(p=>p.mean);
  const best=means?Math.max(...means):0;
  const rows=compare.map((n,i)=>moveRow(items[n],n,n===actual,means?.[i],best,special)).join('');
  const focus=actual===0?'实战采用首选':'实战 · '+label(items[actual]);
  const details=special?items.map(item=>`<div class="comparison"><span>${esc(label(item))}</span><b>${signedValue(item.pilot)} 点</b></div>`).join(''):
    items.map((item,i)=>{
      const gap=items[0].merit-item.merit;
      const margin=item.merit<-1e9?'保留赤五优先':gapText(Math.log1p(Math.max(0,gap))/Math.LN2);
      return `<div class="outs-line"><div><strong>${esc(actionWord(item))}</strong><span>${riskText(item)} · ${item.votes}/64 票</span></div><small>策略对数差 ${margin} · ${shanten(item)} · ${item.outs} 枚</small>
        <p>${item.improving.map(k=>tile(k*4+1)).join('')||'无剩余进张'}</p></div>`;
    }).join('');
  let impact=msg?`<p class="warning">${esc(msg)}</p>`:uncertain();
  if(stats){
    const level=impactIndex(stats.impact);
    const {mean,se}=stats.ab;
    const close=Math.abs(mean)<=1.96*se;
    const status=provisional?'试算中，收支排序还会变化':close?
      (se===0?'本批样本中首选与次选收支相同':'首选与次选的收支差仍在抽样误差内'):
      (mean>0?'首选':'次选')+'平均多得 '+precise(Math.abs(mean),2)+' 点';
    const interval=precise(mean-1.96*se,1)+' 至 '+precise(mean+1.96*se,1)+' 点';
    const strongest=lossFor(stats.bc)>lossFor(stats.ac)?'次选':'首选';
    const peak=stats.peak??(stats.ab.swing>=Math.max(stats.ac.swing,stats.bc.swing)?[0,1]:
      stats.ac.swing>=stats.bc.swing?[0,actual]:[1,actual]);
    const largest=stats.largest??(peak[0]===1?stats.bc:peak[1]===1?stats.ab:stats.ac);
    const name=i=>i===0?'首选':i===1?'次选':i===actual?'实战':'第 '+(i+1)+' 选';
    const diff=(title,p)=>`<div class="comparison"><span>${title}</span><b>${signedValue(p.mean,2)} ± ${precise(p.se*1.96)} 点</b></div>`;
    impact=`<section class="impact">
      <div><h3>${provisional?'影响试算':'本手影响'}</h3><strong>${precise(level,2)} <small>/ 100</small></strong></div>
      <div class="gauge"><i style="width:${level}%"></i></div>
      <p>${name(peak[0])}与${name(peak[1])} · 平均绝对点差 ${precise(stats.impact)} 点</p>
      ${diff('首选 − '+(actual===1?'次选（实战）':'次选'),stats.ab)}
      <div class="ev-range ${close||provisional?'uncertain':''}"><strong>${status}</strong><small>首选减次选 · 约 95% 区间 ${interval}</small></div>
      ${actual>1?diff('首选 − 实战',stats.ac)+diff('次选 − 实战',stats.bc):''}
      <div class="comparison"><span>${name(peak[0])}与${name(peak[1])}收支不同</span><b>${precise(largest.changed*100,2)}%</b></div>
      <div class="loss-note">${provisional?'部分样本，完成后计分':stats.regret>0?'对照'+strongest+' · 折算损失 '+precise(stats.regret,2)+' 点':'本手折算损失为零'}</div>
    </section>`;
  }
  return heading+`<div class="move-head"><span>${special?'行动 · 选择':'切牌 · 进张'}</span><span>对数差<br>支持度</span><span>推演收支</span></div>
    <div class="picks">${rows}</div>
    <div class="cut-foot"><span>${icon(actual===0?'check':'anchor')}${esc(focus)}</span><span data-trials>${review.stats?'配对 '+stats.n+' 次':review?.trials?'推演 '+review.trials+' / '+review.rounds:'计算中'}</span></div>
    ${impact}
    <p class="scale-note">以平均收支最高的方案为基准。对数差 1 表示少 100 点，2 表示少 300 点。支持度为相对值。每组四席均从第七批 37 号的前 8 个候选中独立抽取。</p>
    <details class="details" ${state.expanded?'open':''}><summary>${special?'排序依据 · 另取 '+PILOT_COUNT+' 组':'策略偏好与有效牌'} ${icon('down')}</summary>${details}</details>`;
}
export function scoreSheet(state) {
  const {decisions,frames,analyses}=state;
  const scored=decisions.filter(i=>analyses.get(i)?.stats);
  const done=decisions.filter(i=>analyses.get(i)?.stats||analyses.get(i)?.message);
  const summary=handRating(scored.map(i=>analyses.get(i)));
  const pending=done.length<decisions.length&&!state.error;
  if (!summary&&!pending) {
    const reason=state.error||analyses.get(done[0])?.message||'未记录到有两个以上选项的决策。';
    return '<div class="waiting"><strong>本局暂无可评分决策</strong><p>'+esc(reason)+'</p></div>';
  }
  const value=pending?'—':scoreText(summary);
  const circumference=226.2;
  const circle=`<div class="score-ring"><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="36" /><circle cx="40" cy="40" r="36" stroke-dasharray="${circumference}" stroke-dashoffset="${circumference*(1-(pending?done.length/decisions.length:summary.score/100))}"/></svg><strong>${value}</strong></div>`;

  const bars=decisions.map(i=>{
    const f=frames[i],s=analyses.get(i)?.stats;
    const name='第 '+f.position.turn+' 巡 · '+actionWord(f.action)+(s?' · 影响 '+fmt(s.impact)+' 点':'');
    return `<button class="bar ${state.at===i?'current':''}" data-seek="${i}" title="${esc(name)}" aria-label="${esc(name)}"><i style="height:${s?Math.max(2,impactIndex(s.impact)):3}%"></i></button>`;
  }).join('');
  const cards=decisions.map(i=>{
    const d=analyses.get(i),f=frames[i];
    if (!d?.stats) return '';
    const {stats:s}=d;
    return `<button class="decision" data-seek="${i}">
     <span>${f.position.turn} 巡</span><span>${esc(label(f.action))}</span><span title="${precise(s.impact)} 点">${precise(impactIndex(s.impact))}</span><b>${s.regret>0?'−'+precise(s.regret):'—'}</b>${icon('next')}</button>`;
  }).join('');
  const watch=[...scored].sort((i,j)=>analyses.get(j).stats.impact-analyses.get(i).stats.impact)[0];
  return `<section class="score-summary">${circle}<div><h3>${pending?'正在评估 '+done.length+' / '+decisions.length:'本局决策评分'}</h3>
     <p>${summary?summary.count+' 手已评 · '+'平均影响 '+precise(summary.impact):'等待本局第一手推演'}</p>
     <p>${summary?'采用首选 '+summary.top+' 手 · 加权损失 '+precise(summary.mean)+' 点':'只计本局决策'}</p></div></section>
     <p class="scope">只评本局。影响越大，权重越高。收支差的抽样误差越大，计入的损失越少。</p>
     ${!pending&&done.length>scored.length?'<p class="warning">'+(done.length-scored.length)+' 手样本不足，未计入。</p>':''}
     ${watch==null?'':`<button class="jump" data-seek="${watch}">最大影响 · 第 ${frames[watch].position.turn} 巡 ${icon('arrow')}</button>`}
     <div class="history-bars" aria-label="逐巡影响，点按回看">${bars}</div><div class="decision-list"><div class="decision labels"><span>巡目</span><span>实战行动</span><span>影响</span><span>损失</span></div>${cards}</div>`;
}
