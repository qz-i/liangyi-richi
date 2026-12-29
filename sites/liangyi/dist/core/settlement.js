const UMA = [20, 10, -10, -20];
const YAKUMAN_BASE = 8000;
const round100 = points => Math.ceil(points / 100) * 100;

function transfer(deltas, from, to, points) {
  if (!points) return;
  deltas[from] -= points;
  deltas[to] += points;
}

export function winDeltas({ dealer, honba, kyotaku }, winners) {
  const deltas = [0, 0, 0, 0];
  for (const { seat, from, score, liability } of winners) {
    const dealerWon = seat === dealer;
    const liableBase = (liability?.yakuman ?? 0) * YAKUMAN_BASE;
    const ordinaryBase = score.base - liableBase;
    const ronMultiplier = dealerWon ? 6 : 4;

    if (from === null) {
      if (liability) transfer(deltas, liability.seat, seat, liableBase * ronMultiplier);
      for (let payer = 0; payer < 4; payer++) {
        if (payer === seat) continue;
        const multiplier = dealerWon || payer === dealer ? 2 : 1;
        transfer(deltas, payer, seat, round100(ordinaryBase * multiplier) + 100 * honba);
      }
    } else {
      if (liability) {
        const liabilityPayment = liableBase * ronMultiplier * (liability.seat === from ? 1 : 0.5);
        transfer(deltas, liability.seat, seat, liabilityPayment);
        transfer(deltas, from, seat, liableBase * ronMultiplier - liabilityPayment);
      }
      transfer(deltas, from, seat, round100(ordinaryBase * ronMultiplier) + 300 * honba);
    }
  }
  deltas[winners[0].seat] += kyotaku * 1000;
  return deltas;
}

export function exhaustiveDeltas(tenpai) {
  if (tenpai.length === 0 || tenpai.length === 4) return [0, 0, 0, 0];
  return Array.from({ length: 4 }, (_, seat) =>
    tenpai.includes(seat) ? 3000 / tenpai.length : -3000 / (4 - tenpai.length));
}

export function finalStandings(players, kyotaku) {
  const sorted = players
    .map(({ name, points }, seat) => ({ seat, name, points }))
    .sort((a, b) => b.points - a.points);
  let start = 0;
  while (start < sorted.length) {
    let end = start + 1;
    while (end < sorted.length && sorted[end].points === sorted[start].points) end++;
    const tied = end - start;
    const uma = UMA.slice(start, end).reduce((sum, amount) => sum + amount, 0) / tied;
    const oka = start === 0 ? 20 / tied : 0;
    const deposits = start === 0 ? kyotaku * 1000 / tied : 0;
    for (let index = start; index < end; index++) {
      const entry = sorted[index];
      entry.rank = start + 1;
      entry.points += deposits;
      entry.matchScore = (entry.points - 30000) / 1000 + uma + oka;
    }
    start = end;
  }
  return sorted;
}
