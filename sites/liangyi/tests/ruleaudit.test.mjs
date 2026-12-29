import assert from 'node:assert/strict';
import test from 'node:test';
import { backAnswer, chapters, choice, examples } from '../dist/book/chapters.js';
import { act, actions, newGame, viewFor } from '../dist/core/game.js';
import { pointsFor, scoreHand } from '../dist/core/score.js';
import { winDeltas } from '../dist/core/settlement.js';
import { kind, red, short } from '../dist/core/tiles.js';

const SEATS = [0, 1, 2, 3];

function tilePool() {
  const available = new Set(Array.from({ length: 136 }, (_, tile) => tile));
  function take(notation) {
    return [...notation.matchAll(/([0-9]+)([mpsz])/g)].flatMap(([, digits, suit]) =>
      Array.from(digits, digit => {
        const tileKind = 'mpsz'.indexOf(suit) * 9 + (digit === '0' ? 4 : Number(digit) - 1);
        const copies = [1, 2, 3, 0].map(copy => tileKind * 4 + copy).filter(id => available.has(id));
        const tile = digit === '0' ? copies.find(red) : copies[0];
        assert.notEqual(tile, undefined, `No physical copy of ${digit}${suit} for ${notation}`);
        available.delete(tile);
        return tile;
      }));
  }
  function meld(type, notation) {
    const tiles = take(notation);
    return { type, tiles, from: type === 'ankan' ? null : 3, called: type === 'ankan' ? null : tiles[0] };
  }
  return { available, take, meld };
}

function table({ hands = {}, melds = {}, rivers = {}, draw, next = [], replacement, last = false }) {
  const state = newGame({ seed: 'rule audit', length: 'single' });
  const { available, take, meld } = tilePool();
  const [drawn] = take(draw);
  const draws = next.map(notation => take(notation)[0]).reverse();
  const [rinshan] = replacement ? take(replacement) : [];
  for (const seat of SEATS) {
    const player = state.players[seat];
    player.melds = (melds[seat] ?? []).map(([type, notation]) => meld(type, notation));
    player.hand = take(hands[seat] ?? '');
    player.discards = take(rivers[seat] ?? '').map(tile => ({ tile, tsumogiri: false, riichi: false, calledBy: null }));
    player.draw = seat === 0 ? drawn : null;
  }
  for (const player of state.players) {
    const missing = 13 - player.melds.length * 3 - player.hand.length;
    assert.ok(missing >= 0);
    for (const tile of [...available].slice(0, missing)) {
      player.hand.push(tile);
      available.delete(tile);
    }
  }
  state.players[0].hand.push(drawn);
  state.kanCount = state.players.flatMap(player => player.melds).filter(({ type }) => type.endsWith('kan')).length;
  const replacementSlots = 4 - state.kanCount - Number(rinshan !== undefined);
  const unassigned = [...available];
  state.dead.rinshan = unassigned.splice(0, replacementSlots);
  if (rinshan !== undefined) state.dead.rinshan.push(rinshan);
  state.dead.other = unassigned.splice(0, 14 - state.dead.rinshan.length);
  state.doraIndicators = [state.dead.other[0]];
  state.wall = last ? [] : unassigned.concat(draws);
  state.uninterrupted = false;
  return state;
}

function move(state, seat, type, matches = () => true) {
  const action = actions(state, seat).find(candidate => candidate.type === type && matches(candidate));
  assert.ok(action, `${type} missing for seat ${seat} during ${state.stage}`);
  act(state, seat, action);
}

function discardDraw(state, type = 'discard') {
  const seat = state.turn;
  move(state, seat, type, ({ tile }) => tile === state.players[seat].draw);
}

function passAll(state) {
  if (state.stage !== 'claim') return;
  for (const seat of SEATS) {
    if (actions(state, seat).some(({ type }) => type === 'pass')) move(state, seat, 'pass');
  }
}

