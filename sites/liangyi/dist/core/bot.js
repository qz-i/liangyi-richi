import { scoreHand } from './score.js';
import { ORPHANS, shanten, waits } from './shapes.js';
import { doraKind, kind, red } from './tiles.js';
import { BOT_WEIGHTS, TRAINED_WEIGHTS } from './weights.js';

export const BOT_NAMES = Object.freeze({ 1: '云鹤', 2: '小栗', 3: '墨夜' });

const STYLES = {
  1: {},
  2: { progress: 1.05, acceptance: 1.13, value: 0.88, danger: 0.73,
    opening: 0.64, call: 1.28, riichi: 1.2, kan: 1.22 },
  3: { progress: 0.96, acceptance: 1.00, value: 1.12, danger: 1.42,
    opening: 1.27, call: 0.84, riichi: 0.73, kan: 0.72 },
};
const OUTSIDE = new Set(ORPHANS);
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const hasYaku = (tile, context) => tile >= 31 || tile === context.seatWind || tile === context.view.roundWind;

function countsOf(hand) {
  const counts = new Uint8Array(34);
  for (const tile of hand) counts[kind(tile)]++;
  return counts;
}

function visibleTiles(view) {
  const visible = new Uint8Array(136);
  for (const player of view.players) {
    for (const tile of player.hand ?? []) visible[tile] = 1;
    for (const meld of player.melds) {
      for (const tile of meld.tiles) visible[tile] = 1;
    }
    for (const { tile } of player.discards) visible[tile] = 1;
  }
  for (const tile of view.doraIndicators) visible[tile] = 1;
  if (view.claim?.type === 'kakan') visible[view.claim.tile] = 1;
  return visible;
}

function inferThreats(view, visible, dora) {
  const danger = new Float64Array(34);
  const own = countsOf(view.players[view.seat].hand);
  for (const [seat, opponent] of view.players.entries()) {
    if (seat === view.seat) continue;
    const exposed = opponent.melds.filter(meld => meld.type !== 'ankan');
    const openSuits = new Uint8Array(3);
    let publicValue = 0;
    for (const meld of exposed) {
      for (const id of meld.tiles) {
        const tile = kind(id);
        if (tile < 27) openSuits[Math.floor(tile / 9)]++;
        publicValue += dora[tile] + Number(red(id));
      }
    }
    const suit = openSuits.findIndex(count => count > 0);
    const flush = exposed.length >= 2 && suit >= 0 && openSuits.filter(Boolean).length === 1
      && opponent.discards.filter(({ tile }) => kind(tile) < 27 && Math.floor(kind(tile) / 9) !== suit).length >= 4;
    const pressure = opponent.riichi ? 0.96 + opponent.discards.length * 0.009
      : [0.07, 0.12, 0.33, 0.55, 0.84][exposed.length] + (20 - Math.min(view.remaining, 20)) * 0.006;
    const river = new Uint8Array(34);
    for (const discard of opponent.discards) river[kind(discard.tile)] = 1;
    for (let tile = 0; tile < 34; tile++) {
      if (river[tile]) continue;
      const unavailableForWait = visible[tile] - 1;
      let risk;
      if (tile >= 27) {
        risk = [0.43, 0.32, 0.15, 0.045][Math.max(0, unavailableForWait)];
      } else {
        const rank = tile % 9;
        // Count surviving two-sided waits around this discard. Robbing a kan
        // and single-tile waits mean even fully blocked sequences carry risk.
        const low = rank >= 3 && visible[tile - 1] < 4 && visible[tile - 2] < 4;
        const high = rank <= 5 && visible[tile + 1] < 4 && visible[tile + 2] < 4;
        const lowSuji = rank >= 3 && river[tile - 3];
        const highSuji = rank <= 5 && river[tile + 3];
        const canWaitFromLow = low && !lowSuji;
        const canWaitFromHigh = high && !highSuji;
        const inside = rank > 0 && rank < 8 && visible[tile - 1] < 4 && visible[tile + 1] < 4;
        const edgeWait = (rank === 2 && visible[tile - 1] < 4 && visible[tile - 2] < 4) ||
          (rank === 6 && visible[tile + 1] < 4 && visible[tile + 2] < 4);
        risk = 0.105 + 0.12 * Number(inside) + 0.10 * Number(edgeWait) +
          0.24 * (Number(canWaitFromLow) + Number(canWaitFromHigh));
        risk += Math.max(0, 2 - unavailableForWait) * (rank === 0 || rank === 8 ? 0.07 : 0.035);
        if (rank === 0 || rank === 8) risk *= 0.83;
        else if (rank === 1 || rank === 7) risk *= 0.9;
      }
      if (own[tile] >= 3 && tile < 27) risk *= 0.93;
      if (flush) risk *= tile >= 27 || Math.floor(tile / 9) === suit ? 1.38 : 0.36;
      risk *= 1 + 0.14 * dora[tile] + 0.04 * publicValue;
      danger[tile] += pressure * risk * (seat === view.dealer ? 1.2 : 1);
    }
  }
  return danger;
}

