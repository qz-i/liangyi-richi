import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { mountApp } from '../dist/app.js';
import { renderHandSnapshot, snapshotForBook } from '../dist/book/hand.js';
import { openBook } from '../dist/book/reader.js';
import { act, actions, viewFor } from '../dist/core/game.js';
import { newLocalMatch } from '../dist/core/local.js';

const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
const saveKey = 'liangyi.v1.local';
const live = '.ly-book-live';

function counters(panel) {
  return new Map([...panel.querySelectorAll('.ly-book-live-counter')].map(counter => [
    Number(counter.firstElementChild.dataset.kind), parseInt(counter.lastElementChild.textContent, 10)
  ]));
}

function assertConcealedCounts(panel, hand) {
  const expected = new Map();
  for (const id of hand) {
    const tileKind = Math.floor(id / 4);
    expected.set(tileKind, (expected.get(tileKind) ?? 0) + 1);
  }
  const shown = counters(panel);
  for (const [tileKind, count] of expected) assert.equal(shown.get(tileKind), count);
  assert.deepEqual(new Map([...shown].filter(([, count]) => count)), expected);
}

function setupWindow(window) {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
}

function fixture({ saved, url = 'https://table.test/', fetch } = {}) {
  const dom = new JSDOM(html, { url, pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  setupWindow(window);
  if (fetch) window.fetch = fetch;
  if (saved) window.localStorage.setItem(saveKey, JSON.stringify(saved));
  const keys = ['window', 'document', 'AbortController', 'HTMLElement', 'HTMLInputElement', 'FormData'];
  const originals = keys.map(key => globalThis[key]);
  for (const key of keys) globalThis[key] = window[key];
  const find = selector => document.querySelector(selector);
  const controller = mountApp(find('#ly-app'), find('#ly-overlays'), find('#ly-notice'));
  return {
    window, document, find,
    click(selector) {
      const node = find(selector);
      assert.ok(node, `Missing ${selector}`);
      node.click();
    },
    close() {
      controller.destroy();
      window.close();
      keys.forEach((key, index) => { globalThis[key] = originals[index]; });
    }
  };
}

async function until(predicate) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (predicate()) return;
    await sleep(5);
  }
  assert.fail('Expected an interface update');
}

test('snapshots count four independent tiles, three per declared kan, and every pivot', () => {
  const dom = new JSDOM();
  try {
    const { document } = dom.window;
    const hand = [0, 1, 2, 3, 16, 17, 52, 88, 124, 108, 116, 132];
    const melds = [{ type: 'ankan', tiles: [32, 33, 34, 35] }];
    const snapshot = snapshotForBook(hand, melds);
    hand[0] = 136;
    melds[0].tiles[0] = null;
    assert.equal(snapshotForBook(hand, melds), null);
    assert.equal(snapshotForBook([0], [{ type: 'pon', tiles: [0, 1, 2] }]), null);
    const panel = renderHandSnapshot(document, snapshot);
    assert.deepEqual(counters(panel), new Map([
      [0, 4], [8, 3], [32, 0], [33, 1], [27, 1], [29, 1], [4, 2], [13, 1], [22, 1], [31, 1]
    ]));
    assert.match(panel.textContent, /1 组相等 · 2 组待配平/);
    assert.match(panel.textContent, /待配平 · 一万多 1 张/);
    assert.match(panel.textContent, /门前 4 翻/);
    assert.match(panel.textContent, /中枢 · 数量自由/);
    assert.equal(panel.querySelectorAll('[role="img"]').length, 10);
    assert.equal(panel.querySelector('.ly-book-live-celebrate'), null);

    const pon = [{ type: 'pon', tiles: [112, 113, 114] }];
    const kanCases = [
      snapshotForBook([115, 120, 121, 122], pon, 115),
      snapshotForBook([120, 121, 122], [{ type: 'minkan', tiles: [112, 113, 114, 115] }]),
      snapshotForBook([120, 121, 122], [{ type: 'kakan', tiles: [112, 113, 114, 115] }]),
    ];
    for (const kan of kanCases) {
      const view = renderHandSnapshot(document, kan);
      assert.deepEqual(counters(view), new Map([[28, 3], [30, 3]]));
      assert.match(view.textContent, /副露 3 翻/);
      assert.match(view.textContent, /镜像数量已配平/);
    }

    const pairs = snapshotForBook([0, 1, 32, 33, 40, 41, 64, 65, 108, 109, 116, 117, 124, 125], []);
    const sevenPairs = renderHandSnapshot(document, pairs);
    assert.match(sevenPairs.textContent, /3 组相等 · 0 组待配平/);
    assert.match(sevenPairs.textContent, /数量配平后，还要凑成四副面子和一对雀头，或七对子。/);
    assert.equal(sevenPairs.querySelectorAll('.ly-book-live-pair').length, 3);
  } finally { dom.window.close(); }
});

