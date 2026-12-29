import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { openOnline } from '../dist/ui/online.js';
import { handleRoom } from '../server/rooms.js';
import { createMemoryRoomStore } from '../server/store.js';

const ORIGIN = 'http://liangyi.test';

function makePage(t, url, fetch) {
  const dom = new JSDOM('<main></main>', { url, pretendToBeVisual: true });
  const { window } = dom;
  const dialog = window.HTMLDialogElement.prototype;
  dialog.showModal = function() { this.open = true; };
  dialog.close = function() {
    this.open = false;
    window.setTimeout(() => this.dispatchEvent(new window.Event('close')), 0);
  };
  window.fetch = async (path, { signal, ...init }) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    try {
      return await fetch(new Request(new URL(path, window.location.href), {
        ...init, signal: controller.signal,
      }));
    } finally {
      signal?.removeEventListener('abort', abort);
    }
  };
  t.after(() => window.close());
  return { window, host: window.document.querySelector('main') };
}

const visible = element => !!element && !element.closest('[hidden]');
const submit = (window, form) => form.dispatchEvent(new window.Event('submit', { cancelable: true, bubbles: true }));

async function until(read) {
  for (let attempt = 0; attempt < 600; attempt++) {
    const value = read();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail('Timed out waiting for room UI');
}

test('file page offers protocol-aware local and hosted destinations without sending requests', t => {
  let openedLocal = 0;
  let closed = 0;
  const { host } = makePage(t, 'file:///tmp/liangyi.html', () => assert.fail('Offline network request'));
  openOnline(host, { onLocal: () => openedLocal++, onClose: () => closed++ });
  assert.ok(visible(host.querySelector('.ly-online-fallback a')));
  assert.equal(host.querySelector('.ly-online-fallback a').href, 'https://liangyi-riichi.viq2347.chatgpt.site/');
  assert.equal(visible(host.querySelector('.ly-online-entry')), false);
  host.querySelector('[data-action="local"]').click();
  assert.equal(openedLocal, 1);
  assert.equal(closed, 1);
});

test('static-only site explains the fallback after the server fails to provide the API', async t => {
  const { host } = makePage(t, ORIGIN, () => new Response('<html>404</html>', { status: 404 }));
  openOnline(host, { profile: { name: '行舟', avatar: 0 } });
  host.querySelector('[data-action="create"]').click();
  await until(() => visible(host.querySelector('.ly-online-fallback')));
  assert.match(host.querySelector('.ly-online-fallback').textContent, /联机服务未连接/);
});

test('host and guest can copy links, play, and restore a seat without joining again', async t => {
  const store = createMemoryRoomStore();
  const fetch = request => handleRoom(request, store);
  const hostPage = makePage(t, ORIGIN, fetch);
  const owner = { name: '行舟', avatar: 0 };
  let ownerSession;
  let guestSession;
  let reconnected;
  let dismissals = 0;
  const ownerModal = openOnline(hostPage.host, {
    profile: owner,
    onGame: session => { ownerSession = session; },
    onClose: () => dismissals++,
  });
  hostPage.host.querySelector('[data-action="create"]').click();
  const code = await until(() => new URL(hostPage.window.location.href).searchParams.get('room'));
  const token = hostPage.window.sessionStorage.getItem('liangyi.room.' + code);
  assert.match(token, /^[a-f0-9]{48}$/);
  hostPage.host.querySelector('[data-action="invite"]').click();
  await until(() => visible(hostPage.host.querySelector('.ly-online-manual')));
  const gift = hostPage.host.querySelector('.ly-online-manual input').value;
  assert.equal(gift, ORIGIN + '/?room=' + code);
  assert.ok(!gift.includes(token));

  const visitor = makePage(t, gift, fetch);
  openOnline(visitor.host, {
    profile: { name: '<img src=x>', avatar: 1 },
    onGame: session => { guestSession = session; },
    onClose: () => dismissals++,
  });
  assert.equal(visitor.host.querySelector('input[name="code"]').value, code);
  submit(visitor.window, visitor.host.querySelector('.ly-online-join'));
  await until(() => visible(visitor.host.querySelector('.ly-online-guest')));
  assert.ok(visitor.host.querySelector('.ly-online-seats li:nth-child(2) strong').textContent.includes('<img'));
  assert.equal(visitor.host.querySelectorAll('.ly-online-seats li:nth-child(2) img').length, 1);
  assert.equal(visitor.host.querySelector('.ly-online-start').hidden, true);
  const start = hostPage.host.querySelector('.ly-online-start');
  start.elements.namedItem('length').value = 'single';
  submit(hostPage.window, start);
  await until(() => ownerSession);
  visitor.window.dispatchEvent(new visitor.window.Event('online'));
  await until(() => guestSession);
  assert.equal(dismissals, 0);
  assert.equal(new URL(hostPage.window.location.href).searchParams.get('room'), code);
  assert.equal(ownerSession.id, guestSession.id);
  assert.deepEqual(guestSession.avatars, [0, 1, 2, 3]);
  assert.equal(guestSession.initialView.players[0].hand, null);
  assert.equal(ownerSession.initialView.players[1].hand, null);
  // The opening dealer is random. Either client can act after a computer opener.
  let active;
  let choice;
  const observe = (session, { view }) => {
    const action = view.actions.find(legal => legal.type === 'discard') ?? view.actions[0];
    if (action) {
      active = session;
      choice = action;
    }
  };
  ownerSession.subscribe(packet => observe(ownerSession, packet));
  guestSession.subscribe(packet => observe(guestSession, packet));
  await until(() => choice);
  assert.equal(await active.act(choice), true);
  ownerModal.close();
  ownerSession.disconnect();

  openOnline(hostPage.host, { profile: owner, onGame: session => { reconnected = session; } });
  await until(() => reconnected);
  assert.equal(reconnected.id, ownerSession.id);
  assert.equal(reconnected.seat, ownerSession.seat);
  assert.ok(reconnected.initialView.event.serial >= ownerSession.initialView.event.serial);

  await reconnected.leave();
  assert.equal(new URL(hostPage.window.location.href).searchParams.get('room'), null);
  assert.equal(hostPage.window.sessionStorage.getItem('liangyi.room.' + code), null);
  await guestSession.leave();
  assert.equal(await store.load(code), null);
});
