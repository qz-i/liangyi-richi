import { lobbyIcon } from './icons.js';

const HOSTED = 'https://liangyi-riichi.viq2347.chatgpt.site';
const STORAGE_PREFIX = 'liangyi.room.';
const WINDS = ['东', '南', '西', '北'];
const CODE = /^[A-Z0-9]{6,8}$/;
const asset = path => globalThis.__LY_FILES__?.[path] || './' + path;
const randomNonce = window => Array.from(window.crypto.getRandomValues(new Uint8Array(12)),
  byte => byte.toString(16).padStart(2, '0')).join('');

function inviteFrom(value) {
  const text = String(value ?? '').trim();
  if (/^https?:\/\//i.test(text)) {
    try { return (new URL(text).searchParams.get('room') ?? '').toUpperCase(); } catch { return ''; }
  }
  return text.toUpperCase();
}

function storage(window, code, token) {
  try {
    const name = STORAGE_PREFIX + code;
    if (token === undefined) return window.sessionStorage.getItem(name);
    if (token === null) window.sessionStorage.removeItem(name);
    else window.sessionStorage.setItem(name, token);
  } catch {
    // A blocked storage permission still allows play in this page.
  }
  return null;
}

function inviteURL(window, code) {
  const url = new URL(window.location.href);
  url.search = code ? '?room=' + code : '';
  url.hash = '';
  return url;
}

