import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { newGame, viewFor } from '../dist/core/game.js';
import { mountBoard } from '../dist/ui/board.js';

function fixture(t, onAction) {
  const dom = new JSDOM('<div id="host"></div><button id="outside">Outside</button>', {pretendToBeVisual:true});
  const {window} = dom;
  const {document} = window;
  const captures = new Map();
  const actions = [];
  const sounds = [];
  window.Element.prototype.setPointerCapture = function (id) { captures.set(id, this); };
  window.Element.prototype.hasPointerCapture = function (id) { return captures.get(id) === this; };
  window.Element.prototype.releasePointerCapture = function (id) { captures.delete(id); };
  const host = document.querySelector('#host');
  const board = mountBoard(host, {
    onAction(action) {
      actions.push(action);
      return onAction?.(action) ?? true;
    },
    playSound(name) { sounds.push(name); },
  });
  t.after(() => { board.destroy(); window.close(); });
  const find = selector => document.querySelector(selector);
  function mouse(node, type = 'click', init = {}) {
    node.dispatchEvent(new window.MouseEvent(type, {bubbles:true, cancelable:true, detail:1, ...init}));
  }
  function pointer(node, type, clientY = 100, pointerType = 'touch') {
    const event = new window.MouseEvent(type, {bubbles:true, cancelable:true, clientY});
    Object.defineProperties(event, {
      pointerType: {value:pointerType}, pointerId: {value:1}, isPrimary: {value:true},
    });
    node.dispatchEvent(event);
  }
  function key(key, node = document.activeElement, init = {}) {
    const event = new window.KeyboardEvent('keydown', {bubbles:true, cancelable:true, key, ...init});
    node.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return {
    board, host, document, captures, actions, sounds, find, mouse, pointer, key,
    hand: id => find(`[data-hand-id="${id}"]`),
    button: type => find(`button[data-type="${type}"]`),
    tap(node) {
      pointer(node, 'pointerdown');
      pointer(node, 'pointerup');
      mouse(node);
    },
  };
}

function turnView(hand = [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52], draw = hand.at(-1)) {
  const view = viewFor(newGame({seed:'board-input'}), 0);
  Object.assign(view.players[0], {hand, handCount:hand.length, draw});
  view.actions = hand.map(tile => ({type:'discard', tile}));
  view.doraIndicators = [100];
  return view;
}

function claimView(view, actions = [{type:'pass'}]) {
  return {...view, stage:'claim', turn:1, actions, claim:{type:'discard', seat:1, tile:2},
    event:{serial:view.event.serial + 1, type:'discard', seat:1, tile:2}};
}

test('mouse and keyboard activate offered tiles with the intended confirmation behavior', t => {
  const ui = fixture(t, () => false);
  const view = turnView();
  ui.board.update(view);
  ui.mouse(ui.hand(0));
  assert.deepEqual(ui.actions, [{type:'discard', tile:0}]);
  ui.board.update(view, {twoClick:true});
  ui.mouse(ui.hand(4));
  ui.mouse(ui.hand(8));
  assert.equal(ui.actions.length, 1);
  assert.equal(ui.hand(8).getAttribute('aria-pressed'), 'true');
  assert.equal(ui.key('Escape'), true);
  assert.equal(ui.hand(8).getAttribute('aria-pressed'), 'false');
  ui.mouse(ui.hand(8));
  ui.mouse(ui.hand(8));
  assert.deepEqual(ui.actions.at(-1), {type:'discard', tile:8});
  ui.hand(8).focus();
  assert.equal(ui.key('ArrowRight'), true);
  assert.equal(ui.document.activeElement, ui.hand(12));
  ui.document.activeElement.click();
  assert.deepEqual(ui.actions.at(-1), {type:'discard', tile:12});
});

test('touch preview, canceled drag and confirming drag release capture without repeating actions', t => {
  const ui = fixture(t, () => false);
  ui.board.update(turnView());
  ui.tap(ui.hand(0));
  assert.equal(ui.actions.length, 0);
  assert.equal(ui.hand(0).getAttribute('aria-pressed'), 'true');
  ui.tap(ui.hand(0));
  assert.deepEqual(ui.actions, [{type:'discard', tile:0}]);
  const dragged = ui.hand(4);
  ui.pointer(dragged, 'pointerdown');
  ui.pointer(dragged, 'pointermove', 45);
  ui.pointer(dragged, 'pointercancel', 45);
  assert.equal(ui.captures.size, 0);
  assert.equal(dragged.style.getPropertyValue('--lift-y'), '');
  assert.equal(ui.actions.length, 1);
  ui.pointer(dragged, 'pointerdown');
  ui.pointer(dragged, 'pointermove', 67);
  ui.pointer(dragged, 'pointerup', 67);
  ui.mouse(dragged);
  ui.mouse(ui.hand(8)); // A legacy compatibility click may land on a different tile after redraw.
  assert.deepEqual(ui.actions.at(-1), {type:'discard', tile:4});
  assert.equal(ui.actions.length, 2);
  ui.pointer(ui.hand(8), 'pointerdown', 100, 'mouse');
  ui.mouse(ui.hand(8));
  assert.deepEqual(ui.actions.at(-1), {type:'discard', tile:8});
});

test('a late touch release and compatibility click cannot use an updated turn; stale events are ignored', t => {
  const ui = fixture(t);
  const first = turnView();
  ui.board.update(first);
  const tile = ui.hand(4);
  ui.pointer(tile, 'pointerdown');
  ui.pointer(tile, 'pointermove', 49);
  const next = {...first, event:{type:'draw', serial:first.event.serial + 2, seat:0},
    actions:[{type:'discard', tile:4}]};
  ui.board.update(next);
  assert.equal(ui.captures.size, 0);
  assert.equal(tile.style.getPropertyValue('--lift-y'), '');
  ui.pointer(tile, 'pointerup', 49);
  ui.mouse(tile);
  assert.equal(ui.actions.length, 0);
  ui.board.update(first);
  assert.equal(ui.hand(0).getAttribute('aria-disabled'), 'true');
  assert.equal(ui.hand(4).getAttribute('aria-disabled'), 'false');
});

test('riichi selection and withdrawal preserve the shortcut and legal actions', t => {
  const ui = fixture(t, () => false);
  const view = turnView();
  view.actions.push({type:'riichi', tile:4});
  ui.board.update(view);
  ui.button('riichi').focus();
  ui.button('riichi').click();
  assert.equal(ui.hand(0).getAttribute('aria-disabled'), 'true');
  assert.equal(ui.document.activeElement, ui.hand(4));
  assert.equal(ui.key('Escape'), true);
  assert.equal(ui.document.activeElement, ui.button('riichi'));
  assert.deepEqual(ui.actions, []);
  ui.button('riichi').click();
  ui.mouse(ui.hand(4));
  assert.deepEqual(ui.actions, [{type:'riichi', tile:4}]);
  ui.button('back').click();
  ui.mouse(ui.hand(4), 'contextmenu', {button:2});
  assert.deepEqual(ui.actions.at(-1), {type:'discard', tile:52});
  assert.equal(ui.key('D'), true);
  assert.deepEqual(ui.actions.at(-1), {type:'discard', tile:52});
});

test('choices, shortcuts and the shell modal use the right action without bypassing inert', t => {
  const ui = fixture(t, () => false);
  const view = claimView(turnView(), [{type:'pass'}, {type:'chi', tiles:[0, 4]}, {type:'chi', tiles:[4, 8]}]);
  ui.board.update(view);
  ui.button('chi').focus();
  ui.button('chi').click();
  assert.equal(ui.document.activeElement.dataset.option, '0');
  assert.equal(ui.key('Escape'), true);
  assert.equal(ui.document.activeElement, ui.button('chi'));
  assert.equal(ui.actions.length, 0);
  ui.host.setAttribute('inert', '');
  assert.equal(ui.key('D'), false);
  ui.mouse(ui.hand(0), 'contextmenu', {button:2});
  ui.button('pass').click();
  assert.deepEqual(ui.actions, []);
  ui.host.removeAttribute('inert');
  assert.equal(ui.key('D'), true);
  ui.mouse(ui.hand(0), 'contextmenu', {button:2});
  assert.equal(ui.key('Escape'), true);
  assert.deepEqual(ui.actions, [{type:'pass'}, {type:'pass'}, {type:'pass'}]);
});

test('unchanged polls preserve the action lock and redraw cues; a rejected promise permits retry', async t => {
  let reject;
  const ui = fixture(t, () => new Promise((resolve, rejectAction) => { reject = rejectAction; }));
  const view = turnView();
  ui.board.update(view);
  assert.equal(ui.sounds.filter(sound => sound === 'deal').length, 1);
  const next = {...view, event:{type:'draw', seat:0, serial:view.event.serial + 1}};
  ui.board.update(next);
  assert.ok(ui.hand(52).classList.contains('ly-arriving'));
  ui.board.update(structuredClone(next));
  assert.ok(ui.hand(52).classList.contains('ly-arriving'));
  assert.equal(ui.sounds.filter(sound => sound === 'draw').length, 1);
  ui.mouse(ui.hand(0));
  ui.board.update(structuredClone(next));
  ui.mouse(ui.hand(4));
  assert.equal(ui.actions.length, 1);
  reject(new Error('Connection interrupted'));
  await Promise.resolve();
  ui.mouse(ui.hand(4));
  assert.equal(ui.actions.length, 2);
});

test('timeout unlocks only the original submission and permits the same action again', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const ui = fixture(t);
  const view = turnView();
  ui.board.update(view);
  ui.mouse(ui.hand(0));
  t.mock.timers.tick(1599);
  ui.mouse(ui.hand(4));
  assert.deepEqual(ui.actions, [{type:'discard', tile:0}]);
  t.mock.timers.tick(1);
  ui.mouse(ui.hand(0));
  assert.deepEqual(ui.actions, [{type:'discard', tile:0}, {type:'discard', tile:0}]);
});

