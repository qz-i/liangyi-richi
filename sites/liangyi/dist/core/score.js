import { doraKind, kind, label, red } from './tiles.js';
import { ORPHANS, isKokushi, isSevenPairs, tileInventory, visitStandard } from './shapes.js';

const orphanKinds = new Set(ORPHANS);
const greenKinds = new Set([19, 20, 21, 23, 25, 32]);
const nineGatesPattern = [3, 1, 1, 1, 1, 1, 1, 1, 3];

export function pointsFor(han, fu, yakuman = 0) {
  const raw = han + 2;
  const plus = raw < 6 ? 0 : fu >= 100 ? 2 : fu >= 70 ? 1 : 0;
  const totalHan = raw + plus;
  let base;
  let limit;
  if (yakuman) {
    base = yakuman * 8000;
    limit = yakuman === 1 ? '役满' : yakuman === 2 ? '双倍役满' : `${yakuman}倍役满`;
  } else if (totalHan >= 15) {
    base = 8000;
    limit = '累计役满';
  } else if (totalHan >= 13) {
    base = 6000;
    limit = '三倍满';
  } else if (totalHan >= 10) {
    base = 4000;
    limit = '倍满';
  } else if (totalHan >= 8) {
    base = 3000;
    limit = '跳满';
  } else {
    base = totalHan === 7 ? 2000 : Math.min(fu * 2 ** totalHan, 2000);
    limit = base === 2000 ? '满贯' : '';
  }
  return { han, fu, plus, totalHan, base, limit, yakuman };
}

function isBalanced(counts) {
  for (const first of [0, 9, 18]) {
    for (let offset = 0; offset < 4; offset++) {
      if (counts[first + offset] !== counts[first + 8 - offset]) return false;
    }
  }
  return counts[27] === counts[29] && counts[28] === counts[30] && counts[32] === counts[33];
}

function meldGroup(meld) {
  const tile = Math.min(...meld.tiles.map(kind));
  return {
    type: meld.type === 'chi' ? 'sequence' : 'triplet',
    kind: tile,
    open: meld.type !== 'ankan',
    kan: meld.tiles.length === 4,
  };
}

function sequenceWait(first, winningKind) {
  const offset = winningKind - first;
  if (offset === 1) return 'kanchan';
  if ((first % 9 === 0 && offset === 2) || (first % 9 === 6 && offset === 0)) return 'penchan';
  return 'ryanmen';
}

function situationalYaku(flags, closed, riichi) {
  const yaku = [];
  if (riichi) {
    yaku.push(flags.doubleRiichi ? { name: '双立直', han: 2 } : { name: '立直', han: 1 });
    if (flags.ippatsu) yaku.push({ name: '一发', han: 1 });
  }
  if (closed && flags.tsumo) yaku.push({ name: '门前清自摸和', han: 1 });
  if (flags.tsumo) {
    if (flags.rinshan) yaku.push({ name: '岭上开花', han: 1 });
    else if (flags.haitei) yaku.push({ name: '海底摸月', han: 1 });
  } else if (flags.chankan) {
    yaku.push({ name: '抢杠', han: 1 });
  } else if (flags.houtei) {
    yaku.push({ name: '河底捞鱼', han: 1 });
  }
  return yaku;
}

function commonYaku(present, closed, balanced) {
  const yaku = [];
  const hasHonors = present.some(tile => tile >= 27);
  const suits = new Set(present.filter(tile => tile < 27).map(tile => Math.floor(tile / 9)));
  if (balanced) yaku.push({ name: '两仪和', han: closed ? 4 : 3 });
  if (present.every(tile => !orphanKinds.has(tile))) yaku.push({ name: '断幺九', han: 1 });
  if (hasHonors && suits.size > 0 && present.every(tile => orphanKinds.has(tile))) {
    yaku.push({ name: '混老头', han: 3 });
  }
  if (suits.size === 1) {
    if (hasHonors) yaku.push({ name: '混一色', han: closed ? 3 : 2 });
    else yaku.push({ name: '清一色', han: closed ? 6 : 5 });
  }
  return yaku;
}