function assertPrivateFuriten(state, target, status) {
  assert.equal(viewFor(state, target).furiten, status);
  const altered = JSON.parse(JSON.stringify(state));
  const player = altered.players[target];
  player.hand.fill(0);
  player.temporaryFuriten = false;
  player.riichiFuriten = false;
  if (altered.claim) altered.claim.declinedWaits[target] = false;
  assert.equal(viewFor(state).furiten, null);
  for (const seat of [null, ...SEATS.filter(seat => seat !== target)]) {
    const view = viewFor(state, seat);
    assert.deepEqual(view, viewFor(altered, seat));
    assert.ok(view.players.every(player => !Object.hasOwn(player, 'furiten')));
  }
}

test('declining ron reports private furiten during the claim and only riichi furiten survives a draw', () => {
  for (const riichi of [false, true]) {
    const state = table({ hands: { 1: '66m', 2: '12378m456456s55p' }, draw: '6m', next: ['9m', '6m'] });
    state.players[2].riichi = riichi;
    discardDraw(state);
    assert.equal(viewFor(state, 2).furiten, null);
    assert.ok(actions(state, 2).some(({ type }) => type === 'ron'));
    move(state, 2, 'pass');
    assert.equal(state.stage, 'claim');
    assert.ok(actions(state, 1).some(({ type }) => type === 'pon'));
    const status = riichi ? 'riichi' : 'temporary';
    assertPrivateFuriten(state, 2, status);
    passAll(state);
    assert.equal(state.turn, 1);
    assertPrivateFuriten(state, 2, status);
    discardDraw(state);
    assert.ok(!actions(state, 2).some(({ type }) => type === 'ron'));
    passAll(state);
    assert.equal(state.turn, 2);
    assert.equal(viewFor(state, 2).furiten, riichi ? 'riichi' : null);
    move(state, 2, 'tsumo');
    assert.equal(state.result.type, 'tsumo');
    assert.equal(viewFor(state, 2).furiten, null);
  }
});

test('river furiten reflects the current hand across draws, calls, and replacement draws', () => {
  const drawn = table({ hands: { 0: '12378m456456s55p' }, rivers: { 0: '6m' }, draw: '1z' });
  drawn.players[0].discards[0].calledBy = 3;
  assertPrivateFuriten(drawn, 0, 'permanent');
  move(drawn, 0, 'discard', ({ tile }) => short(tile) === '8m');
  assert.equal(viewFor(drawn, 0).furiten, null);

  const called = table({ hands: { 1: '2378m456456s55p7z' }, rivers: { 1: '6m' }, draw: '1m' });
  discardDraw(called);
  move(called, 1, 'chi', ({ tiles }) => tiles.map(short).join(',') === '2m,3m');
  passAll(called);
  assert.equal(called.players[1].draw, null);
  assert.equal(viewFor(called, 1).furiten, null);
  move(called, 1, 'discard', ({ tile }) => short(tile) === '7z');
  assertPrivateFuriten(called, 1, 'permanent');

  const kan = table({ hands: { 1: '11178m456456s55p' }, rivers: { 1: '6m' }, draw: '1m', replacement: '7z' });
  kan.players[1].temporaryFuriten = true;
  discardDraw(kan);
  assertPrivateFuriten(kan, 1, 'temporary');
  move(kan, 1, 'minkan');
  passAll(kan);
  assert.equal(short(kan.players[1].draw), '7z');
  assertPrivateFuriten(kan, 1, 'permanent');
});

test('waiting on a passed added kan reports furiten, then the kan completes with one indicator', () => {
  const state = table({ hands: { 0: '123456p789s6z', 2: '12378m456456s55p' },
    melds: { 0: [['pon', '666m']] }, draw: '6m', replacement: '7z' });
  const originalWallLength = state.wall.length;
  const indicators = [...state.doraIndicators];
  move(state, 0, 'kakan');
  assert.equal(state.wall.length, originalWallLength);
  assert.equal(viewFor(state, 2).claim.type, 'kakan');
  assert.ok(actions(state, 2).some(({ type }) => type === 'ron'));
  move(state, 2, 'pass');
  passAll(state);
  assert.equal(state.players[0].melds[0].type, 'kakan');
  assert.equal(state.wall.length, originalWallLength - 1);
  assert.deepEqual(state.doraIndicators, indicators);
  assertPrivateFuriten(state, 2, 'temporary');
});