function makeContext(view) {
  const player = view.players[view.seat];
  const visible = visibleTiles(view);
  const seen = new Uint8Array(34);
  for (let id = 0; id < 136; id++) {
    if (visible[id]) seen[kind(id)]++;
  }
  const available = seen.map(count => 4 - count);
  const representative = new Int16Array(34).fill(-1);
  for (let id = 0; id < 136; id++) {
    if (visible[id]) continue;
    const tile = kind(id);
    if (representative[tile] === -1 || red(representative[tile])) representative[tile] = id;
  }
  const dora = countsOf(view.doraIndicators.map(indicator => doraKind(indicator) * 4));
  const opponentPoints = view.players.filter((_, seat) => seat !== view.seat).map(other => other.points);
  const lateMatch = view.length === 'single' || (view.handNumber >= 3 &&
    (view.length === 'east' || view.roundWind !== 27));
  const lead = player.points - Math.max(...opponentPoints);
  return {
    view, player, available, representative, dora,
    danger: inferThreats(view, seen, dora),
    seatWind: 27 + (view.seat - view.dealer + 4) % 4,
    river: new Set(player.discards.map(discard => kind(discard.tile))),
    livePush: lateMatch ? clamp(1 - lead / 35000, 0.64, 1.38) : 1,
  };
}

function isClosed(melds) {
  return melds.every(meld => meld.type === 'ankan');
}

function connectedness(counts, context) {
  let sum = 0;
  for (let tile = 0; tile < 34; tile++) {
    if (!counts[tile]) continue;
    const copies = counts[tile];
    const unseen = context.available[tile];
    if (tile >= 27) {
      if (copies >= 3) sum += hasYaku(tile, context) ? 1.9 : 1.45;
      else if (copies === 2) sum += 0.64 + (hasYaku(tile, context) ? 0.47 + unseen * 0.20 : 0);
      else if (hasYaku(tile, context)) sum += unseen * 0.15;
      continue;
    }
    const rank = tile % 9;
    if (copies >= 2) sum += 0.65 + unseen * 0.07;
    if (copies >= 3) sum += 0.63;
    if (rank > 0 && rank < 8) sum += 0.09;
    if (rank < 8 && counts[tile + 1]) {
      const outside = (rank > 0 ? context.available[tile - 1] : 0) +
        (rank < 7 ? context.available[tile + 2] : 0);
      sum += 0.38 + 0.095 * outside;
    }
    if (rank < 7 && counts[tile + 2]) sum += 0.21 + 0.06 * context.available[tile + 1];
    if (rank < 7 && counts[tile + 1] && counts[tile + 2]) sum += 0.58;
  }
  return sum;
}