function commonYakuman(present, counts, flags, closed, meldCount, winKind) {
  const yaku = [];
  if (closed && !meldCount && flags.tsumo) {
    if (flags.tenhou) yaku.push({ name: '天和', yakuman: 1 });
    else if (flags.chiihou) yaku.push({ name: '地和', yakuman: 1 });
  }
  if (present.every(tile => tile >= 27)) yaku.push({ name: '字一色', yakuman: 1 });
  if (present.every(tile => tile < 27 && orphanKinds.has(tile))) yaku.push({ name: '清老头', yakuman: 1 });
  if (present.every(tile => greenKinds.has(tile))) yaku.push({ name: '绿一色', yakuman: 1 });

  const suitStart = Math.floor(present[0] / 9) * 9;
  if (closed && !meldCount && suitStart < 27 &&
    present.every(tile => tile >= suitStart && tile < suitStart + 9) &&
    nineGatesPattern.every((minimum, rank) => counts[suitStart + rank] >= minimum)) {
    const pure = nineGatesPattern.every((minimum, rank) =>
      counts[suitStart + rank] - Number(suitStart + rank === winKind) === minimum);
    yaku.push({ name: pure ? '纯正九莲宝灯' : '九莲宝灯', yakuman: 1 });
  }
  return yaku;
}

function pairFu(pair, seatWind, roundWind) {
  if (pair >= 31) return 2;
  return 2 * (Number(pair === seatWind) + Number(pair === roundWind));
}

