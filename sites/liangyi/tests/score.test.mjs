import assert from 'node:assert/strict';
import test from 'node:test';
import { performance } from 'node:perf_hooks';
import { doraKind, kind, label, red, short } from '../dist/core/tiles.js';
import { shanten, waits } from '../dist/core/shapes.js';
import { pointsFor, scoreHand } from '../dist/core/score.js';

function tileKinds(notation) {
  return Array.from(notation.matchAll(/([0-9]+)([mpsz])/g)).flatMap(([, digits, suit]) =>
    Array.from(digits, digit => 'mpsz'.indexOf(suit) * 9 + (digit === '0' ? 4 : Number(digit) - 1)));
}

function fixture(concealed, declarations = []) {
  const used = new Set();
  function ids(notation) {
    return Array.from(notation.matchAll(/([0-9]+)([mpsz])/g)).flatMap(([, digits, suit]) =>
      Array.from(digits, digit => {
        const tile = tileKinds(digit + suit)[0];
        const copies = (digit === '0' ? [0] : tile < 27 && tile % 9 === 4 ? [1, 2, 3, 0] : [0, 1, 2, 3]);
        const copy = copies.find(index => !used.has(tile * 4 + index));
        assert.notEqual(copy, undefined, `fifth ${digit}${suit} in fixture`);
        const id = tile * 4 + copy;
        used.add(id);
        return id;
      }));
  }
  const melds = declarations.map(([type, notation]) => {
    const tiles = ids(notation);
    return { type, tiles, from: type === 'ankan' ? null : 3, called: type === 'ankan' ? null : tiles[0] };
  });
  return { hand: ids(concealed), melds };
}

function score(concealed, declarations = [], win, flags = {}) {
  const { hand, melds } = fixture(concealed, declarations);
  const winTile = win ? hand.find(id => kind(id) === tileKinds(win)[0]) : hand.at(-1);
  return scoreHand({ hand, melds, winTile, ...flags });
}

function hasYaku(result, name, amount, field = 'han') {
  const yaku = result?.yaku.find(entry => entry.name === name);
  return amount === undefined ? !!yaku : yaku?.[field] === amount;
}

test('tile IDs support red fives, Chinese labels and indicator wraparound', () => {
  assert.equal(kind(135), 33);
  assert.equal(red(16), true);
  assert.equal(red(17), false);
  assert.equal(short(52), '0p');
  assert.equal(short(108), '1z');
  assert.equal(label(88), '赤五索');
  assert.equal(label(135), '中');
  for (const [indicator, dora] of [[32, 0], [68, 9], [104, 18], [120, 27], [132, 31], [52, 14]]) {
    assert.equal(doraKind(indicator), dora);
  }
});

test('the six 两仪和 examples cover sequences, honor mirrors, seven pairs, kans and exemptions', () => {
  const cases = [
    ['A', '123789m 456456s 55p', [], 4],
    ['B', '111333z 123789p 55z', [], 4],
    ['C', '119955m 11336677z', [], 4],
    ['D', '999m 777z 55p', [['ankan', '1111m'], ['minkan', '6666z']], 3],
    ['E', '123789p 555m 555s 55z', [], 4],
    ['F', '666m 666777z 55p', [['minkan', '4444m']], 3],
  ];
  for (const [name, hand, melds, han] of cases) assert.ok(hasYaku(score(hand, melds), '两仪和', han), name);
  const red = score('123789m 456456s 05p');
  assert.ok(hasYaku(red, '两仪和', 4));
  assert.equal(red.dora.red, 1);
  assert.ok(hasYaku(score('999m 777z 55p', [['ankan', '1111m'], ['ankan', '6666z']], '9m'), '两仪和', 4));
  assert.equal(hasYaku(score('123789m 456456s 66p'), '两仪和'), false);
  assert.equal(hasYaku(score('111222z 123789p 55z'), '两仪和'), false);
  assert.equal(hasYaku(score('119955m 11336657z', [], '9m', { riichi: true }), '两仪和'), false);
  const kokushi = score('19m 19p 19s 12345567z', [], '5z');
  assert.ok(hasYaku(kokushi, '国士无双十三面', 1, 'yakuman'));
  assert.equal(kokushi.ordinaryYaku.some(entry => entry.name === '两仪和'), false);
});

