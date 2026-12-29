import { newGame, actions, act, viewFor } from '../core/game.js';

const TYPE = ['', 'chi', 'pon', 'minkan', 'ankan', 'kakan', 'discard', 'riichi', 'tsumo'];
const TITLES = {
  six: ['六役同和', '六役同和牌例'], four: ['四杠子', '四杠子牌例'],
  double: ['双立直复合', '双立直复合牌例'], near: ['近似牌例', '近似牌例'],
  shape: ['牌型组合', '牌型组合牌例'], natural: ['天然役满', '天然役满牌例'],
  kazoe: ['累计役满', '累计役满牌例'], twoyi: ['两仪和', '两仪和牌例'],
};
let cached;
export async function loadArchive() {
  if (cached) return cached;
  const response = await fetch(new URL('./archive.json', import.meta.url));
  if (!response.ok) throw new Error('无法加载精选旧牌谱');
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error('精选旧牌谱格式无效');
  cached = rows.map(row => {
    const type = row.type || '';
    return { ...row, ids: [...row.ids], before: [...row.before], delta: [...row.delta], actions: [...row.actions],
      awarded: row.awarded ? row.awarded.map(x => [...x]) : undefined,
      title: row.title || (TITLES[type] || [type || '精选牌例'])[0],
      tags: row.tags || [TITLES[type]?.[0] || type].filter(Boolean), seat: Number.isInteger(row.seat) ? row.seat : 0 };
  });
  return cached;
}
function samePair(tiles, a, b) { return tiles?.length === 2 && tiles.includes(a) && tiles.includes(b); }
function replayAction(r, st, pos) {
  const log = r.actions, tag = log[pos], seat = tag >> 4, kind = tag & 15;
  const id = log[pos + 1], a = log[pos + 2], b = log[pos + 3];
  const action = actions(st, seat).find(x => x.type === TYPE[kind] &&
    (kind <= 2 ? samePair(x.tiles, a, b) : kind === 4 ? x.tiles.includes(id) : kind === 3 || kind === 8 || x.tile === id));
  if (!action) throw new Error(`牌谱 ${r.idx} 第 ${pos} 位动作不合法`);
  return { seat, action, size: kind <= 2 ? 4 : 2 };
}
export function framesFor(r, seat = r.seat ?? 0) {
  if (!Number.isInteger(seat) || seat < 0 || seat > 3) throw new RangeError('seat 必须为 0–3');
  const st = newGame({ seed: r.seed, dealer: r.d, length: 'south', names: r.ids.map(id => `#${id}`) });
  st.roundIndex = Math.floor(r.rd / 4); st.roundWind = 27 + st.roundIndex; st.handNumber = r.rd % 4 + 1;
  st.honba = r.h; st.kyotaku = r.pot; st.players.forEach((p, i) => { p.points = r.before[i]; }); st.handStartPoints = [...r.before];
  const frames = []; let pos = 0, guard = 0;
  const push = (actingSeat, action = null) => frames.push({ view: viewFor(st, seat), action: actingSeat === seat ? action : null });
  while (st.stage !== 'result') {
    if (++guard > 300) throw new Error(`牌谱 ${r.idx} 重放超限`);
    if (st.stage === 'turn') {
      const step = replayAction(r, st, pos); pos += step.size;
      push(step.seat, step.action); act(st, step.seat, step.action);
      if (st.stage === 'claim') {
        const claim = st.claim;
        for (const s of claim.nextSeats) {
          if (st.stage !== 'claim' || st.claim !== claim) break;
          const legal = actions(st, s); if (!legal.length) continue;
          const caller = pos < r.actions.length && (r.actions[pos] >> 4) === s && (r.actions[pos] & 15) <= 3;
          if (caller) { const call = replayAction(r, st, pos); pos += call.size; push(s, call.action); act(st, s, call.action); }
          else { const action = legal.some(x => x.type === 'ron') ? { type: 'ron' } : { type: 'pass' }; push(s, action); act(st, s, action); }
        }
      }
    } else if (st.stage === 'draw') {
      for (let s = 0; s < 4 && st.stage === 'draw'; s++) if (actions(st, s).length) { push(s, null); act(st, s, { type: 'tenpai' }); }
    } else throw new Error(`未知牌局阶段 ${st.stage}`);
  }
  if (pos !== r.actions.length) throw new Error(`牌谱 ${r.idx} 动作未读完`);
  push(seat, null);
  return frames;
}
