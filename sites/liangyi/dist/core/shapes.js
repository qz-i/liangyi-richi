import { kind } from './tiles.js';

export const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

export function tileInventory(hand, melds) {
  if (!Array.isArray(hand) || !Array.isArray(melds) || melds.length > 4) return null;
  const handCounts = new Uint8Array(34);
  const meldCounts = new Uint8Array(34);
  const seen = new Uint8Array(136);
  for (const id of hand) {
    if (!Number.isInteger(id) || id < 0 || id > 135 || seen[id]++) return null;
    handCounts[kind(id)]++;
  }
  for (const meld of melds) {
    if (!meld || !Array.isArray(meld.tiles)) return null;
    const { type, tiles } = meld;
    const isKan = type === 'ankan' || type === 'minkan' || type === 'kakan';
    if ((!isKan && type !== 'chi' && type !== 'pon') || tiles.length !== (isKan ? 4 : 3)) return null;
    for (const id of tiles) {
      if (!Number.isInteger(id) || id < 0 || id > 135 || seen[id]++) return null;
      meldCounts[kind(id)]++;
    }
    const [first, second, third] = tiles.map(kind).sort((a, b) => a - b);
    if (type === 'chi') {
      if (first >= 27 || first % 9 > 6 || second !== first + 1 || third !== first + 2) return null;
    } else if (!tiles.every(id => kind(id) === first)) {
      return null;
    }
  }
  return { handCounts, meldCounts };
}

export function isSevenPairs(counts) {
  let pairs = 0;
  for (const count of counts) {
    if (count % 2 !== 0) return false;
    pairs += count / 2;
  }
  return pairs === 7;
}

export function isKokushi(counts) {
  let pairs = 0;
  for (const tile of ORPHANS) {
    const count = counts[tile];
    if (count < 1 || count > 2) return false;
    if (count === 2) pairs++;
  }
  return pairs === 1 && counts.reduce((total, count) => total + count, 0) === 14;
}

// The callback may return true to stop visiting shapes after finding one.
export function visitStandard(counts, visit) {
  let pairStart = -1;
  let pairEnd = -1;
  for (let start = 0; start < 34; start += 9) {
    const end = Math.min(start + 9, 34);
    let sum = 0;
    for (let tile = start; tile < end; tile++) sum += counts[tile];
    if (sum % 3 === 0) continue;
    if (pairStart !== -1 || sum % 3 !== 2) return false;
    pairStart = start;
    pairEnd = end;
  }

  const groups = [];
  function visitGroups(start, pair) {
    let tile = start;
    while (tile < 34 && counts[tile] === 0) tile++;
    if (tile === 34) return visit(pair, groups);

    if (counts[tile] >= 3) {
      counts[tile] -= 3;
      groups.push({ type: 'triplet', kind: tile, open: false });
      const stop = visitGroups(tile, pair);
      groups.pop();
      counts[tile] += 3;
      if (stop) return true;
    }
    if (tile < 27 && tile % 9 <= 6 && counts[tile + 1] && counts[tile + 2]) {
      counts[tile]--;
      counts[tile + 1]--;
      counts[tile + 2]--;
      groups.push({ type: 'sequence', kind: tile, open: false });
      const stop = visitGroups(tile, pair);
      groups.pop();
      counts[tile]++;
      counts[tile + 1]++;
      counts[tile + 2]++;
      if (stop) return true;
    }
    return false;
  }

  for (let pair = pairStart; pair >= 0 && pair < pairEnd; pair++) {
    if (counts[pair] < 2) continue;
    counts[pair] -= 2;
    const stop = visitGroups(0, pair);
    counts[pair] += 2;
    if (stop) return true;
  }
  return false;
}

export function waits(hand, melds = []) {
  const inventory = tileInventory(hand, melds);
  if (!inventory || hand.length + melds.length * 3 !== 13) return [];
  const { handCounts, meldCounts } = inventory;
  const result = [];
  for (let tile = 0; tile < 34; tile++) {
    if (handCounts[tile] + meldCounts[tile] >= 4) continue;
    handCounts[tile]++;
    if ((melds.length === 0 && (isKokushi(handCounts) || isSevenPairs(handCounts))) ||
      visitStandard(handCounts, () => true)) {
      result.push(tile);
    }
    handCounts[tile]--;
  }
  return result;
}

const MISSING = 99;
const GROUP_SLOTS = 5;
const SEQUENCE_SLOTS = 5;
const GROUP_STATE_SIZE = 2 * SEQUENCE_SLOTS ** 2;
const STATE_COUNT = GROUP_SLOTS * GROUP_STATE_SIZE;
const SUIT_RADIX = 5 ** 9;
const CACHE_LIMIT = 32768;
const suitCache = new Map();
const honorCache = new Map();

function stateIndex(groups, pair, last, secondLast) {
  return (groups * 2 + pair) * SEQUENCE_SLOTS ** 2 + last * SEQUENCE_SLOTS + secondLast;
}