function roomAddress(window, code) {
  const url = new URL(window.location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  try { window.history.replaceState(window.history.state, '', url); } catch {
    // Browser history access can be restricted in an embedded page.
  }
}

class RoomRequestError extends Error {
  constructor(code, message, retry = false) {
    super(message);
    this.code = code;
    this.retry = retry;
  }
}

async function requestRoom(window, body, signal) {
  const controller = new window.AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  const timeout = window.setTimeout(abort, 8_000);
  try {
    const response = await window.fetch('/api/room', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
    });
    const payload = (response.headers.get('content-type') ?? '').includes('application/json')
      ? await response.json() : null;
    if (payload?.error?.code) {
      throw new RoomRequestError(payload.error.code, payload.error.message, response.status >= 500);
    }
    if (payload && response.ok && (payload.code || payload.left)) return payload;
    if ([200, 404, 405, 501].includes(response.status)) {
      throw new RoomRequestError('static', '当前页面未连接联机服务。');
    }
    throw new RoomRequestError('network', '联机服务暂时无法连接。', true);
  } catch (failure) {
    if (failure instanceof RoomRequestError) throw failure;
    throw new RoomRequestError('network', '网络连接中断，正在尝试重连。', true);
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

function makeConnection(window, initial, token) {
  const credentials = { code: initial.code, token };
  const lifetime = new window.AbortController();
  const listeners = new Set();
  let snapshot = initial;
  let timer;
  let polling;
  let acting = false;
  let failures = 0;
  let stopped = false;
  let update = { view: initial.view, status: initial.status };
  const avatars = initial.seats.map((seat, index) => seat?.avatar ?? (index || 1));

  function notify(status, message) {
    update = { view: snapshot.view, status, message };
    for (const listener of listeners) listener(update);
  }

  function accept(next) {
    const changed = !!snapshot.view && (snapshot.window !== next.window ||
      snapshot.view.actions.length !== next.view?.actions.length ||
      snapshot.view.pendingSeats.join(',') !== next.view?.pendingSeats.join(','));
    const wrote = next.accepted !== undefined;
    const announce = update.status !== next.status || update.message || changed || wrote;
    snapshot = next;
    failures = 0;
    if (announce) {
      notify(next.status, next.message ?? (next.status === 'waiting' ? '等待其他牌友确认结算。' : undefined));
    }
  }

  function schedule(override) {
    window.clearTimeout(timer);
    if (stopped || polling || acting || snapshot.view.stage === 'end') return;
    const backoff = Math.min(12_000, 850 * (2 ** Math.min(failures, 4)));
    const delay = override ?? (failures ? backoff : (snapshot.pollAfter ?? 1_050));
    timer = window.setTimeout(poll, delay + Math.floor(Math.random() * 90));
  }

  function disconnect() {
    if (stopped) return;
    stopped = true;
    lifetime.abort();
    window.clearTimeout(timer);
    window.removeEventListener('online', wake);
    window.document.removeEventListener('visibilitychange', wake);
    listeners.clear();
  }

  function failureState(failure) {
    if (stopped) return;
    if (failure.retry) {
      failures++;
      notify('reconnecting', '连接中断，正在重连…');
    } else {
      if (failure.code === 'seat' || failure.code === 'missing') storage(window, initial.code, null);
      notify('closed', failure.message);
      disconnect();
    }
  }

  function poll() {
    if (stopped || polling || acting) return;
    polling = requestRoom(window, { op: 'poll', ...credentials }, lifetime.signal)
      .then(next => { if (!stopped) accept(next); })
      .catch(failureState)
      .finally(() => {
        polling = undefined;
        schedule();
      });
  }

  function wake() {
    if (!window.document.hidden) schedule(0);
  }

  async function act(action) {
    if (stopped || acting) return false;
    acting = true;
    window.clearTimeout(timer);
    const body = {
      op: 'act', ...credentials, window: snapshot.window, nonce: randomNonce(window), action,
    };
    try {
      await polling;
      if (stopped) return false;
      let next;
      try {
        next = await requestRoom(window, body, lifetime.signal);
      } catch (failure) {
        if (!failure.retry || stopped) throw failure;
        next = await requestRoom(window, body, lifetime.signal);
      }
      if (stopped) return false;
      accept(next);
      return next.accepted === true;
    } catch (failure) {
      failureState(failure);
      return false;
    } finally {
      acting = false;
      schedule();
    }
  }

  async function leave() {
    disconnect();
    storage(window, initial.code, null);
    roomAddress(window, null);
    try { await requestRoom(window, { op: 'leave', ...credentials }); } catch {
      // A disconnected seat is taken over when its room presence expires.
    }
  }

  window.addEventListener('online', wake);
  window.document.addEventListener('visibilitychange', wake);
  schedule();

  return {
    id: initial.id,
    code: initial.code,
    seat: initial.seat,
    avatars,
    initialView: initial.view,
    subscribe(listener) {
      if (!stopped) listeners.add(listener);
      listener(update);
      return () => listeners.delete(listener);
    },
    act,
    leave,
    disconnect,
  };
}

let nextDialog = 0;
const duplicateIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';

export function openOnline(host, {
  profile, settings = {}, inviteCode, playSound, onClose, onGame, onLocal,
}) {
  const document = host.ownerDocument;
  const window = document.defaultView;
  const previousFocus = document.activeElement;
  const lifetime = new window.AbortController();
  const dialog = document.createElement('dialog');
  const uid = 'ly-online-' + (++nextDialog);
  const offline = window.location.protocol === 'file:';
  dialog.className = 'ly-online';
  dialog.dataset.reducedMotion = String(!!settings.reducedMotion);
  dialog.setAttribute('aria-labelledby', uid);
  dialog.innerHTML = `<div class="ly-online-shell">
    <header class="ly-online-heading">
      <span class="ly-online-emblem">${lobbyIcon('online')}</span>
      <h2 id="${uid}">联机牌桌</h2>
      <button type="button" class="ly-online-close" aria-label="关闭联机面板" title="关闭">${lobbyIcon('close')}</button>
    </header>
    <section class="ly-online-entry">
      <p class="ly-online-intro">邀三两好友，同桌打牌。</p>
      <button type="button" class="ly-online-button ly-online-gold" data-action="create">创建房间</button>
      <form class="ly-online-join">
        <label for="${uid}-code">用邀请码入座</label>
        <div class="ly-online-input-row">
          <input id="${uid}-code" name="code" type="text" placeholder="邀请码或邀请链接" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="512" required>
          <button type="submit" class="ly-online-button">加入房间</button>
        </div>
      </form>
    </section>
    <section class="ly-online-room" hidden>
      <div class="ly-online-invite">
        <div>
          <span>邀请码</span>
          <button type="button" class="ly-online-code" data-action="code" aria-label="复制邀请码" title="复制邀请码"></button>
        </div>
        <button type="button" class="ly-online-button ly-online-copy" data-action="invite">${duplicateIcon}复制邀请链接</button>
      </div>
      <label class="ly-online-manual" hidden>长按或按 Ctrl+C 复制所选内容<input readonly></label>
      <ul class="ly-online-seats" aria-label="牌桌席位"></ul>
      <form class="ly-online-start" hidden>
        <fieldset>
          <legend>对局场次</legend>
          <div class="ly-online-length">
            <label><input type="radio" name="length" value="single"><span>一局</span></label>
            <label><input type="radio" name="length" value="east" checked><span>东风战</span></label>
            <label><input type="radio" name="length" value="south"><span>半庄战</span></label>
          </div>
          <label class="ly-online-break"><input type="checkbox" name="tieBreak">并列首位时加打</label>
        </fieldset>
        <button type="submit" class="ly-online-button ly-online-gold">开始对局</button>
      </form>
      <p class="ly-online-guest" hidden>等候房主开局</p>
      <button type="button" class="ly-online-leave" data-action="leave">退出房间</button>
    </section>
    <section class="ly-online-fallback" hidden>
      <h3></h3>
      <p></p>
      <button type="button" class="ly-online-button ly-online-gold" data-action="local">同屏对局</button>
      <a class="ly-online-button" href="${HOSTED}">打开联机网页</a>
      <small>联机网页可能需要站点所有者授权。</small>
    </section>
    <p class="ly-online-message" role="status" aria-live="polite" hidden></p>
  </div>`;

  const find = selector => dialog.querySelector(selector);
  const entry = find('.ly-online-entry');
  const lobby = find('.ly-online-room');
  const message = find('.ly-online-message');
  const fallback = find('.ly-online-fallback');
  const join = find('.ly-online-join');
  const start = find('.ly-online-start');
  const codeInput = join.elements.code;
  const copyCode = find('.ly-online-code');
  const manual = find('.ly-online-manual');
  const seats = find('.ly-online-seats');
  const closeButton = find('.ly-online-close');
  let credentials;
  let snapshot;
  let seatSignature = '';
  let timer;
  let closed = false;
  let pending = false;
  let failures = 0;

  function setMessage(text, kind = '') {
    if (message.textContent !== text) message.textContent = text ?? '';
    message.dataset.kind = kind;
    message.hidden = !text;
  }

  function setLocked(value) {
    for (const control of dialog.querySelectorAll('button[type="submit"], [data-action="create"]')) {
      control.disabled = value;
    }
  }

  function fallbackPanel(file) {
    entry.hidden = lobby.hidden = true;
    fallback.hidden = false;
    find('.ly-online-fallback h3').textContent = file ? '离线版' : '联机服务未连接';
    find('.ly-online-fallback p').textContent = file
      ? '离线版可在这台设备上同屏打牌。邀请好友用各自的设备入座，请打开联机网页。'
      : '当前网页未接通房间服务。可以在这台设备上同屏打牌，或前往联机网页。';
    if (window.location.origin === HOSTED) {
      find('.ly-online-fallback a').hidden = true;
      find('.ly-online-fallback small').hidden = true;
    }
    setMessage('');
  }

  function fillSeats() {
    const signature = JSON.stringify([snapshot.seats, snapshot.owner, snapshot.seat]);
    if (seatSignature === signature) return;
    seatSignature = signature;
    seats.replaceChildren(...snapshot.seats.map((seat, index) => {
      const item = document.createElement('li');
      const portrait = document.createElement('span');
      const name = document.createElement('strong');
      const role = document.createElement('small');
      item.dataset.occupied = String(!!seat);
      portrait.className = 'ly-online-portrait';
      if (seat) {
        const image = document.createElement('img');
        image.src = asset('art/player-' + seat.avatar + '.webp');
        image.alt = '';
        portrait.append(image);
      } else {
        portrait.textContent = WINDS[index];
      }
      name.textContent = seat?.name ?? '空席';
      role.textContent = seat ? (index === snapshot.owner ? '房主' : '牌友') + (index === snapshot.seat ? ' · 你' : '') : '开局由电脑补位';
      item.append(portrait, name, role);
      return item;
    }));
  }

  function render(next) {
    const entering = !snapshot;
    snapshot = next;
    failures = 0;
    if (next.phase === 'game') {
      const session = makeConnection(window, next, credentials.token);
      finish(false);
      onGame?.(session);
      return;
    }
    entry.hidden = true;
    lobby.hidden = false;
    copyCode.textContent = next.code;
    fillSeats();
    start.hidden = next.seat !== next.owner;
    find('.ly-online-guest').hidden = !start.hidden;
    if (entering) copyCode.focus({ preventScroll: true });
  }

  function schedule() {
    window.clearTimeout(timer);
    if (closed || !credentials) return;
    const delay = failures ? Math.min(12_000, 850 * 2 ** Math.min(failures, 4)) : (snapshot?.pollAfter ?? 2_500);
    timer = window.setTimeout(() => run('poll'), delay);
  }

  function finish(goBack) {
    if (closed) return;
    closed = true;
    lifetime.abort();
    window.clearTimeout(timer);
    window.removeEventListener('online', wake);
    if (dialog.open && dialog.close) dialog.close();
    dialog.remove();
    if (goBack) {
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
      onClose?.();
    }
  }

  function leave(creds) {
    if (!creds) return;
    storage(window, creds.code, null);
    void requestRoom(window, { op: 'leave', ...creds }).catch(() => {});
  }

  function close() {
    if (closed) return;
    leave(credentials);
    if (!offline) roomAddress(window, null);
    finish(true);
  }

  async function run(op, fields = {}) {
    if (pending || closed) return;
    pending = true;
    window.clearTimeout(timer);
    if (op !== 'poll' || !snapshot) setLocked(true);
    try {
      const next = await requestRoom(window, { op, ...credentials, ...fields }, lifetime.signal);
      if (closed) {
        if (next.token) leave({ code: next.code, token: next.token });
        return;
      }
      if (next.token) {
        credentials = { code: next.code, token: next.token };
        storage(window, next.code, next.token);
        roomAddress(window, next.code);
      }
      if (failures || op !== 'poll') setMessage('');
      render(next);
    } catch (failure) {
      if (closed) return;
      if (failure.code === 'static') {
        credentials = null;
        fallbackPanel(false);
      } else if (credentials && failure.retry) {
        failures++;
        setMessage('连接中断，正在重连…', 'warning');
      } else {
        if (credentials && ['seat', 'missing'].includes(failure.code)) {
          storage(window, credentials.code, null);
          credentials = null;
          snapshot = null;
          roomAddress(window, null);
          lobby.hidden = true;
          entry.hidden = false;
          codeInput.focus({ preventScroll: true });
        }
        setMessage(failure.retry ? '无法连接联机服务，请检查网络后重试。' : failure.message, 'warning');
      }
    } finally {
      pending = false;
      if (!closed) setLocked(!!credentials && !snapshot);
      schedule();
    }
  }

  function wake() {
    if (credentials && !pending) run('poll');
  }

  async function copy(action) {
    if (!credentials) return;
    const value = action === 'code' ? credentials.code : inviteURL(window, credentials.code).href;
    try {
      await window.navigator.clipboard.writeText(value);
      if (closed) return;
      manual.hidden = true;
      setMessage(action === 'code' ? '邀请码已复制。' : '邀请链接已复制。');
    } catch {
      if (closed) return;
      manual.hidden = false;
      const input = manual.querySelector('input');
      input.value = value;
      input.focus({ preventScroll: true });
      input.select();
    }
  }

  closeButton.addEventListener('click', close);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('close', close);
  dialog.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    playSound?.('click');
    switch (button.dataset.action) {
      case 'create': run('create', { profile }); break;
      case 'leave': close(); break;
      case 'code':
      case 'invite': copy(button.dataset.action); break;
      case 'local':
        close();
        onLocal?.();
        break;
    }
  });
  join.addEventListener('submit', event => {
    event.preventDefault();
    const code = inviteFrom(codeInput.value);
    if (!CODE.test(code)) {
      setMessage('请输入 6 到 8 位邀请码，或粘贴邀请链接。', 'warning');
      return;
    }
    playSound?.('click');
    run('join', { code, profile });
  });
  start.addEventListener('change', () => {
    start.elements.namedItem('tieBreak').disabled = start.elements.namedItem('length').value === 'single';
  });
  start.addEventListener('submit', event => {
    event.preventDefault();
    playSound?.('click');
    const length = start.elements.namedItem('length').value;
    run('start', { length, tieBreak: length !== 'single' && start.elements.namedItem('tieBreak').checked });
  });

  host.append(dialog);
  if (dialog.showModal) dialog.showModal();
  else dialog.open = true;
  closeButton.focus({ preventScroll: true });
  if (offline) fallbackPanel(true);
  else {
    window.addEventListener('online', wake);
    const code = inviteFrom(inviteCode ?? new URL(window.location.href).searchParams.get('room'));
    if (CODE.test(code)) {
      codeInput.value = code;
      const token = storage(window, code);
      if (token) {
        credentials = { code, token };
        setMessage('正在恢复席位…');
        run('poll');
      } else {
        codeInput.focus({ preventScroll: true });
      }
    }
  }

  return { close };
}