test('score ladder uses custom raw han, fu bonuses, and exact lower points', () => {
  for (const [han, fu, plus, total, base] of [
    [1, 25, 0, 3, 200], [3, 60, 0, 5, 1920], [3, 100, 0, 5, 2000],
    [4, 30, 0, 6, 1920], [4, 40, 0, 6, 2000], [4, 60, 0, 6, 2000],
    [4, 70, 1, 7, 2000], [4, 100, 2, 8, 3000], [5, 70, 1, 8, 3000],
    [7, 30, 0, 9, 3000], [6, 100, 2, 10, 4000], [10, 30, 0, 12, 4000],
    [11, 30, 0, 13, 6000], [12, 30, 0, 14, 6000], [13, 30, 0, 15, 8000],
  ]) {
    const result = pointsFor(han, fu);
    assert.deepEqual([result.plus, result.totalHan, result.base], [plus, total, base]);
  }
  assert.equal(pointsFor(20, 160, 3).base, 24000);
});

test('open 平和 and 一般高 are additive fu, and 两般高 supersedes 一般高', () => {
  const open = score('234m 456p 678s 55p', [['chi', '234m']], '8s', { tsumo: true });
  assert.equal(open.fu, 40);
  assert.deepEqual(open.yaku.map(entry => entry.name), ['断幺九']);
  assert.deepEqual(open.fuBreakdown, [
    { name: '底符', fu: 20 }, { name: '副露平和', fu: 10 }, { name: '副露一般高', fu: 10 },
  ]);
  const openDouble = score('234m 678678s 55p', [['chi', '234m']], '8s');
  assert.ok(hasYaku(openDouble, '两般高', 3));
  assert.equal(openDouble.fu, 30);
  assert.equal(openDouble.fuBreakdown.some(entry => entry.name === '副露一般高'), false);
  const closedDouble = score('234234m 678678s 55p', [], '8s');
  assert.ok(hasYaku(closedDouble, '两般高', 4));
  assert.equal(hasYaku(closedDouble, '一般高'), false);
  assert.equal(hasYaku(closedDouble, '七对子'), false);
  assert.equal(closedDouble.handType, 'standard');
});

