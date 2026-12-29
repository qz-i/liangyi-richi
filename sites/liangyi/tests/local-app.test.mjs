import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { mountApp } from '../dist/app.js';
import { act, actions } from '../dist/core/game.js';
import { newLocalMatch } from '../dist/core/local.js';
import { handleRoom } from '../server/rooms.js';
import { createMemoryRoomStore } from '../server/store.js';

const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
const SAVE_KEY = 'liangyi.v1.local';

function fixture({ url = 'https://table.test/', saved } = {}) {
  const dom = new JSDOM(html, { url, pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  window.matchMedia = query => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  const originals = new Map();
  for (const key of ['document', 'window', 'AbortController', 'HTMLElement', 'HTMLInputElement', 'FormData']) {
    originals.set(key, globalThis[key]);
    globalThis[key] = window[key];
  }
  if (saved) window.localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
  const host = document.querySelector('#ly-app');
  let mounted;
  const select = selector => document.querySelector(selector);
  return {
    document, window, host, select,
    click(selector) {
      const button = select(selector);
      assert.ok(button, `Missing ${selector}`);
      button.click();
    },
    mount() { mounted = mountApp(host, select('#ly-overlays'), select('#ly-notice')); },
    unmount() { mounted.destroy(); mounted = null; },
    close() {
      mounted?.destroy();
      window.close();
      for (const [key, value] of originals) globalThis[key] = value;
    },
  };
}

function mountFixture(options) {
  const ui = fixture(options);
  ui.mount();
  return ui;
}

function cancel(ui, selector) {
  ui.select(selector).dispatchEvent(new ui.window.Event('cancel', { cancelable: true }));
}

async function until(predicate) {
  for (let attempt = 0; attempt < 120; attempt++) {
    const result = predicate();
    if (result) return result;
    await sleep(5);
  }
  assert.fail('Expected interface update was not observed');
}

test('solo setup, paused rules and settings return focus and persist across remounts', () => {
  const ui = mountFixture();
  try {
    ui.click('.ly-lobby [data-action="solo"]');
    assert.match(ui.select('dialog').textContent, /四家再轮一圈庄/);
    ui.click('dialog button[type="submit"]');
    assert.ok(ui.select('.ly-table'));
    assert.ok(!ui.select('.ly-handover'));
    assert.equal(ui.select('.ly-seat--self').dataset.playerSeat, '0');
    const menuButton = ui.select('[data-command="menu"]');
    menuButton.focus();
    menuButton.click();
    assert.ok(ui.host.hasAttribute('inert'));
    ui.click('[data-app-action="rules"]');
    assert.ok(ui.select('.ly-book-reader'));
    assert.ok(ui.host.hasAttribute('inert'));
    assert.equal(ui.select('[data-book-action="play"]'), null);
    cancel(ui, '.ly-book-reader');
    assert.ok(ui.select('.ly-app-dialog'));
    assert.ok(ui.host.hasAttribute('inert'));
    ui.click('[data-app-action="settings"]');
    const speed = ui.select('dialog input[name="speed"][value="fast"]');
    speed.checked = true;
    speed.dispatchEvent(new ui.window.Event('change', { bubbles: true }));
    cancel(ui, 'dialog');
    assert.ok(ui.select('.ly-app-dialog'));
    cancel(ui, '.ly-app-dialog');
    assert.equal(ui.host.hasAttribute('inert'), false);
    assert.equal(ui.document.activeElement, menuButton);
    ui.unmount();
    ui.mount();
    assert.ok(ui.select('.ly-lobby'));
    assert.equal(ui.select('.ly-table'), null);
    assert.equal(ui.select('[data-action="resume"]').hidden, false);
    ui.click('[data-action="settings"]');
    assert.equal(ui.select('dialog input[name="speed"][value="fast"]').checked, true);
    cancel(ui, 'dialog');
    ui.click('[data-action="resume"]');
    assert.ok(ui.select('.ly-table'));
  } finally { ui.close(); }
});

test('hotseat swaps the whole table for an opaque handoff and restores it only on acknowledgment', () => {
  const match = newLocalMatch({ mode: 'local', humans: 2, length: 'single', names: ['椿', '<b>凌</b>'] }, 1, 'privacy-dom');
  const discard = actions(match.state, 0).find(option => {
    if (option.type !== 'discard') return false;
    const state = structuredClone(match.state);
    act(state, 0, option);
    return state.stage === 'turn' && state.turn === 1;
  });
  assert.ok(discard);
  const ui = mountFixture({ saved: match });
  try {
    ui.click('[data-action="resume"]');
    assert.ok(ui.select('.ly-handover[data-seat="0"]'));
    assert.equal(ui.select('.ly-table'), null);
    assert.equal(ui.select('.ly-handover img').getAttribute('src'), './art/player-1.webp');
    ui.click('.ly-handover [data-app-action="ready"]');
    const priorTile = ui.select(`[data-hand-id="${discard.tile}"]`);
    assert.ok(priorTile);
    priorTile.click();
    assert.equal(priorTile.isConnected, false);
    assert.equal(ui.select('.ly-table'), null);
    assert.equal(ui.select('[data-hand-id]'), null);
    assert.equal(ui.select('.ly-handover h2 b').textContent, '<b>凌</b>');
    assert.notEqual(ui.select('.ly-handover h2 b').firstChild.nodeType, ui.window.Node.ELEMENT_NODE);
    assert.equal(ui.select('.ly-handover img').getAttribute('src'), './art/player-0.webp');
    assert.equal(ui.document.activeElement.id, 'ly-handover-title');
    const raw = JSON.parse(ui.window.localStorage.getItem(SAVE_KEY));
    assert.equal(raw.state.lastDiscard.tile, discard.tile);
    ui.click('.ly-handover [data-app-action="lobby"]');
    ui.click('[data-action="resume"]');
    assert.ok(ui.select('.ly-handover[data-seat="1"]'));
    assert.equal(ui.select('[data-hand-id]'), null);
    ui.click('.ly-handover [data-app-action="ready"]');
    assert.equal(ui.select('.ly-seat--self').dataset.playerSeat, '1');
    assert.ok(ui.select('[data-hand-id]'));
  } finally { ui.close(); }
});

test('settlement displays only revealed hands and records each completion once', () => {
  const match = newLocalMatch({ mode: 'local', humans: 3, length: 'single' }, 0, 'history-dom');
  match.state.turn = 1;
  match.state.uninterrupted = false;
  match.state.players[1].riichi = true;
  match.state.players[1].hand = [0, 1, 2, 4, 8, 12, 40, 44, 48, 92, 96, 100, 68, 69];
  match.state.players[1].draw = 69;
  act(match.state, 1, { type: 'tsumo' });
  const ui = mountFixture({ saved: match });
  try {
    ui.click('[data-action="resume"]');
    assert.ok(ui.select('.ly-result'));
    assert.equal(ui.select('[data-position="self"] [data-hand-id]'), null);
    assert.equal(ui.select('.ly-seat[data-player-seat="0"] .ly-hand [data-kind]'), null);
    assert.ok(ui.select('.ly-seat[data-player-seat="1"] .ly-hand [data-kind]'));
    ui.click('.ly-result [data-type="next"]');
    assert.match(ui.select('.ly-result h2').textContent, /对局结束/);
    const key = `liangyi.v1.history.${match.id}`;
    const history = ui.window.localStorage.getItem(key);
    assert.ok(history);
    assert.equal(JSON.parse(history).mode, 'local');
    assert.equal(ui.window.localStorage.getItem(SAVE_KEY), null);
    ui.click('.ly-result [data-command="exit"]');
    assert.equal(ui.select('[data-action="resume"]').hidden, true);
    ui.unmount();
    ui.window.localStorage.setItem(SAVE_KEY, JSON.stringify(match));
    ui.mount();
    ui.click('[data-action="resume"]');
    ui.click('.ly-result [data-type="next"]');
    assert.equal(ui.window.localStorage.getItem(key), history);
  } finally { ui.close(); }
});

test('a first-rules deep link opens outside the lobby and its play action opens solo setup', () => {
  const ui = mountFixture({ url: 'https://table.test/?rules=first' });
  try {
    assert.ok(ui.select('#ly-overlays .ly-book-reader'));
    assert.ok(ui.host.hasAttribute('inert'));
    ui.click('[data-book-action="play"]');
    assert.equal(ui.select('.ly-book-reader'), null);
    assert.equal(ui.host.hasAttribute('inert'), false);
    assert.match(ui.select('dialog').textContent, /开始对局/);
  } finally { ui.close(); }
});

test('an actual room can start and nesting or canceling menus keeps the room attached', async () => {
  const ui = fixture();
  const store = createMemoryRoomStore();
  const operations = [];
  ui.window.fetch = (resource, init) => {
    operations.push(JSON.parse(init.body).op);
    return handleRoom(new Request(new URL(resource, ui.window.location.href), {
      method: init.method, headers: init.headers, body: init.body,
    }), store);
  };
  ui.mount();
  try {
    ui.click('.ly-lobby [data-action="online"]');
    ui.click('.ly-online [data-action="create"]');
    await until(() => ui.select('.ly-online-room')?.hidden === false);
    const roomURL = ui.window.location.href;
    assert.match(roomURL, /\?room=[A-Z0-9]+$/);
    ui.click('.ly-online-start button[type="submit"]');
    await until(() => {
      const warning = ui.select('.ly-online-message[data-kind="warning"]');
      if (warning && !warning.hidden) assert.fail(warning.textContent || 'Room warned without a message');
      return ui.select('.ly-table');
    });
    assert.equal(ui.select('.ly-online'), null);
    assert.equal(ui.window.location.href, roomURL);
    ui.unmount();
    ui.mount();
    await until(() => ui.select('.ly-table'));
    assert.equal(operations.filter(op => op === 'start').length, 1);
    ui.click('.ly-table [data-command="menu"]');
    ui.click('.ly-app-dialog [data-app-action="rules"]');
    cancel(ui, '.ly-book-reader');
    ui.click('.ly-app-dialog [data-app-action="lobby"]');
    ui.click('.ly-app-dialog [data-app-action="stay"]');
    assert.ok(ui.select('.ly-app-dialog'));
    assert.ok(ui.host.hasAttribute('inert'));
    assert.equal(operations.includes('leave'), false);
    assert.equal(ui.window.location.href, roomURL);
    ui.click('.ly-app-dialog [data-app-action="lobby"]');
    ui.click('.ly-app-dialog [data-app-action="leave"]');
    await until(() => ui.select('.ly-lobby'));
    assert.equal(ui.window.location.search, '');
    assert.equal(operations.filter(op => op === 'leave').length, 1);
  } finally { ui.close(); }
});
