import { kind, label } from '../core/tiles.js';
import { tileInventory } from '../core/shapes.js';
import { tile } from '../ui/tiles.js';

const pairs = [0, 9, 18].flatMap(start =>
  [0, 1, 2, 3].map(rank => [start + rank, start + 8 - rank])
).concat([[27, 29], [28, 30], [32, 33]]);
const pivots = [4, 13, 22, 31];

export function snapshotForBook(hand, melds, pendingKan) {
  if (!hand?.length || hand.length > 14 || !tileInventory(hand, melds)) return null;
  let concealed = [...hand];
  const declared = melds.map(meld => [...meld.tiles]);
  // During a robbing-a-kan claim the offered tile is still in the hand,
  // and the original pon has yet to be replaced in the game view.
  if (pendingKan !== undefined) {
    const index = melds.findIndex(meld => meld.type === 'pon' && kind(meld.tiles[0]) === kind(pendingKan));
    if (index === -1 || !concealed.includes(pendingKan)) return null;
    declared[index].push(pendingKan);
    concealed = concealed.filter(id => id !== pendingKan);
  }
  return {
    hand: concealed,
    melds: declared,
    closed: melds.every(meld => meld.type === 'ankan')
  };
}

const normalId = tileKind => tileKind * 4 + 1;

function counter(tileKind, count) {
  return `<span class="ly-book-live-counter">${tile(normalId(tileKind))}<span>${count} 张</span></span>`;
}

function pairRow([left, right], counts) {
  const difference = counts[left] - counts[right];
  const more = difference > 0 ? left : right;
  return `<li class="ly-book-live-pair"${difference ? ' data-unbalanced' : ''}>
    <div class="ly-book-live-faces">
      ${counter(left, counts[left])}
      <span class="ly-book-live-fold" aria-hidden="true"></span>
      ${counter(right, counts[right])}
    </div>
    <span class="ly-book-live-status">
      ${difference ? `待配平 · ${label(normalId(more))}多 ${Math.abs(difference)} 张` : '数量相等'}
    </span>
  </li>`;
}

export function renderHandSnapshot(doc, { hand, melds, closed }) {
  const counts = new Uint8Array(34);
  for (const id of hand) counts[kind(id)]++;
  for (const meld of melds) {
    // A declared kan contributes three tiles. All four undeclared tiles
    // still appear in the concealed hand and count individually above.
    for (const id of meld.slice(0, 3)) counts[kind(id)]++;
  }
  const present = pairs.filter(([left, right]) => counts[left] || counts[right]);
  const unbalanced = present.filter(([left, right]) => counts[left] !== counts[right]);
  const balanced = present.filter(([left, right]) => counts[left] === counts[right]);
  const presentPivots = pivots.filter(tileKind => counts[tileKind]);
  const details = doc.createElement('details');
  details.className = 'ly-book-live';
  details.innerHTML = `
    <summary tabindex="0">
      <span class="ly-book-live-title">用我的手牌看两仪和</span>
      <span class="ly-book-live-tally">${balanced.length} 组相等 · ${unbalanced.length} 组待配平</span>
    </summary>
    <div class="ly-book-live-body">
      <div class="ly-book-live-meta"><span>打开规则时的手牌</span><span>${closed ? '门前 4 翻' : '副露 3 翻'}</span></div>
      ${unbalanced.length ? '' : '<p class="ly-book-live-celebrate"><span aria-hidden="true">✧</span> 镜像数量已配平</p>'}
      ${present.length ? `<ul class="ly-book-live-pairs" role="list" aria-label="手牌镜像对照">
        ${[...unbalanced, ...balanced].map(pair => pairRow(pair, counts)).join('')}
      </ul>` : ''}
      ${presentPivots.length ? `<div class="ly-book-live-pivots"><strong>中枢 · 数量自由</strong>
        ${presentPivots.map(tileKind => counter(tileKind, counts[tileKind])).join('')}
      </div>` : ''}
      <p class="ly-book-live-note">赤五按五计，已声明的杠按三张计。数量配平后，还要凑成四副面子和一对雀头，或七对子。</p>
    </div>`;
  return details;
}