test('hotseat rules use the current viewer and discard the snapshot when the overlay closes', async () => {
  const match = newLocalMatch({ mode: 'local', humans: 2, length: 'single' }, 0, 'privacy-dom');
  const discard = actions(match.state, 0).find(action => {
    if (action.type !== 'discard') return false;
    const state = structuredClone(match.state);
    act(state, 0, action);
    return state.stage === 'turn' && state.turn === 1;
  });
  assert.ok(discard);
  const ui = fixture({ saved: match });
  try {
    ui.click('[data-action="resume"]');
    assert.ok(ui.find('.ly-handover[data-seat="0"]'));
    assert.equal(ui.find('[data-command="rules"]'), null);
    ui.click('[data-app-action="ready"]');
    const rules = ui.find('[data-command="rules"]');
    const stored = ui.window.localStorage.getItem(saveKey);
    rules.focus();
    rules.click();
    assert.equal(ui.find('article').dataset.chapterId, 'mirror');
    assert.equal(ui.document.activeElement, ui.find('article h2'));
    const panel = ui.find(live);
    assert.equal(panel.open, false);
    assertConcealedCounts(panel, match.state.players[0].hand);
    ui.click(live + ' summary');
    assert.equal(panel.open, true);
    ui.click('[data-book-chapter="first"]');
    assert.equal(ui.find(live), null);
    ui.click('[data-book-chapter="mirror"]');
    assert.equal(ui.find(live), panel);
    assert.equal(panel.open, true);
    ui.click(live + ' summary');
    assert.equal(panel.open, false);

    const links = [];
    Object.defineProperty(ui.window.navigator, 'clipboard', {
      value: { async writeText(text) { links.push(text); } }
    });
    ui.click('[data-book-action="share"]');
    await Promise.resolve();
    assert.deepEqual(links, ['https://table.test/?rules=mirror']);
    assert.equal(ui.window.location.href, 'https://table.test/');
    assert.equal(ui.window.localStorage.getItem(saveKey), stored);
    ui.window.dispatchEvent(new ui.window.Event('beforeprint'));
    assert.equal(ui.find('.ly-book-print ' + live), null);
    assert.equal(ui.find('.ly-book-print').querySelectorAll('article').length, 15);
    ui.click('[data-book-action="close"]');
    assert.equal(ui.find(live), null);
    assert.equal(ui.find('.ly-book-print'), null);
    assert.equal(ui.document.activeElement, rules);

    ui.click(`[data-hand-id="${discard.tile}"]`);
    assert.ok(ui.find('.ly-handover[data-seat="1"]'));
    assert.equal(panel.isConnected, false);
    assert.equal(ui.find(live), null);
    ui.click('[data-app-action="ready"]');
    ui.click('[data-command="menu"]');
    ui.click('[data-app-action="rules"]');
    assert.equal(ui.find('article').dataset.chapterId, 'mirror');
    act(match.state, 0, discard);
    assertConcealedCounts(ui.find(live), match.state.players[1].hand);
    ui.click('[data-book-action="close"]');
    assert.ok(ui.find('.ly-app-dialog'));
    ui.click('[data-app-action="resume"]');
    assert.ok(ui.find('.ly-seat--self[data-player-seat="1"]'));
  } finally { ui.close(); }
});

test('a revealed winning hand does not start the personal mirror preview', () => {
  const match = newLocalMatch({ mode: 'solo', length: 'single' }, 0, 'preview-result');
  const player = match.state.players[0];
  player.hand = [0, 1, 2, 4, 8, 12, 40, 44, 48, 92, 96, 100, 68, 69];
  player.draw = 69;
  player.riichi = true;
  match.state.uninterrupted = false;
  act(match.state, 0, { type: 'tsumo' });
  const ui = fixture({ saved: match });
  try {
    ui.click('[data-action="resume"]');
    assert.ok(ui.find('.ly-result'));
    ui.click('[data-command="rules"]');
    assert.equal(ui.find(live), null);
    ui.click('.ly-result [data-type="next"]');
    assert.match(ui.find('.ly-result h2').textContent, /对局结束/);
    ui.click('[data-command="rules"]');
    assert.equal(ui.find(live), null);
  } finally { ui.close(); }
});

