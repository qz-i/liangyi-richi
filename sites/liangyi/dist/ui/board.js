import { mountDesk } from './desk.js';
import { waits } from '../core/shapes.js';
import { scoreHand } from '../core/score.js';
import { tile, tileBack, tileLabel } from './tiles.js';
import { tableLight, land } from './table-fx.js';

const winds = ['东', '南', '西', '北'];
const positions = ['self', 'right', 'across', 'left'];
const modeNames = {single:'一局战', east:'东风战', south:'半庄战'};
const glyphs = {
  palette:'<path d="M20.5 12c-1.4 1.9-3.3 2-5.6 1.7-1.5-.2-2.4 1.1-1.7 2.4l.9 1.5c.9 1.8-.4 3.3-2.5 3.3A9.1 9.1 0 0 1 2.7 12C2.7 6.9 7 3 12.4 3c5.4 0 10.5 4.9 8.1 9Z"/><g fill="currentColor" stroke="none"><circle cx="6.8" cy="12" r="1.25"/><circle cx="9.1" cy="8" r="1.25"/><circle cx="13.5" cy="6.9" r="1.25"/><circle cx="17.1" cy="9.4" r="1.25"/></g>',
  rules:'<path d="M4 5.5a4 4 0 0 1 4-1.2L12 6l4-1.7a4 4 0 0 1 4 1.2v13.4a4 4 0 0 0-4-1.2L12 19l-4-1.3a4 4 0 0 0-4 1.2ZM12 6v13"/>',
  sound:'<path d="M4 9h4l5-4v14l-5-4H4zm12 0a4 4 0 0 1 0 6m2.5-8.5a7 7 0 0 1 0 11"/>',
  muted:'<path d="M4 9h4l5-4v14l-5-4H4zm12 1 4 4m0-4-4 4"/>',
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  diamond:'<path d="m12 3 7 9-7 9-7-9zM12 8v8m-3-4h6"/>'
};
const actionLabels = {
  chi:'吃', pon:'碰', minkan:'大明杠', ankan:'暗杠', kakan:'加杠', ron:'荣和', tsumo:'自摸',
  riichi:'立直', pass:'跳过', kyuushu:'九种九牌', tenpai:'听牌', noten:'未听', next:'下一局'
};
const actionOrder = ['tsumo','ron','riichi','chi','pon','minkan','ankan','kakan','kyuushu','tenpai','noten','pass'];
const avatarMotifs = [
  '<path d="M5 25q14-14 23 0m-19 3q10-19 18-14M16 12a5 5 0 1 1 8 4"/><path d="M10 24c7 8 14 8 19 0"/>',
  '<path d="M6 24q10-15 23-8l2-3m-19 9q3 10 15 5m-10-8q7 2 10 7m-9-9 1-5 6 2M8 17l-2 5 4 4"/>',
  '<path d="M7 24q3-10 13-10l6-4v7l5 6-5 4-6-3-5 6m8-11 2 2M7 25q3 2 6 0"/>',
  '<path d="M9 27q-3-4-2-9l5 3q2-5 6-7l5-5 5 4-5 3q2 4-4 7l-3 6m3-10 2 1m5 8q3-1 6 0"/>'
];
const hiddenTile = tileBack({decorative:true});
const kindOf = id => Math.floor(id / 4);
const isTile = id => Number.isInteger(id) && id >= 0 && id < 136;
const safeText = value => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const formatPoints = value => Number(value || 0).toLocaleString('en-US');
const scoreChange = value => value > 0 ? `+${formatPoints(value)}` : formatPoints(value);
const windFor = (seat, dealer) => winds[(seat - dealer + 4) % 4];
const nameOf = (view, seat) => view.players[seat]?.name || (seat === view.seat ? '你' : `${windFor(seat, view.dealer)}家`);
const playerHand = (player, split) => {
  const hand = [...(player.hand || [])].sort(sortTile);
  if (!split || !isTile(player.draw) || !hand.includes(player.draw)) return hand;
  return hand.filter(id => id !== player.draw).concat(player.draw);
};
const sortTile = (a,b) => kindOf(a) - kindOf(b) || a - b;
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs[name]}</svg>`;
const emblem = `<svg viewBox="0 0 52 52" fill="none" aria-hidden="true">
  <rect x="8" y="8" width="36" height="36" rx="3" transform="rotate(45 26 26)" stroke="currentColor" stroke-opacity=".5"/>
  <circle cx="26" cy="26" r="17" stroke="currentColor" stroke-opacity=".75"/>
  <path d="M26 12a14 14 0 0 1 0 28 7 7 0 0 1 0-14 7 7 0 0 0 0-14Z" fill="currentColor"/>
  <circle cx="26" cy="19" r="2" fill="currentColor"/>
  <circle cx="26" cy="33" r="2" fill="#112d30"/>
