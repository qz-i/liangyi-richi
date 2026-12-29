import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { act, newGame, viewFor } from '../dist/core/game.js';
import { publicResult } from '../dist/core/local.js';
import { finalStandings } from '../dist/core/settlement.js';
import { mountBoard } from '../dist/ui/board.js';

function table(t, callbacks = {}) {
  const dom = new JSDOM('<main></main>', {pretendToBeVisual:true});
  const document = dom.window.document;
  const board = mountBoard(document.querySelector('main'), callbacks);
  t.after(() => { board.destroy(); dom.window.close(); });
  return {board, document, find:selector => document.querySelector(selector),
    all:selector => [...document.querySelectorAll(selector)]};
}

function tsumo() {
  const state = newGame({seed:'settlement'});
  state.uninterrupted = false;
  Object.assign(state.players[0], {
    hand:[0, 4, 8, 12, 16, 20, 36, 40, 44, 72, 76, 80, 124, 125],
    draw:16, riichi:true, points:24000,
  });
  state.kyotaku = 1;
  act(state, 0, {type:'tsumo'});
  return state;
}

test('a public tsumo keeps the red winning tile distinct and can continue without an animation delay', t => {
  const state = tsumo();
  const view = publicResult(viewFor(state, 0));
  let submitted;
  const {board, document, find, all} = table(t, {
    onAction(action) {
      submitted = action;
      act(state, 0, action);
      board.update(viewFor(state, 0));
    },
  });
  board.update(view);
  const next = find('.ly-result [data-type="next"]');
  assert.equal(document.activeElement, next);
  assert.equal(find('.ly-winning-tile').getAttribute('aria-label'), '赤五万');
  assert.equal(all('.ly-revealed-hand .ly-tile').length, 14);
  assert.equal(all('.ly-result-dora .ly-tile').length, 2);
  assert.equal(find('.ly-winner-points strong').textContent, find('.ly-payout--won small').textContent);
  assert.match(find('.ly-yaku-total').textContent, /翻.*符/);
  find('.ly-fu summary').click();
  const polled = structuredClone(view);
  board.update(polled);
  assert.ok(find('.ly-fu').open);
  assert.match(find('.ly-fu').textContent, /底符/);
  next.click();
  assert.equal(submitted, polled.actions[0]);
  assert.equal(state.stage, 'turn');
  assert.equal(find('.ly-result'), null);
  assert.equal(find('.ly-stage').hasAttribute('inert'), false);
});

test('multi-ron keeps each hand, liability and score distinct while waiting for the room', t => {
  const state = tsumo();
  const {board, find, all} = table(t);
  const view = publicResult(viewFor(state, 0));
  const first = view.result.winners[0];
  first.from = 1;
  first.score.plus = 1;
  first.score.totalHan++;
  view.players[1].name = '<img src=x>';
  view.result.winners.push({...first, seat:2, liability:{seat:3, yaku:'大三元'},
    score:{yakuman:1, yaku:[{name:'大三元', yakuman:1}], limit:'役满'}});
  Object.assign(view.result, {type:'ron', deltas:[12000, -28000, 32000, -16000],
    points:[37000, -3000, 57000, 9000], uraIndicators:[]});
  view.actions = [];
  board.update(view, {reducedMotion:true});
  assert.ok(find('.ly-reduced-motion'));
  assert.equal(all('.ly-winning-slot').length, 2);
  assert.deepEqual(all('.ly-winner-points strong').map(n => n.textContent), ['+12,000','+32,000']);
  assert.equal(all('.ly-payout--won').length, 2);
  assert.equal(all('.ly-result-dora').length, 1);
  assert.match(find('.ly-result-dora').textContent, /表宝牌/);
  assert.match(find('.ly-liability').textContent, /承包大三元/);
  assert.match(find('.ly-yaku-sum').textContent, /高符附翻/);
  assert.equal(all('.ly-fu').length, 1);
  assert.equal(find('.ly-result img'), null);
  assert.match(find('.ly-winner-id').textContent, /<img src=x> 放铳/);
  assert.equal(find('.ly-result button'), null);
  assert.match(find('.ly-result-footer [role="status"]').textContent, /等待/);
});

test('only revealed tenpai hands appear on a draw, never private waits or furiten', t => {
  const {board, find, all} = table(t);
  const view = viewFor(newGame({seed:'tenpai'}), 0);
  const revealed = [null, [0, 4, 8, 12, 16, 20, 36, 40, 44, 72, 76, 80, 124], null, null];
  Object.assign(view, {stage:'result', furiten:'riichi', actions:[{type:'next'}],
    event:{type:'result', serial:2}, result:{type:'exhaustive', winners:[], tenpai:[1], revealed,
      deltas:[-1000, 3000, -1000, -1000], points:[24000, 28000, 24000, 24000]}});
  board.update(view);
  assert.equal(all('.ly-result .ly-tile').length, 13);
  assert.equal(all('.ly-payout').length, 4);
  assert.match(find('.ly-revealed-draw').textContent, /南家.*听牌/);
  assert.doesNotMatch(find('.ly-result').textContent, /振听/);
  assert.equal(find('.ly-result-dora'), null);
});

test('tied leaders share first place, and rematch is available only when supplied', t => {
  const view = viewFor(newGame({seed:'tied'}), 1);
  Object.assign(view, {stage:'end', actions:[], event:{serial:3, type:'end'},
    standings:finalStandings(view.players, 0)});
  let rematches = 0, exits = 0;
  const local = table(t, {onRematch() { rematches++; }, onExit() { exits++; }});
  local.board.update(view);
  assert.equal(local.all('.ly-standing--first').length, 4);
  assert.equal(local.all('.ly-standing--self').length, 1);
  assert.equal(local.document.activeElement, local.find('[data-command="rematch"]'));
  local.document.activeElement.click();
  local.find('[data-command="exit"]').click();
  assert.deepEqual([rematches, exits], [1, 1]);
  const room = table(t);
  room.board.update(view);
  assert.equal(room.find('[data-command="rematch"]'), null);
  assert.equal(room.document.activeElement, room.find('[data-command="exit"]'));
});
