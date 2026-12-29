import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { newGame, viewFor } from '../dist/core/game.js';
import { mountBoard } from '../dist/ui/board.js';

function setup(t, submit) {
  const { window } = new JSDOM('<main></main><button id="outside">Outside</button>', {pretendToBeVisual:true});
  const { document } = window;
  const media = new window.EventTarget();
  media.matches = false;
  window.matchMedia = () => media;
  const find = selector => document.querySelector(selector);
  const tile = id => find('[data-hand-id="' + id + '"]');
  const sent = [];
  const view = viewFor(newGame({seed:'feel'}), 0);
  const hand = [0,32,36,68,72,104,108,112,116,120,124,128,132,133];
  Object.assign(view.players[0], {hand, handCount:hand.length, draw:133});
  view.actions = hand.map(tile => ({type:'discard', tile}));
  view.doraIndicators = [100];
  const board = mountBoard(find('main'), {onAction(action) {
    sent.push(action);
    return submit?.(action) ?? true;
  }});
  board.update(view);
  // Stable, non-overlapping hit boxes without relying on jsdom layout.
  find('.ly-stage').getBoundingClientRect = () => ({left:0, top:20, width:1024, height:632});
  hand.forEach((id, index) => {
    const left = 180 + index * 45;
    tile(id).getBoundingClientRect = () => ({left, top:540, right:left+44, bottom:600, width:44, height:60});
  });
  const pointer = (element, type, x = 211, y = 582, mode = 'touch', detail = 1, pointerId = 1) => {
    const event = new window.MouseEvent(type, {clientX:x, clientY:y, detail, bubbles:true, cancelable:true});
    Object.defineProperties(event, {pointerType:{value:mode}, pointerId:{value:pointerId}, isPrimary:{value:pointerId === 1}});
    element.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const click = (id, detail = 1) => pointer(tile(id), 'click', 211, 582, 'mouse', detail);
  const key = (key, repeat = false) => !document.activeElement.dispatchEvent(
    new window.KeyboardEvent('keydown', {key, repeat, cancelable:true, bubbles:true}));
  const selected = () => find('[data-hand-id][aria-pressed="true"]');
  t.after(() => { board.destroy(); window.close(); });
  return {window, document, media, find, tile, board, view, sent, pointer, click, key, selected};
}

test('keyboard skips locked tiles and leaves no stale highlight or wait preview on blur', t => {
  const ui = setup(t);
  ui.view.players[0].riichi = true;
  ui.board.update({...ui.view, actions:[{type:'discard', tile:133}]});
  assert.equal(ui.key('ArrowRight'), true);
  assert.equal(ui.document.activeElement, ui.tile(133));
  assert.ok(ui.find('.ly-tile-match'));
  assert.equal(ui.key('ArrowLeft'), true);
  assert.equal(ui.document.activeElement, ui.tile(133));
  assert.equal(ui.key('Enter', true), true);
  ui.find('#outside').focus();
  assert.equal(ui.find('.ly-tile-match'), null);
  assert.equal(ui.find('.ly-wait-strip'), null);
  ui.find('.ly-table').focus();
  ui.board.update({...ui.view, actions:[]});
  assert.equal(ui.key('ArrowRight'), false);
  assert.deepEqual(ui.sent, []);
});

test('a horizontal sweep previews the tile under the finger and needs a separate confirmation', t => {
  const ui = setup(t);
  const start = ui.tile(0);
  ui.pointer(start, 'pointerdown');
  ui.pointer(start, 'pointermove', 788, 542);
  assert.equal(start.classList.contains('ly-lit-drag'), false);
  assert.equal(ui.selected(), ui.tile(133));
  assert.ok(ui.tile(133).querySelector('.ly-tile-match'));
  assert.equal(ui.find('.ly-finger-guide').hidden, false);
  assert.equal(ui.document.querySelectorAll('.ly-wait-item').length, 13);
  ui.pointer(start, 'pointerup', 788, 542);
  assert.equal(ui.find('.ly-finger-guide').hidden, true);
  ui.click(133);
  assert.deepEqual(ui.sent, []);
  assert.equal(ui.selected(), ui.tile(133));
  ui.pointer(ui.tile(133), 'pointerdown', 788);
  ui.pointer(ui.tile(133), 'pointerup', 788);
  assert.deepEqual(ui.sent, [{type:'discard', tile:133}]);
});

test('sideways curves, forbidden slots and cancellation restore the original selection', t => {
  const ui = setup(t);
  ui.board.update({...ui.view, actions:ui.view.actions.filter(a => a.tile !== 32)});
  const first = ui.tile(0);
  ui.pointer(first, 'pointerdown');
  ui.pointer(first, 'pointerup');
  ui.pointer(first, 'pointerdown');
  ui.pointer(first, 'pointermove', 788);
  assert.equal(ui.selected(), ui.tile(133));
  ui.pointer(first, 'pointercancel', 788);
  assert.equal(ui.selected(), first);
  ui.pointer(first, 'pointerdown');
  ui.pointer(first, 'pointerup', 250, 545);
  assert.equal(ui.selected(), first);
  ui.pointer(first, 'pointerdown');
  ui.pointer(first, 'pointermove', 301);
  ui.pointer(first, 'pointerup', 211, 490);
  assert.deepEqual(ui.sent, []);
  assert.equal(ui.selected(), first);
});

test('a fast 33px pen flick works without a move event and ignores a second pointer', t => {
  const ui = setup(t);
  const first = ui.tile(0);
  ui.pointer(first, 'pointerdown', 211, 582, 'pen');
  ui.pointer(first, 'pointerup', 211, 525, 'touch', 1, 2);
  assert.deepEqual(ui.sent, []);
  ui.pointer(first, 'pointerup', 223, 549, 'pen');
  assert.deepEqual(ui.sent, [{type:'discard', tile:0}]);
});

test('mouse lifting follows the final direction, releases outside and cancels on focus loss', t => {
  const ui = setup(t, () => false);
  const first = ui.tile(0);
  const mouse = (type, x, y, target = first) => ui.pointer(target, type, x, y, 'mouse');
  for (const reason of ['blur','outside','capturedOutside','changeDirection','escape','lostpointercapture']) {
    mouse('pointerdown', 211, 582);
    mouse('pointermove', 220, 545);
    assert.ok(first.classList.contains('ly-lit-drag'));
    if (reason === 'blur') ui.window.dispatchEvent(new ui.window.Event('blur'));
    if (reason === 'escape') assert.equal(ui.key('Escape'), true);
    if (reason === 'lostpointercapture') mouse('lostpointercapture', 220, 545);
    if (reason === 'changeDirection') {
      mouse('pointermove', 299, 545);
      assert.equal(first.classList.contains('ly-lit-drag'), false);
    }
    mouse('pointerup', 220, reason === 'capturedOutside' ? 10 : 545, reason === 'outside' ? ui.find('#outside') : first);
    ui.click(0);
    assert.equal(ui.find('.ly-dragging, .ly-lit-drag'), null);
    assert.deepEqual(ui.sent, []);
  }
  mouse('pointerdown', 211, 582);
  mouse('pointerup', 220, 549);
  ui.click(0);
  assert.deepEqual(ui.sent, [{type:'discard', tile:0}]);
});

test('only a submitted multi-click is suppressed after a synchronous new turn', t => {
  let accept = false;
  const ui = setup(t, () => {
    const next = structuredClone(ui.view);
    next.event = {type:'draw', seat:0, serial:ui.view.event.serial + 8};
    ui.view = next;
    ui.board.update(next);
    return accept;
  });
  ui.click(0);
  accept = true;
  ui.click(32, 2);
  ui.click(36, 3);
  assert.deepEqual(ui.sent.map(a => a.tile), [0,32]);
  ui.board.update(ui.view, {twoClick:true});
  ui.click(36);
  assert.equal(ui.selected(), ui.tile(36));
  ui.click(36, 2);
  ui.click(68, 3);
  assert.deepEqual(ui.sent.map(a => a.tile), [0,32,36]);
  ui.click(68);
  assert.deepEqual(ui.sent.map(a => a.tile), [0,32,36,68]);
});

test('a poll preserves an armed lift while a turn change cancels the release and native click', t => {
  const ui = setup(t);
  const first = ui.tile(0);
  const mouse = (type, y = 582) => ui.pointer(first, type, 211, y, 'mouse');
  mouse('pointerdown');
  mouse('pointermove', 549);
  ui.board.update(structuredClone(ui.view));
  assert.ok(first.classList.contains('ly-lit-drag'));
  const next = {...ui.view, event:{type:'draw', seat:0, serial:ui.view.event.serial + 8}};
  ui.board.update(next, {twoClick:true});
  mouse('pointerup', 549);
  ui.click(0);
  assert.equal(ui.selected(), null);
  for (const detail of [1,2]) {
    mouse('pointerdown');
    mouse('pointerup');
    ui.click(0, detail);
    assert.equal(ui.sent.length, detail - 1);
  }
  assert.deepEqual(ui.sent, [{type:'discard', tile:0}]);
});

test('the system motion preference resets the pointer light without another view', async t => {
  const ui = setup(t);
  const table = ui.find('.ly-table');
  const light = ui.find('.ly-table-gleam');
  ui.pointer(ui.tile(0), 'pointermove', 211, 582, 'mouse');
  await new Promise(resolve => ui.window.requestAnimationFrame(resolve));
  assert.equal(light.style.opacity, '1');
  const reduce = value => {
    ui.media.matches = value;
    ui.media.dispatchEvent(new ui.window.Event('change'));
  };
  reduce(true);
  assert.equal(light.style.opacity, '0');
  assert.ok(table.classList.contains('ly-reduced-motion'));
  reduce(false);
  assert.equal(table.classList.contains('ly-reduced-motion'), false);
  ui.board.update(ui.view, {reducedMotion:true});
  reduce(false);
  assert.ok(table.classList.contains('ly-reduced-motion'));
});