function valueRoutes(counts, melds, context) {
  let knownYaku = 0;
  let pairYaku = 0;
  let triples = 0;
  let pairs = 0;
  let outsideConcealed = 0;
  let outsideMeld = false;
  const suitCounts = [0, 0, 0];
  const combined = counts.slice();
  const hasChi = melds.some(meld => meld.type === 'chi');
  for (const meld of melds) {
    const tile = kind(meld.tiles[0]);
    if (meld.type !== 'chi' && hasYaku(tile, context)) {
      knownYaku += tile === context.seatWind && tile === context.view.roundWind ? 2 : 1;
    }
    for (const id of meld.tiles.slice(0, 3)) {
      const tile = kind(id);
      if (OUTSIDE.has(tile)) outsideMeld = true;
      combined[tile]++;
    }
  }
  for (let tile = 0; tile < 34; tile++) {
    const copies = counts[tile];
    if (tile < 27) suitCounts[Math.floor(tile / 9)] += combined[tile];
    if (OUTSIDE.has(tile)) outsideConcealed += copies;
    if (copies >= 2) {
      if (copies >= 3) triples++;
      else pairs++;
      if (hasYaku(tile, context)) {
        if (copies >= 3) knownYaku += tile === context.seatWind && tile === context.view.roundWind ? 2 : 1;
        else pairYaku = Math.max(pairYaku, context.available[tile] * 0.26);
      }
    }
  }
  const totalSuited = suitCounts[0] + suitCounts[1] + suitCounts[2];
  const mainSuit = suitCounts.indexOf(Math.max(...suitCounts));
  const outsideSuitMeld = melds.some(meld => meld.tiles.some(id => kind(id) < 27 && Math.floor(kind(id) / 9) !== mainSuit));
  const mixedSuits = totalSuited - suitCounts[mainSuit];
  const flush = outsideSuitMeld || suitCounts[mainSuit] < 6 ? 0 : clamp(1.0 - mixedSuits * 0.25, 0, 1);
  const tanyao = outsideMeld ? 0 : clamp(1.0 - outsideConcealed * 0.31, 0, 1);
  const triplets = hasChi ? 0 : clamp((melds.length + triples + pairs * 0.65 - 2) * 0.42, 0, 1);
  let mirrorGap = 0;
  for (const start of [0, 9, 18]) {
    for (let rank = 0; rank < 4; rank++) mirrorGap += Math.abs(combined[start + rank] - combined[start + 8 - rank]);
  }
  mirrorGap += Math.abs(combined[27] - combined[29]) + Math.abs(combined[28] - combined[30]) +
    Math.abs(combined[32] - combined[33]);
  const balanced = mirrorGap <= 3 ? 1 - 0.25 * mirrorGap : 0;
  const route = knownYaku ? 1 : Math.max(pairYaku, tanyao, flush, triplets * 0.75, balanced * 0.85);
  return { route, value: Math.min(2.25, knownYaku * 0.58 + pairYaku * 0.24 + flush * 0.37 +
    tanyao * 0.14 + triplets * 0.29 + balanced * 0.52) };
}

function estimateWaits(hand, melds, context, discarded, declare = false) {
  const waiting = waits(hand, melds);
  const furiten = waiting.some(tile => discarded === tile || context.river.has(tile));
  let structural = 0;
  let winTiles = 0;
  let ronTiles = 0;
  let score = 0;
  for (const tile of waiting) {
    const live = context.available[tile];
    if (!live) continue;
    structural += live;
    const id = context.representative[tile];
    const options = {
      hand: [...hand, id], melds, winTile: id, seatWind: context.seatWind,
      roundWind: context.view.roundWind, doraIndicators: context.view.doraIndicators,
      riichi: declare || context.player.riichi,
      doubleRiichi: declare && !context.player.discards.length &&
        context.view.players.every(player => !player.melds.length),
    };
    const ron = scoreHand(options);
    const tsumo = scoreHand({ ...options, tsumo: true });
    if (!ron && !tsumo) continue;
    winTiles += live;
    if (ron && !furiten) ronTiles += live;
    score += Math.max(ron?.base ?? 0, tsumo?.base ?? 0) * live;
  }
  return { structural, winTiles, ronTiles, furiten, base: winTiles ? score / winTiles : 0 };
}

function ukeire(hand, melds, distance, counts, context) {
  let total = 0;
  let distinct = 0;
  for (let tile = 0; tile < 34; tile++) {
    const live = context.available[tile];
    if (!live) continue;
    // A completely disconnected draw cannot improve a standard shape unless
    // it duplicates an existing tile. Keep all candidates for special hands.
    if (melds.length && !counts[tile] && (tile >= 27 ||
      !(tile % 9 >= 1 && counts[tile - 1]) && !(tile % 9 >= 2 && counts[tile - 2]) &&
      !(tile % 9 <= 7 && counts[tile + 1]) && !(tile % 9 <= 6 && counts[tile + 2]))) continue;
    const drawn = context.representative[tile];
    if (shanten([...hand, drawn], melds) < distance) {
      total += live;
      distinct++;
    }
  }
  return { total, distinct };
}