test('online room updates continue under a snapshot and the rules return to its menu', async () => {
  const match = newLocalMatch({ mode: 'solo', length: 'single' }, 0, 'book-online');
  const first = viewFor(match.state, 0);
  const discard = actions(match.state, 0).find(action => action.type === 'discard');
  act(match.state, 0, discard);
  const next = viewFor(match.state, 0);
  let packet = {
    code: 'TEST99', phase: 'game', seat: 0, status: 'ok', seats: [null, null, null, null],
    window: 1, view: first, pollAfter: 10_000
  };
  const ui = fixture({
    async fetch(_url, request) {
      const { op } = JSON.parse(request.body);
      assert.ok(op === 'create' || op === 'poll');
      return Response.json(op === 'create' ? { ...packet, token: 'private-seat-test' } : packet);
    }
  });
  try {
    ui.click('[data-action="online"]');
    ui.click('.ly-online [data-action="create"]');
    await until(() => ui.find('.ly-table'));
    ui.click('[data-command="menu"]');
    ui.click('[data-app-action="rules"]');
    assert.equal(ui.find('article').dataset.chapterId, 'mirror');
    assertConcealedCounts(ui.find(live), first.players[0].hand);
    const link = [];
    Object.defineProperty(ui.window.navigator, 'clipboard', {
      value: { async writeText(value) { link.push(value); } }
    });
    ui.click('[data-book-action="share"]');
    await Promise.resolve();
    assert.deepEqual(link, ['https://table.test/?rules=mirror']);
    assert.equal(ui.window.location.search, '?room=TEST99');
    assert.doesNotMatch(ui.find('.ly-book-reader').outerHTML, /private-seat-test|TEST99/);

    packet = { ...packet, window: 2, view: next };
    ui.window.dispatchEvent(new ui.window.Event('online'));
    await until(() => !ui.find(`[data-hand-id="${discard.tile}"]`));
    assertConcealedCounts(ui.find(live), first.players[0].hand);
    ui.click('[data-book-action="close"]');
    assert.ok(ui.find('.ly-app-dialog'));
    ui.click('[data-app-action="rules"]');
    assertConcealedCounts(ui.find(live), next.players[0].hand);
    ui.click('[data-book-action="close"]');
    ui.click('[data-app-action="resume"]');
    assert.equal(ui.find('#ly-app').hasAttribute('inert'), false);
  } finally { ui.close(); }
});

test('standalone and offline book entry keep their original chapter and practice controls', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ly-live-book-'));
  try {
    const output = join(directory, 'game.html');
    await promisify(execFile)(process.execPath, ['tools/offline.mjs', 'dist/index.html', output]);
    const offline = new JSDOM(await readFile(output, 'utf8'), {
      url: `file://${output}?rules=first`, runScripts: 'dangerously',
      beforeParse: setupWindow
    });
    try {
      const { document } = offline.window;
      assert.equal(document.querySelector('article').dataset.chapterId, 'first');
      assert.equal(document.querySelector(live), null);
      document.querySelector('[data-book-action="play"]').click();
      document.querySelector('dialog button[type="submit"]').click();
      document.querySelector('[data-command="rules"]').click();
      assert.equal(document.querySelector('article').dataset.chapterId, 'mirror');
      assert.ok(document.querySelector(live));
      offline.window.print = () => {};
      document.querySelector('[data-book-action="print"]').click();
      assert.equal(document.querySelector('.ly-book-print ' + live), null);
    } finally { offline.window.close(); }

    const standalone = new JSDOM('<main></main>', { url: 'file:///tmp/rules.html?rules=mirror' });
    try {
      const { document } = standalone.window;
      const book = openBook(document.querySelector('main'), {
        chapter: 'mirror', standalone: true, handSnapshot: snapshotForBook([0], [])
      });
      assert.equal(document.querySelector('article').dataset.chapterId, 'mirror');
      assert.equal(document.querySelector(live), null);
      book.close();
    } finally { standalone.window.close(); }
  } finally { await rm(directory, { recursive: true, force: true }); }
});
