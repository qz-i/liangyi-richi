import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { newGame, viewFor } from '../dist/core/game.js';
import { mountBoard } from '../dist/ui/board.js';

function fixture(t) {
  const dom = new JSDOM('<div id="host"></div>', {pretendToBeVisual:true, url:'https://liangyi.test/'});
  const {window} = dom;
  const {document} = window;
  const actions = [];
  const host = document.querySelector('#host');
  const board = mountBoard(host, {onAction(action) { actions.push(action); return true; }});
  t.after(() => { board.destroy(); window.close(); });
  const find = selector => document.querySelector(selector);
  function key(key, init = {}) {
    const event = new window.KeyboardEvent('keydown', {bubbles:true, cancelable:true, key, ...init});
    document.activeElement.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return {window, document, host, board, actions, find, key};
}

function turnView() {
  const hand = [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52];
  const view = viewFor(newGame({seed:'table-palette'}), 0);
  Object.assign(view.players[0], {hand, handCount:hand.length, draw:hand.at(-1)});
  view.actions = hand.map(tile => ({type:'discard', tile}));
  view.doraIndicators = [100];
  return view;
}

test('palette panel switches presets and custom colors without closing', t => {
  const ui = fixture(t);
  ui.board.update(turnView());
  const table = ui.find('.ly-table');
  const button = ui.find('[data-command="palette"]');
  assert.equal(table.dataset.palette, 'verdant');
  assert.ok(button);
  button.click();
  const panel = ui.find('.ly-palette-panel');
  assert.ok(panel);
  assert.equal(panel.hidden, false);
  const options = [...panel.querySelectorAll('[data-palette-id]')];
  assert.ok(options.length >= 24);
  const moon = options.find(option => option.dataset.paletteId === 'moon');
  assert.ok(moon, 'moon preset is available');
  moon.click();
  assert.equal(table.dataset.palette, 'moon');
  assert.equal(panel.hidden, false);
  const color = panel.querySelector('input[type="color"]');
  assert.ok(color);
  color.value = '#123abc';
  color.dispatchEvent(new ui.window.Event('input', {bubbles:true}));
  assert.equal(table.dataset.palette, 'custom');
  assert.equal(panel.hidden, false);
  options.find(option => option.dataset.paletteId !== 'moon').click();
  assert.notEqual(table.dataset.palette, 'custom');
  assert.equal(panel.hidden, false);
  ui.key('Escape');
  assert.equal(panel.hidden, true);
  assert.equal(ui.document.activeElement, button);
});

test('palette choice survives remount and corrupt storage falls back to verdant', t => {
  const ui = fixture(t);
  ui.board.update(turnView());
  ui.find('[data-command="palette"]').click();
  ui.find('[data-palette-id="moon"]').click();
  ui.board.destroy();
  const secondHost = ui.document.createElement('div');
  ui.document.body.append(secondHost);
  const second = mountBoard(secondHost, {onAction() { return true; }});
  t.after(() => second.destroy());
  second.update(turnView());
  assert.equal(secondHost.querySelector('.ly-table').dataset.palette, 'moon');
  second.destroy();
  ui.window.localStorage.setItem('liangyi.v1.tablePalette', '{broken');
  const thirdHost = ui.document.createElement('div');
  ui.document.body.append(thirdHost);
  const third = mountBoard(thirdHost, {onAction() { return true; }});
  t.after(() => third.destroy());
  third.update(turnView());
  assert.equal(thirdHost.querySelector('.ly-table').dataset.palette, 'verdant');
});

test('palette keyboard controls do not trigger game actions', t => {
  const ui = fixture(t);
  ui.board.update(turnView());
  const button = ui.find('[data-command="palette"]');
  button.click();
  const input = ui.find('.ly-palette-panel input[type="color"]');
  input.focus();
  for (const key of ['d', 'ArrowLeft', 'ArrowRight']) ui.key(key);
  assert.deepEqual(ui.actions, []);
  ui.key('Escape');
  assert.deepEqual(ui.actions, []);
  assert.equal(ui.document.activeElement, button);
});

test('palette remains usable and survives remount when localStorage writes fail', t => {
  const ui = fixture(t);
  ui.board.update(turnView());
  const originalSetItem = ui.window.Storage.prototype.setItem;
  ui.window.Storage.prototype.setItem = function (key, value) {
    if (key === 'liangyi.v1.tablePalette') throw new ui.window.DOMException('Quota exceeded', 'QuotaExceededError');
    return originalSetItem.call(this, key, value);
  };
  t.after(() => { ui.window.Storage.prototype.setItem = originalSetItem; });
  ui.find('[data-command="palette"]').click();
  ui.find('[data-palette-id="moon"]').click();
  assert.equal(ui.find('.ly-table').dataset.palette, 'moon');
  ui.board.destroy();
  const host = ui.document.createElement('div');
  ui.document.body.append(host);
  const board = mountBoard(host, {onAction() { return true; }});
  t.after(() => board.destroy());
  board.update(turnView());
  assert.equal(host.querySelector('.ly-table').dataset.palette, 'moon');
});

test('body focus while palette is open cannot trigger a discard shortcut', t => {
  const ui = fixture(t);
  ui.board.update(turnView());
  ui.find('[data-command="palette"]').click();
  ui.document.body.focus();
  ui.key('d');
  assert.deepEqual(ui.actions, []);
  ui.key('Escape');
  assert.equal(ui.find('.ly-palette-panel').hidden, true);
  assert.deepEqual(ui.actions, []);
});

test('six digit custom HEX can be applied, replaced by a preset, and reset', t => {
  const ui = fixture(t);
  ui.board.update(turnView());
  ui.find('[data-command="palette"]').click();
  const table = ui.find('.ly-table');
  const text = ui.find('.ly-palette-panel input[type="text"]');
  assert.ok(text);
  text.value = '#12AB34';
  text.dispatchEvent(new ui.window.Event('input', {bubbles:true}));
  const recall = ui.find('.ly-palette-recall');
  assert.ok(recall);
  recall.click();
  assert.equal(table.dataset.palette, 'custom');
  assert.equal(table.style.getPropertyValue('--pt-base').toLowerCase(), '#12ab34');
  ui.find('[data-palette-id="moon"]').click();
  assert.equal(table.dataset.palette, 'moon');
  ui.find('.ly-palette-reset').click();
  assert.equal(table.dataset.palette, 'verdant');
});
