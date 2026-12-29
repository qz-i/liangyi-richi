import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, actions, act, viewFor } from '../dist/core/game.js';
import { kind, red } from '../dist/core/tiles.js';
import { exhaustiveDeltas, finalStandings, winDeltas } from '../dist/core/settlement.js';

const SEATS = [0, 1, 2, 3];

function fixture({ hands = {}, melds = {}, rivers = {}, seat = 0, draw, next = [], remaining = 8 } = {}) {
  const state = newGame({ seed: 'fixture', length: 'single' });
  const available = new Set(Array.from({ length: 136 }, (_, index) => index));
  function take(notation) {
    return [...notation.matchAll(/([0-9]+)([mpsz])/g)].flatMap(([, values, suit]) =>
      [...values].map(value => {
        const target = 'mpsz'.indexOf(suit) * 9 + (value === '0' ? 4 : Number(value) - 1);
        const candidates = [...available].filter(id => kind(id) === target && (value !== '0' || red(id)));
        const id = value === '0' ? candidates[0] : candidates.find(id => !red(id)) ?? candidates[0];
        assert.notEqual(id, undefined, `Unallocated tile ${value}${suit} in ${notation}`);
        available.delete(id);
        return id;
      }));
  }
  const drawn = draw === undefined ? null : take(draw)[0];
  const nextTiles = next.map(notation => take(notation)[0]).reverse();
  for (const playerSeat of SEATS) {
    const player = state.players[playerSeat];
    player.melds = (melds[playerSeat] ?? []).map(([type, notation, from = null]) => {
      const tiles = take(notation);
      return { type, tiles, from, called: from === null ? null : tiles[0] };
    });
    player.discards = take(rivers[playerSeat] ?? '').map(tile => ({
      tile, tsumogiri: false, riichi: false, calledBy: null,
    }));
    player.hand = take(hands[playerSeat] ?? '');
    player.draw = playerSeat === seat ? drawn : null;
    player.drawCount = 1;
  }
  for (const playerSeat of SEATS) {
    const player = state.players[playerSeat];
    const expected = 13 - player.melds.length * 3;
    assert.ok(player.hand.length <= expected);
    while (player.hand.length < expected) {
      const id = available.values().next().value;
      player.hand.push(id);
      available.delete(id);
    }
    if (player.draw !== null) player.hand.push(player.draw);
  }
  const left = [...available];
  state.dead = { rinshan: left.slice(0, 4), other: left.slice(4, 14) };
  state.doraIndicators = [state.dead.other[0]];
  state.wall = [...left.slice(14, 14 + remaining - nextTiles.length), ...nextTiles];
  state.turn = seat;
  state.turnSource = 'draw';
  state.uninterrupted = false;
  return state;
}

function choose(state, seat, type, condition = () => true) {
  const action = actions(state, seat).find(action => action.type === type && condition(action));
  assert.ok(action, `Expected ${type} for seat ${seat} during ${state.stage}: ${JSON.stringify(actions(state, seat))}`);
  act(state, seat, action);
}

function discardDraw(state) {
  return choose(state, state.turn, 'discard', ({ tile }) => tile === state.players[state.turn].draw);
}

function passClaims(state) {
  if (state.stage !== 'claim') return;
  for (const seat of SEATS) {
    if (actions(state, seat).some(action => action.type === 'pass')) choose(state, seat, 'pass');
  }
}

function declineTenpai(state) {
  if (state.stage !== 'draw') return;
  for (const seat of SEATS) {
    if (actions(state, seat).some(action => action.type === 'noten')) choose(state, seat, 'noten');
  }
}

function assertTileStock(state) {
  const tiles = [...state.wall, ...state.dead.rinshan, ...state.dead.other];
  assert.equal(state.dead.rinshan.length + state.dead.other.length, 14);
  for (const player of state.players) {
    tiles.push(...player.hand, ...player.melds.flatMap(meld => meld.tiles));
    tiles.push(...player.discards.filter(discard => discard.calledBy === null).map(discard => discard.tile));
  }
  if (state.result?.type === 'ron' && tiles.length === 135) {
    // A robbed added kan removes the tile from its owner's hand without creating a river entry.
    tiles.push(state.result.winners[0].tile);
  }
  assert.equal(tiles.length, 136);
  assert.equal(new Set(tiles).size, tiles.length);
  const accounted = state.players.reduce((total, player) => total + player.points, 0) + state.kyotaku * 1000;
  assert.ok(Math.abs(accounted - 100000) < 1e-7);
}