test('four live riichi declarations and the fourth kan each keep the hand in play', () => {
  const state = table({ hands: {
    0: '123456789m123p5z', 1: '123456789p123s6z',
    2: '123456789s123m7z', 3: '456789m789p789s4z',
  }, draw: '1z', next: ['2z', '3z', '1z', '2z'] });
  const freshWallLength = state.wall.length;
  for (const seat of SEATS) {
    assert.equal(state.turn, seat);
    discardDraw(state, 'riichi');
    passAll(state);
    assert.equal(state.stage, 'turn');
  }
  assert.equal(state.turn, 0);
  assert.equal(state.wall.length, freshWallLength - 4);
  assert.ok(state.players.every(player => player.riichi));
  assert.equal(state.kyotaku, 4);
  assert.equal(state.players.reduce((sum, player) => sum + player.points, state.kyotaku * 1000), 100000);

  const fourth = table({ hands: { 0: '111m222456p789s5z' }, melds: {
    1: [['ankan', '1111z']], 2: [['ankan', '2222z']], 3: [['ankan', '3333z']],
  }, draw: '1m', replacement: '2p' });
  const indicators = [...fourth.doraIndicators];
  const wallLength = fourth.wall.length;
  move(fourth, 0, 'ankan');
  assert.equal(fourth.stage, 'turn');
  assert.equal(fourth.kanCount, 4);
  assert.equal(fourth.wall.length, wallLength - 1);
  assert.deepEqual(fourth.doraIndicators, indicators);
  assert.equal(fourth.dead.rinshan.length, 0);
  assert.equal(fourth.players[0].hand.filter(tile => kind(tile) === kind(fourth.players[0].draw)).length, 4);
  assert.ok(!actions(fourth, 0).some(({ type }) => type === 'ankan'));
});

test('exhaustive draw accepts a yakuless shape and keeps other hands hidden', () => {
  const state = table({ hands: {
    0: '9999m222p555p777z', 1: '123456p789123s6m',
    2: '123456789s123m5z', 3: '148m148p147s1234z',
  }, draw: '7m', last: true });
  discardDraw(state);
  passAll(state);
  assert.equal(state.stage, 'draw');
  assert.deepEqual(actions(state, 0), []);
  assert.deepEqual(actions(state, 3), []);
  move(state, 1, 'tenpai');
  move(state, 2, 'noten');
  assert.deepEqual(state.result.tenpai, [1]);
  assert.deepEqual(state.result.deltas, [-1000, 3000, -1000, -1000]);
  assert.deepEqual(viewFor(state).players.map(player => player.hand), [null, state.players[1].hand, null, null]);
});

function scoreGroups(groups, declarations, winningFace, flags = {}) {
  const { take, meld } = tilePool();
  const melds = groups.flatMap((group, index) => declarations[index] ? [meld(declarations[index], group)] : []);
  const hand = take(groups.filter((_, index) => !declarations[index]).join(''));
  const winTile = hand.find(tile => short(tile) === winningFace);
  return scoreHand({ hand, melds, winTile, seatWind: 28, roundWind: 27, ...flags });
}

function regularYaku(score) {
  return Object.fromEntries(score.yaku.map(({ name, han }) => [name, han]));
}

function ronPayment(score) {
  return winDeltas({ dealer: 0, honba: 0, kyotaku: 0 }, [{ seat: 1, from: 2, score }])[1];
}

function printedNumbers(text) {
  return [...text.matchAll(/[0-9][0-9,]*/g)].map(([value]) => Number(value.replaceAll(',', '')));
}