function standardDetails(groups, pair, wait, flags, closed) {
  const yaku = [];
  const natural = [];
  const fuBreakdown = [{ name: '底符', fu: 20 }];
  const sequences = new Uint8Array(27);
  const triplets = new Uint8Array(34);
  let sequenceCount = 0;
  let concealedTriplets = 0;
  let kans = 0;
  let allOutside = orphanKinds.has(pair);
  for (const [index, group] of groups.entries()) {
    const tile = group.kind;
    if (group.type === 'sequence') {
      sequences[tile]++;
      sequenceCount++;
      allOutside &&= tile % 9 === 0 || tile % 9 === 6;
      continue;
    }
    triplets[tile]++;
    const isOutside = orphanKinds.has(tile);
    const concealed = !group.open && (flags.tsumo || wait.group !== index);
    allOutside &&= isOutside;
    if (concealed) concealedTriplets++;
    if (group.kan) kans++;
    const fu = (group.kan ? 8 : 2) * (concealed ? 2 : 1) * (isOutside ? 2 : 1);
    const groupName = `${isOutside ? '幺九' : '中张'}${concealed ? '暗' : '明'}${group.kan ? '杠' : '刻'}`;
    fuBreakdown.push({ name: groupName, fu });
  }

  const eyes = pairFu(pair, flags.seatWind, flags.roundWind);
  const pinfu = sequenceCount === 4 && wait.type === 'ryanmen' && eyes === 0;
  if (pinfu) {
    if (closed) yaku.push({ name: '平和', han: 1 });
    else fuBreakdown.push({ name: '副露平和', fu: 10 });
  }
  if (eyes) fuBreakdown.push({ name: '字牌雀头', fu: eyes });
  if (wait.type === 'tanki' || wait.type === 'kanchan' || wait.type === 'penchan') {
    const names = { tanki: '单骑', kanchan: '坎张', penchan: '边张' };
    fuBreakdown.push({ name: names[wait.type], fu: 2 });
  }
  if (closed && !flags.tsumo) fuBreakdown.push({ name: '门前荣和', fu: 10 });
  if (flags.tsumo && !pinfu) fuBreakdown.push({ name: '自摸', fu: 2 });

  let sequencePairs = 0;
  for (const count of sequences) sequencePairs += Math.floor(count / 2);
  if (sequencePairs === 2) yaku.push({ name: '两般高', han: closed ? 4 : 3 });
  else if (sequencePairs === 1) {
    if (closed) yaku.push({ name: '一般高', han: 1 });
    else fuBreakdown.push({ name: '副露一般高', fu: 10 });
  }

  if (triplets[flags.seatWind]) yaku.push({ name: `自风${label(flags.seatWind * 4)}`, han: 1 });
  if (triplets[flags.roundWind]) yaku.push({ name: `场风${label(flags.roundWind * 4)}`, han: 1 });
  for (let tile = 31; tile <= 33; tile++) {
    if (triplets[tile]) yaku.push({ name: `役牌${label(tile * 4)}`, han: 1 });
  }
  if (sequenceCount === 0) yaku.push({ name: '对对和', han: 2 });
  if (concealedTriplets === 4) natural.push({ name: wait.type === 'tanki' ? '四暗刻单骑' : '四暗刻', yakuman: 1 });
  else if (concealedTriplets === 3) yaku.push({ name: '三暗刻', han: 2 });
  if (kans === 4) natural.push({ name: '四杠子', yakuman: 2 });
  else if (kans === 3) natural.push({ name: '三杠子', yakuman: 1 });

  const dragonTriplets = triplets[31] + triplets[32] + triplets[33];
  if (dragonTriplets === 3) natural.push({ name: '大三元', yakuman: 1 });
  else if (dragonTriplets === 2 && pair >= 31) yaku.push({ name: '小三元', han: 2 });
  const windTriplets = triplets[27] + triplets[28] + triplets[29] + triplets[30];
  if (windTriplets === 4) natural.push({ name: '大四喜', yakuman: 2 });
  else if (windTriplets === 3 && pair >= 27 && pair <= 30) natural.push({ name: '小四喜', yakuman: 1 });

  for (let tile = 0; tile < 7; tile++) {
    if (!sequences[tile] || !sequences[tile + 9] || !sequences[tile + 18]) continue;
    yaku.push({ name: '三色同顺', han: closed ? 2 : 1 });
    break;
  }
  for (let tile = 0; tile < 9; tile++) {
    if (!triplets[tile] || !triplets[tile + 9] || !triplets[tile + 18]) continue;
    yaku.push({ name: '三色同刻', han: 3 });
    break;
  }
  for (const tile of [0, 9, 18]) {
    if (!sequences[tile] || !sequences[tile + 3] || !sequences[tile + 6]) continue;
    yaku.push({ name: '一气通贯', han: closed ? 2 : 1 });
    break;
  }
  if (allOutside && sequenceCount > 0) {
    const honors = pair >= 27 || triplets.subarray(27).some(Boolean);
    if (honors) yaku.push({ name: '全带幺九', han: closed ? 2 : 1 });
    else yaku.push({ name: '纯全带幺九', han: closed ? 3 : 2 });
  }

  const unroundedFu = fuBreakdown.reduce((sum, entry) => sum + entry.fu, 0);
  const fu = Math.ceil(unroundedFu / 10) * 10;
  if (fu > unroundedFu) fuBreakdown.push({ name: '进位', fu: fu - unroundedFu });
  return { yaku, natural, fu, fuBreakdown };
}

function redDoraAndIndicators(hand, melds, counts, omote, ura) {
  const countIndicators = indicators => indicators.reduce((sum, id) => sum + (counts[doraKind(id)] ?? 0), 0);
  return {
    omote: countIndicators(omote),
    red: hand.filter(red).length + melds.reduce((sum, meld) => sum + meld.tiles.filter(red).length, 0),
    ura: countIndicators(ura),
  };
}

function outranks(candidate, current) {
  if (!current) return true;
  for (const key of ['base', 'yakuman', 'totalHan', 'fu']) {
    if (candidate[key] !== current[key]) return candidate[key] > current[key];
  }
  return false;
}