function buildTransitions(allowSequences) {
  const result = [];
  for (let groups = 0; groups < GROUP_SLOTS; groups++) {
    for (let pair = 0; pair <= 1; pair++) {
      for (let last = 0; last <= groups; last++) {
        for (let secondLast = 0; secondLast + last <= groups; secondLast++) {
          const state = stateIndex(groups, pair, last, secondLast);
          const transitions = result[state] = [];
          for (let sequences = 0; sequences <= (allowSequences ? 4 - groups : 0); sequences++) {
            for (let triplet = 0; triplet <= 1 && groups + sequences + triplet <= 4; triplet++) {
              for (let eye = 0; eye <= 1 - pair; eye++) {
                const count = sequences + last + secondLast + triplet * 3 + eye * 2;
                if (count > 4) continue;
                transitions.push(count, stateIndex(groups + sequences + triplet, pair + eye, sequences, last));
              }
            }
          }
        }
      }
    }
  }
  return result;
}

const suitTransitions = buildTransitions(true);
const endTransitions = buildTransitions(false);
const suitStates = Object.keys(suitTransitions).map(Number);
const honorStates = Array.from({ length: 10 }, (_, index) => index * SEQUENCE_SLOTS ** 2);

// For each number of melds and pairs, find the minimum tiles missing from a
// completed suit. Each rank consumes the sequences started at the prior two
// ranks and may start sequences, one triplet, or one pair of its own.
function suitProfile(hand, melds, start, size) {
  let handCode = 0;
  let meldCode = 0;
  for (let tile = start; tile < start + size; tile++) {
    handCode = handCode * 5 + hand[tile];
    meldCode = meldCode * 5 + melds[tile];
  }
  const key = handCode + meldCode * SUIT_RADIX;
  const honors = size === 7;
  const cache = honors ? honorCache : suitCache;
  const known = cache.get(key);
  if (known) return known;

  const profile = new Int8Array(10);
  if (key === 0) {
    for (let index = 0; index < profile.length; index++) {
      profile[index] = Math.floor(index / 2) * 3 + (index % 2) * 2;
    }
  } else {
    let scores = new Int8Array(STATE_COUNT).fill(MISSING);
    let next = new Int8Array(STATE_COUNT);
    scores[0] = 0;
    const states = honors ? honorStates : suitStates;
    for (let rank = 0; rank < size; rank++) {
      const transfers = !honors && rank < 7 ? suitTransitions : endTransitions;
      const capacity = 4 - melds[start + rank];
      const held = hand[start + rank];
      next.fill(MISSING);
      for (const state of states) {
        if (scores[state] === MISSING) continue;
        const transitions = transfers[state];
        for (let index = 0; index < transitions.length; index += 2) {
          const count = transitions[index];
          if (count > capacity) continue;
          const target = transitions[index + 1];
          const missing = scores[state] + Math.max(count - held, 0);
          if (missing < next[target]) next[target] = missing;
        }
      }
      [scores, next] = [next, scores];
    }
    for (let index = 0; index < profile.length; index++) {
      profile[index] = scores[index * SEQUENCE_SLOTS ** 2];
    }
  }
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, profile);
  return profile;
}

export function shanten(hand, melds = []) {
  const inventory = tileInventory(hand, melds);
  if (!inventory || hand.length + melds.length * 3 > 14) return Infinity;
  const { handCounts, meldCounts } = inventory;
  const groups = 4 - melds.length;

  let best = new Int8Array(10).fill(MISSING);
  let next = new Int8Array(10);
  best[0] = 0;
  for (let start = 0; start < 34; start += 9) {
    const profile = suitProfile(handCounts, meldCounts, start, Math.min(9, 34 - start));
    next.fill(MISSING);
    for (let prior = 0; prior <= groups * 2 + 1; prior++) {
      if (best[prior] === MISSING) continue;
      for (let added = 0; prior + added <= groups * 2 + 1; added++) {
        if (prior % 2 && added % 2) continue;
        const missing = best[prior] + profile[added];
        if (missing < next[prior + added]) next[prior + added] = missing;
      }
    }
    [best, next] = [next, best];
  }

  let missing = best[groups * 2 + 1];
  if (melds.length === 0) {
    let pairs = 0;
    let singles = 0;
    for (const count of handCounts) {
      pairs += Math.floor(count / 2);
      singles += count % 2;
    }
    const additionalPairs = 7 - pairs;
    const sevenPairsMissing = 2 * additionalPairs - Math.min(additionalPairs, singles);
    let orphanMissing = 0;
    let orphanPair = false;
    for (const tile of ORPHANS) {
      if (handCounts[tile] === 0) orphanMissing++;
      if (handCounts[tile] >= 2) orphanPair = true;
    }
    missing = Math.min(missing, sevenPairsMissing, orphanMissing + Number(!orphanPair));
  }
  return missing - 1;
}
