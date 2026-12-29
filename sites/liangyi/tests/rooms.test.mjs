import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleRoom } from '../server/rooms.js';
import { createD1RoomStore, createMemoryRoomStore } from '../server/store.js';
import { actions, act, newGame } from '../dist/core/game.js';

const ENDPOINT = 'http://test.invalid/api/room';
const INIT = { headers: { 'Content-Type': 'application/json' }, method: 'POST' };
const SEATS = [0, 1, 2, 3];
const nonce = number => number.toString(16).padStart(24, '0');
const profile = (index = 0) => ({ name: ['行舟', '白鹤', '立秋', '清泉'][index], avatar: index });

async function call(store, input) {
  const response = await handleRoom(new Request(ENDPOINT, { ...INIT, body: JSON.stringify(input) }), store);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  return { status: response.status, data: await response.json() };
}

async function send(store, input) {
  const { status, data } = await call(store, input);
  assert.equal(status, 200, JSON.stringify(data));
  return data;
}

function sqliteStore(t) {
  const database = new DatabaseSync(':memory:');
  t.after(() => database.close());
  const schema = readFileSync(new URL('../drizzle/0000_rooms.sql', import.meta.url), 'utf8');
  for (const statement of schema.split('--> statement-breakpoint')) database.exec(statement);
  return createD1RoomStore({
    prepare(sql) {
      const statement = database.prepare(sql);
      return {
        bind(...params) {
          return {
            async first() { return statement.get(...params); },
            async run() { return { meta: { changes: Number(statement.run(...params).changes) } }; },
          };
        },
      };
    },
  });
}

async function makeRoom(store, humans) {
  const created = await send(store, { op: 'create', profile: profile(0) });
  assert.match(created.code, /^[A-Z0-9]{7}$/);
  const { code } = created;
  const joined = await Promise.all(SEATS.slice(1, humans).map(index =>
    send(store, { op: 'join', code, profile: profile(index) })));
  const packets = [created, ...joined].sort((a, b) => a.seat - b.seat);
  assert.equal(new Set(packets.map(packet => packet.seat)).size, humans);
  assert.equal(new Set(packets.map(packet => packet.token)).size, humans);
  return packets.map(packet => ({ code, token: packet.token }));
}

async function seedGame(store, code, seed, dealer = 0) {
  const room = await store.load(code);
  room.game = newGame({
    seed, length: room.game.length, dealer, tieBreak: room.game.tieBreak,
    names: room.game.players.map(player => player.name),
  });
  assert.equal(await store.save({ ...room, revision: room.revision + 1 }, room.revision), true);
}

function checkView(packet, credentials) {
  assert.equal(packet.seat, packet.view.seat);
  assert.equal(packet.window, packet.view.event.serial);
  assert.ok(Array.isArray(packet.view.players[packet.seat].hand));
  assert.ok(!('token' in packet));
  assert.ok(!('wall' in packet.view));
  assert.ok(!('dead' in packet.view));
  assert.ok(!('random' in packet.view));
  assert.ok(!('revision' in packet));
  for (const token of credentials.map(credentials => credentials.token)) {
    assert.ok(!JSON.stringify(packet).includes(token));
  }
  for (const [seat, player] of packet.view.players.entries()) {
    if (seat === packet.seat) continue;
    assert.deepEqual(player.hand, packet.view.result?.revealed[seat] ?? null);
    assert.equal(player.draw, null);
  }
  const accounted = packet.view.players.reduce((sum, player) => sum + player.points, 0)
    + packet.view.kyotaku * 1000;
  assert.ok(Math.abs(accounted - 100_000) < 1e-7);
}

const packetFor = (store, credentials) => send(store, { op: 'poll', ...credentials });
const submit = (store, credentials, packet, action, id) => send(store, {
  op: 'act', ...credentials, action, window: packet.window, nonce: nonce(id),
});