test('closed pinfu, seat and round wind pairs, and wait assignment use the correct fu', () => {
  const pinfuHand = '234456m 34555p 678s';
  const tsumo = score(pinfuHand, [], '8s', { tsumo: true });
  const ron = score(pinfuHand, [], '8s');
  assert.ok(hasYaku(tsumo, '平和', 1));
  assert.ok(hasYaku(ron, '平和', 1));
  assert.equal(tsumo.fu, 20);
  assert.equal(ron.fu, 30);
  const doubleWind = score('123456m 234p 789s 11z', [], '6m', { riichi: true });
  assert.equal(doubleWind.fu, 40);
  assert.ok(doubleWind.fuBreakdown.some(entry => entry.name === '字牌雀头' && entry.fu === 4));
  assert.equal(hasYaku(doubleWind, '平和'), false);
  for (const [pair, flags, fu] of [
    ['22z', { seatWind: 28 }, 2],
    ['33z', { roundWind: 29 }, 2],
    ['55z', {}, 2], ['66z', {}, 2], ['77z', {}, 2],
  ]) {
    const valuePair = score(`123456m 234p 789s ${pair}`, [], '6m', { riichi: true, ...flags });
    assert.ok(valuePair.fuBreakdown.some(entry => entry.name === '字牌雀头' && entry.fu === fu), pair);
    assert.equal(hasYaku(valuePair, '平和'), false, pair);
  }
  const guestPinfuRon = score('234456m 345p 678s 33z', [], '8s');
  assert.ok(hasYaku(guestPinfuRon, '平和', 1));
  assert.deepEqual(guestPinfuRon.yaku.map(entry => entry.name), ['平和']);
  assert.equal(guestPinfuRon.fu, 30);
  assert.equal(guestPinfuRon.fuBreakdown.some(entry => entry.name === '字牌雀头'), false);
  const guestPinfuTsumo = score('234456m 345p 678s 33z', [], '8s', { tsumo: true });
  assert.ok(hasYaku(guestPinfuTsumo, '平和', 1));
  assert.equal(guestPinfuTsumo.fu, 20);
  assert.equal(guestPinfuTsumo.fuBreakdown.some(entry => entry.name === '自摸'), false);
  const guestNonPinfu = score('123456m 234p 789s 33z', [], '5m', { riichi: true });
  assert.equal(hasYaku(guestNonPinfu, '平和'), false);
  assert.equal(guestNonPinfu.wait, 'kanchan');
  assert.equal(guestNonPinfu.fu, 40);
  assert.equal(guestNonPinfu.fuBreakdown.some(entry => entry.name === '字牌雀头'), false);
  assert.ok(hasYaku(guestNonPinfu, '立直', 1));
  const openPinfu = score('456789m 234p 33z', [['chi', '123m']], '2p');
  assert.equal(hasYaku(openPinfu, '平和'), false);
  assert.ok(hasYaku(openPinfu, '一气通贯', 1));
  assert.equal(openPinfu.fu, 30);
  assert.ok(openPinfu.fuBreakdown.some(entry => entry.name === '副露平和' && entry.fu === 10));
  assert.equal(openPinfu.fuBreakdown.some(entry => entry.name === '字牌雀头'), false);

  const specifiedHand = score('123123789789m 33z', [], '1m', {
    seatWind: 28, roundWind: 27, riichi: true, tsumo: true,
  });
  for (const [name, han] of [
    ['立直', 1], ['门前清自摸和', 1], ['混一色', 3], ['全带幺九', 2], ['两般高', 4], ['平和', 1],
  ]) assert.ok(hasYaku(specifiedHand, name, han), name);
  assert.equal(specifiedHand.fu, 20);
  assert.equal(specifiedHand.fuBreakdown.some(entry => entry.name === '字牌雀头'), false);
  const specifiedNonPinfu = score('123123789789m 33z', [], '3m', {
    seatWind: 28, roundWind: 27, riichi: true, tsumo: true,
  });
  assert.equal(hasYaku(specifiedNonPinfu, '平和'), false);
  assert.ok(specifiedNonPinfu.fu > 20);
  const rinshan = score('456m 23888p 55s', [['minkan', '2222m']], '3p', { tsumo: true, rinshan: true });
  assert.equal(rinshan, null);
  const legalRinshan = score('456m 234888p 55s', [['minkan', '2222m']], '3p', { tsumo: true, rinshan: true });
  assert.equal(legalRinshan.fu, 40);
  assert.ok(hasYaku(legalRinshan, '岭上开花', 1));
  assert.ok(legalRinshan.fuBreakdown.some(entry => entry.name === '自摸' && entry.fu === 2));
});

test('winning shanpon opens the ron triplet, while another wait can preserve it', () => {
  const hand = '111m 222p 333444s 55p';
  const shanpon = score(hand, [], '4s');
  assert.equal(shanpon.wait, 'shanpon');
  assert.equal(shanpon.yakuman, 0);
  assert.ok(hasYaku(shanpon, '三暗刻', 2));
  assert.ok(shanpon.fuBreakdown.some(entry => entry.name === '中张明刻' && entry.fu === 2));
  const tanki = score(hand, [], '5p');
  assert.ok(hasYaku(tanki, '四暗刻单骑', 1, 'yakuman'));
  const tsumo = score(hand, [], '4s', { tsumo: true });
  assert.ok(hasYaku(tsumo, '四暗刻', 1, 'yakuman'));
  const assignSequence = score('222234m 33344p 555s', [], '2m');
  assert.equal(assignSequence.wait, 'ryanmen');
  assert.ok(hasYaku(assignSequence, '三暗刻', 2));
});