test('seeded matches and resumed JSON preserve the wall and views hide concealed information', () => {
  const original = newGame({ seed: '天和', dealer: 2 });
  const resumed = JSON.parse(JSON.stringify(original));
  assert.deepEqual(original, newGame({ seed: '天和', dealer: 2 }));
  assert.notDeepEqual(original.wall, newGame({ seed: '地和', dealer: 2 }).wall);
  const view = viewFor(original, 2);
  assert.equal(view.remaining, 69);
  assert.equal(view.handNumber, 1);
  assert.equal(view.players[2].hand.length, 14);
  assert.notEqual(view.players[2].draw, null);
  for (const seat of [0, 1, 3]) {
    assert.equal(view.players[seat].hand, null);
    assert.equal(view.players[seat].draw, null);
  }
  for (const key of ['wall', 'dead', 'random', 'handStartPoints']) assert.ok(!(key in view));
  assert.equal(viewFor(original).players[2].hand, null);
  view.players[2].hand.length = 0;
  assert.equal(original.players[2].hand.length, 14);
  assert.throws(() => act(original, 1, { type: 'discard', tile: resumed.players[2].draw }), RangeError);
  assert.deepEqual(original, resumed);
  discardDraw(original);
  discardDraw(resumed);
  passClaims(original);
  passClaims(resumed);
  assert.deepEqual(original, resumed);
  assertTileStock(original);
});

test('multiple ron beats a competing chi and nearest winner collects the entire deposit', () => {
  const state = fixture({
    hands: { 0: '234m456p789p123s6z', 1: '78m234p456s123z55z', 2: '123p456p789p123s9m',
      3: '234p234s678s789s9m' },
    draw: '9m',
  });
  state.players[2].riichi = true;
  state.players[3].riichi = true;
  state.kyotaku = 2;
  state.honba = 1;
  discardDraw(state);
  assert.deepEqual(viewFor(state, 0).pendingSeats, []);
  assert.deepEqual(viewFor(state, 2).pendingSeats, [2]);
  choose(state, 3, 'ron');
  choose(state, 1, 'chi');
  assert.equal(state.stage, 'claim');
  choose(state, 2, 'ron');
  assert.equal(state.result.type, 'ron');
  assert.deepEqual(state.result.winners.map(winner => winner.seat), [2, 3]);
  assert.equal(state.result.winners[0].from, 0);
  assert.equal(state.lastDiscard.calledBy, null);
  assert.equal(state.result.points[2] - 25000, Math.ceil(state.result.winners[0].score.base / 25) * 100 + 2300);
  assert.equal(state.result.points[3] - 25000, Math.ceil(state.result.winners[1].score.base / 25) * 100 + 300);
  assert.equal(state.players[1].melds.length, 0);
});

test('ron on the intended riichi discard does not charge and commit the declaration', () => {
  const state = fixture({
    hands: { 0: '123p456p789p123s9m', 1: '123m78m123s456s99p' },
    draw: '6m',
  });
  state.players[1].riichi = true;
  choose(state, 0, 'riichi', ({ tile }) => tile === state.players[0].draw);
  assert.equal(state.players[0].riichi, false);
  choose(state, 1, 'ron');
  passClaims(state);
  assert.equal(state.result.type, 'ron');
  assert.equal(state.players[0].riichi, false);
  assert.equal(state.players[0].discards[0].riichi, false);
  assert.equal(state.kyotaku, 0);
});

test('riichi with zero live draws and fewer than 1000 points succeeds and forces tenpai reveal', () => {
  const state = fixture({ hands: { 0: '123p456p789p123s9m' }, draw: '6m', remaining: 0 });
  state.players[0].points = 300;
  state.handStartPoints[0] = 300;
  choose(state, 0, 'riichi', ({ tile }) => tile === state.players[0].draw);
  passClaims(state);
  declineTenpai(state);
  assert.equal(state.result.type, 'exhaustive');
  assert.equal(state.result.tenpai.includes(0), true);
  assert.equal(state.players[0].riichi, true);
  assert.equal(state.players[0].discards[0].riichi, true);
  assert.equal(state.kyotaku, 1);
  assert.ok(state.result.revealed[0]);
  assert.equal(state.result.deltas[0], 2000);
});

test('kokushi can tsumo through permanent, temporary, and riichi furiten', () => {
  const state = fixture({ hands: { 0: '19m19p19s1234567z' }, rivers: { 0: '1m' }, draw: '9m' });
  Object.assign(state.players[0], { riichi: true, temporaryFuriten: true, riichiFuriten: true });
  choose(state, 0, 'tsumo');
  assert.equal(state.result.type, 'tsumo');
  assert.ok(state.result.winners[0].score.yakuman > 0);
});

