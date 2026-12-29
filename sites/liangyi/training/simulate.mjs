import { performance } from 'node:perf_hooks';
import { act, newGame, viewFor } from '../dist/core/game.js';
import { shanten } from '../dist/core/shapes.js';
import { doraKind, kind, red } from '../dist/core/tiles.js';

export const REFERENCE_WEIGHTS = Object.freeze({
  progress: 6.4,
  acceptance: 1.35,
  shape: 0.31,
  value: 1.1,
  danger: 7.1,
  opening: 2.25,
  call: 1.0,
  riichi: 0.75,
  kan: 0.50,
});

// A deterministic opponent that advances exact shanten and preserves dora.
// It takes wins, claims only through guaranteed value honors, and uses riichi
// for any tenpai. It has no model of remaining copies or danger.
export function basicBot(view) {
  const { actions, players, seat } = view;
  if (!actions.length) return null;
  if (actions.length === 1) return actions[0];
  const mandatory = actions.find(action => ['ron', 'tsumo', 'tenpai'].includes(action.type));
  if (mandatory) return mandatory;
  const player = players[seat];
  if (view.stage === 'claim') {
    const tile = kind(view.claim.tile);
    const valueHonor = tile >= 31 || tile === view.roundWind || tile === 27 + (seat - view.dealer + 4) % 4;
    const honorAlreadyCalled = player.melds.some(meld => {
      const meldKind = kind(meld.tiles[0]);
      return meldKind >= 31 || meldKind === view.roundWind || meldKind === 27 + (seat - view.dealer + 4) % 4;
    });
    if (valueHonor || honorAlreadyCalled) {
      const before = shanten(player.hand, player.melds);
      for (const option of actions) {
        if (option.type !== 'pon') continue;
        const hand = player.hand.filter(id => !option.tiles.includes(id));
        const melds = [...player.melds, { type: 'pon', tiles: [...option.tiles, view.claim.tile] }];
        if (shanten(hand, melds) < before) return option;
      }
    }
    return actions.find(action => action.type === 'pass');
  }
  let best = actions[0];
  let bestScore = -Infinity;
  const dora = new Set(view.doraIndicators.map(doraKind));
  for (const action of actions) {
    if (!['discard', 'riichi'].includes(action.type)) continue;
    const hand = player.hand.filter(tile => tile !== action.tile);
    const tile = kind(action.tile);
    const score = -3 * shanten(hand, player.melds) - Number(red(action.tile)) * 0.5 -
      Number(dora.has(tile)) * 0.38 + Number(action.type === 'riichi') * 0.55 +
      Number(action.tile === player.draw) * 0.02;
    if (score > bestScore) {
      best = action;
      bestScore = score;
    }
  }
  return best;
}

function emptySeat() {
  return { wins: 0, dealIns: 0, declarations: 0, calls: 0, kans: 0, tenpai: 0, points: 0,
    firstPlaces: 0, rank: 0, actions: 0, times: [] };
}

const OPEN_CALLS = new Set(['pon', 'chi', 'minkan']);
const KANS = new Set(['minkan', 'ankan', 'kakan']);

export function playMatch({ seed, dealer, length = 'single', policies, stats, timed = false }) {
  const state = newGame({ seed, dealer, length });
  let hands = 0;
  let draws = 0;
  let aborts = 0;
  let ticks = 0;
  while (state.stage !== 'end') {
    if (++ticks > 25000) throw new Error(`Match exceeded action limit (${seed})`);
    const seats = state.stage === 'turn' ? [state.turn] : [0, 1, 2, 3];
    let advanced = false;
    for (const seat of seats) {
      const view = viewFor(state, seat);
      if (!view.actions.length) continue;
      const start = timed ? performance.now() : 0;
      const choice = policies[seat](view);
      if (timed && view.actions.length > 1) stats[seat].times.push(performance.now() - start);
      if (!view.actions.includes(choice)) throw new Error(`Policy did not return an offered action (${seed}, seat ${seat})`);
      stats[seat].actions++;
      if (choice.type === 'riichi') stats[seat].declarations++;
      if (OPEN_CALLS.has(choice.type)) stats[seat].calls++;
      if (KANS.has(choice.type)) stats[seat].kans++;
      act(state, seat, choice);
      advanced = true;
      if (state.stage === 'result') {
        hands++;
        if (state.result.type === 'exhaustive') draws++;
        if (state.result.type === 'kyuushu') aborts++;
        for (const [index, delta] of state.result.deltas.entries()) stats[index].points += delta;
        const paid = new Set();
        for (const winner of state.result.winners) {
          stats[winner.seat].wins++;
          if (winner.from !== null) paid.add(winner.from);
        }
        for (const discarder of paid) stats[discarder].dealIns++;
        for (const revealedSeat of state.result.tenpai) stats[revealedSeat].tenpai++;
        break;
      }
      if (view.stage === 'result') break;
    }
    if (!advanced) throw new Error(`No seat could act (${seed}, ${state.stage})`);
  }
  for (const entry of state.standings) {
    stats[entry.seat].rank += entry.rank;
    if (entry.rank === 1) stats[entry.seat].firstPlaces++;
  }
  return { hands, draws, aborts };
}

function percentile(sorted, p) {
  return sorted.length ? Number(sorted[Math.floor((sorted.length - 1) * p)].toFixed(2)) : null;
}

function summarize(row, totalHands, matches) {
  const times = row.times.sort((a, b) => a - b);
  return {
    wins: row.wins,
    dealIns: row.dealIns,
    declarations: row.declarations,
    calls: row.calls,
    kans: row.kans,
    tenpaiOnDraw: row.tenpai,
    pointDeltaPerHand: Math.round(row.points / totalHands),
    firstPlaces: row.firstPlaces,
    meanRank: Number((row.rank / matches).toFixed(2)),
    actions: row.actions,
    decisionCount: times.length,
    milliseconds: { p50: percentile(times, 0.50), p95: percentile(times, 0.95), p99: percentile(times, 0.99),
      max: percentile(times, 1) },
  };
}

export function experiment({ count, prefix, length = 'single', policyFor, timed = false }) {
  if (!Number.isSafeInteger(count) || count < 1) throw new RangeError('The match count must be a positive integer');
  const stats = Array.from({ length: 4 }, emptySeat);
  let hands = 0;
  let draws = 0;
  let aborts = 0;
  for (let i = 0; i < count; i++) {
    const start = i % 4;
    const dealer = Math.floor(i / 4) % 4;
    const rotated = [0, 1, 2, 3].map(seat => (seat - start + 4) % 4);
    const match = playMatch({ seed: `两仪-policy-${prefix}-${i}`, dealer, length, timed,
      policies: rotated.map(role => policyFor(role)), stats: rotated.map(role => stats[role]) });
    hands += match.hands;
    draws += match.draws;
    aborts += match.aborts;
  }
  return { matches: count, hands, wins: hands - draws - aborts, draws, aborts,
    seats: stats.map(row => summarize(row, hands, count)) };
}
