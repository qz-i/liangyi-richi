import { newGame, actions, act, viewFor } from '../dist/core/game.js';
import { BOT_NAMES, chooseBotAction } from '../dist/core/bot.js';

const SEATS = [0, 1, 2, 3];
const LENGTHS = ['single', 'east', 'south'];
const OPS = ['create', 'join', 'poll', 'start', 'act', 'leave'];
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LEASE_MS = 90_000;
const TOUCH_MS = 12_000;
const LOBBY_IDLE_MS = 30 * 60_000;
const GAME_IDLE_MS = 2 * 60 * 60_000;
const BOT_INTERVAL_MS = 400;
const MAX_BODY = 4_096;
const MAX_TRIES = 8;
const MAX_RECEIPTS = 8;
const HAND_ACTIONS = new Set(['discard', 'riichi', 'kakan']);
const GROUP_ACTIONS = new Set(['chi', 'pon', 'minkan', 'ankan']);
const PLAIN_ACTIONS = new Set(['tsumo', 'ron', 'kyuushu', 'pass', 'tenpai', 'noten', 'next']);

class RoomError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const error = (status, code, message) => new RoomError(status, code, message);
const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const validTile = value => Number.isInteger(value) && value >= 0 && value < 136;

function randomString(length, alphabet) {
  return Array.from(crypto.getRandomValues(new Uint8Array(length)),
    byte => alphabet[byte % alphabet.length]).join('');
}

const randomHex = length => randomString(length, '0123456789abcdef');

function profileFrom(value) {
  if (!object(value) || typeof value.name !== 'string' || !SEATS.includes(value.avatar)) {
    throw error(400, 'profile', '请先选择昵称和头像。');
  }
  const clean = value.name.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  const name = Array.from(clean).slice(0, 12).join('');
  if (!name) throw error(400, 'profile', '请输入昵称。');
  return { name, avatar: value.avatar };
}

function actionFrom(value) {
  if (!object(value)) throw error(400, 'action', '请重新选择出牌。');
  const { type, tile, tiles } = value;
  let action;
  if (HAND_ACTIONS.has(type) && validTile(tile)) action = { type, tile };
  if (GROUP_ACTIONS.has(type) && Array.isArray(tiles)) {
    const size = type === 'ankan' ? 4 : type === 'minkan' ? 3 : 2;
    if (tiles.length === size && tiles.every(validTile)) action = { type, tiles };
  }
  if (PLAIN_ACTIONS.has(type)) action = { type };
  if (action && Object.keys(value).length === Object.keys(action).length
      && Object.keys(action).every(key => Object.hasOwn(value, key))) return action;
  throw error(400, 'action', '请重新选择出牌。');
}

function seatFor(room, token) {
  return room.members.findIndex(member => member?.token === token);
}

function expireMembers(room, now) {
  for (const seat of SEATS) {
    if (room.members[seat] && room.members[seat].seen + LEASE_MS <= now) room.members[seat] = null;
  }
  if (!room.game && !room.members[room.owner]) room.owner = room.members.findIndex(Boolean);
}

function makeMember(profile, now) {
  return { ...profile, token: randomHex(48), seen: now, receipts: [] };
}

function publicSeats(room) {
  if (!room.game) {
    return room.members.map(member => member ? {
      name: member.name, avatar: member.avatar, human: true,
    } : null);
  }
  return room.lineup.map((entry, seat) => ({ ...entry, human: !!room.members[seat] }));
}

function pendingResult(room) {
  return SEATS.filter(seat => room.members[seat] && !room.ready[seat]);
}

function snapshot(room, seat, now, extras = {}) {
  const view = room.game ? viewFor(room.game, seat) : null;
  let status = view ? 'ok' : 'waiting';
  if (view?.stage === 'result') {
    view.pendingSeats = pendingResult(room);
    if (room.ready[seat]) {
      view.actions = [];
      status = 'waiting';
    }
  }
  return {
    id: room.id,
    code: room.code,
    seat,
    owner: room.owner,
    seats: publicSeats(room),
    phase: room.game ? 'game' : 'lobby',
    window: view?.event.serial ?? null,
    status,
    view,
    pollAfter: view && view.stage !== 'end'
      ? 1_050
      : 2_500,
    ...extras,
  };
}

function advanceResult(room) {
  if (room.game?.stage === 'result' && !pendingResult(room).length) {
    act(room.game, 0, { type: 'next' });
    room.ready = SEATS.map(() => false);
    return true;
  }
  return false;
}

