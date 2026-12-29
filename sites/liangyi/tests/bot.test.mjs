import assert from 'node:assert/strict';
import test from 'node:test';
import { BOT_NAMES, chooseBotAction } from '../dist/core/bot.js';
import { newGame, viewFor } from '../dist/core/game.js';
import { kind, red } from '../dist/core/tiles.js';
import { experiment } from '../training/simulate.mjs';

function position(notation, { river = '', claim = '', options } = {}) {
  const used = new Set();
  function take(text) {
    return [...text.matchAll(/([0-9]+)([mpsz])/g)].flatMap(([, digits, suit]) => [...digits].map(digit => {
      const tile = 'mpsz'.indexOf(suit) * 9 + (digit === '0' ? 4 : Number(digit) - 1);
      const id = [1, 2, 3, 0].map(copy => tile * 4 + copy).find(id => !used.has(id) && (digit !== '0' || red(id)));
      assert.notEqual(id, undefined, `No copy available for ${digit}${suit}`);
      used.add(id);
      return id;
    }));
  }
  const hand = take(notation);
  const draw = claim ? null : hand.at(-1);
  const called = take(claim)[0];
  const ownRiver = take(river).map(tile => ({ tile, tsumogiri: false, riichi: false, calledBy: null }));
  return {
    stage: claim ? 'claim' : 'turn', seat: 0, dealer: 2, length: 'east', handNumber: 3,
    remaining: 34, roundWind: 27, doraIndicators: take('2p'),
    claim: claim ? { seat: 3, tile: called, type: 'discard' } : null,
    actions: options ? options(hand, called) : hand.map(tile => ({ type: 'discard', tile })),
    players: [0, 1, 2, 3].map(seat => ({ points: 25000, hand: seat ? null : hand, draw: seat ? null : draw,
      melds: [], riichi: false, discards: seat ? (seat === 3 && claim ? [{ tile: called, calledBy: null }] : []) : ownRiver })),
  };
}

const personas = Object.keys(BOT_NAMES).map(Number);

function policyActions(view) {
  return personas.map(persona => {
    const selected = chooseBotAction(view, persona);
    assert.ok(view.actions.includes(selected));
    return selected;
  });
}

test('bots return legal choices from a masked view without changing it', () => {
  const state = newGame({ seed: 'masked-v1', dealer: 2 });
  const view = viewFor(state, 2);
  const snapshot = JSON.stringify(view);
  assert.equal(view.players[0].hand, null);
  assert.equal(view.players[1].hand, null);
  assert.equal(view.players[3].hand, null);
  assert.equal(Object.hasOwn(view, 'wall'), false);
  assert.equal(Object.hasOwn(view, 'dead'), false);
  const before = policyActions(view);
  state.wall.reverse();
  const again = viewFor(state, 2);
  assert.deepEqual(policyActions(again), before);
  assert.equal(JSON.stringify(view), snapshot);
  assert.equal(chooseBotAction(viewFor(state)), null);
});

test('bots take a legal tsumo, ron, or exhaustive tenpai reveal immediately', () => {
  for (const [good, fallback] of [['tsumo', 'discard'], ['ron', 'pass'], ['tenpai', 'noten']]) {
    const view = { actions: [{ type: fallback }, { type: good }] };
    for (const action of policyActions(view)) assert.equal(action.type, good);
  }
});

test('bots preserve red five when both discard faces make the same shape', () => {
  const view = position('023455m12p89s1234z', {
    options: hand => hand.filter(id => kind(id) === 4).map(tile => ({ type: 'discard', tile })),
  });
  for (const action of policyActions(view)) assert.equal(red(action.tile), false);
});

test('bots prefer a live riichi wait and avoid locking the same wait in furiten', () => {
  const hand = '23m456678p34588s9m';
  function options(ids) {
    const tile = ids.at(-1);
    return [{ type: 'discard', tile }, { type: 'riichi', tile }];
  }
  for (const action of policyActions(position(hand, { options }))) assert.equal(action.type, 'riichi');
  for (const action of policyActions(position(hand, { options, river: '1m' }))) assert.equal(action.type, 'discard');
});

test('bots call a useful dragon pon and pass a speculative yaku-less chi', () => {
  const hand = '12389m4478p12s55z';
  const dragon = position(hand, { claim: '5z', options: (ids, call) => [
    { type: 'pon', tiles: ids.filter(tile => kind(tile) === kind(call)) }, { type: 'pass' },
  ] });
  const speculative = position(hand, { claim: '7m', options: (ids, call) => [
    { type: 'chi', tiles: ids.filter(tile => [kind(call) + 1, kind(call) + 2].includes(kind(tile))) }, { type: 'pass' },
  ] });
  for (const action of policyActions(dragon)) assert.equal(action.type, 'pon');
  for (const action of policyActions(speculative)) assert.equal(action.type, 'pass');
});

test('bots recognize an open ready hand with 两仪和', () => {
  const view = position('45567m345567p56z', { claim: '3m', options: ids => {
    const [four] = ids.filter(tile => kind(tile) === 3);
    const [five] = ids.filter(tile => kind(tile) === 4);
    return [{ type: 'chi', tiles: [four, five] }, { type: 'pass' }];
  } });
  for (const action of policyActions(view)) assert.equal(action.type, 'chi');
});

test('the defensive bot credits a riichi player’s own prior discard', () => {
  const state = newGame({ seed: 0, dealer: 0 });
  const view = viewFor(state, 0);
  view.remaining = 23;
  const safe = view.actions.find(action => action.type === 'discard' && kind(action.tile) === 28);
  const risky = view.actions.find(action => action.type === 'discard' && kind(action.tile) === 18);
  assert.ok(safe && risky);
  view.actions = [safe, risky];
  assert.equal(chooseBotAction(view, 3), risky);
  const safeCopy = [112, 113, 114, 115].find(id => id !== safe.tile && !view.doraIndicators.includes(id));
  view.players[1].riichi = true;
  view.players[1].discards = [{ tile: safeCopy, tsumogiri: false, riichi: true, calledBy: null }];
  assert.equal(chooseBotAction(view, 3), safe);
});

test('mixed bots finish a seeded East match through the public engine', () => {
  const result = experiment({ count: 1, prefix: 'bot-test-east', length: 'east',
    policyFor: role => view => chooseBotAction(view, 1 + role % 3) });
  assert.equal(result.matches, 1);
  assert.ok(result.hands >= 4);
  assert.equal(result.hands, result.wins + result.draws + result.aborts);
  assert.ok(result.wins >= 1);
  assert.ok(result.seats.every(seat => seat.actions > 0));
});