test('ordinary three han upgrades and independent natural yakuman work', () => {
  const allOrphans = score('999m 111z 999p 11s', [['pon', '111m']], '1s');
  assert.ok(hasYaku(allOrphans, '混老头', 3));
  const sameTriplets = score('777m 777p 456s 22p', [['pon', '777s']]);
  assert.ok(hasYaku(sameTriplets, '三色同刻', 3));
  const three = score('123m 22z', [['minkan', '1111p'], ['minkan', '4444s'], ['minkan', '6666s']]);
  assert.ok(hasYaku(three, '三杠子', 1, 'yakuman'));
  const four = score('55z', [['minkan', '1111z'], ['minkan', '2222z'], ['minkan', '3333z'], ['minkan', '4444z']]);
  assert.equal(four.yakuman, 5);
  assert.equal(four.base, 40000);
  assert.ok(hasYaku(four, '四杠子', 2, 'yakuman'));
  assert.ok(hasYaku(four, '大四喜', 2, 'yakuman'));
  assert.ok(hasYaku(four, '字一色', 1, 'yakuman'));
  assert.equal(hasYaku(four, '三杠子'), false);
  const green = score('22233344466688s', [], '2s');
  assert.ok(hasYaku(green, '绿一色', 1, 'yakuman'));
  const gates = '11123455678999m';
  assert.ok(hasYaku(score(gates, [], '5m'), '纯正九莲宝灯', 1, 'yakuman'));
  assert.ok(hasYaku(score(gates, [], '1m'), '九莲宝灯', 1, 'yakuman'));
});

test('ordinary suit, outside, dragon and situational yaku use their open reductions', () => {
  const straight = score('123456789m 234s 22z', [], '2s');
  assert.ok(hasYaku(straight, '一气通贯', 2));
  const openStraight = score('456789m 234s 22z', [['chi', '123m']], '2s');
  assert.ok(hasYaku(openStraight, '一气通贯', 1));
  assert.ok(hasYaku(score('123m 123p 123789s 22z'), '三色同顺', 2));
  assert.ok(hasYaku(score('123m 123p 789s 22z', [['chi', '123s']]), '三色同顺', 1));
  assert.ok(hasYaku(score('123789m 789p 99911s'), '纯全带幺九', 3));
  assert.ok(hasYaku(score('789m 789p 99911s', [['chi', '123m']]), '纯全带幺九', 2));
  assert.ok(hasYaku(score('123789m 789p 999s 11z'), '全带幺九', 2));
  assert.ok(hasYaku(score('789m 789p 999s 11z', [['chi', '123m']]), '全带幺九', 1));
  assert.ok(hasYaku(score('123456789m 111z22z'), '混一色', 3));
  assert.ok(hasYaku(score('456789m 111z22z', [['chi', '123m']]), '混一色', 2));
  assert.ok(hasYaku(score('123456789m 33355m'), '清一色', 6));
  assert.ok(hasYaku(score('456789m 33355m', [['chi', '123m']]), '清一色', 5));
  const smallDragons = score('234m 123p 55566677z');
  assert.ok(hasYaku(smallDragons, '小三元', 2));
  assert.ok(hasYaku(smallDragons, '役牌白', 1));
  assert.ok(hasYaku(smallDragons, '役牌发', 1));

  const hand = '123456m 234p 789s 33z';
  const double = score(hand, [], '6m', { doubleRiichi: true, ippatsu: true, houtei: true });
  assert.ok(hasYaku(double, '双立直', 2));
  assert.ok(hasYaku(double, '一发', 1));
  assert.ok(hasYaku(double, '河底捞鱼', 1));
  assert.equal(hasYaku(double, '立直'), false);
  assert.ok(hasYaku(score(hand, [], '6m', { chankan: true }), '抢杠', 1));
  assert.ok(hasYaku(score(hand, [], '6m', { tsumo: true, haitei: true }), '海底摸月', 1));
});