test('a yaku-less shape completion creates temporary furiten until the next draw', () => {
  const state = fixture({ hands: { 2: '123p456p789s123s6m' }, draw: '6m', next: ['6m', '7z'] });
  discardDraw(state);
  assert.equal(actions(state, 2).some(action => action.type === 'ron'), false);
  passClaims(state);
  assert.equal(state.players[2].temporaryFuriten, true);
  assert.equal(state.turn, 1);
  discardDraw(state);
  passClaims(state);
  assert.equal(state.turn, 2);
  assert.equal(state.players[2].temporaryFuriten, false);
});

test('pon has priority over chi and ordinary and red contributions are independently selectable', () => {
  const state = fixture({
    hands: { 0: '234p456p789p123s6z', 1: '34m234p456s123z55z', 2: '055m789p789s123z6z' },
    draw: '5m',
  });
  discardDraw(state);
  const ponOptions = actions(state, 2).filter(action => action.type === 'pon');
  assert.equal(ponOptions.length, 2);
  assert.equal(ponOptions.filter(action => action.tiles.some(red)).length, 1);
  choose(state, 1, 'chi');
  choose(state, 2, 'pon', action => action.tiles.some(red));
  passClaims(state);
  assert.equal(state.turn, 2);
  assert.equal(state.players[1].melds.length, 0);
  assert.equal(state.players[2].melds[0].type, 'pon');
  assert.equal(state.lastDiscard.calledBy, 2);
  assert.equal(actions(state, 2).some(action => kind(action.tile) === 4), false);
});

test('chi disallows discarding the claimed tile and the alternative sequence endpoint', () => {
  const state = fixture({ hands: { 1: '3456m123p456s123z' }, draw: '3m' });
  state.players[1].temporaryFuriten = true;
  discardDraw(state);
  choose(state, 1, 'chi', action => action.tiles.map(kind).join(',') === '3,4');
  passClaims(state);
  assert.equal(state.turn, 1);
  const discards = actions(state, 1).map(action => kind(action.tile));
  assert.equal(discards.includes(2), false);
  assert.equal(discards.includes(5), false);
  assert.equal(state.players[1].temporaryFuriten, true);
});

test('riichi ankan preserves shape and draws from the dead wall without introducing dora', () => {
  const legal = fixture({ hands: { 0: '111234m234p678s9p' }, draw: '1m', remaining: 1 });
  legal.players[0].riichi = true;
  legal.players[0].ippatsu = true;
  const oldReplacement = legal.dead.rinshan.at(-1);
  const dora = legal.doraIndicators.slice();
  choose(legal, 0, 'ankan');
  assert.equal(legal.wall.length, 0);
  assert.equal(legal.players[0].draw, oldReplacement);
  assert.equal(legal.players[0].ippatsu, false);
  assert.deepEqual(legal.doraIndicators, dora);
  assert.equal(legal.dead.rinshan.length + legal.dead.other.length, 14);

  const illegal = fixture({ hands: { 0: '111222333m789p9s' }, draw: '1m' });
  illegal.players[0].riichi = true;
  assert.equal(actions(illegal, 0).some(action => action.type === 'ankan'), false);
});

test('added kan exposes the tile to chankan before it consumes a replacement tile', () => {
  const state = fixture({
    hands: { 0: '123p456p789s6z', 1: '78m123m123s456s99p' },
    melds: { 0: [['pon', '666m', 3]] },
    draw: '6m',
  });
  state.players[1].riichi = true;
  state.players[1].ippatsu = true;
  const liveCount = state.wall.length;
  choose(state, 0, 'kakan');
  assert.equal(viewFor(state, 1).claim.type, 'kakan');
  choose(state, 1, 'ron');
  passClaims(state);
  assert.equal(state.players[0].melds[0].type, 'pon');
  assert.equal(state.wall.length, liveCount);
  assert.equal(state.dead.rinshan.length, 4);
  assert.ok(state.result.winners[0].score.yaku.some(yaku => yaku.name === '抢杠'));
  assert.ok(state.result.winners[0].score.yaku.some(yaku => yaku.name === '一发'));
});