test('settlement handles Tab even when it has no available button and releases listeners on destroy', t => {
  const ui = fixture(t);
  const view = turnView();
  ui.board.update(view);
  const result = {...view, stage:'result', actions:[], result:{
    type:'exhaustive', tenpai:[], deltas:[0,0,0,0], points:[25000,25000,25000,25000], winners:[], revealed:[],
  }, event:{type:'result', serial:view.event.serial + 1}};
  ui.hand(4).focus();
  ui.board.update(result);
  assert.equal(ui.document.activeElement, ui.find('.ly-result'));
  assert.equal(ui.key('Tab'), true);
  assert.equal(ui.document.activeElement, ui.find('.ly-result'));
  const next = {...result, actions:[{type:'next'}]};
  ui.board.update(next);
  assert.equal(ui.document.activeElement, ui.button('next'));
  assert.equal(ui.key('Tab', ui.button('next'), {shiftKey:true}), true);
  assert.equal(ui.document.activeElement, ui.button('next'));
  ui.board.update({...view, event:{type:'start', serial:result.event.serial + 1}});
  ui.board.destroy();
  ui.document.body.focus();
  assert.equal(ui.key('D'), false);
  assert.equal(ui.actions.length, 0);
});

test('ordinary open-hand wait hints count claimed discards once and annotate no-yaku ron', t => {
  const ui = fixture(t);
  const view = turnView([48, 52, 56, 80, 84, 88, 116, 117, 17, 24, 132]);
  view.players[0].melds = [{type:'chi', tiles:[0, 4, 8], from:3, called:0}];
  view.players[1].melds = [{type:'pon', tiles:[20, 21, 22], from:2, called:20}];
  view.players[2].discards = [{tile:20, calledBy:1}];
  view.players[3].discards = [{tile:0, calledBy:0}];
  ui.board.update(view);
  ui.hand(132).focus();
  const strip = ui.find('.ly-wait-strip');
  assert.match(strip.textContent, /听牌.*未见/s);
  assert.equal(strip.querySelector('.ly-wait-item [data-kind]').dataset.kind, '5');
  assert.equal(strip.querySelector('.ly-wait-item small').textContent, '1');
  assert.match(strip.textContent, /通常荣和无役/);
  assert.ok(strip.querySelector('.ly-wait-item--no-yaku'));
  ui.board.update(view, {hints:false});
  assert.equal(ui.find('.ly-wait-strip'), null);
});

test('regular hints retain thirteen structural waits, including hypothetical own-discard furiten', t => {
  const ui = fixture(t);
  const view = turnView([0, 32, 36, 68, 72, 104, 108, 112, 116, 120, 124, 128, 132, 133]);
  ui.board.update(view);
  ui.pointer(ui.hand(133), 'pointerover', 100, 'mouse');
  const strip = ui.find('.ly-wait-strip');
  assert.equal(strip.querySelectorAll('.ly-wait-item').length, 13);
  assert.match(strip.textContent, /振听/);
  assert.equal(strip.querySelector('.ly-wait-item--no-yaku'), null);
});