function evaluate(hand, melds, distance, context, weights, discarded, declare = false, detailed = true) {
  const closed = isClosed(melds);
  const counts = countsOf(hand);
  const routes = valueRoutes(counts, melds, context);
  let value = routes.value;
  for (const id of hand) value += (Math.min(2, counts[kind(id)]) === 1 ? 0.52 : 0.72) *
    (context.dora[kind(id)] + Number(red(id)));
  for (const meld of melds) {
    for (const id of meld.tiles) value += 0.7 * (context.dora[kind(id)] + Number(red(id)));
  }
  let ready = null;
  let acceptance = distance < 0 ? 1 : 0;
  let penalty = closed ? 0 : (1 - routes.route) * (distance <= 1 ? 2.55 : 1.6);
  if (distance === 0) {
    ready = estimateWaits(hand, melds, context, discarded, declare);
    acceptance = ready.winTiles * 0.55 + ready.ronTiles * 0.65;
    if (ready.base) value += Math.log2(1 + ready.base / 350) * 0.55;
    if (!ready.structural) penalty += 5.3;
    else if (!ready.winTiles) {
      penalty += 5.7;
      acceptance = ready.structural * 0.12;
    }
    if (ready.furiten && !ready.ronTiles) penalty += declare ? 2.2 : 0.5;
  } else if (distance > 0 && detailed) {
    const { total, distinct } = ukeire(hand, melds, distance, counts, context);
    acceptance = total + distinct * 0.35;
    if (!total) penalty += 1.1;
  }
  const shape = connectedness(counts, context);
  const defense = discarded === undefined ? 0 : context.danger[discarded];
  const urgency = distance < 1 ? 0.68 : 1 + distance * 0.19;
  const late = 1 + Math.max(0, 19 - context.view.remaining) * (distance > 0 ? 0.023 : 0.008);
  const dealerPush = context.view.seat === context.view.dealer ? 1.1 : 1;
  const defenseValue = weights.danger * defense * urgency * late /
    (context.livePush * dealerPush * (1 + 0.12 * value));
  const endPay = distance === 0 && context.view.remaining <= 5 ? (6 - context.view.remaining) * 0.60 : 0;
  const score = -distance * weights.progress + Math.log1p(acceptance) * weights.acceptance +
    shape * weights.shape + weights.value * value - penalty - defenseValue + endPay;
  return { score, ready, route: routes.route, distance, value };
}

function discardCandidates(hand, melds, legal, context, weights, includeRiichi = false) {
  const unique = new Map();
  let minDistance = Infinity;
  for (const action of legal) {
    if (action.type !== 'discard' && (!includeRiichi || action.type !== 'riichi')) continue;
    const tile = kind(action.tile);
    const key = `${action.type}/${tile}/${Number(red(action.tile))}`;
    const current = unique.get(key);
    if (current && action.tile !== context.player.draw) continue;
    const rest = hand.filter(id => id !== action.tile);
    const distance = shanten(rest, melds);
    minDistance = Math.min(minDistance, distance);
    unique.set(key, { action, hand: rest, tile, distance });
  }
  let best = null;
  for (const option of unique.values()) {
    const { action, hand, tile, distance } = option;
    const declare = action.type === 'riichi';
    const result = evaluate(hand, melds, distance, context, weights, tile, declare, distance <= minDistance + 1);
    if (declare) {
      if (!result.ready?.winTiles) continue;
      const remaining = context.view.remaining;
      const deposit = context.player.points < 1000 && context.livePush < 1.1 ? 0.75 : 0;
      result.score += weights.riichi * (remaining >= 8 ? 0.51 : (remaining - 7) * 0.24) - deposit;
      if (result.ready.ronTiles <= 1) result.score -= 0.85;
      else if (result.ready.ronTiles >= 4) result.score += 0.42;
      if (result.ready.furiten) result.score -= 0.75;
      result.score -= context.danger[tile] * (context.livePush < 0.85 ? 1.9 : 1.05);
    }
    if (action.tile === context.player.draw) result.score += 0.012;
    if (!best || result.score > best.score) best = { action, ...result };
  }
  return best;
}

function allowedAfterCall(type, called, tiles, hand) {
  const calledKind = kind(called);
  const forbidden = [calledKind];
  if (type === 'chi') {
    const sorted = tiles.map(kind).sort((a, b) => a - b);
    if (calledKind < sorted[0] && calledKind % 9 <= 5) forbidden.push(calledKind + 3);
    if (calledKind > sorted[1] && calledKind % 9 >= 3) forbidden.push(calledKind - 3);
  }
  return hand.filter(id => !forbidden.includes(kind(id))).map(tile => ({ type: 'discard', tile }));
}

function kanBonus(tile, weights) {
  return weights.kan * (OUTSIDE.has(tile) ? 1.12 : 0.68);
}

function evaluateCall(action, call, context, weights) {
  const { player } = context;
  const hand = player.hand.filter(id => !action.tiles.includes(id));
  const melds = [...player.melds, { type: action.type, tiles: [...action.tiles, call.tile],
    from: call.seat, called: call.tile }];
  if (action.type === 'minkan') {
    const distance = shanten(hand, melds);
    const result = evaluate(hand, melds, distance, context, weights);
    result.score += kanBonus(kind(call.tile), weights) + (context.view.remaining > 4 ? 0.25 : -0.35);
    return result;
  }
  return discardCandidates(hand, melds, allowedAfterCall(action.type, call.tile, action.tiles, hand), context, weights);
}

