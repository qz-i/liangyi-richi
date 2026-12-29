import { kind, red } from './tiles.js';
import { isKokushi, isSevenPairs, ORPHANS, tileInventory, visitStandard, waits } from './shapes.js';
import { scoreHand } from './score.js';
import { exhaustiveDeltas, finalStandings, winDeltas } from './settlement.js';

const SEATS = [0, 1, 2, 3];
const DEFAULT_NAMES = ['东家', '南家', '西家', '北家'];
const byID = (a, b) => a - b;
const copy = value => JSON.parse(JSON.stringify(value));
const randomBuffer = new Uint32Array(1);

function randomWord(state) {
  if (state.random === null) {
    if (globalThis.crypto?.getRandomValues) return globalThis.crypto.getRandomValues(randomBuffer)[0];
    return Math.floor(Math.random() * 0x100000000);
  }
  state.random = (state.random + 0x6D2B79F5) >>> 0;
  let word = state.random;
  word = Math.imul(word ^ (word >>> 15), word | 1);
  word ^= word + Math.imul(word ^ (word >>> 7), word | 61);
  return (word ^ (word >>> 14)) >>> 0;
}

function initialSeed(seed) {
  if (seed === undefined) return null;
  if (typeof seed === 'number' && Number.isFinite(seed)) return seed >>> 0;
  if (typeof seed !== 'string') throw new TypeError('Invalid shuffle seed');
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index++) {
    hash = Math.imul(hash ^ seed.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

function shuffledDeck(state) {
  const deck = Array.from({ length: 136 }, (_, id) => id);
  for (let index = deck.length - 1; index > 0; index--) {
    const range = index + 1;
    const cutoff = 0x100000000 - (0x100000000 % range);
    let word = randomWord(state);
    while (word >= cutoff) word = randomWord(state);
    const other = word % range;
    [deck[index], deck[other]] = [deck[other], deck[index]];
  }
  return deck;
}

function publish(state, type, data = {}) {
  state.event = { serial: (state.event?.serial ?? 0) + 1, type, ...data };
}

function drawTile(state, seat, source) {
  const player = state.players[seat];
  const tile = source === 'rinshan' ? state.dead.rinshan.pop() : state.wall.pop();
  if (source === 'rinshan') state.dead.other.push(state.wall.shift());
  player.hand.push(tile);
  player.hand.sort(byID);
  player.draw = tile;
  player.drawCount++;
  player.temporaryFuriten = false;
  state.stage = 'turn';
  state.turn = seat;
  state.turnSource = source;
}

function startHand(state) {
  const deck = shuffledDeck(state);
  const dead = deck.splice(-14);
  state.dead = { rinshan: dead.slice(0, 4), other: dead.slice(4) };
  state.wall = deck;
  state.doraIndicators = [dead[4]];
  state.handStartPoints = state.players.map(player => player.points);
  state.lastDiscard = null;
  state.claim = null;
  state.drawChoices = null;
  state.result = null;
  state.uninterrupted = true;
  state.forbiddenDiscards = [];
  state.kanCount = 0;
  for (const seat of SEATS) {
    const player = state.players[seat];
    Object.assign(player, {
      hand: deck.splice(-13).sort(byID),
      draw: null,
      drawCount: 0,
      melds: [],
      discards: [],
      riichi: false,
      doubleRiichi: false,
      ippatsu: false,
      temporaryFuriten: false,
      riichiFuriten: false,
      pao: {},
    });
  }
  drawTile(state, state.dealer, 'draw');
  publish(state, 'start', { seat: state.dealer });
}

export function newGame({ names = [], seed, length = 'east', dealer = 0, tieBreak = false } = {}) {
  if (!['single', 'east', 'south'].includes(length)) throw new TypeError('Invalid match length');
  if (!SEATS.includes(dealer)) throw new TypeError('Invalid dealer seat');
  if (!Array.isArray(names)) throw new TypeError('Player names must be an array');
  if (typeof tieBreak !== 'boolean') throw new TypeError('Invalid tie-break option');
  const state = {
    length,
    tieBreak,
    dealer,
    roundIndex: 0,
    roundWind: 27,
    handNumber: 1,
    honba: 0,
    kyotaku: 0,
    random: initialSeed(seed),
    players: SEATS.map(seat => ({ name: names[seat] ?? DEFAULT_NAMES[seat], points: 25000 })),
    standings: null,
  };
  startHand(state);
  return state;
}

function scoreFor(state, seat, winTile, source) {
  const player = state.players[seat];
  const tsumo = source === 'tsumo';
  const lastTile = state.wall.length === 0;
  const firstDraw = tsumo && state.uninterrupted && player.drawCount === 1;
  return scoreHand({
    hand: tsumo ? player.hand : [...player.hand, winTile],
    melds: player.melds,
    winTile,
    tsumo,
    seatWind: 27 + ((seat - state.dealer + 4) % 4),
    roundWind: state.roundWind,
    riichi: player.riichi,
    ippatsu: player.ippatsu,
    doubleRiichi: player.doubleRiichi,
    rinshan: tsumo && state.turnSource === 'rinshan',
    chankan: source === 'kakan',
    haitei: tsumo && lastTile && state.turnSource === 'draw',
    houtei: source === 'discard' && lastTile,
    tenhou: firstDraw && seat === state.dealer,
    chiihou: firstDraw && seat !== state.dealer,
    doraIndicators: state.doraIndicators,
    uraIndicators: player.riichi ? [state.dead.other[1]] : [],
  });
}

function offeredKan(state) {
  return state.kanCount < 4 && state.dead.rinshan.length > 0 && state.wall.length > 0;
}

function allowsRiichiKan(player, tiles) {
  const tileKind = kind(tiles[0]);
  if (player.draw === null || kind(player.draw) !== tileKind) return false;
  const before = player.hand.filter(tile => tile !== player.draw);
  const after = player.hand.filter(tile => kind(tile) !== tileKind);
  const melds = [...player.melds, { type: 'ankan', tiles, from: null, called: null }];
  const beforeWaits = waits(before, player.melds);
  if (!beforeWaits.length || beforeWaits.join(',') !== waits(after, melds).join(',')) return false;

  for (const wait of beforeWaits) {
    const winTile = Array.from({ length: 4 }, (_, copyIndex) => wait * 4 + copyIndex)
      .find(id => !before.includes(id) && !player.melds.some(meld => meld.tiles.includes(id)));
    if (winTile === undefined) return false;
    const { handCounts } = tileInventory([...before, winTile], player.melds);
    if (isKokushi(handCounts) || isSevenPairs(handCounts)) return false;
    const changesGroups = visitStandard(handCounts, (_, groups) => !groups.some(group =>
      group.type === 'triplet' && group.kind === tileKind));
    if (changesGroups) return false;
  }
  return true;
}

function turnActions(state, seat) {
  const player = state.players[seat];
  const canDrawWin = player.draw !== null && scoreFor(state, seat, player.draw, 'tsumo');
  const allowed = canDrawWin ? [{ type: 'tsumo' }] : [];
  const discards = player.riichi
    ? [player.draw]
    : player.hand.filter(tile => !state.forbiddenDiscards.includes(kind(tile)));
  for (const tile of discards) if (tile !== null) allowed.push({ type: 'discard', tile });
  if (state.turnSource === 'call') return allowed;

  const groups = new Map();
  for (const tile of player.hand) {
    const tileKind = kind(tile);
    if (!groups.has(tileKind)) groups.set(tileKind, []);
    groups.get(tileKind).push(tile);
  }

  if (!player.riichi && player.melds.every(meld => meld.type === 'ankan')) {
    for (const tiles of groups.values()) {
      if (!waits(player.hand.filter(tile => tile !== tiles[0]), player.melds).length) continue;
      for (const tile of tiles) allowed.push({ type: 'riichi', tile });
    }
  }
  if (offeredKan(state)) {
    for (const tiles of groups.values()) {
      if (tiles.length === 4 && (!player.riichi || allowsRiichiKan(player, tiles))) {
        allowed.push({ type: 'ankan', tiles });
      }
    }
    for (const meld of player.melds) {
      if (meld.type !== 'pon') continue;
      const tiles = groups.get(kind(meld.tiles[0]));
      if (tiles?.length) allowed.push({ type: 'kakan', tile: tiles[0] });
    }
  }
  if (seat === state.dealer && state.uninterrupted && player.drawCount === 1 && !player.discards.length
      && [...ORPHANS].filter(tileKind => groups.has(tileKind)).length >= 9) {
    allowed.push({ type: 'kyuushu' });
  }
  return allowed;
}

export function actions(state, seat) {
  if (!SEATS.includes(seat)) return [];
  switch (state.stage) {
    case 'turn':
      return state.turn === seat ? turnActions(state, seat) : [];
    case 'claim':
      return state.claim.responses[seat] === null ? copy(state.claim.offers[seat]) : [];
    case 'draw':
      return state.drawChoices[seat] === null ? [{ type: 'tenpai' }, { type: 'noten' }] : [];
    case 'result':
      return [{ type: 'next' }];
    default:
      return [];
  }
}

function kuikae(type, tile, tiles) {
  const tileKind = kind(tile);
  const forbidden = [tileKind];
  if (type === 'chi') {
    const tileKinds = tiles.map(kind).sort(byID);
    const [low, high] = tileKinds;
    const sameSuit = alternative => Math.floor(tileKind / 9) === Math.floor(alternative / 9);
    if (tileKind < low && sameSuit(high + 1)) forbidden.push(high + 1);
    if (tileKind > high && sameSuit(low - 1)) forbidden.push(low - 1);
  }
  return forbidden;
}

function riverBlocksRon(player, playerWaits) {
  return player.discards.some(({ tile }) => playerWaits.includes(kind(tile)));
}

function claimOptions(state, seat, claim, playerWaits) {
  const player = state.players[seat];
  const tileKind = kind(claim.tile);
  const options = [];
  if (playerWaits.includes(tileKind) && !player.temporaryFuriten && !player.riichiFuriten
      && !riverBlocksRon(player, playerWaits) && scoreFor(state, seat, claim.tile, claim.type)) {
    options.push({ type: 'ron' });
  }
  if (claim.type === 'kakan' || player.riichi || state.wall.length === 0) return options;

  const same = player.hand.filter(tile => kind(tile) === tileKind);
  if (same.length >= 2 && player.hand.some(tile => kind(tile) !== tileKind)) {
    const ordinary = same.filter(tile => !red(tile));
    const redTile = same.find(red);
    if (ordinary.length >= 2) options.push({ type: 'pon', tiles: ordinary.slice(0, 2) });
    if (redTile !== undefined) options.push({ type: 'pon', tiles: [redTile, ordinary[0]] });
  }
  if (same.length === 3 && offeredKan(state)) options.push({ type: 'minkan', tiles: same });

  if (seat !== (claim.seat + 1) % 4 || tileKind >= 27) return options;
  const suitStart = Math.floor(tileKind / 9) * 9;
  for (let start = Math.max(suitStart, tileKind - 2); start <= Math.min(suitStart + 6, tileKind); start++) {
    const [left, right] = [start, start + 1, start + 2].filter(value => value !== tileKind);
    for (const first of distinctFaces(player.hand, left)) {
      for (const second of distinctFaces(player.hand, right)) {
        const tiles = [first, second];
        const forbidden = kuikae('chi', claim.tile, tiles);
        if (player.hand.some(tile => !tiles.includes(tile) && !forbidden.includes(kind(tile)))) {
          options.push({ type: 'chi', tiles });
        }
      }
    }
  }
  return options;
}

function distinctFaces(hand, tileKind) {
  const same = hand.filter(tile => kind(tile) === tileKind);
  return [same.find(tile => !red(tile)), same.find(red)].filter(tile => tile !== undefined);
}

function startClaim(state, data) {
  const nextSeats = [1, 2, 3].map(offset => (data.seat + offset) % 4);
  const claim = {
    ...data,
    nextSeats,
    offers: [[], [], [], []],
    responses: [null, null, null, null],
    declinedWaits: [false, false, false, false],
  };
  state.stage = 'claim';
  state.claim = claim;
  for (const seat of nextSeats) {
    const player = state.players[seat];
    const playerWaits = waits(player.hand, player.melds);
    const offered = claimOptions(state, seat, claim, playerWaits);
    claim.declinedWaits[seat] = playerWaits.includes(kind(data.tile));
    if (offered.length) claim.offers[seat] = [...offered, { type: 'pass' }];
  }
  resolveClaim(state);
}

function commitRiichi(state, claim) {
  const player = state.players[claim.seat];
  player.riichi = true;
  player.doubleRiichi = state.uninterrupted && player.discards.length === 1;
  player.ippatsu = true;
  player.points -= 1000;
  state.kyotaku++;
  player.discards[claim.discardIndex].riichi = true;
  state.lastDiscard.riichi = true;
}

function resolveClaim(state) {
  const claim = state.claim;
  if (claim.nextSeats.some(seat => claim.offers[seat].length && claim.responses[seat] === null)) return;
  const rons = claim.nextSeats.filter(seat => claim.responses[seat]?.type === 'ron');
  for (const seat of claim.nextSeats) {
    if (!claim.declinedWaits[seat] || rons.includes(seat)) continue;
    const player = state.players[seat];
    if (player.riichi) player.riichiFuriten = true;
    else player.temporaryFuriten = true;
  }
  state.claim = null;
  if (rons.length) {
    if (claim.type === 'kakan') {
      const owner = state.players[claim.seat];
      owner.hand = owner.hand.filter(tile => tile !== claim.tile);
      owner.draw = null;
    }
    finishWins(state, rons.map(seat => winningHand(state, seat, claim.seat, claim.tile, claim.type)));
    return;
  }
  if (claim.type === 'kakan') {
    finishKakan(state, claim);
    return;
  }
  if (claim.declaringRiichi) commitRiichi(state, claim);
  const caller = claim.nextSeats.find(seat => ['pon', 'minkan'].includes(claim.responses[seat]?.type))
    ?? claim.nextSeats.find(seat => claim.responses[seat]?.type === 'chi');
  if (caller !== undefined) {
    finishCall(state, claim, caller);
  } else if (state.wall.length) {
    drawTile(state, claim.nextSeats[0], 'draw');
    publish(state, 'draw', { seat: state.turn });
  } else {
    startExhaustive(state);
  }
}

function discard(state, seat, tile, declaringRiichi) {
  const player = state.players[seat];
  const entry = { tile, tsumogiri: player.draw === tile, riichi: false, calledBy: null };
  player.hand = player.hand.filter(id => id !== tile);
  player.draw = null;
  player.ippatsu = false;
  player.discards.push(entry);
  state.forbiddenDiscards = [];
  state.lastDiscard = { seat, ...entry };
  publish(state, 'discard', { seat, tile });
  startClaim(state, {
    type: 'discard',
    seat,
    tile,
    discardIndex: player.discards.length - 1,
    declaringRiichi,
  });
}

function interruptTurns(state) {
  state.uninterrupted = false;
  for (const player of state.players) player.ippatsu = false;
}

function paoTrigger(player, meld) {
  const tileKind = kind(meld.called);
  const yaku = tileKind >= 31 ? '大三元' : tileKind >= 27 ? '大四喜' : null;
  if (!yaku || player.pao[yaku] !== undefined) return;
  const matching = player.melds.filter(existing => {
    const groupKind = kind(existing.tiles[0]);
    return groupKind >= 27 && ((groupKind >= 31) === (tileKind >= 31));
  });
  const needed = tileKind >= 31 ? 3 : 4;
  if (matching.length === needed) player.pao[yaku] = meld.from;
}

function finishCall(state, claim, seat) {
  const choice = claim.responses[seat];
  const player = state.players[seat];
  const meld = {
    type: choice.type,
    tiles: [...choice.tiles, claim.tile].sort(byID),
    from: claim.seat,
    called: claim.tile,
  };
  player.hand = player.hand.filter(tile => !choice.tiles.includes(tile));
  player.melds.push(meld);
  paoTrigger(player, meld);
  state.players[claim.seat].discards[claim.discardIndex].calledBy = seat;
  state.lastDiscard.calledBy = seat;
  interruptTurns(state);
  if (choice.type === 'minkan') {
    state.kanCount++;
    drawTile(state, seat, 'rinshan');
  } else {
    state.stage = 'turn';
    state.turn = seat;
    state.turnSource = 'call';
    state.forbiddenDiscards = kuikae(choice.type, claim.tile, choice.tiles);
  }
  publish(state, 'meld', { seat, meld });
}

function finishAnkan(state, seat, tiles) {
  const player = state.players[seat];
  const meld = { type: 'ankan', tiles, from: null, called: null };
  player.hand = player.hand.filter(tile => !tiles.includes(tile));
  player.melds.push(meld);
  interruptTurns(state);
  state.kanCount++;
  drawTile(state, seat, 'rinshan');
  publish(state, 'meld', { seat, meld });
}

function finishKakan(state, { seat, tile }) {
  const player = state.players[seat];
  const old = player.melds.find(meld => meld.type === 'pon' && kind(meld.tiles[0]) === kind(tile));
  const meld = { ...old, type: 'kakan', tiles: [...old.tiles, tile].sort(byID) };
  player.melds[player.melds.indexOf(old)] = meld;
  player.hand = player.hand.filter(id => id !== tile);
  interruptTurns(state);
  state.kanCount++;
  drawTile(state, seat, 'rinshan');
  publish(state, 'meld', { seat, meld });
}

function winningHand(state, seat, from, tile, source) {
  const player = state.players[seat];
  const score = scoreFor(state, seat, tile, source);
  const liable = score.yaku.find(yaku => yaku.yakuman && player.pao[yaku.name] !== undefined);
  const liability = liable
    ? { seat: player.pao[liable.name], yaku: liable.name, yakuman: liable.yakuman }
    : null;
  return {
    seat,
    from,
    tile,
    hand: (from === null ? [...player.hand] : [...player.hand, tile]).sort(byID),
    melds: copy(player.melds),
    score,
    liability,
  };
}

function finishWins(state, winners) {
  const deltas = winDeltas(state, winners);
  state.kyotaku = 0;
  const revealed = [null, null, null, null];
  for (const winner of winners) revealed[winner.seat] = winner.hand;
  const ura = winners.some(winner => state.players[winner.seat].riichi) ? [state.dead.other[1]] : [];
  finishHand(state, winners[0].from === null ? 'tsumo' : 'ron', deltas, winners, [], revealed, ura);
}

function startExhaustive(state) {
  state.stage = 'draw';
  state.drawChoices = state.players.map(player => {
    if (player.riichi) return true;
    return waits(player.hand, player.melds).length ? null : false;
  });
  publish(state, 'exhaustive');
  resolveExhaustive(state);
}

function resolveExhaustive(state) {
  if (state.drawChoices.includes(null)) return;
  const tenpai = SEATS.filter(seat => state.drawChoices[seat]);
  const revealed = state.players.map((player, seat) => tenpai.includes(seat) ? [...player.hand] : null);
  finishHand(state, 'exhaustive', exhaustiveDeltas(tenpai), [], tenpai, revealed);
}

function finishHand(state, type, payments, winners = [], tenpai = [], revealed = [null, null, null, null],
    uraIndicators = []) {
  for (const seat of SEATS) state.players[seat].points += payments[seat];
  const points = state.players.map(player => player.points);
  const deltas = points.map((value, seat) => value - state.handStartPoints[seat]);
  state.result = { type, deltas, points, winners, tenpai, revealed, uraIndicators };
  state.stage = 'result';
  publish(state, 'result');
}

function nextHand(state) {
  const { type, winners, tenpai } = state.result;
  const dealerRepeats = type === 'kyuushu' || tenpai.includes(state.dealer)
    || winners.some(winner => winner.seat === state.dealer);
  const prescribedRounds = state.length === 'south' ? 2 : 1;
  const atBoundary = !dealerRepeats && state.handNumber === 4 && state.roundIndex + 1 >= prescribedRounds;
  const leadingPoints = Math.max(...state.players.map(player => player.points));
  const firstPlaceTied = state.players.filter(player => player.points === leadingPoints).length > 1;
  if (state.length === 'single' || (atBoundary && (!state.tieBreak || !firstPlaceTied))) {
    state.standings = finalStandings(state.players, state.kyotaku);
    for (const entry of state.standings) state.players[entry.seat].points = entry.points;
    state.kyotaku = 0;
    state.stage = 'end';
    publish(state, 'end');
    return;
  }

  state.honba = dealerRepeats || type === 'exhaustive' ? state.honba + 1 : 0;
  if (!dealerRepeats) {
    state.dealer = (state.dealer + 1) % 4;
    state.handNumber++;
    if (state.handNumber === 5) {
      state.handNumber = 1;
      state.roundIndex++;
      state.roundWind = 27 + (state.roundIndex % 4);
    }
  }
  startHand(state);
}

function matches(offered, choice) {
  if (offered.type !== choice.type || offered.tile !== choice.tile) return false;
  if (!offered.tiles) return choice.tiles === undefined;
  return Array.isArray(choice.tiles) && offered.tiles.length === choice.tiles.length
    && offered.tiles.every((tile, index) => tile === choice.tiles[index]);
}

export function act(state, seat, choice) {
  const offered = choice && typeof choice === 'object'
    ? actions(state, seat).find(action => matches(action, choice))
    : null;
  if (!offered) throw new RangeError('Illegal action');
  if (state.stage === 'claim') {
    state.claim.responses[seat] = offered;
    resolveClaim(state);
  } else if (state.stage === 'draw') {
    state.drawChoices[seat] = offered.type === 'tenpai';
    resolveExhaustive(state);
  } else {
    switch (offered.type) {
      case 'discard':
      case 'riichi':
        discard(state, seat, offered.tile, offered.type === 'riichi');
        break;
      case 'tsumo':
        finishWins(state, [winningHand(state, seat, null, state.players[seat].draw, 'tsumo')]);
        break;
      case 'ankan':
        finishAnkan(state, seat, offered.tiles);
        break;
      case 'kakan':
        publish(state, 'kakan', { seat, tile: offered.tile });
        startClaim(state, { type: 'kakan', seat, tile: offered.tile });
        break;
      case 'kyuushu':
        finishHand(state, 'kyuushu', [0, 0, 0, 0]);
        break;
      case 'next':
        nextHand(state);
        break;
    }
  }
  return state;
}

function furitenFor(state, seat) {
  if (seat === null || state.stage === 'result' || state.stage === 'end') return null;
  const player = state.players[seat];
  const claim = state.claim;
  const response = claim?.responses[seat];
  const missedWait = claim?.declinedWaits[seat]
    && (response ? response.type !== 'ron' : !claim.offers[seat].length);
  if (player.riichiFuriten || (player.riichi && missedWait)) return 'riichi';
  if (player.temporaryFuriten || missedWait) return 'temporary';
  if (!player.discards.length) return null;

  const waitingHand = player.draw === null ? player.hand : player.hand.filter(tile => tile !== player.draw);
  return riverBlocksRon(player, waits(waitingHand, player.melds)) ? 'permanent' : null;
}

export function viewFor(state, seat = null) {
  const viewer = SEATS.includes(seat) ? seat : null;
  const legal = actions(state, viewer);
  const pendingSeats = state.stage === 'turn' ? [state.turn] :
    state.stage === 'result' ? [...SEATS] : legal.length ? [viewer] : [];
  return copy({
    seat: viewer,
    length: state.length,
    tieBreak: state.tieBreak,
    stage: state.stage,
    players: state.players.map((player, index) => ({
      name: player.name,
      points: player.points,
      hand: index === viewer ? player.hand : state.result?.revealed[index] ?? null,
      handCount: player.hand.length,
      draw: index === viewer ? player.draw : null,
      melds: player.melds,
      discards: player.discards,
      riichi: player.riichi,
    })),
    dealer: state.dealer,
    turn: state.turn,
    roundWind: state.roundWind,
    handNumber: state.handNumber,
    honba: state.honba,
    kyotaku: state.kyotaku,
    remaining: state.wall.length,
    doraIndicators: state.doraIndicators,
    lastDiscard: state.lastDiscard,
    claim: state.claim ? { type: state.claim.type, seat: state.claim.seat, tile: state.claim.tile,
      ...(state.claim.declaringRiichi ? { declaringRiichi:true } : {}) } : null,
    event: state.event,
    actions: legal,
    pendingSeats,
    furiten: furitenFor(state, viewer),
    result: state.result,
    standings: state.standings,
  });
}