for (const [storeName, createStore, humans] of [
  ['memory', () => createMemoryRoomStore(), 2],
  ['D1', sqliteStore, 4],
]) {
  test(`${storeName} completes a match using ${humans} independent seats`, async t => {
    t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
    const store = createStore(t);
    const credentials = await makeRoom(store, humans);
    const { code } = credentials[0];
    const wrongOwner = await call(store, {
      op: 'start', ...credentials[1], length: 'single', tieBreak: false,
    });
    assert.equal(wrongOwner.data.error.code, 'owner');
    const latest = await send(store, {
      op: 'start', ...credentials[0], length: 'single', tieBreak: true,
    });
    assert.equal(latest.view.tieBreak, false);
    assert.equal(latest.seats.filter(seat => seat.human).length, humans);
    await seedGame(store, code, '练习场');

    let count = 0;
    let resultSeen = false;
    let botSteps = 0;
    let finished = false;
    for (let step = 0; step < 350; step++) {
      t.mock.timers.tick(500);
      const before = await store.load(code);
      const packets = await Promise.all(credentials.map(credential => packetFor(store, credential)));
      const after = await store.load(code);
      if (after.game.event.serial !== before.game.event.serial) {
        assert.ok(after.game.event.serial - before.game.event.serial <= 2);
        botSteps++;
      }
      for (const packet of packets) checkView(packet, credentials);
      if (packets.some(packet => packet.view.stage === 'end')) {
        finished = true;
        assert.ok(packets.every(packet => packet.view.standings.length === 4));
        break;
      }
      if (packets.every(packet => packet.view.stage === 'result')) {
        resultSeen = true;
        const first = await submit(store, credentials[0], packets[0], { type: 'next' }, ++count);
        assert.equal(first.status, 'waiting');
        assert.equal(first.accepted, true);
        assert.equal(first.view.stage, 'result');
        assert.deepEqual(first.view.actions, []);
        assert.equal((await packetFor(store, credentials[0])).status, 'waiting');
        const acknowledgments = await Promise.all(packets.slice(1).map(packet =>
          submit(store, credentials[packet.seat], packet, { type: 'next' }, ++count)));
        assert.ok(acknowledgments.every(packet => packet.accepted));
        continue;
      }
      const submissions = packets.flatMap(packet => {
        const legal = packet.view.actions;
        const decision = legal.find(action => action.type === 'tsumo' || action.type === 'ron') ??
          legal.find(action => action.type === 'pass' || action.type === 'tenpai') ??
          legal.find(action => action.type === 'discard' && action.tile === packet.view.players[packet.seat].draw) ??
          legal[0];
        if (!decision || decision.type === 'next') return [];
        return [submit(store, credentials[packet.seat], packet, decision, ++count)];
      });
      assert.ok((await Promise.all(submissions)).every(packet => packet.accepted));
    }
    assert.ok(resultSeen && finished, 'The room should reach both result and final standings');
    if (humans < 4) assert.ok(botSteps > 0);
  });
}

test('mutations enforce identity, decision window, retries, and owner transfer', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const store = createMemoryRoomStore();
  const credentials = await makeRoom(store, 3);
  const { code } = credentials[0];
  const invalid = await call(store, { op: 'poll', code, token: '0'.repeat(48) });
  assert.equal(invalid.status, 403);
  assert.equal(invalid.data.view, undefined);
  const type = await call(store, { op: 'something else', code });
  assert.equal(type.status, 400);
  const crossOrigin = await handleRoom(new Request(ENDPOINT, {
    ...INIT, headers: { ...INIT.headers, origin: 'https://other.invalid' },
    body: JSON.stringify({ op: 'poll', ...credentials[0] }),
  }), store);
  assert.equal(crossOrigin.status, 403);
  assert.equal((await call(store, { op: 'create', profile: { name: 'x'.repeat(5000), avatar: 0 } })).status, 413);

  await send(store, { op: 'leave', ...credentials[0] });
  assert.equal((await packetFor(store, credentials[1])).owner, 1);
  const replacement = await send(store, {
    op: 'join', code, profile: { name: '\u202e<img onerror=\x01alert(1)>', avatar: 0 },
  });
  assert.equal(replacement.seat, 0);
  assert.equal(replacement.seats[0].name, '<img onerror');
  await send(store, { op: 'start', ...credentials[1], length: 'single', tieBreak: false });
  await seedGame(store, code, '并发出牌', 1);
  const display = await packetFor(store, credentials[1]);
  assert.equal((await call(store, { op: 'join', code, profile: profile(0) })).data.error.code, 'started');
  const wrongSeat = await submit(store, credentials[2], display, display.view.actions[0], 1);
  assert.equal(wrongSeat.accepted, false);
  const stale = await submit(store, credentials[1], { window: display.window + 1 }, display.view.actions[0], 2);
  assert.equal(stale.accepted, false);
  const [choiceA, choiceB] = display.view.actions.filter(action => action.type === 'discard');
  const results = await Promise.all([
    submit(store, credentials[1], display, choiceA, 3),
    submit(store, credentials[1], display, choiceB, 4),
  ]);
  assert.equal(results.filter(result => result.accepted).length, 1);
  const selected = results[0].accepted ? 0 : 1;
  const recorded = await store.load(code);
  assert.equal((await submit(store, credentials[1], display, [choiceA, choiceB][selected], 3 + selected)).accepted, true);
  assert.equal((await store.load(code)).revision, recorded.revision);
  const replay = await call(store, {
    op: 'act', ...credentials[1], window: display.window, nonce: nonce(3 + selected),
    action: [choiceA, choiceB][1 - selected],
  });
  assert.equal(replay.data.error.code, 'nonce');

  t.mock.timers.tick(60_000);
  await packetFor(store, credentials[2]);
  t.mock.timers.tick(31_000);
  const reconnected = await packetFor(store, credentials[2]);
  assert.equal(reconnected.seats[1].human, false);
  assert.equal(reconnected.seats[2].human, true);
  assert.equal((await call(store, { op: 'poll', ...credentials[1] })).status, 403);
  await send(store, { op: 'leave', ...credentials[2] });
  assert.equal(await store.load(code), null);
});