function chooseClaim(context, weights) {
  const { view, player } = context;
  const pass = view.actions.find(action => action.type === 'pass');
  const distance = shanten(player.hand, player.melds);
  const baseline = evaluate(player.hand, player.melds, distance, context, weights);
  const closed = isClosed(player.melds);
  const publicDefense = view.players.some((other, i) => i !== view.seat && other.riichi);
  let best = { action: pass, score: baseline.score };
  for (const action of view.actions) {
    if (!action.tiles) continue;
    const result = evaluateCall(action, view.claim, context, weights);
    if (!result || result.distance > baseline.distance) continue;
    if (result.distance === 0 && !result.ready?.winTiles) continue;
    if (result.distance > 0 && result.route < (closed ? 0.62 : 0.45)) continue;
    if (closed && result.distance === distance && result.distance > 0) continue;
    const openingCost = closed ? weights.opening * (1.14 + Math.min(3, result.distance) * 0.27) : 0.25;
    const tempo = weights.call * (result.distance <= 1 ? 0.52 : 0.30);
    const score = result.score - openingCost + tempo - (publicDefense && result.distance > 0 ? 1.25 : 0);
    if (score > best.score) best = { action, score };
  }
  return best.action;
}

function evaluateKan(action, context, weights, best) {
  const { view, player } = context;
  const tile = kind(action.tile ?? action.tiles[0]);
  const tiles = action.tiles ?? [action.tile];
  const hand = player.hand.filter(id => !tiles.includes(id));
  const melds = action.type === 'ankan'
    ? [...player.melds, { type: 'ankan', tiles, from: null, called: null }]
    : player.melds.map(meld => meld.type === 'pon' && kind(meld.tiles[0]) === tile
      ? { ...meld, type: 'kakan', tiles: [...meld.tiles, action.tile] } : meld);
  const distance = shanten(hand, melds);
  if (best && best.distance < distance) return null;
  const threat = view.players.some((other, i) => i !== view.seat && other.riichi);
  const result = evaluate(hand, melds, distance, context, weights, undefined, player.riichi);
  if (distance === 0 && !result.ready?.winTiles) return null;
  if (player.riichi && action.type === 'ankan' && !threat && view.remaining >= 4) {
    return { action, ...result, score: Math.max(best?.score ?? -Infinity, result.score) + 0.1 };
  }
  const robRisk = action.type === 'kakan' ? context.danger[tile] * weights.danger : 0;
  const restrict = threat ? 0.78 + distance * 0.55 : 0;
  const score = result.score + kanBonus(tile, weights) - robRisk - restrict +
    (view.remaining > 4 ? 0.30 : -0.25);
  return { action, ...result, score };
}

// The factory also lets the offline fitter try coefficient presets against a
// fixed opponent. Every call receives only a personalized game view.
export function createBotPolicy(baseWeights = BOT_WEIGHTS, persona = 1) {
  const style = STYLES[persona] ?? STYLES[1];
  const weights = Object.fromEntries(Object.entries(baseWeights).map(([key, value]) => [key, value * (style[key] ?? 1)]));
  return view => {
    const legal = view.actions;
    if (!legal.length) return null;
    if (legal.length === 1) return legal[0];
    const win = legal.find(action => action.type === 'tsumo' || action.type === 'ron');
    if (win) return win;
    const tenpai = legal.find(action => action.type === 'tenpai');
    if (tenpai) return tenpai;
    if (!view.players[view.seat]?.hand) return legal[0];
    const context = makeContext(view);
    if (view.stage === 'claim') return chooseClaim(context, weights) ?? legal[0];
    const { player } = context;
    let best = discardCandidates(player.hand, player.melds, legal, context, weights, true);
    for (const action of legal) {
      if (action.type !== 'ankan' && action.type !== 'kakan') continue;
      const result = evaluateKan(action, context, weights, best);
      if (result && (!best || result.score > best.score)) best = result;
    }
    const abort = legal.find(action => action.type === 'kyuushu');
    if (abort && (!best || best.distance >= 4)) {
      const own = countsOf(player.hand);
      const orphans = ORPHANS.filter(tile => own[tile] > 0);
      const missingDead = ORPHANS.some(tile => !own[tile] && !context.available[tile]);
      if (orphans.length < 10 || missingDead) return abort;
    }
    return best?.action ?? legal[0];
  };
}

const policies = Object.fromEntries(Object.keys(BOT_NAMES).map(persona =>
  [persona, createBotPolicy(TRAINED_WEIGHTS[persona] ?? BOT_WEIGHTS, persona)]));

export function chooseBotAction(view, persona = 1) {
  return (policies[persona] ?? policies[1])(view);
}