function finishAction(game, seat, choice) {
  try {
    act(game, seat, choice);
  } catch (failure) {
    if (failure instanceof RangeError && failure.message === 'Illegal action') return false;
    throw failure;
  }
  return true;
}

function botSeat(room) {
  if (!room.game) return -1;
  const { stage, turn } = room.game;
  if (stage === 'turn') return room.members[turn] ? -1 : turn;
  if (stage !== 'claim' && stage !== 'draw') return -1;
  return SEATS.find(seat => !room.members[seat] && actions(room.game, seat).length) ?? -1;
}

function pollDelay(room, now) {
  return botSeat(room) >= 0 ? Math.max(BOT_INTERVAL_MS, room.botAt - now) : undefined;
}

function response(room, seat, now, extras = {}) {
  const pollAfter = pollDelay(room, now);
  return json(snapshot(room, seat, now, {
    ...(pollAfter === undefined ? {} : { pollAfter }), ...extras,
  }));
}

async function readBody(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') ?? '')) {
    throw error(415, 'type', '请使用联机面板发送请求。');
  }
  if (Number(request.headers.get('Content-Length')) > MAX_BODY) {
    throw error(413, 'size', '请求内容过长。');
  }
  const reader = request.body?.getReader();
  if (!reader) throw error(400, 'json', '请求内容不完整。');
  const parts = new Uint8Array(MAX_BODY);
  let length = 0;
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      length += part.value.byteLength;
      if (length > MAX_BODY) {
        await reader.cancel();
        throw error(413, 'size', '请求内容过长。');
      }
      parts.set(part.value, length - part.value.byteLength);
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(parts.subarray(0, length)));
  } catch (failure) {
    if (failure instanceof RoomError) throw failure;
    throw error(400, 'json', '请求内容有误。');
  } finally {
    reader.releaseLock();
  }
}

async function create(store, profile, now) {
  await store.sweep(now);
  const member = makeMember(profile, now);
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const room = {
      code: randomString(7, ALPHABET),
      id: randomHex(32),
      revision: 0,
      expiresAt: now + LOBBY_IDLE_MS,
      owner: 0,
      members: [member, null, null, null],
      game: null,
      lineup: null,
      ready: SEATS.map(() => false),
      botAt: 0,
    };
    if (await store.insert(room)) return response(room, 0, now, { token: member.token });
  }
  throw error(503, 'busy', '牌桌暂时繁忙，请稍后重试。');
}

