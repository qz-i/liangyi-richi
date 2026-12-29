import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLocalTable, newLocalMatch } from '../dist/core/local.js';

function localMatch(humans = 1, seed = 'handover') {
  return newLocalMatch({ mode: humans === 1 ? 'solo' : 'local', names: ['一', '二', '三', '四'],
    humans, length: 'single' }, 0, seed);
}

function harness(match, speed = 'normal') {
  const frames = [];
  const saves = [];
  const timers = new Map();
  let clock = 0;
  const table = createLocalTable(match, {
    speed, random: () => 0.5,
    onFrame: frame => frames.push(frame),
    onSave: record => saves.push(structuredClone(record)),
    onError: error => { throw error; },
    setTimer(callback, delay) { timers.set(++clock, { callback, delay }); return clock; },
    clearTimer: key => timers.delete(key),
  });
  table.resume();
  return {
    table, frames, saves, timers,
    get frame() { return frames.at(-1); },
    advance() {
      assert.equal(timers.size, 1);
      const [key, entry] = timers.entries().next().value;
      timers.delete(key);
      entry.callback();
    },
  };
}

test('solo starts on the human and bot pacing pauses and responds to speed changes', () => {
  const game = harness(localMatch());
  assert.equal(game.frame.view.seat, 0);
  assert.equal(game.frame.view.dealer, 0);
  assert.equal(game.frame.view.stage, 'turn');
  assert.equal(game.table.submit({ type: 'discard', tile: -1 }), false);
  const discard = game.frame.view.actions.find(entry => entry.type === 'discard');
  assert.equal(game.table.submit(discard), true);
  assert.equal(game.saves.length, 1);
  assert.equal(game.timers.size, 1);
  game.table.pause();
  assert.equal(game.timers.size, 0);
  assert.equal(game.table.submit(discard), false);
  game.table.setSpeed('fast');
  game.table.resume();
  assert.equal(game.timers.size, 1);
  const delay = [...game.timers.values()][0].delay;
  assert.ok(delay > 0 && delay <= 320);
  game.advance();
  assert.equal(game.saves.length, 2);
  assert.ok(game.frames.at(-1).view.event.serial >= game.frames.at(-2).view.event.serial);
  game.table.destroy();
  assert.equal(game.timers.size, 0);
});

test('restoring a personalized hotseat claim requires handover and never renders the other claimant', () => {
  const match = localMatch(4);
  // A previously committed discard with multiple simultaneous decisions, stored during handover.
  match.state.stage = 'claim';
  match.state.turn = 0;
  match.state.claim = { type: 'discard', seat: 0, tile: 60, nextSeats: [1, 2, 3],
    offers: [[], [{ type: 'pass' }, { type: 'chi', tiles: [56, 64] }],
      [{ type: 'pass' }, { type: 'pon', tiles: [61, 62] }], []],
    responses: [null, null, null, null], declinedWaits: [false, false, false, false] };
  const game = harness(JSON.parse(JSON.stringify(match)));
  assert.deepEqual(game.frame.handover, { seat: 1, name: '二', avatar: 1, wind: '南' });
  assert.equal(game.frame.view, null);
  assert.equal(game.table.submit({ type: 'pass' }), false);
  assert.equal(game.table.acknowledge(2), false);
  assert.equal(game.table.acknowledge(1), true);
  assert.equal(game.frame.view.players[2].hand, null);
  assert.ok(game.frame.view.actions.some(({ type }) => type === 'chi'));
  assert.equal(game.table.submit({ type: 'pass' }), true);
  assert.equal(game.frame.handover.seat, 2);
  assert.equal(game.frame.view, null);
  assert.equal(game.table.submit({ type: 'pass' }), false);
  assert.equal(game.table.acknowledge(2), true);
  assert.equal(game.frame.view.players[1].hand, null);
  assert.ok(game.frame.view.actions.some(({ type }) => type === 'pon'));
  assert.equal(game.table.submit({ type: 'pass' }), true);
  assert.equal(game.frame.handover.seat, 1);
});

test('a caller who gets the next turn can keep playing without another handover', () => {
  const match = localMatch(2);
  const tile = match.state.players[1].hand[0];
  const tiles = match.state.players[1].hand.slice(0, 2);
  match.state.stage = 'claim';
  match.state.turn = 0;
  match.state.lastDiscard = { seat: 0, tile, calledBy: null };
  match.state.players[0].discards.push({ tile, calledBy: null });
  match.state.claim = { type: 'discard', seat: 0, tile, discardIndex: 0, nextSeats: [1, 2, 3],
    offers: [[], [{ type: 'pon', tiles }, { type: 'pass' }], [], []],
    responses: [null, null, null, null], declinedWaits: [false, false, false, false] };
  const game = harness(match);
  assert.equal(game.table.acknowledge(1), true);
  assert.equal(game.table.submit({ type: 'pon', tiles }), true);
  assert.equal(game.frame.handover, null);
  assert.equal(game.frame.view.turn, 1);
  assert.equal(game.frame.view.seat, 1);
  assert.equal(game.frame.view.stage, 'turn');
});

test('riichi tsumogiri is timed only if there is no self-draw win or concealed kan', () => {
  const base = localMatch();
  base.state.uninterrupted = false;
  const player = base.state.players[0];
  player.riichi = true;
  player.hand = [0, 1, 2, 4, 8, 12, 40, 44, 48, 92, 96, 100, 68];
  const choice = draw => {
    const match = structuredClone(base);
    match.state.players[0].draw = draw;
    match.state.players[0].hand.push(draw);
    return match;
  };
  const kan = harness(choice(3));
  assert.ok(kan.frame.view.actions.some(action => action.type === 'ankan'));
  assert.equal(kan.timers.size, 0);
  const win = harness(choice(69));
  assert.ok(win.frame.view.actions.some(action => action.type === 'tsumo'));
  assert.equal(win.timers.size, 0);
  const forced = harness(choice(80));
  assert.deepEqual(forced.frame.view.actions, [{ type: 'discard', tile: 80 }]);
  assert.equal(forced.timers.size, 1);
  forced.advance();
  assert.equal(forced.saves[0].state.lastDiscard.tile, 80);
});

for (const humans of [1, 2, 3, 4]) {
  test(`a complete match advances all turns and choices for ${humans} human seats`, () => {
    const game = harness(localMatch(humans, `complete-${humans}`), 'fast');
    for (let step = 0; step < 500; step++) {
      const { view, handover } = game.frame;
      if (handover) {
        assert.equal(view, null);
        assert.equal(game.timers.size, 0);
        assert.equal(game.table.acknowledge(handover.seat), true);
      } else if (view.stage === 'end') {
        assert.equal(view.standings.length, 4);
        assert.equal(game.saves.at(-1).state.stage, 'end');
        assert.equal(game.timers.size, 0);
        for (const [seat, player] of view.players.entries()) {
          assert.deepEqual(player.hand, view.result.revealed[seat]);
          assert.equal(player.draw, null);
        }
        return;
      } else if (view.actions.length && !game.timers.size) {
        const choice = view.actions.find(({ type }) => ['ron', 'tsumo', 'discard', 'pass', 'next', 'tenpai'].includes(type));
        assert.ok(choice ?? view.actions[0]);
        assert.equal(game.table.submit(choice ?? view.actions[0]), true);
      } else {
        game.advance();
      }
    }
    assert.fail('match did not finish');
  });
}