test('concurrent claimants in one event window are both recorded', async t => {
  const store = sqliteStore(t);
  const credentials = await makeRoom(store, 4);
  const { code } = credentials[0];
  await send(store, { op: 'start', ...credentials[0], length: 'single', tieBreak: false });
  let found;
  for (let i = 0; !found && i < 60; i++) {
    const state = newGame({ seed: i, length: 'single' });
    for (const action of actions(state, 0).filter(action => action.type === 'discard')) {
      const simulated = structuredClone(state);
      act(simulated, 0, action);
      const claimants = SEATS.filter(seat => actions(simulated, seat).some(option => option.type === 'pass'));
      if (claimants.length > 1) {
        found = { state, action, claimants };
        break;
      }
    }
  }
  assert.ok(found);
  const room = await store.load(code);
  await store.save({ ...room, game: found.state, revision: room.revision + 1 }, room.revision);
  const dealer = await packetFor(store, credentials[0]);
  const claim = await submit(store, credentials[0], dealer, found.action, 1);
  assert.equal(claim.view.stage, 'claim');
  assert.deepEqual(claim.view.pendingSeats, []);
  const before = await Promise.all(found.claimants.map(seat => packetFor(store, credentials[seat])));
  assert.ok(before.every(packet => packet.window === claim.window));
  const responses = await Promise.all(before.map(packet =>
    submit(store, credentials[packet.seat], packet, { type: 'pass' }, packet.seat + 2)));
  assert.ok(responses.every(response => response.accepted));
  const next = await packetFor(store, credentials[0]);
  assert.notEqual(next.view.stage, 'claim');
  assert.ok(next.window > claim.window);
});

test('idle rooms are swept when a new room is created', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const store = sqliteStore(t);
  const [first] = await makeRoom(store, 1);
  t.mock.timers.tick(31 * 60_000);
  assert.equal((await call(store, { op: 'poll', ...first })).status, 404);
  await makeRoom(store, 1);
  assert.equal(await store.load(first.code), null);
});

test('a silent dealer is replaced by a bot and stops blocking play', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const store = createMemoryRoomStore();
  const [owner, guest] = await makeRoom(store, 2);
  await send(store, { op: 'start', ...owner, length: 'single', tieBreak: false });
  await seedGame(store, owner.code, '接手');
  const before = await packetFor(store, guest);
  assert.equal(before.view.turn, 0);
  t.mock.timers.tick(60_000);
  await packetFor(store, guest);
  t.mock.timers.tick(31_000);
  const after = await packetFor(store, guest);
  assert.equal(after.seats[0].human, false);
  assert.ok(after.window > before.window);
  assert.equal((await call(store, { op: 'poll', ...owner })).data.error.code, 'seat');
});