async function update(store, input, now) {
  const { op } = input;
  const code = typeof input.code === 'string' ? input.code.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{6,8}$/.test(code)) {
    throw error(400, 'code', '请输入 6 到 8 位邀请码。');
  }
  const token = input.token;
  if (op !== 'join' && (typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token))) {
    throw error(401, 'seat', '席位已失效，请用邀请码重新加入。');
  }
  const profile = op === 'join' ? profileFrom(input.profile) : null;
  const choice = op === 'act' ? actionFrom(input.action) : null;
  const window = input.window;
  const nonce = input.nonce;
  if (op === 'act' && (!Number.isSafeInteger(window) || window < 1
      || typeof nonce !== 'string' || !/^[a-f0-9]{24}$/.test(nonce))) {
    throw error(400, 'action', '请重新选择出牌。');
  }
  if (op === 'start' && (!LENGTHS.includes(input.length) || typeof input.tieBreak !== 'boolean')) {
    throw error(400, 'length', '请选择有效的对局场次。');
  }

  const fingerprint = choice ? JSON.stringify([window, choice]) : null;
  let triedBot = false;
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const room = await store.load(code);
    if (!room || room.expiresAt <= now) {
      throw error(404, 'missing', '房间已关闭或邀请码有误。');
    }
    const revision = room.revision;
    const before = room.members.filter(Boolean).length;
    expireMembers(room, now);
    const live = room.members.filter(Boolean).length;
    let dirty = live !== before;
    if (!live) {
      if (await store.remove(code, room.id, revision)) {
        throw error(404, 'missing', '房间已关闭或邀请码有误。');
      }
      continue;
    }

    let seat = seatFor(room, token);
    if (op !== 'join' && seat < 0) {
      if (op === 'leave') return json({ left: true });
      throw error(403, 'seat', '席位已失效。对局中离线过久时，电脑会接手。');
    }

    let extras = {};
    const touch = () => {
      room.members[seat].seen = Math.max(room.members[seat].seen, now);
      const latest = Math.max(...room.members.map(member => member?.seen ?? 0));
      room.expiresAt = latest + (room.game && room.game.stage !== 'end' ? GAME_IDLE_MS : LOBBY_IDLE_MS);
      dirty = true;
    };

    if (op === 'join') {
      if (room.game) throw error(409, 'started', '本桌已开局，请向朋友索取新房间的邀请码。');
      seat = room.members.indexOf(null);
      if (seat < 0) throw error(409, 'full', '四席已满，请向朋友索取新房间的邀请码。');
      room.members[seat] = makeMember(profile, now);
      extras = { token: room.members[seat].token };
      touch();
    } else if (op === 'start') {
      if (room.owner !== seat) throw error(403, 'owner', '请等待房主开局。');
      if (!room.game) {
        room.lineup = room.members.map((member, index) => ({
          name: member?.name ?? BOT_NAMES[index || 1],
          avatar: member?.avatar ?? (index || 1),
        }));
        room.game = newGame({
          names: room.lineup.map(entry => entry.name),
          length: input.length,
          tieBreak: input.length !== 'single' && input.tieBreak,
          dealer: crypto.getRandomValues(new Uint8Array(1))[0] & 3,
        });
        touch();
      }
    } else if (op === 'act') {
      const member = room.members[seat];
      const previous = member.receipts.find(receipt => receipt.nonce === nonce);
      if (previous && previous.fingerprint !== fingerprint) {
        throw error(409, 'nonce', '这次选择已处理，请重新选择。');
      }
      if (!previous) {
        if (!room.game || room.game.event.serial !== window) {
          return response(room, seat, now, { accepted: false, message: '牌局已有新进展，请重新选择。' });
        }
        if (room.game.stage === 'result' && choice.type === 'next' && !room.ready[seat]) {
          room.ready[seat] = true;
          advanceResult(room);
        } else if (room.game.stage === 'result' || !finishAction(room.game, seat, choice)) {
          return response(room, seat, now, { accepted: false, message: '这一步无法提交，请重新选择。' });
        }
        member.receipts.push({ nonce, fingerprint });
        if (member.receipts.length > MAX_RECEIPTS) member.receipts.shift();
        touch();
      }
      extras = { accepted: true };
    } else if (op === 'leave') {
      room.members[seat] = null;
      if (live === 1) {
        if (await store.remove(code, room.id, revision)) return json({ left: true });
        continue;
      }
      if (!room.game && room.owner === seat) room.owner = room.members.findIndex(Boolean);
      advanceResult(room);
      dirty = true;
    } else if (op === 'poll') {
      if (room.members[seat].seen + TOUCH_MS <= now) touch();
      if (advanceResult(room)) dirty = true;
      if (!triedBot && room.botAt <= now) {
        const bot = botSeat(room);
        if (bot >= 0) {
          triedBot = true;
          const decision = chooseBotAction(viewFor(room.game, bot), bot || 1);
          if (decision && finishAction(room.game, bot, decision)) {
            room.botAt = now + BOT_INTERVAL_MS;
            dirty = true;
          }
        }
      }
    }

    if (dirty) {
      room.revision++;
      if (!await store.save(room, revision)) continue;
    }
    return op === 'leave' ? json({ left: true }) : response(room, seat, now, extras);
  }
  throw error(503, 'busy', '牌桌暂时繁忙，请稍后重试。');
}

export async function handleRoom(request, store) {
  try {
    const url = new URL(request.url);
    if (url.pathname !== '/api/room') throw error(404, 'route', '此联机地址不存在。');
    if (request.method !== 'POST') throw error(405, 'method', '请使用联机面板发送请求。');
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) throw error(403, 'origin', '请在同一站点加入房间。');
    const input = await readBody(request);
    if (!object(input) || !OPS.includes(input.op)) throw error(400, 'operation', '请求类型有误。');
    const now = Date.now();
    return input.op === 'create'
      ? await create(store, profileFrom(input.profile), now)
      : await update(store, input, now);
  } catch (failure) {
    if (failure instanceof RoomError) {
      return json({ error: { code: failure.code, message: failure.message } }, failure.status);
    }
    console.error('Room request failed', failure);
    return json({ error: { code: 'server', message: '联机服务暂时不可用，请稍后重试。' } }, 500);
  }
}