test('remaining natural yakuman apply to their standard shapes and can stack', () => {
  assert.ok(hasYaku(score('123m 555666777z 11p'), '大三元', 1, 'yakuman'));
  assert.ok(hasYaku(score('123m 11122233344z'), '小四喜', 1, 'yakuman'));
  const terminals = score('111m 999m 111p 999p 11s', [], '1m');
  assert.ok(hasYaku(terminals, '清老头', 1, 'yakuman'));
  const thirteen = score('19m 19p 19s 12345567z', [], '1m');
  assert.ok(hasYaku(thirteen, '国士无双', 1, 'yakuman'));
  assert.equal(hasYaku(thirteen, '国士无双十三面'), false);
  const twoNatural = score('19m 19p 19s 12345567z', [], '5z', { tsumo: true, tenhou: true });
  assert.ok(hasYaku(twoNatural, '国士无双十三面', 1, 'yakuman'));
  assert.ok(hasYaku(twoNatural, '天和', 1, 'yakuman'));
  assert.equal(twoNatural.yakuman, 2);
  const blessing = score('123456m 234p 789s 33z', [], '6m', { tsumo: true, seatWind: 28, chiihou: true });
  assert.ok(hasYaku(blessing, '地和', 1, 'yakuman'));
});

test('dora require a regular yaku, count all four kan tiles, and gate ura on riichi', () => {
  const concealed = '406m 234p 789s 33z';
  assert.equal(score(concealed, [['chi', '123m']], '8s', { doraIndicators: [112] }), null);
  const doraFlags = { doraIndicators: [12], uraIndicators: [12] };
  const kan = score('234m 345p 678s 22z', [['ankan', '5555m']], '8s', { ...doraFlags, tsumo: true });
  assert.deepEqual(kan.dora, { omote: 4, red: 1, ura: 0 });
  assert.equal(kan.han, 6);
  const withUra = score('234m 345p 678s 22z', [['ankan', '5555m']], '8s', { ...doraFlags, riichi: true });
  assert.deepEqual(withUra.dora, { omote: 4, red: 1, ura: 4 });
  assert.ok(hasYaku(withUra, '里宝牌', 4));
  assert.equal(withUra.han, 10);
});

test('duplicate pairs have fixed 25 fu and no ordinary shape yaku', () => {
  const hand = '11119955m 113366z';
  const win = score(hand, [], '1m', { tsumo: true, riichi: true });
  assert.equal(win.handType, 'sevenPairs');
  assert.equal(win.fu, 25);
  assert.ok(hasYaku(win, '七对子', 2));
  assert.equal(hasYaku(win, '对对和'), false);
  assert.deepEqual(win.fuBreakdown, [{ name: '七对子', fu: 25 }]);
  const incomplete = fixture('1119955m 113366z');
  assert.deepEqual(waits(incomplete.hand), [0]);
  assert.equal(shanten(incomplete.hand), 0);
  assert.equal(shanten(fixture(hand).hand), -1);
  const competing = score('111122334444m 55p');
  assert.equal(competing.handType, 'sevenPairs');
  assert.ok(hasYaku(competing, '七对子', 2));
});

test('structural waits handle kokushi, distinct shapes, own melds and fourth copies', () => {
  assert.deepEqual(waits(fixture('19m19p19s1234567z').hand), [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33]);
  const missingNorth = fixture('19m19p19s1235567z');
  assert.deepEqual(waits(missingNorth.hand), [30]);
  assert.equal(shanten(missingNorth.hand), 0);
  const depleted = fixture('9999m 222p 555p 777z');
  assert.deepEqual(waits(depleted.hand), []);
  assert.equal(shanten(depleted.hand), 1);
  const meldDepleted = fixture('9m 222p 555p 777z', [['pon', '999m']]);
  assert.deepEqual(waits(meldDepleted.hand, meldDepleted.melds), []);
  assert.equal(shanten(meldDepleted.hand, meldDepleted.melds), 1);
  const kan = fixture('222p 333s 789s 1z', [['ankan', '1111m']]);
  assert.deepEqual(waits(kan.hand, kan.melds), [27]);
  assert.equal(shanten(kan.hand, kan.melds), 0);
  const invalid = fixture('123789m 456456s 55p');
  assert.equal(scoreHand({ ...invalid, winTile: 135 }), null);
  invalid.hand[1] = invalid.hand[0];
  assert.equal(scoreHand({ ...invalid, winTile: invalid.hand[0] }), null);
});