export function scoreHand(options) {
  const {
    hand, melds = [], winTile, tsumo = false, seatWind = 27, roundWind = 27,
    riichi = false, ippatsu = false, doubleRiichi = false, rinshan = false, chankan = false,
    haitei = false, houtei = false, tenhou = false, chiihou = false, doraIndicators = [], uraIndicators = [],
  } = options ?? {};
  const inventory = tileInventory(hand, melds);
  if (!inventory || hand.length + melds.length * 3 !== 14 || !hand.includes(winTile)) return null;
  if (![seatWind, roundWind].every(wind => Number.isInteger(wind) && wind >= 27 && wind <= 30)) return null;
  if (![doraIndicators, uraIndicators].every(Array.isArray)) return null;

  const { handCounts, meldCounts } = inventory;
  const winKind = kind(winTile);
  const closed = melds.every(meld => meld.type === 'ankan');
  const declaredRiichi = closed && (riichi || doubleRiichi);
  const flags = { tsumo, seatWind, roundWind, ippatsu, doubleRiichi, rinshan, chankan, haitei, houtei, tenhou, chiihou };
  const allCounts = handCounts.map((count, tile) => count + meldCounts[tile]);
  const groupsDeclared = melds.map(meldGroup);
  const normalized = allCounts.slice();
  for (const group of groupsDeclared) {
    if (group.kan) normalized[group.kind]--;
  }
  const present = Array.from(normalized.keys()).filter(tile => normalized[tile]);
  const situation = situationalYaku(flags, closed, declaredRiichi);
  const common = commonYaku(present, closed, isBalanced(normalized));
  const allNatural = commonYakuman(present, normalized, flags, closed, melds.length, winKind);
  const dora = redDoraAndIndicators(hand, melds, allCounts, doraIndicators, declaredRiichi ? uraIndicators : []);
  const bonuses = [];
  if (dora.omote) bonuses.push({ name: '表宝牌', han: dora.omote });
  if (dora.red) bonuses.push({ name: '赤宝牌', han: dora.red });
  if (dora.ura) bonuses.push({ name: '里宝牌', han: dora.ura });
  let best = null;

  function consider(handType, wait, yaku, natural, fu, fuBreakdown) {
    const regular = situation.concat(handType === 'kokushi' ? [] : common, yaku);
    const naturalYaku = allNatural.concat(natural);
    if (!regular.length && !naturalYaku.length) return;
    const ordinaryYaku = regular.concat(bonuses);
    const han = ordinaryYaku.reduce((sum, entry) => sum + entry.han, 0);
    const yakuman = naturalYaku.reduce((sum, entry) => sum + entry.yakuman, 0);
    const candidate = {
      ...pointsFor(han, fu, yakuman),
      yaku: yakuman ? naturalYaku : ordinaryYaku,
      fuBreakdown, dora, handType, wait,
    };
    if (yakuman) candidate.ordinaryYaku = ordinaryYaku;
    if (outranks(candidate, best)) best = candidate;
  }

  if (melds.length === 0) {
    if (isKokushi(handCounts)) {
      const thirteen = handCounts[winKind] === 2;
      consider('kokushi', thirteen ? 'kokushi13' : 'kokushi', [], [
        { name: thirteen ? '国士无双十三面' : '国士无双', yakuman: 1 },
      ], 0, []);
    }
    if (isSevenPairs(handCounts)) {
      consider('sevenPairs', 'tanki', [{ name: '七对子', han: 2 }], [], 25, [{ name: '七对子', fu: 25 }]);
    }
  }
  visitStandard(handCounts, (pair, groups) => {
    const fullGroups = groups.concat(groupsDeclared);
    const considerWait = (type, group) => {
      const details = standardDetails(fullGroups, pair, { type, group }, flags, closed);
      consider('standard', type, details.yaku, details.natural, details.fu, details.fuBreakdown);
    };
    if (pair === winKind) considerWait('tanki', -1);
    for (const [index, group] of groups.entries()) {
      if (group.type === 'triplet' && group.kind === winKind) considerWait('shanpon', index);
      if (group.type === 'sequence' && winKind >= group.kind && winKind <= group.kind + 2) {
        considerWait(sequenceWait(group.kind, winKind), index);
      }
    }
    return false;
  });
  return best;
}