</svg>`;

function seatMarkup(position) {
  return `<section class="ly-seat ly-seat--${position}" data-position="${position}">
    <div class="ly-seat-identity"></div>
    <div class="ly-hand-group">
      <div class="ly-hand"></div>
      <div class="ly-melds"></div>
    </div>
    <div class="ly-river-wrap"><div class="ly-river"></div></div>
  </section>`;
}

function tableMarkup() {
  return `<div class="ly-table" tabindex="-1" aria-label="两仪立直牌桌">
    <header class="ly-board-header">
      <div class="ly-board-brand">${emblem}<div><strong>两仪立直</strong><span class="ly-board-mode"></span></div></div>
      <div class="ly-current-play" aria-hidden="true"></div>
      <div class="ly-board-commands">
        <button type="button" class="ly-command ly-call-policy" data-command="calls" hidden></button>
        <button type="button" class="ly-command ly-speed" data-command="speed" hidden></button>
        <button type="button" class="ly-command" data-command="palette" title="牌桌配色" aria-haspopup="dialog" aria-expanded="false"><span>${icon('palette')}</span><span>配色</span></button>
        <button type="button" class="ly-command" data-command="rules" title="规则"><span>${icon('rules')}</span><span>规则</span></button>
        <button type="button" class="ly-command" data-command="sound" title="音效"><span>${icon('sound')}</span><span>音效</span></button>
        <button type="button" class="ly-command" data-command="menu" title="菜单"><span>${icon('menu')}</span><span>菜单</span></button>
      </div>
    </header>
    <main class="ly-stage" aria-label="四人麻将">
      <div class="ly-felt" aria-hidden="true"></div>
      <div class="ly-table-gleam" aria-hidden="true"></div>
      <div class="ly-compass"><div class="ly-compass-inner" role="button" aria-haspopup="dialog" aria-expanded="false" tabindex="0" title="查看点差与宝牌"></div><i class="ly-compass-turn" aria-hidden="true"></i></div>
      ${positions.map(seatMarkup).join('')}
      <div class="ly-effect" aria-hidden="true"></div>
      <div class="ly-table-ledger" role="dialog" aria-label="四家点差与宝牌" hidden></div>
      <div class="ly-finger-guide" aria-hidden="true" hidden></div>
      <div class="ly-flight-layer" aria-hidden="true"></div>
      <div class="ly-controls">
        <div class="ly-waits"></div>
        <div class="ly-actions" aria-label="可用操作"></div>
      </div>
      <div class="ly-table-status"></div>
    </main>
    <div class="ly-result-layer"></div>
    <div class="ly-screen-status" aria-live="polite" aria-atomic="true"></div>
  </div>`;
}

function avatarSource(source) {
  if (typeof source !== 'string') return '';
  const value = source.trim();
  if (/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/i.test(value)) return value;
  if (value.startsWith('//') || /^(data|javascript|vbscript):/i.test(value)) return '';
  return value;
}

function identityMarkup(view, seat, settings) {
  const player = view.players[seat];
  const self = seat === view.seat;
  const avatar = avatarSource(settings.avatars?.[seat]);
  const name = safeText(nameOf(view, seat));
  const identity = self
    ? `<span class="ly-seat-wind" title="${windFor(seat, view.dealer)}家">${windFor(seat, view.dealer)}</span>`
    : `<span class="ly-avatar">${avatar
      ? `<img src="${safeText(avatar)}" alt="" draggable="false">`
      : `<svg viewBox="0 0 38 38" stroke="currentColor" stroke-width="1.15" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="19" cy="19" r="14" opacity=".35"/>${avatarMotifs[seat]}</svg>`}</span>`;
  return `${identity}
    <span class="ly-seat-meta">
      <span class="ly-seat-name"><span class="ly-seat-nickname" title="${name}">${name}</span>${self ? '' : `<small>${windFor(seat, view.dealer)}</small>`}</span>
      <span class="ly-seat-points">${formatPoints(player.points)}</span>
    </span>
    ${player.riichi ? '<span class="ly-riichi-badge" title="已立直">立直</span>' : ''}`;
}

function meldMarkup(meld, seat) {
  const closed = meld.type === 'ankan';
  const calledSlot = (meld.from - seat + 4) % 4;
  const slots = Array.from(meld.tiles || []).sort(sortTile);
  const added = meld.type === 'kakan' ? meld.added ?? slots.findLast(id => id !== meld.called) : null;
  if (isTile(added) && slots.includes(added)) slots.splice(slots.indexOf(added), 1);
  if (!closed && slots.includes(meld.called)) {
    slots.splice(slots.indexOf(meld.called), 1);
    slots.splice(calledSlot === 1 ? slots.length : calledSlot === 2 ? 1 : 0, 0, meld.called);
  }
  const tokens = slots.map((id, index) => {
    if (closed && (index === 0 || index === slots.length - 1)) return hiddenTile;
    const rotated = id === meld.called && !closed;
    return rotated
      ? `<span class="ly-meld-turned">${tile(id)}${isTile(added) ? tile(added, {className:'ly-meld-added'}) : ''}</span>`
      : tile(id);
  });
  return `<span class="ly-meld" title="${actionLabels[meld.type] || '副露'}">${tokens.join('')}</span>`;
}

// A server echo should never replace all the previous SVG tiles or cut a
// flight short. Refresh flags and the last marker on the original node.
function syncRiver(node, player, view, seat) {
  const list=player.discards;
  while (node.children.length>list.length) node.lastElementChild.remove();
  let touched=false;
  for(let i=0; i<list.length; i++) {
    const discard=list[i];
    const recent=view.lastDiscard?.seat===seat && view.lastDiscard.tile===discard.tile;
    let item=node.children[i];
    if (!item || +item.dataset.riverId!==discard.tile) {
      const next=node.ownerDocument.createElement('span');
      next.className='ly-river-tile';
      next.dataset.riverId=String(discard.tile);
      next.setAttribute('role','listitem');
      next.innerHTML=tile(discard.tile);
      if(item) item.replaceWith(next);else node.append(next);
      item=next;
      touched=true;
    }
    const flags=(recent?1:0)|(discard.riichi?2:0)|(discard.calledBy!=null?4:0)|(discard.tsumogiri?8:0);
    if(item.__discardFlags===flags) continue;
    item.__discardFlags=flags;
    item.title=tileLabel(discard.tile)+(discard.riichi?'，立直宣言牌':'')+
      (discard.tsumogiri?'，摸切':'')+(discard.calledBy!=null?'，已鸣牌':'');
    item.classList.toggle('ly-last-discard',recent);
    item.classList.toggle('ly-river-sideways',!!discard.riichi);
    item.classList.toggle('ly-river-called',discard.calledBy!=null);
    item.classList.toggle('ly-river-drawn',!!discard.tsumogiri);
    const marker=item.querySelector('.ly-last-marker');
    if(recent && discard.calledBy==null) {
      if(!marker) item.insertAdjacentHTML('beforeend','<i class="ly-last-marker" aria-hidden="true"></i>');
    } else marker?.remove();
  }
  return touched;
}

function compassMarkup(view) {
  const round = winds[view.roundWind - 27] || '东';
  return `<div class="ly-round"><span>${round}</span><strong>${view.handNumber} 局</strong></div>
    <div class="ly-live-count" aria-label="牌山剩余 ${view.remaining} 张"><span>余牌</span><strong>${String(view.remaining).padStart(2, '0')}</strong></div>
    <div class="ly-compass-footer">
      <span><i></i>${view.honba} 本场</span><span><i></i>${view.kyotaku} 供托</span>
    </div>
    <div class="ly-dora" aria-label="宝牌指示牌">
      <span>宝牌指示牌</span>${(view.doraIndicators || []).map(id => tile(id)).join('')}
    </div>`;
}

function choiceGroups(actions) {
  return Object.fromEntries(actionOrder.map(type => [type, actions.filter(action => action.type === type)]));
}

function trayButton(label, attributes, style = '', extra = '') {
  return `<button type="button" class="ly-action ${style}" ${attributes}>${label}${extra}</button>`;
}

function trayMarkup(state, groups) {
  const {view, choice, riichiMode} = state;
  if (view.stage === 'end' || view.stage === 'result') return '';
  if (choice && groups[choice]?.length > 1) {
    const selection = groups[choice].map((action, index) => {
      const taken = ['chi','pon','minkan'].includes(choice) ? view.claim?.tile : null;
      const ids = [...(action.tiles || [action.tile])];
      if (isTile(taken)) ids.push(taken);
      ids.sort(sortTile);
      return trayButton(
        ids.filter(isTile).map(id => id===taken ? '<span class="ly-call-taken">'+tile(id)+'</span>' : tile(id)).join(''),
        `data-type="${choice}" data-option="${index}" aria-label="${actionLabels[choice]} ${ids.map(tileLabel).join(' ')}"`,
        'ly-action--tiles'
      );
    }).join('');
    return `<div class="ly-action-tray ly-action-tray--choice">
      ${trayButton('返回', 'data-type="back"', 'ly-action--quiet')}
      <span class="ly-choice-title">${actionLabels[choice]}牌</span>${selection}
      ${groups.pass?.length ? trayButton('跳过', 'data-type="pass"', 'ly-action--quiet') : ''}
    </div>`;
  }
  if (riichiMode) {
    return `<div class="ly-action-tray ly-action-tray--riichi">
      ${trayButton('返回', 'data-type="back"', 'ly-action--quiet')}
      <span class="ly-choice-title">选择立直宣言牌</span>
    </div>`;
  }
  const buttons = actionOrder.filter(type => groups[type]?.length).map(type => {
    const style = type === 'pass' || type === 'noten' ? 'ly-action--quiet'
      : type === 'ron' || type === 'tsumo' || type === 'riichi' ? 'ly-action--red' : '';
    const variants = groups[type].length > 1 && type !== 'riichi'
      ? `<small>${groups[type].length}</small>` : '';
    return trayButton(actionLabels[type], `data-type="${type}"`, style, variants);
  }).join('');
  if (!buttons) return '';
  const prefix = view.stage === 'claim' && view.claim
    ? '<span class="ly-claim-context">'+tile(view.claim.tile)+'<b>'+tileLabel(view.claim.tile)+'</b></span>' : '';
  return `<div class="ly-action-tray">${prefix}${buttons}</div>`;
}

function tileVisibility(view) {
  const ids = new Set(view.doraIndicators || []);
  for (const player of view.players) {
    for (const id of player.hand || []) ids.add(id);
    for (const discard of player.discards || []) ids.add(discard.tile);
    for (const meld of player.melds || []) {
      for (const id of meld.tiles || []) ids.add(id);
    }
  }
  return ids;
}

function waitMarkup(state, id) {
  const {view, riichiMode} = state;
  const player = view.players[view.seat];
  const {melds} = player;
  const hand = player.hand.filter(other => other !== id);
  const wins = waits(hand, melds);
  if (!wins.length) return '';
  const furiten = view.furiten === 'riichi' || view.furiten === 'temporary' ||
    player.discards.some(discard => wins.includes(kindOf(discard.tile))) || wins.includes(kindOf(id));
  const seen = state.visibleTiles ??= tileVisibility(view);
  const owned = new Set([...hand, ...melds.flatMap(meld => meld.tiles)]);
  const seatWind = 27 + (view.seat - view.dealer + 4) % 4;
  let hasNoYaku = false, outs = 0;
  const items = wins.map(kind => {
    const copies = Array.from({length:4}, (_, copy) => kind * 4 + copy);
    const unseen = copies.filter(copy => !seen.has(copy));
    outs += unseen.length;
    const winTile = unseen[0] ?? copies.find(copy => !owned.has(copy));
    const noYaku = !scoreHand({
      hand:[...hand, winTile], melds, winTile, seatWind, roundWind:view.roundWind,
      riichi:riichiMode || player.riichi,
    });
    hasNoYaku ||= noYaku;
    const face = kind * 4 + 1;
    const label = `${tileLabel(face)}，未见 ${unseen.length} 张${noYaku ? '，通常荣和无役' : ''}`;
    return `<span class="ly-wait-item${noYaku ? ' ly-wait-item--no-yaku' : ''}" aria-label="${label}" title="${label}">${tile(face, {decorative:true})}<small aria-hidden="true">${unseen.length}</small></span>`;
  }).join('');
  return `<div class="ly-wait-strip" role="status">
    <span class="ly-wait-title${furiten ? " is-furiten" : ""}">${furiten ? '振听' : '听牌'} <small>· <b>${outs}</b> 张未见</small></span>
    <span class="ly-wait-items">${items}</span>
    ${hasNoYaku ? '<span class="ly-wait-legend">灰色 · 通常荣和无役</span>' : ''}
  </div>`;
}

function resultTitle(result) {
  if (result.type === 'ron' && result.winners?.length > 1) return result.winners.length === 2 ? '一炮双响' : '一炮三响';
  return {ron:'荣和', tsumo:'自摸', exhaustive:'流局', kyuushu:'九种九牌'}[result.type] || '本局结束';
}

function scoreMarkup(score) {
  const yaku = (score.yaku || []).map(entry => {
    const value = entry.yakuman ? (entry.yakuman === 1 ? '役满' : `${entry.yakuman}倍役满`) : `${entry.han} 翻`;
    return `<span class="ly-yaku-row"><span>${safeText(entry.name)}</span><b>${safeText(value)}</b></span>`;
  }).join('');
  const summary = score.yakuman ? '' : `<div class="ly-yaku-sum">
    <span>役与宝牌 <b>${score.han} 翻</b></span><span>翻底 <b>+2 翻</b></span>
    ${score.plus ? `<span>高符附翻 <b>+${score.plus} 翻</b></span>` : ''}
    <span class="ly-yaku-total">合计 <b>${score.totalHan} 翻</b> <b>${score.fu} 符</b></span>
  </div>`;
  const fu = !score.yakuman && score.fuBreakdown?.length ? `<details class="ly-fu">
    <summary>查看符数明细</summary><div>${score.fuBreakdown.map(entry => `<span>${safeText(entry.name)} <b>${entry.fu} 符</b></span>`).join('')}</div>
  </details>` : '';
  return `<div class="ly-yaku-list">${yaku}${summary}</div>${fu}`;
}

function resultHand(hand, melds, seat, winTile) {
  const grouped = hand.filter(id => id !== winTile).sort(sortTile);
  const winning = isTile(winTile) ? `<span class="ly-winning-slot" role="group" aria-label="和牌张" title="和牌张 · ${tileLabel(winTile)}">${tile(winTile, {className:'ly-winning-tile'})}</span>` : '';
  return `<div class="ly-revealed-hand">
    ${grouped.map(id => tile(id)).join('')}${winning}${melds.map(meld => meldMarkup(meld, seat)).join('')}
  </div>`;
}

function winnerMarkup(view, winner) {
  const {seat, from, score, melds, hand, liability} = winner;
  const name = safeText(nameOf(view, seat));
  const payer = from == null ? '' : safeText(nameOf(view, from));
  const source = from == null ? '自摸' : `<bdi title="${payer}">${payer}</bdi> 放铳`;
  const limit = score.limit === '累计役满' ? '四倍满' : score.limit;
  return `<section class="ly-winner">
    <div class="ly-winner-heading">
      <div class="ly-winner-id">
        <h3><bdi title="${name}">${name}</bdi>${limit ? `<small>${safeText(limit)}</small>` : ''}</h3>
        <span>${windFor(seat, view.dealer)}家 · ${source}</span>
      </div>
      <div class="ly-winner-points"><small>本局净得</small><strong>${scoreChange(view.result.deltas[seat])}</strong></div>
    </div>
    ${resultHand(hand, melds, seat, winner.tile)}
    ${scoreMarkup(score)}
    ${liability ? `<div class="ly-liability"><bdi>${safeText(nameOf(view, liability.seat))}</bdi> 承包${safeText(liability.yaku)}</div>` : ''}
  </section>`;
}

function revealedMarkup(view) {
  return (view.result.revealed || []).flatMap((hand, seat) => {
    if (!Array.isArray(hand) || !hand.length) return [];
    const name = safeText(nameOf(view, seat));
    return `<section class="ly-revealed-draw"><h3><bdi title="${name}">${name}</bdi> <small>${view.result.tenpai.includes(seat) ? '听牌' : ''}</small></h3>
      ${resultHand(hand, view.players[seat].melds, seat)}</section>`;
  }).join('');
}

function paymentMarkup(view) {
  const {result} = view;
  const rows = view.players.map((player, seat) => {
    const delta = result.deltas[seat];
    const name = safeText(nameOf(view, seat));
    const won = result.winners?.some(winner => winner.seat === seat);
    return `<tr class="ly-payout${seat === view.seat ? ' ly-payout--self' : ''}${won ? ' ly-payout--won' : ''}">
      <th scope="row"><span>${windFor(seat, view.dealer)}</span><bdi title="${name}">${name}</bdi></th>
      <td><small class="${delta > 0 ? 'ly-positive' : delta < 0 ? 'ly-negative' : ''}">${scoreChange(delta)}</small></td>
      <td><strong>${formatPoints(result.points[seat])}</strong></td>
    </tr>`;
  }).join('');
  return `<table class="ly-payouts" aria-label="点数变化">
    <thead><tr><th>玩家</th><th>本局收支</th><th>持点</th></tr></thead><tbody>${rows}</tbody>
  </table>`;
}

function standingsMarkup(view) {
  const ranks = ['一','二','三','四'];
  const list = (view.standings || []).map(({seat,name,rank,points,matchScore}) => {
    return `<tr class="ly-standing${seat === view.seat ? ' ly-standing--self' : ''}${rank === 1 ? ' ly-standing--first' : ''}">
      <td><span class="ly-standing-rank">${ranks[rank - 1] || rank}</span></td>
      <th scope="row"><bdi title="${safeText(name)}">${safeText(name)}</bdi></th>
      <td>${formatPoints(points)}</td>
      <td><b class="${matchScore > 0 ? 'ly-positive' : matchScore < 0 ? 'ly-negative' : ''}">${scoreChange(matchScore)}</b></td>
    </tr>`;
  }).join('');
  return `<table class="ly-standings" aria-label="最终排名">
    <thead><tr><th>顺位</th><th>玩家</th><th>终局点数</th><th>成绩 (P)</th></tr></thead><tbody>${list}</tbody>
  </table>`;
}

function resultDialog(kicker, title, content, action, wide = false) {
  // The board focuses the first control. Keep the action ahead of optional fu details.
  return `<section class="ly-result${wide ? ' ly-result--wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="ly-result-title" tabindex="-1">
    <header class="ly-result-head">
      <div class="ly-result-kicker">${emblem}<span>${kicker}</span></div>
      <h2 id="ly-result-title">${title}</h2>
    </header>
    <div class="ly-result-footer">${action}</div>
    <div class="ly-result-body">${content}</div>
  </section>`;
}

function resultMarkup(view, canRematch = false, canReplay = false) {
  if (view.stage === 'end') {
    const exit = trayButton('返回大厅', 'data-command="exit"', canRematch ? 'ly-action--quiet' : 'ly-action--gold', canRematch ? '' : icon('chevron'));
    const rematch = canRematch ? trayButton('再战一局', 'data-command="rematch"', 'ly-action--gold', icon('chevron')) : '';
    const replay = canReplay ? trayButton('复盘', 'data-command="replay"', 'ly-action--quiet') : '';
    return resultDialog(modeNames[view.length] || '', '对局结束', standingsMarkup(view), rematch + replay + exit);
  }
  const result = view.result;
  if (view.stage !== 'result' || !result) return '';
  const round = `${winds[view.roundWind - 27] || '东'}${view.handNumber}局 · ${view.honba}本场`;
  const winners = result.winners || [];
  const hands = winners.length ? winners.map(winner => winnerMarkup(view, winner)).join('') : revealedMarkup(view);
  const indicators = (label, ids) => ids?.length
    ? `<div class="ly-result-dora"><span>${label}</span>${ids.map(id => tile(id)).join('')}</div>` : '';
  const dora = winners.length
    ? indicators('表宝牌指示牌', view.doraIndicators) + indicators('里宝牌指示牌', result.uraIndicators) : '';
  const drawNote = result.type === 'exhaustive' && !result.tenpai.length ? '<p class="ly-draw-note">四家均未听牌</p>' : '';
  const content = `${hands ? `<div class="ly-result-hands">${hands}</div>` : ''}
    <div class="ly-result-ledger">${drawNote}${paymentMarkup(view)}${dora}</div>`;
  const next = view.actions.some(action => action.type === 'next')
    ? trayButton('继续', 'data-type="next"', 'ly-action--gold', icon('chevron'))
    : '<span role="status">等待下一局</span>';
  const replay = canReplay ? trayButton('复盘', 'data-command="replay"', 'ly-action--quiet') : '';
  return resultDialog(round, resultTitle(result), content, replay + next, !!hands);
}

function syncMarkup(node, html) {
  if (node.__boardMarkup === html) return;
  node.innerHTML = html;
  node.__boardMarkup = html;
}

function rectOf(node) {
  return node?.getBoundingClientRect() || null;
}

function presentTitle(state) {
  const {view, settings} = state;
  const available = view.actions || [];
  if (view.stage === 'end' || view.stage === 'result') return ['', ''];
  if (view.stage === 'draw') return ['牌山耗尽', available.length ? '请选择听牌状态' : '等待其他玩家'];
  if (state.riichiMode) return ['选择宣言牌', settings.hints ? '移到亮起的手牌查看等待' : ''];
  if (view.turn === view.seat && view.stage === 'turn') {
    return ['轮到你出牌', settings.hints !== false ? (state.drag?.scrubbing ? '松手选牌' : state.selected!=null ? '再点一次打出' : settings.twoClick ? '双击出牌 · 上划打出' : '点击或上划出牌') : ''];
  }
  if (view.stage === 'claim' && available.length) {
    return ['可响应弃牌', settings.hints !== false ? 'Esc 跳过' : ''];
  }
  return [`${nameOf(view, view.turn)}的回合`, ''];
}

function furitenLabel(view) {
  const player = view.players[view.seat];
  if (!player?.hand || !['turn', 'claim'].includes(view.stage)) return '';
  const known = player.furiten ?? view.furiten;
  if (known) {
    return {riichi:'立直振听', temporary:'同巡振听', permanent:'振听'}[known] || '振听';
  }
  const hand = player.hand.filter(id => id !== player.draw);
  const kinds = waits(hand, player.melds);
  return player.discards.some(discard => kinds.includes(kindOf(discard.tile))) ? '振听' : '';
}

function handButton(host, id) {
  const button = host.ownerDocument.createElement('button');
  button.type = 'button';
  button.className = 'ly-hand-tile';
  button.dataset.handId = String(id);
  button.setAttribute('aria-label', tileLabel(id));
  button.innerHTML = tile(id, {decorative:true});
  return button;
}

function syncHand(state, node, player, latestDraw, deal) {
  const {view, motion, settings} = state;
  const actions = view.actions || [];
  const discard = new Set(actions.filter(action => action.type === 'discard').map(action => action.tile));
  const eligible = new Set(actions.filter(action => action.type === 'riichi').map(action => action.tile));
  const hand = playerHand(player, true);
  const buttons = new Map(Array.from(node.children, button => [Number(button.dataset.handId), button]));
  const ids = new Set(hand);
  const previousIds = Array.from(buttons.keys());
  const reordered = previousIds.length && (previousIds.length !== hand.length || previousIds.some((id, index) => hand[index] !== id));
  const oldRects = reordered && motion ? new Map(Array.from(buttons, ([id, button]) => [id, rectOf(button)])) : null;

  for (const [id, button] of buttons) {
    if (!ids.has(id)) button.remove();
  }
  hand.forEach((id, index) => {
    const button = buttons.get(id) || handButton(node, id);
    const playable = state.riichiMode ? eligible.has(id) : discard.has(id);
    const selected = state.selected === id;
    const className = [
      'ly-hand-tile', id === player.draw ? 'ly-drawn' : '', latestDraw && id === player.draw ? 'ly-arriving' : '',
      deal ? 'ly-dealing' : '', playable ? 'ly-playable' : '',
      state.riichiMode && !playable ? 'ly-sheathed' : '',
      state.riichiMode && playable ? 'ly-riichi-candidate' : '',
      selected ? 'ly-selected' : '', state.actionLock?.tile === id ? 'ly-input-accepted' : '',
      state.drag?.id === id && state.drag.moved && !state.drag.scrubbing ? 'ly-dragging' : '',
      state.drag?.id === id && state.drag.moved && !state.drag.scrubbing && state.drag.confirmed ? 'ly-lit-drag' : ''
    ].filter(Boolean).join(' ');
    if (button.className !== className) button.className = className;
    if (button.getAttribute('aria-disabled')!==String(!playable)) button.setAttribute('aria-disabled',String(!playable));
    if (button.getAttribute('aria-pressed')!==String(selected)) button.setAttribute('aria-pressed',String(selected));
    if (deal) button.style.setProperty('--deal-index', index);
    const expected = node.children[index];
    if (expected !== button) node.insertBefore(button, expected || null);
  });

  if (oldRects) {
    for (const button of node.children) {
      const old = oldRects.get(Number(button.dataset.handId));
      const next = rectOf(button);
      const dx = old && next ? old.left - next.left : 0;
      if (Math.abs(dx) > 1) {
        const lifted = Math.abs(dx) > next.width * 1.8;
        const motion = [{translate:`${dx}px 0`}];
        if (lifted) motion.push({translate:`${dx * .48}px ${-next.height * .33}px`, rotate:'-2deg'});
        motion.push({translate:'0 0', rotate:'0deg'});
        const duration = (lifted ? 205 : 165) * tempo(settings);
        button.firstElementChild.animate?.(motion, {duration,easing:'cubic-bezier(.22,.76,.28,1)'});
      }
    }
  }
}

function makeSeatNodes(root) {
  return positions.map(position => {
    const element = root.querySelector(`[data-position="${position}"]`);
    return {
      position, element,
      identity: element.querySelector('.ly-seat-identity'),
      hand: element.querySelector('.ly-hand'),
      melds: element.querySelector('.ly-melds'),
      river: element.querySelector('.ly-river')
    };
  });
}

function knownHandMarkup(player) {
  return playerHand(player, false).map(id => tile(id)).join('');
}

function hiddenHandMarkup(player, showDraw, deal) {
  return Array.from({length:player.handCount || 0}, (_, index) => {
    const fresh = showDraw && index === player.handCount - 1;
    const style = deal ? `style="--deal-index:${index}"` : '';
    return `<span class="ly-hidden-tile${fresh ? ' ly-drawn ly-arriving' : ''}${deal ? ' ly-dealing' : ''}" ${style}>${hiddenTile}</span>`;
  }).join('');
}

function actorPosition(view, seat) {
  return (seat - (view.seat ?? 0) + 4) % 4;
}

function updateStage(state, {drawSeat, deal = false} = {}) {
  const {view, settings, elements} = state;
  const event = view.event;
  const maskedDraw = view.stage === 'turn' && (event?.type === 'draw' || event?.type === 'start' || (event?.type === 'meld' && event.meld?.type?.endsWith('kan')));
  const actor = actorPosition(view, view.turn);
  elements.stage.dataset.actor = positions[actor];
  elements.stage.dataset.stage = view.stage;
  elements.stage.classList.toggle('ly-is-dealing', deal);
  elements.table.classList.toggle('ly-reduced-motion', !state.motion);
  elements.table.classList.toggle('ly-hints-hidden', settings.hints === false);
  elements.result.classList.toggle('ly-result-open', view.stage === 'result' || view.stage === 'end');
  for (const background of [elements.stage, elements.header]) {
    background.toggleAttribute('inert', view.stage === 'result' || view.stage === 'end');
  }
  state.desk?.paint();
  elements.mode.textContent = modeNames[view.length] || '';
  syncMarkup(elements.sound, `<span>${icon(settings.muted ? 'muted' : 'sound')}</span><span>${settings.muted ? '静音' : '音效'}</span>`);
  elements.sound.setAttribute('aria-pressed', String(Boolean(settings.muted)));
  syncMarkup(elements.compass, compassMarkup(view));
  elements.compass.style.setProperty('--wall', String(Math.min(1, Math.max(0, view.remaining / 70))));
  elements.compass.toggleAttribute('data-low-wall', view.remaining <= 12);

  elements.seats.forEach((nodes, index) => {
    const seat = ((view.seat ?? 0) + index) % 4;
    const player = view.players[seat];
    const isSelf = view.seat === seat;
    nodes.element.dataset.playerSeat = seat;
    nodes.element.classList.toggle('ly-seat--current', view.turn === seat && view.stage === 'turn');
    nodes.element.classList.toggle('ly-seat--claiming', view.claim?.seat === seat && view.stage === 'claim');
    nodes.element.classList.toggle('ly-seat--declared', !!player.riichi);
    nodes.element.setAttribute('aria-label', `${nameOf(view, seat)}，${windFor(seat, view.dealer)}家`);
    nodes.hand.setAttribute('aria-label', isSelf ? '你的手牌' : `${nameOf(view, seat)}的手牌，${player.handCount}张`);
    nodes.river.setAttribute('role', 'list');
    nodes.river.setAttribute('aria-label', `${nameOf(view, seat)}的牌河`);
    const rows = Math.ceil(player.discards.length / 6);
    nodes.river.parentElement.classList.toggle('ly-river-deep', rows > 3);
    nodes.river.parentElement.classList.toggle('ly-river-long', rows > 4);
    syncMarkup(nodes.identity, identityMarkup(view, seat, settings));
    syncMarkup(nodes.melds, (player.melds || []).map(meld => meldMarkup(meld, seat)).join(''));
    syncRiver(nodes.river, player, view, seat);

    if (isSelf) {
      if (nodes.hand.__boardMarkup) {
        nodes.hand.replaceChildren();
        nodes.hand.__boardMarkup = '';
      }
      syncHand(state, nodes.hand, player, drawSeat === seat, deal);
    } else if (player.hand) {
      syncMarkup(nodes.hand, knownHandMarkup(player));
    } else {
      syncMarkup(nodes.hand, hiddenHandMarkup(player, maskedDraw && view.turn === seat, deal));
    }
  });
}

function renderControls(state) {
  const {view, elements, settings, hover} = state;
  if (state.controlsGroup !== state.groups || state.controlsChoice !== state.choice || state.controlsRiichi !== state.riichiMode) {
    syncMarkup(elements.actions, trayMarkup(state, state.groups));
    state.controlsGroup=state.groups; state.controlsChoice=state.choice; state.controlsRiichi=state.riichiMode;
  }
  elements.actions.classList.toggle('ly-actions--ready', Boolean(elements.actions.firstElementChild));
  elements.actions.classList.toggle('ly-actions--sending', Boolean(state.actionLock));
  const id = state.selected ?? hover ?? state.focusedTile;
  state.desk?.focus(id);
  const type = state.riichiMode ? 'riichi' : 'discard';
  let preview = '';
  if (settings.hints !== false && !state.actionLock && view.stage === 'turn' && view.turn === view.seat &&
      view.players[view.seat]?.hand?.includes(id) &&
      view.actions.some(action => action.type === type && action.tile === id)) {
    const key = `${type}:${id}`;
    if (!state.waits.has(key)) state.waits.set(key, waitMarkup(state, id));
    preview = state.waits.get(key);
  }
  if (elements.waits.__boardMarkup!==preview) {
    if(state.previewBank!==state.view) {
      state.previewBank=state.view;
      state.previewItems=new Map();
    }
    if (!preview) elements.waits.replaceChildren();
    else {
      if(!state.previewItems.has(preview)){
        const box=elements.waits.ownerDocument.createElement('div');
        box.innerHTML=preview;
        state.previewItems.set(preview,box.firstElementChild);
      }
      elements.waits.replaceChildren(state.previewItems.get(preview));
    }
    elements.waits.__boardMarkup=preview;
  }
  const [title, hint] = presentTitle(state);
  const furiten = state.furiten;
  syncMarkup(elements.status, title ? `<span class="ly-status-title"><i></i><span title="${safeText(title)}">${safeText(title)}</span>${furiten ? `<b class="ly-furiten" title="振听期间可以自摸">${furiten}</b>` : ''}</span>${hint ? `<small>${hint}</small>` : ''}` : '');
  if (title && elements.live.textContent !== title) elements.live.textContent = title;
}

function refreshHand(state) {
  const player = state.view.players[state.view.seat];
  if (player) syncHand(state, state.elements.seats[0].hand, player, state.drawSeat === state.view.seat, state.deal);
  renderControls(state);
}

function setMatch(state, kind, force=false) {
  if (!force && kind===state.matchKind) return;
  for(const node of state.highlighted || []) node.classList.remove('ly-tile-match');
  // Invalidate the index on a new board view. The pointer hot path only sees
  // the two to four matching tiles, never the nested engraved SVG paths.
  if (force) state.indexByKind=null;
  if (kind!=null && !state.indexByKind) {
    state.indexByKind=Array.from({length:34},()=>[]);
    for (const seat of state.elements.seats) {
      for(const block of [seat.hand,seat.river,seat.melds]){
        for(const node of block.getElementsByClassName('ly-tile')){
          if(node.dataset.kind!=null)state.indexByKind[+node.dataset.kind].push(node);
        }
      }
    }
    for (const node of state.elements.compass.getElementsByClassName('ly-tile')) {
      if(node.dataset.kind!=null)state.indexByKind[+node.dataset.kind].push(node);
    }
  }
  state.highlighted=state.indexByKind?.[kind] || [];
  for(const node of state.highlighted)node.classList.add('ly-tile-match');
  state.matchKind=kind;
}

function clearLock(state) {
  state.actionLock = null;
  clearTimeout(state.unlockTimer);
  state.unlockTimer = null;
}

function sound(state, key) {
  if (!state.settings.muted) state.callbacks.playSound?.(key);
}

function haptic(state, duration) {
  if (!state.callbacks.hapticsEnabled?.()) return;
  try { state.elements.table.ownerDocument.defaultView.navigator.vibrate(duration); } catch {}
}

function tempo(settings) {
  return settings.speed === 'fast' ? .68 : settings.speed === 'slow' ? 1.15 : 1;
}

function stopEffects(state) {
  state.light.reset();
  for (const wave of state.elements.stage.querySelectorAll('.ly-impact')) wave.remove();
  for (const node of state.elements.stage.querySelectorAll('.ly-river-tile, .ly-hand-tile > .ly-tile, .ly-meld')) {
    for (const motion of node.getAnimations?.() ?? []) if (motion.animationName == null) motion.cancel();
  }
  for (const flight of state.flights) flight.cancel();
  state.flights.clear();
  state.elements.flight.replaceChildren();
  for (const target of state.elements.stage.querySelectorAll('.ly-awaiting-flight')) target.classList.remove('ly-awaiting-flight');
  clearTimeout(state.effectTimer);
  state.elements.effect.replaceChildren();
}

function discardFlight(state, discard, origin) {
  const {elements, view} = state;
  const index = actorPosition(view, discard.seat);
  const seat = elements.seats[index];
  const destination = seat.river.querySelector(`[data-river-id="${discard.tile}"]`);
  if (!destination) return;
  const source = origin || rectOf(seat.hand.querySelector('.ly-drawn') || seat.hand.lastElementChild) || rectOf(seat.identity);
  const target = rectOf(destination);
  const overlay = rectOf(elements.flight);
  if (!source || !target || !overlay || !destination.animate) return;
  const wrapper = elements.flight.ownerDocument.createElement('span');
  wrapper.className = 'ly-flying-tile';
  wrapper.innerHTML = tile(discard.tile, {decorative:true});
  const angle = [0,-90,180,90][index];
  const horizontal = index === 1 || index === 3;
  const width = horizontal ? target.height : target.width;
  if (!width || !source.width || !overlay.width) return;
  const endX = target.left + target.width / 2 - overlay.left;
  const endY = target.top + target.height / 2 - overlay.top;
  const startX = source.left + source.width / 2 - overlay.left;
  const startY = source.top + source.height / 2 - overlay.top;
  const scale = Math.max(.8, Math.min(2.35, (horizontal ? source.height : source.width) / width));
  const yaw = angle - (discard.riichi ? 90 : 0);
  const size = discard.riichi ? .83 : 1;
  const duration = Math.round(216 * tempo(state.settings));
  const height = Math.min(33, width * .8 + Math.hypot(endX - startX,endY - startY) * .025);
  const frame = (t, lift, rotation, proportion) =>
    `translate3d(${startX + (endX - startX) * t}px,${startY + (endY - startY) * t - lift}px,0) translate(-50%,-50%) rotate(${rotation}deg) scale(${proportion})`;
  wrapper.style.setProperty('--tile-w', `${width}px`);
  elements.flight.append(wrapper);
  destination.classList.add('ly-awaiting-flight');
  const movement = wrapper.animate([
    {transform:frame(0,0,angle,scale), filter:'drop-shadow(0 3px 3px #07171088)',easing:'cubic-bezier(.18,.48,.49,.77)'},
    {transform:frame(.54,height,angle + (yaw-angle) * .38 + (startX > endX ? -4 : 4),scale * .69 + size * .43),
      filter:'drop-shadow(2px 13px 6px #0619126e)',offset:.45,easing:'cubic-bezier(.35,.52,.54,1)'},
    {transform:frame(1,0,yaw,size), filter:'drop-shadow(0 1px 1px #01100da0)'}
  ], {duration});
  state.flights.add(movement);
  const settle = (impact) => {
    state.flights.delete(movement);
    wrapper.remove();
    destination.classList.remove('ly-awaiting-flight');
    if (impact && state.motion && destination.isConnected) {
      land(destination, duration);
      if (!discard.riichi && !elements.stage.closest('[inert]') && !destination.ownerDocument.hidden) sound(state, 'tile');
    }
  };
  movement.onfinish = () => settle(true);
  movement.oncancel = () => settle(false);
  return true;
}

function effectMarkup(seal, style) {
  return `<div class="ly-effect-body ly-effect-body--${style}">
    <svg viewBox="0 0 220 90" aria-hidden="true">
      <path class="ly-plume" d="M6 65C56 65 62 10 110 12S172 74 214 61"/>
      <path d="M28 57q-8-11-14 0Q6 48 18 44c-2-13 15-10 13-4q-5-6-7-1t3 5c6 1 9-12 27-11M192 35q8 11 14 0 8 9-4 13c2 13-15 10-13 4q5 6 7 1t-3-5c-6-1-9 12-27 11"/>
      <path d="M16 71C77 49 77 12 128 28c46 15 45 58 77 48M15 58c48-8 65-54 122-40 33 8 44 42 70 41"/>
    </svg>
    <span>${seal}</span>
  </div>`;
}

function flash(state, label, style, position) {
  if (!state.motion) return;
  const element = state.elements.effect;
  element.dataset.position = position || 'across';
  element.innerHTML = effectMarkup(label, style);
  clearTimeout(state.effectTimer);
  state.effectTimer = setTimeout(() => element.replaceChildren(), 870 * tempo(state.settings));
}

function animateEvents(state, previous, origin, deal) {
  const {view} = state;
  if (deal) {
    sound(state, 'deal');
    return;
  }
  if (!previous || previous.event?.serial === view.event?.serial) return;
  const last = view.lastDiscard;
  if (last && (last.tile !== previous.lastDiscard?.tile || last.seat !== previous.lastDiscard?.seat)) {
    const airborne = state.motion && discardFlight(state, last, origin);
    if (last.riichi) sound(state, 'riichi');
    else if (!airborne) sound(state, 'tile');
  }
  if (last?.riichi && (last.tile !== previous.lastDiscard?.tile || last.seat !== previous.lastDiscard?.seat || !previous.lastDiscard.riichi)) {
    if (last.tile === previous.lastDiscard?.tile && last.seat === previous.lastDiscard?.seat) sound(state, 'riichi');
    flash(state, '立直', 'seal', positions[actorPosition(view, last.seat)]);
  }
  const {event} = view;
  if (state.motion && event?.type === 'meld') {
    const group = state.elements.seats[actorPosition(view, event.seat)]?.melds;
    const index = view.players[event.seat]?.melds.findIndex(entry =>
      entry.type === event.meld?.type && entry.tiles.includes(event.meld?.tiles?.[0]));
    const target = group?.children[index] ?? group?.lastElementChild;
    target?.animate?.([
      {translate:'0 -8px',opacity:.35,scale:'1.15'},
      {translate:'0 1px',opacity:1,scale:'.96',offset:.73},
      {translate:'0 0',scale:'1'}
    ], {duration:232 * tempo(state.settings),easing:'ease-out'});
  }
  if (event?.type === 'meld') {
    const meld = event.meld;
    const alreadyAnnounced = meld?.type === 'kakan' && previous.event?.type === 'kakan' && previous.event.seat === event.seat;
    if (!alreadyAnnounced) {
      flash(state, actionLabels[meld?.type] || '杠', 'gold', positions[actorPosition(view, event.seat)]);
      sound(state, 'call');
    }
  } else if (event?.type === 'kakan') {
    flash(state, '加杠', 'gold', positions[actorPosition(view, event.seat)]);
    sound(state, 'call');
  } else if (event?.type === 'draw' && event.seat === view.seat) {
    sound(state, 'draw');
  } else if (event?.type === 'result' && view.result?.winners?.length) {
    sound(state, 'win');
  }
}

function signature(view) {
  return `${view.seat}:${view.event?.serial}:${view.stage}:${view.turn}:${JSON.stringify(view.actions)}`;
}

export function mountBoard(host, callbacks = {}) {
  host.innerHTML = tableMarkup();
  const table = host.firstElementChild;
  const stage = table.querySelector('.ly-stage');
  const elements = {
    table, stage, seats: makeSeatNodes(table),
    header: table.querySelector('.ly-board-header'),
    mode: table.querySelector('.ly-board-mode'),
    sound: table.querySelector('[data-command="sound"]'),
    compass: table.querySelector('.ly-compass-inner'),
    effect: table.querySelector('.ly-effect'),
    flight: table.querySelector('.ly-flight-layer'),
    waits: table.querySelector('.ly-waits'),
    actions: table.querySelector('.ly-actions'),
    status: table.querySelector('.ly-table-status'),
    result: table.querySelector('.ly-result-layer'),
    live: table.querySelector('.ly-screen-status')
  };
  const defaults = {hints:true, twoClick:false, muted:false, reducedMotion:false};
  const state = {callbacks, elements, settings:defaults, view:null, groups:{}, selected:null, hover:null, matchKind:null, riichiMode:false, waits:new Map()};
  state.light = tableLight(stage);
  state.desk = mountDesk(state);
  state.flights = new Set();
  const document = host.ownerDocument;
  const window = document.defaultView;
  const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let destroyed = false;
  let suppressCompatibilityClickUntil = 0;
  let lastClickAction = null;
  let restoreFocus = null;

  function blocked(node = table) {
    return Boolean(node.closest('[hidden], [inert]') || table.inert);
  }

  function onMotionChange() {
    if (destroyed) return;
    state.motion = !state.settings.reducedMotion && !motionQuery.matches;
    table.classList.toggle('ly-reduced-motion', !state.motion);
    if (!state.motion) stopEffects(state);
    state.desk?.paint();
  }

  function lowerTile(button) {
    button.classList.remove('ly-dragging', 'ly-lit-drag');
    button.style.removeProperty('--lift-x');
    button.style.removeProperty('--lift-y');
  }

  function finishTouch(keepSelection = false, nativeClick = false) {
    const drag = state.drag;
    if (!drag) return;
    state.drag = null;
    if (!nativeClick) suppressCompatibilityClickUntil = window.performance.now() + 450;
    lowerTile(drag.button);
    if (drag.button.hasPointerCapture?.(drag.pointer)) drag.button.releasePointerCapture(drag.pointer);
    if (drag.moved) {
      if (!keepSelection) state.selected = drag.previous;
      state.hover = null;
      setMatch(state, state.selected == null ? null : kindOf(state.selected));
    }
  }

  function update(view, settings = {}) {
    if (destroyed || !view?.players?.length) return;
    const previous = state.view;
    if (previous?.seat === view.seat && view.event?.serial < previous.event?.serial) return;
    const previousId = previous && signature(previous);
    const nextId = signature(view);
    const changed = previousId !== nextId;
    const newlyDiscarded = previous && view.lastDiscard && (view.lastDiscard.tile !== previous.lastDiscard?.tile || view.lastDiscard.seat !== previous.lastDiscard?.seat);
    let origin = state.actionLock?.origin;
    if (!origin && newlyDiscarded) {
      const last = view.lastDiscard;
      const source = elements.seats[actorPosition(previous, last.seat)].hand;
      const node = last.seat === previous.seat
        ? source.querySelector(`[data-hand-id="${last.tile}"]`)
        : last.tsumogiri ? source.lastElementChild : source.children[Math.floor(source.children.length / 2)];
      origin = rectOf(node);
    }
    if (changed) {
      clearLock(state);
      finishTouch();
      state.selected = null;
      state.hover = null;
      state.choice = null;
      state.riichiMode = false;
    }
    const participantChanged = previous && previous.seat !== view.seat;
    if (participantChanged) {
      state.hover = null;
      state.focusedTile = null;
    }
    state.view = view;
    if (changed || previous.furiten !== view.furiten) {
      state.furiten = furitenLabel(view);
      state.waits.clear();
      state.visibleTiles = null;
    }
    const previousTempo = tempo(state.settings);
    const previousMotion = state.motion;
    state.settings = {...defaults, ...settings};
    state.motion = !state.settings.reducedMotion && !motionQuery?.matches;
    if (!previous || previousTempo !== tempo(state.settings)) {
      table.style.setProperty('--ly-tempo', String(tempo(state.settings)));
    }
    if (participantChanged || (previousMotion && !state.motion) || (previous?.stage !== view.stage && ['result','end'].includes(view.stage))) {
      stopEffects(state);
    }
    state.groups = choiceGroups(view.actions || []);
    if (state.choice && state.groups[state.choice]?.length < 2) state.choice = null;
    if (!state.groups.riichi.length) state.riichiMode = false;

    const newEvent = previous?.event?.serial !== view.event?.serial;
    const newRound = !previous || previous.roundWind !== view.roundWind || previous.handNumber !== view.handNumber || previous.honba !== view.honba;
    const deal = Boolean(newEvent && newRound && view.event?.type === 'start');
    if (deal && previous) stopEffects(state);
    const selfDraw = view.players[view.seat]?.draw;
    const newSelfDraw = isTile(selfDraw) && selfDraw !== previous?.players[view.seat]?.draw;
    if (newEvent || participantChanged) {
      state.deal = deal;
      state.drawSeat = view.event?.type === 'draw' ? view.event.seat : newSelfDraw && !deal ? view.seat : null;
    }
    const focused = document.activeElement;
    const focusedHandOrAction = table.contains(focused) && (focused.dataset.type || focused.dataset.handId != null);
    const hadDialog = elements.result.firstElementChild;
    updateStage(state, {drawSeat:state.drawSeat, deal:state.deal});
    if (focusedHandOrAction && !focused.isConnected) state.focusedTile = null;
    renderControls(state);
    const dialog = resultMarkup(view, Boolean(callbacks.onRematch), Boolean(callbacks.onReplay && callbacks.hasReplay?.()));
    syncMarkup(elements.result, dialog);
    if (dialog) {
      if (!hadDialog && table.contains(focused)) restoreFocus = focused;
      if (!blocked() && (!hadDialog || (hadDialog.contains(focused) && !focused.isConnected))) {
        (elements.result.querySelector('button, summary') || elements.result.firstElementChild).focus({preventScroll:true});
      }
    } else if (hadDialog && !blocked()) {
      const target = restoreFocus?.isConnected ? restoreFocus : table;
      target.focus({preventScroll:true});
      restoreFocus = null;
    } else if (focusedHandOrAction && !focused.isConnected && !blocked()) {
      (elements.actions.querySelector('button') || table).focus({preventScroll:true});
    }
    setMatch(state, changed ? null : state.matchKind, true);
    animateEvents(state, participantChanged ? null : previous, origin, deal);
  }

  function submit(action, origin, clicked = false) {
    if (!action || state.actionLock || !callbacks.onAction) return false;
    const handButton = isTile(action.tile) ? elements.seats[0].hand.querySelector(`[data-hand-id="${action.tile}"]`) : null;
    const token = {tile:action.tile, origin:origin || rectOf(handButton?.firstElementChild), serial:state.view.event?.serial};
    if (clicked) lastClickAction = token;
    state.actionLock = token;
    finishTouch();
    state.selected = null;
    setMatch(state, null);
    if (action.type === 'pass') sound(state, 'pass');
    refreshHand(state);
    const unlock = () => {
      if (lastClickAction === token) lastClickAction = null;
      if (destroyed || state.actionLock !== token) return;
      clearLock(state);
      refreshHand(state);
    };
    state.unlockTimer = setTimeout(unlock, 1600);
    try {
      const pending = callbacks.onAction(action);
      if (pending === false) unlock();
      if (pending?.then) Promise.resolve(pending).then(value => { if (value === false) unlock(); }, unlock);
    } catch (error) {
      unlock();
      callbacks.onError?.(error);
    }
    return true;
  }

  function offeredTile(id) {
    return (state.view?.actions || []).find(action => action.type === (state.riichiMode ? 'riichi' : 'discard') && action.tile === id);
  }

  function chooseTile(id, confirm = false, touch = false, origin = null, clicked = false) {
    const action = offeredTile(id);
    if (!action || state.actionLock) return;
    const twoClick = touch || state.settings.twoClick;
    if (!confirm && twoClick && state.selected !== id) {
      state.selected = id;
      refreshHand(state);
      setMatch(state, kindOf(id));
      sound(state, 'select');
      return;
    }
    if (touch && !confirm && state.selected === id) haptic(state, 9);
    submit(action, origin, clicked);
  }

  function handleAction(type, option, focus = false, clicked = false) {
    if (state.actionLock) return;
    if (type === 'back') {
      const original = state.riichiMode ? 'riichi' : state.choice;
      state.choice = null;
      state.riichiMode = false;
      state.selected = null;
      refreshHand(state);
      setMatch(state, null);
      if (original && focus) elements.actions.querySelector(`[data-type="${original}"]`)?.focus({preventScroll:true});
      return;
    }
    if (type === 'next') {
      submit(state.view.actions.find(action => action.type === 'next'), null, clicked);
      return;
    }
    const group = state.groups[type] || [];
    if (!group.length) return;
    if (type === 'riichi') {
      state.riichiMode = true;
      state.choice = null;
      state.selected = null;
      refreshHand(state);
      if (focus) elements.seats[0].hand.querySelector('.ly-riichi-candidate')?.focus({preventScroll:true});
      sound(state, 'select');
    } else if (option != null) {
      submit(group[Number(option)], null, clicked);
    } else if (group.length > 1) {
      state.choice = type;
      renderControls(state);
      if (focus) elements.actions.querySelector('[data-option="0"]')?.focus({preventScroll:true});
      sound(state, 'select');
    } else {
      submit(group[0], null, clicked);
    }
  }

  function onClick(event) {
    const button = event.target.closest('button');
    if (!state.view || !button || !table.contains(button) || blocked(button)) return;
    const {handId:id, type, option, command} = button.dataset;
    const clicked = event.detail > 0;
    if (clicked && window.performance.now() < suppressCompatibilityClickUntil) return;
    if (state.actionLock && (id != null || type)) return;
    if (state.drag && (!state.drag.mouse || state.drag.moved || !clicked)) return;
    // Only an actual submission can carry a multi-click into a new event.
    // Selecting a tile, opening a choice or retrying a rejection stays immediate.
    if (event.detail > 1 && lastClickAction && lastClickAction.serial !== state.view.event?.serial && (id != null || type)) return;
    lastClickAction = null;
    if (id != null) {
      if (event.pointerType === 'touch' || event.pointerType === 'pen' || event.sourceCapabilities?.firesTouchEvents) return;
      chooseTile(Number(id), !clicked, false, null, clicked);
      return;
    }
    if (type) handleAction(type, option, !clicked || document.activeElement === button, clicked);
    if (command === 'menu') callbacks.onMenu?.();
    if (command === 'rules') callbacks.onRules?.();
    if (command === 'sound') callbacks.onSound?.();
    if (command === 'speed') callbacks.onSpeed?.();
    if (command === 'calls') callbacks.onCalls?.();
    if (command === 'rematch' && state.view.stage === 'end') callbacks.onRematch?.();
    if (command === 'replay' && (state.view.stage === 'result' || state.view.stage === 'end')) callbacks.onReplay?.();
    if (command === 'exit') (callbacks.onExit || callbacks.onMenu)?.();
  }

  function onOver(event) {
    if (event.pointerType === 'touch' || state.drag || blocked(event.target) || !state.view) return;
    const target = event.target.closest('.ly-tile[data-kind]');
    const handButton = event.target.closest('[data-hand-id]');
    const next = handButton ? Number(handButton.dataset.handId) : null;
    if (state.hover !== next) {
      state.hover = next;
      renderControls(state);
    }
    setMatch(state, target ? Number(target.dataset.kind) : handButton ? kindOf(next) : null);
  }

  function onLeave() {
    state.light.reset();
    if (state.drag) return;
    state.hover = null;
    if (state.view) renderControls(state);
    const id = state.selected ?? state.focusedTile;
    setMatch(state, id == null ? null : kindOf(id));
  }

  function onFocus(event) {
    if (!state.view || blocked(event.target)) return;
    const id = event.target.dataset.handId;
    state.focusedTile = id == null ? null : Number(id);
    if (state.focusedTile != null) state.hover = null;
    renderControls(state);
    setMatch(state, state.focusedTile == null ? null : kindOf(state.focusedTile));
  }

  function onBlur(event) {
    if (event.target.dataset.handId == null) return;
    state.focusedTile = null;
    if (!table.contains(event.relatedTarget)) state.hover = null;
    setMatch(state, state.hover == null ? null : kindOf(state.hover));
    renderControls(state);
  }

  function onTouchStart(event) {
    if (!event.isPrimary || event.button !== 0 || state.drag || blocked(event.target)) return;
    suppressCompatibilityClickUntil = 0;
    if (state.motion && stage.contains(event.target)) state.light.move(event);
    const button = event.target.closest('[data-hand-id]');
    if (!button) return;
    const id = Number(button.dataset.handId);
    if (!offeredTile(id) || state.actionLock) {
      suppressCompatibilityClickUntil = window.performance.now() + 450;
      return;
    }
    const mouse = event.pointerType === 'mouse';
    if (!mouse) event.preventDefault();
    state.hover = null;
    state.focusedTile = null;
    state.drag = {pointer:event.pointerId, id, button, startX:event.clientX, startY:event.clientY,
      mouse, touch:event.pointerType === 'touch', previous:state.selected, moved:false, scrubbing:false, confirmed:false, thresholdBuzzed:false};
    // Document listeners also cover browsers where capture is unavailable.
    try { button.setPointerCapture?.(event.pointerId); } catch {}
  }

  function inBounds(x, y, rect, above = 0, below = 0) {
    return x >= rect.left && x < rect.left + rect.width &&
      y >= rect.top - above && y <= rect.top + rect.height + below;
  }

  function previewSweep(drag, event) {
    const slot = drag.slots.find(({rect}) =>
      inBounds(event.clientX, event.clientY, rect, rect.height, rect.height * .5));
    const id = slot && offeredTile(slot.id) ? slot.id : null;
    if (state.hover === id && state.selected === id) return;
    // Only the old and new selections change as the finger crosses each face.
    for (const item of drag.slots) {
      if (item.id !== state.selected && item.id !== id) continue;
      item.button.classList.toggle('ly-selected', item.id === id);
      item.button.setAttribute('aria-pressed', String(item.id === id));
    }
    state.selected = state.hover = id;
    renderControls(state);
    setMatch(state, id == null ? null : kindOf(id));
  }

  function trackDrag(drag, event) {
    const x = event.clientX - drag.startX;
    const y = event.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(x, y) <= 6) return;
      // Read resting hit boxes once, before the tile starts following the pointer.
      drag.bounds = rectOf(stage);
      if (!drag.mouse) drag.slots = Array.from(elements.seats[0].hand.children, button =>
        ({button, id:Number(button.dataset.handId), rect:rectOf(button)}));
      drag.moved = true;
    }
    // Once a sideways sweep starts, even a later upward curve can only select.
    if (!drag.scrubbing && Math.abs(x) >= 12 && Math.abs(x) >= Math.abs(y)) {
      drag.scrubbing = true;
      drag.confirmed = false;
      lowerTile(drag.button);
    }
    if (drag.scrubbing) {
      if (!drag.mouse) previewSweep(drag, event);
      return;
    }
    if (state.hover !== drag.id) {
      state.selected = null;
      state.hover = drag.id;
      if (drag.previous != null) refreshHand(state);
      else renderControls(state);
      setMatch(state, kindOf(drag.id));
    }
    const inside = !drag.bounds.width || inBounds(event.clientX, event.clientY, drag.bounds);
    const confirmed = inside && y <= -33 && -y > Math.abs(x);
    if (confirmed && !drag.confirmed && drag.touch && !drag.thresholdBuzzed) {
      drag.thresholdBuzzed = true;
      haptic(state, 6);
    }
    drag.confirmed = confirmed;
    drag.button.classList.add('ly-dragging');
    drag.button.style.setProperty('--lift-x', `${Math.round(x)}px`);
    drag.button.style.setProperty('--lift-y', `${Math.min(0, Math.round(y))}px`);
    drag.button.classList.toggle('ly-lit-drag', drag.confirmed);
  }

  function onTouchMove(event) {
    if (state.motion && event.isPrimary !== false && stage.contains(event.target) && !blocked(event.target)) state.light.move(event);
    const drag = state.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    if (blocked(drag.button)) return cancelInput();
    trackDrag(drag, event);
  }

  function onTouchEnd(event) {
    const drag = state.drag;
    if (!drag || drag.pointer !== event.pointerId) {
      if (!drag && event.pointerType !== 'mouse' && table.contains(event.target)) state.light.reset();
      return;
    }
    const released = event.type === 'pointerup' && !blocked(drag.button) && table.contains(event.target);
    if (released) trackDrag(drag, event);
    const tap = released && !drag.moved;
    const confirm = released && drag.confirmed;
    const select = released && drag.scrubbing && !drag.mouse && state.selected != null;
    const origin = confirm && state.motion ? rectOf(drag.button.firstElementChild) : null;
    if (!drag.mouse || !tap) state.light.reset();
    finishTouch(select, tap && drag.mouse);
    if (confirm || (tap && !drag.mouse)) chooseTile(drag.id, confirm, true, origin);
    else if (select) {
      renderControls(state);
      sound(state, 'select');
    } else if (!tap) refreshHand(state);
  }

  function cancelInput() {
    state.light.reset();
    const dragging = Boolean(state.drag);
    finishTouch();
    state.hover = state.focusedTile = null;
    setMatch(state, null);
    if (dragging) refreshHand(state);
    else if (state.view) renderControls(state);
  }

  function onVisibilityChange() {
    if (document.hidden) cancelInput();
  }

  function quickPassOrDraw() {
    if (state.riichiMode) return false;
    if (state.groups.pass?.length) return submit(state.groups.pass[0]);
    const draw = state.view?.players[state.view.seat]?.draw;
    return isTile(draw) && submit(offeredTile(draw));
  }

  function onContext(event) {
    if (!state.view || blocked(event.target)) return;
    if (event.pointerType === 'touch' || event.pointerType === 'pen' || event.sourceCapabilities?.firesTouchEvents || state.drag) {
      event.preventDefault();
      return;
    }
    if (event.button === 2 && quickPassOrDraw()) event.preventDefault();
  }

  function onKey(event) {
    if (!state.view || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const focused = document.activeElement;
    if (blocked()) return;
    if (event.repeat && (event.key === 'Enter' || event.key === ' ') && table.contains(focused)) {
      event.preventDefault();
      return;
    }
    if (elements.result.classList.contains('ly-result-open')) {
      if (event.key !== 'Tab') return;
      const stops = Array.from(elements.result.querySelectorAll('button:not([disabled]), summary'));
      if (!stops.length) {
        elements.result.firstElementChild?.focus({preventScroll:true});
        event.preventDefault();
        return;
      }
      const current = stops.indexOf(focused);
      const next = current < 0 ? (event.shiftKey ? stops.length - 1 : 0)
        : (current + (event.shiftKey ? stops.length - 1 : 1)) % stops.length;
      stops[next].focus({preventScroll:true});
      event.preventDefault();
      return;
    }
    if (focused && focused !== document.body && !table.contains(focused)) return;
    if (state.drag) {
      if (event.key === 'Escape') {
        state.light.reset();
        finishTouch();
        refreshHand(state);
        event.preventDefault();
      }
      return;
    }
    if (event.key === 'Escape') {
      if (event.repeat) return;
      if (state.choice || state.riichiMode || state.selected != null) {
        handleAction('back', null, true);
        event.preventDefault();
      } else if (state.groups.pass?.length && submit(state.groups.pass[0])) {
        event.preventDefault();
      }
    } else if (!event.repeat && event.key.toLowerCase() === 'd' && quickPassOrDraw()) {
      event.preventDefault();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      if (state.actionLock) return;
      const ids = Array.from(elements.seats[0].hand.querySelectorAll('[data-hand-id].ly-playable'));
      if (!ids.length) return;
      const current = ids.indexOf(focused);
      const next = current < 0 ? (event.key === 'ArrowLeft' ? ids.length - 1 : 0)
        : (current + (event.key === 'ArrowLeft' ? ids.length - 1 : 1)) % ids.length;
      ids[next].focus({preventScroll:true});
      event.preventDefault();
    }
  }

  const handlers = [
    [table,'click',onClick], [table,'pointerover',onOver], [table,'pointerleave',onLeave],
    [table,'pointerdown',onTouchStart], [document,'pointermove',onTouchMove], [document,'pointerup',onTouchEnd],
    [document,'pointercancel',onTouchEnd], [document,'lostpointercapture',onTouchEnd],
    [window,'blur',cancelInput], [document,'visibilitychange',onVisibilityChange],
    [stage,'contextmenu',onContext], [stage,'pointerleave',state.light.reset], [document,'keydown',onKey],
    [table,'focusin',onFocus], [table,'focusout',onBlur]
  ];
  if (motionQuery?.addEventListener) handlers.push([motionQuery,'change',onMotionChange]);
  else motionQuery?.addListener?.(onMotionChange);
  handlers.forEach(([target,event,handler]) => target.addEventListener(event, handler));
  return {
    update,
    destroy() {
      destroyed = true;
      state.desk.destroy();
      finishTouch();
      clearLock(state);
      stopEffects(state);
      if (!motionQuery?.addEventListener) motionQuery?.removeListener?.(onMotionChange);
      handlers.forEach(([target,event,handler]) => target.removeEventListener(event, handler));
      table.remove();
    }
  };
}