function referenceComplete(kinds, carried) {
  const counts = Array.from({ length: 34 }, (_, tile) => kinds.filter(kind => kind === tile).length);
  if (!carried) {
    if (counts.every(count => count % 2 === 0)) return true;
    const orphans = tileKinds('19m19p19s1234567z');
    if (orphans.every(tile => counts[tile])) return true;
  }
  const groupings = counts.flatMap((count, tile) => {
    const options = [];
    if (count >= 3) options.push([tile, tile, tile]);
    if (count && tile < 27 && tile % 9 < 7 && counts[tile + 1] && counts[tile + 2]) {
      options.push([tile, tile + 1, tile + 2]);
    }
    return options;
  });
  function takeGroups(start, remaining) {
    if (remaining === 0) return true;
    for (let index = start; index < groupings.length; index++) {
      const group = groupings[index];
      for (const tile of group) counts[tile]--;
      const complete = group.every(tile => counts[tile] >= 0) && takeGroups(index, remaining - 1);
      for (const tile of group) counts[tile]++;
      if (complete) return true;
    }
    return false;
  }
  return counts.some((count, tile) => {
    if (count < 2) return false;
    counts[tile] -= 2;
    const complete = takeGroups(0, 4 - carried);
    counts[tile] += 2;
    return complete;
  });
}

function referenceWaits(hand, melds) {
  const handKinds = hand.map(kind);
  const allKinds = handKinds.concat(melds.flatMap(meld => meld.tiles.map(kind)));
  return Array.from({ length: 34 }, (_, tile) => tile).filter(tile =>
    allKinds.filter(held => held === tile).length < 4 && referenceComplete(handKinds.concat(tile), melds.length));
}

function generator() {
  let seed = 10201;
  return limit => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 2 ** 32 * limit);
  };
}

function choosePhysical(draw, count, excluded = []) {
  const result = new Set();
  while (result.size < count) {
    const tile = draw(136);
    if (!excluded.includes(tile)) result.add(tile);
  }
  return Array.from(result);
}

test('randomized waits agree with an independent group-combination reference', () => {
  const draw = generator();
  const ens = [
    fixture('123789m 456456s 55p'),
    fixture('119955m 11336677z'),
    fixture('999m 777z 55p', [['ankan', '1111m'], ['minkan', '6666z']]),
    fixture('33444555666s', [['pon', '333z']]),
  ];
  for (let trial = 0; trial < 256; trial++) {
    const template = ens[trial % ens.length];
    let hand;
    const melds = template.melds;
    if (trial < 192) {
      hand = template.hand.slice(0, 14 - melds.length * 3);
      hand.splice(draw(hand.length), 1);
      if (trial % 4 >= 2) {
        hand.splice(draw(hand.length), 1);
        hand.push(...choosePhysical(draw, 1, hand.concat(melds.flatMap(meld => meld.tiles))));
      }
    } else {
      hand = choosePhysical(draw, 13 - melds.length * 3, melds.flatMap(meld => meld.tiles));
    }
    const expected = referenceWaits(hand, melds);
    assert.deepEqual(waits(hand, melds), expected);
    assert.equal(shanten(hand, melds) === 0, expected.length > 0);
  }
});

test('shanten stays within the bot sampling budget', t => {
  const draw = generator();
  const samples = Array.from({ length: 3000 }, () => choosePhysical(draw, 14));
  const start = performance.now();
  const results = samples.map(hand => shanten(hand));
  const elapsed = performance.now() - start;
  assert.ok(results.every(value => Number.isInteger(value) && value >= -1 && value <= 8));
  assert.ok(elapsed < 3000, `3,000 shanten calls took ${elapsed.toFixed(1)}ms`);
  t.diagnostic(`3,000 shanten calls in ${elapsed.toFixed(1)}ms`);
});