test('the six rulebook diagrams receive 两仪和 and the named compatible yaku', () => {
  const wins = { A: '9m', B: '9p', C: '5m', D: '9m', E: '9p', F: '6m' };
  assert.deepEqual(examples.map(({ key }) => key), Object.keys(wins));
  for (const { key, tiles, kans = [] } of examples) {
    const openKans = Object.fromEntries(kans.map(index => [index, 'minkan']));
    const result = scoreGroups(tiles, openKans, wins[key]);
    const yaku = regularYaku(result);
    assert.equal(yaku.两仪和, kans.length ? 3 : 4, key);
    if (key === 'C') {
      assert.equal(result.handType, 'sevenPairs');
      assert.equal(yaku.七对子, 2);
    }
    if (key === 'F') {
      assert.equal(yaku.对对和, 2);
      assert.equal(yaku.役牌发, 1);
      assert.equal(yaku.役牌中, 1);
    }
  }
});

test('the rulebook opening choices score the printed values closed and with the shown chi', () => {
  const [, incomplete] = chapters.find(({ id }) => id === 'first').blocks.find(([type]) => type === 'hand');
  assert.deepEqual(choice.map(({ tile }) => tile), ['6m', '9m']);
  for (const { tile, points, yaku } of choice) {
    const completed = [...incomplete, tile];
    const score = scoreGroups(completed, {}, tile);
    assert.equal(score.fu, 30);
    assert.deepEqual(printedNumbers(points), [ronPayment(score)]);
    assert.deepEqual(regularYaku(score), Object.fromEntries([...yaku.matchAll(/(\S+) (\d+) 翻/g)]
      .map(([, name, han]) => [name, Number(han)])));

    const open = scoreGroups(completed, { [incomplete.indexOf('456s')]: 'chi' }, tile);
    if (tile === '6m') {
      assert.match(backAnswer, /六万不能荣和/);
      assert.equal(open, null);
    } else {
      const [, han, fu, payment] = backAnswer.match(/九万仍有两仪和 (\d+) 翻，(\d+) 符，闲家荣和收 ([\d,]+) 点/);
      assert.deepEqual(regularYaku(open), { 两仪和: Number(han) });
      assert.equal(open.fu, Number(fu));
      assert.equal(ronPayment(open), Number(payment.replaceAll(',', '')));
    }
  }
});

test('the rulebook 70-fu example gains one han and settles at 12,000 points', () => {
  const { blocks } = chapters.find(({ id }) => id === 'plus');
  const [, groups, caption] = blocks.find(([type]) => type === 'hand');
  const [, explanation] = blocks.find(([type]) => type === 'p');
  const [, headline, tip] = blocks.find(([type]) => type === 'tip');
  assert.match(caption, /东场，南家。暗杠一万，立直后荣和四索。表指示牌是北，没有一发和里宝/);
  const score = scoreGroups(groups, { 0: 'ankan' }, '4s', { riichi: true, doraIndicators: [30 * 4] });
  const yaku = regularYaku(score);
  assert.deepEqual(yaku, { 立直: 1, 三色同顺: 2, 表宝牌: 2 });
  assert.deepEqual(score.fuBreakdown, [
    { name: '底符', fu: 20 }, { name: '幺九暗杠', fu: 32 }, { name: '字牌雀头', fu: 2 },
    { name: '门前荣和', fu: 10 }, { name: '进位', fu: 6 },
  ]);
  assert.deepEqual([score.han, score.fu, score.plus, score.totalHan, score.limit], [5, 70, 1, 8, '跳满']);
  assert.equal(ronPayment(score), 12000);
  const ordinary = pointsFor(score.han, score.fu - 10);
  const fu = Object.fromEntries(score.fuBreakdown.map(({ name, fu }) => [name, fu]));
  assert.deepEqual(printedNumbers(explanation), [yaku.立直, yaku.三色同顺, yaku.表宝牌, score.han,
    ordinary.totalHan, fu.底符, fu.幺九暗杠, fu.门前荣和, fu.字牌雀头, score.fu - fu.进位, score.fu]);
  assert.deepEqual(printedNumbers(headline), [score.plus, ronPayment(score) - ronPayment(ordinary)]);
  assert.deepEqual(printedNumbers(tip), [score.fu, score.totalHan, ordinary.base,
    score.base, ronPayment(ordinary), ronPayment(score)]);
});