test('completing the third public dragon triplet assigns split ron pao to seat zero', () => {
  const state = fixture({
    hands: { 0: '123p456p789p123s9m', 1: '236m99p77z' },
    melds: { 1: [['pon', '555z', 2], ['pon', '666z', 3]] },
    draw: '7z',
    next: ['4m'],
  });
  discardDraw(state);
  choose(state, 1, 'pon');
  passClaims(state);
  choose(state, 1, 'discard', ({ tile }) => kind(tile) === 5);
  passClaims(state);
  assert.equal(state.turn, 2);
  discardDraw(state);
  choose(state, 1, 'ron');
  passClaims(state);
  assert.deepEqual(state.result.winners[0].liability, { seat: 0, yaku: '大三元', yakuman: 1 });
  assert.deepEqual(state.result.deltas, [-16000, 32000, -16000, 0]);
});

test('dealer alone can abort on nine distinct terminals and honors', () => {
  const hand = '19m19p19s1234567z';
  const dealer = fixture({ hands: { 0: hand }, draw: '2m' });
  dealer.uninterrupted = true;
  choose(dealer, 0, 'kyuushu');
  assert.equal(dealer.result.type, 'kyuushu');
  const other = fixture({ hands: { 1: hand }, seat: 1, draw: '2m' });
  other.uninterrupted = true;
  assert.equal(actions(other, 1).some(action => action.type === 'kyuushu'), false);
});

test('settlement covers double-yakuman liability, exhaustive draws, and shared rank awards', () => {
  const winners = [{ seat: 1, from: null, score: { base: 24000 }, liability: { seat: 2, yakuman: 2 } }];
  assert.deepEqual(winDeltas({ dealer: 0, honba: 2, kyotaku: 1 }, winners),
    [-16200, 97600, -72200, -8200]);
  assert.deepEqual(exhaustiveDeltas([0, 2, 3]), [1000, -3000, 1000, 1000]);
  const ranks = finalStandings([34000, 34000, 22000, 8000].map((points, seat) => ({
    points, name: String(seat),
  })), 2);
  assert.deepEqual(ranks.map(({ rank }) => rank), [1, 1, 3, 4]);
  assert.deepEqual(ranks.map(({ points }) => points), [35000, 35000, 22000, 8000]);
  assert.deepEqual(ranks.map(({ matchScore }) => matchScore), [30, 30, -18, -42]);
});

test('competition mode adds full rounds only at a tied final rotation', () => {
  function rotate(state) {
    state.stage = 'result';
    state.result = { type: 'exhaustive', winners: [], tenpai: [] };
    choose(state, state.dealer, 'next');
  }
  const competition = newGame({ seed: 9, length: 'south', dealer: 2, tieBreak: true });
  for (let index = 0; index < 8; index++) rotate(competition);
  assert.equal(competition.stage, 'turn');
  assert.equal(competition.roundWind, 29);
  assert.equal(competition.handNumber, 1);
  assert.equal(competition.dealer, 2);
  for (let index = 0; index < 4; index++) rotate(competition);
  assert.equal(competition.roundWind, 30);
  for (let index = 0; index < 4; index++) rotate(competition);
  assert.equal(competition.roundWind, 27);
  competition.players[1].points += 1000;
  competition.players[2].points -= 1000;
  for (let index = 0; index < 3; index++) rotate(competition);
  assert.equal(competition.stage, 'turn');
  rotate(competition);
  assert.equal(competition.stage, 'end');
  assert.equal(competition.standings[0].seat, 1);

  const quick = newGame({ seed: 9, length: 'single', tieBreak: true });
  rotate(quick);
  assert.equal(quick.stage, 'end');
  assert.deepEqual(quick.standings.map(entry => entry.rank), [1, 1, 1, 1]);
});

test('seeded games terminate and retain every physical tile and point', () => {
  for (const length of ['single', 'east', 'south']) {
    for (let seed = 0; seed < 4; seed++) {
      let state = newGame({ seed, length });
      let steps = 0;
      while (state.stage !== 'end') {
        assert.ok(++steps < 3000, `Nonterminating match: ${length} ${seed}`);
        const seat = SEATS.find(seat => actions(state, seat).length);
        assert.notEqual(seat, undefined, `No legal action in ${state.stage}`);
        const moves = actions(state, seat);
        const chosen = moves.find(({ type }) => ['ron', 'tsumo', 'next', 'tenpai', 'ankan'].includes(type))
          ?? moves[(seed + steps * 17) % moves.length];
        act(state, seat, chosen);
        if (steps % 7 === 0) state = JSON.parse(JSON.stringify(state));
        assertTileStock(state);
      }
      assert.equal(state.standings.length, 4);
      assert.ok(Math.abs(state.standings.reduce((total, entry) => total + entry.matchScore, 0)) < 1e-7);
    }
  }
});
