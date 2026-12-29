import { openBook } from './book/reader.js';
import { snapshotForBook } from './book/hand.js';
import { createLocalTable, isLocalMatch, newLocalMatch, publicResult } from './core/local.js';
import { mountBoard } from './ui/board.js';
import { lobbyIcon as icon } from './ui/icons.js';
import { mountLobby, openSettings } from './ui/lobby.js';
import { openOnline } from './ui/online.js';
import { createSound } from './ui/sound.js';
import { saveRecord } from './study/record.js';

const STORAGE = 'liangyi.v1.';
const DEFAULT_SETTINGS = { speed: 'normal', hints: true, twoClick: false, reducedMotion: false, muted: false, haptics: false };
const MODE_NAMES = { solo: '单人对局', local: '同屏对局', online: '在线对战' };
const LENGTH_NAMES = { single: '一局战', east: '东风战', south: '半庄战' };
const portrait = index => globalThis.__LY_FILES__?.[`art/player-${index}.webp`] || `./art/player-${index}.webp`;
const SEAL = `<svg class="ly-app-seal" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="20"/>
  <path d="M24 4a10 10 0 1 0 0 20 10 10 0 1 1 0 20M24 12v4m0 16v4"/></svg>`;
const RETURN_ICON = `<svg class="ly-icon" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l-7 7 7 7M3 12h18"/></svg>`;
const action = (name, label, graphic = '', variant = '') =>
  `<button type="button" class="ly-app-action ${variant}" data-app-action="${name}">${graphic}<span>${label}</span></button>`;

function settingsFrom(raw) {
  const settings = { ...DEFAULT_SETTINGS };
  if (['slow', 'normal', 'fast'].includes(raw?.speed)) settings.speed = raw.speed;
  for (const key of ['hints', 'twoClick', 'reducedMotion', 'muted', 'haptics']) {
    if (typeof raw?.[key] === 'boolean') settings[key] = raw[key];
  }
  return settings;
}

function profileFrom(raw) {
  return {
    name: typeof raw?.name === 'string' ? raw.name.trim().slice(0, 12) || '行舟' : '行舟',
    avatar: [0, 1, 2, 3].includes(raw?.avatar) ? raw.avatar : 0,
  };
}

export function mountApp(host, overlays, notice) {
  const document = host.ownerDocument;
  const win = document.defaultView;
  const audio = createSound();
  let lobby = null;
  let game = null;
  let overlay = null;
  let noticeTimer = 0;
  let warnedStorage = false;
  const resultHistory = new Map();

  function notify(message) {
    notice.textContent = message;
    notice.hidden = false;
    win.clearTimeout(noticeTimer);
    noticeTimer = win.setTimeout(() => { notice.hidden = true; }, 4600);
  }

  function read(key) {
    try { return JSON.parse(win.localStorage.getItem(STORAGE + key)); }
    catch { return null; }
  }

  function write(key, value) {
    try {
      if (value === null) win.localStorage.removeItem(STORAGE + key);
      else win.localStorage.setItem(STORAGE + key, JSON.stringify(value));
    } catch {
      if (warnedStorage) return;
      warnedStorage = true;
      notify('浏览器无法写入存档，本次打开期间仍可继续游玩。');
    }
  }

  let profile = profileFrom(read('profile'));
  let settings = settingsFrom(read('settings'));
  let saved = read('local');
  if (!isLocalMatch(saved)) saved = null;
  // A link straight to the table must never erase a hot-seat save.
  let saveKey = 'local';
  audio.mute(settings.muted);
  document.body.dataset.lyReducedMotion = String(settings.reducedMotion);

  function completedHistory() {
    try {
      const prefix = STORAGE + 'history.';
      for (let index = 0; index < win.localStorage.length; index++) {
        const key = win.localStorage.key(index);
        if (!key?.startsWith(prefix)) continue;
        const entry = read(key.slice(STORAGE.length));
        if (entry && typeof entry.date === 'string') resultHistory.set(key.slice(prefix.length), entry);
      }
    } catch { /* Storage can be disabled. Keep the history from this page. */ }
    return [...resultHistory.values()].sort((left, right) => right.date.localeCompare(left.date));
  }

  function recordMatch(id, mode, length, standing) {
    if (!standing) return;
    if (resultHistory.has(id) || read(`history.${id}`)) return;
    const entry = { date: new Date().toISOString(), mode, length, rank: standing.rank,
      score: standing.points, points: standing.matchScore };
    resultHistory.set(id, entry);
    write(`history.${id}`, entry);
  }

  function saveLocal(record) {
    if (record.state.stage === 'end') {
      recordMatch(record.id, record.mode, record.state.length, record.state.standings?.find(entry => entry.seat === 0));
      saved = null;
    } else {
      saved = record;
    }
    write(saveKey, saved);
  }

  function changeSettings(patch) {
    settings = settingsFrom({ ...settings, ...patch });
    write('settings', settings);
    document.body.dataset.lyReducedMotion = String(settings.reducedMotion);
    audio.mute(settings.muted);
    lobby?.update({ settings });
    if (game?.local) game.local.setSpeed(settings.speed);
    if (game?.view) drawBoard(game);
  }

  function changeProfile(next) {
    profile = profileFrom(next);
    write('profile', profile);
    lobby?.update({ profile });
  }

  function syncInert() {
    host.inert = Boolean(overlay);
    host.toggleAttribute('inert', Boolean(overlay));
  }

  function removeSearch(name) {
    const url = new URL(win.location.href);
    if (!url.searchParams.has(name)) return;
    url.searchParams.delete(name);
    try { win.history.replaceState(null, '', url); } catch { /* Some file URLs disallow changes. */ }
  }

  function focusTable() {
    if (!overlay) {
      const target = host.querySelector('.ly-result-footer button') ?? host.querySelector('.ly-table');
      target?.focus({ preventScroll: true });
    }
  }

  function focusAfterDialog(previous) {
    if (overlay) return;
    if (previous?.isConnected) previous.focus({ preventScroll: true });
    else if (game) focusTable();
  }

  function discardOverlay() {
    const current = overlay;
    overlay = null;
    current?.handle?.close();
    syncInert();
  }

  function openOverlay(make, { previous = document.activeElement, after } = {}) {
    if (overlay) return;
    const token = { handle: null };
    overlay = token;
    game?.local?.pause();
    syncInert();
    const finish = () => {
      if (overlay !== token) return;
      overlay = null;
      syncInert();
      after?.();
      if (overlay) return;
      game?.local?.resume();
      if (game?.status === 'closed') showClosedRoom(game);
      focusAfterDialog(previous);
    };
    try {
      token.handle = make(finish);
    } catch (error) {
      finish();
      console.error(error);
      notify('暂时无法打开此窗口，请重试。');
    }
  }

  function appDialog({ title, description = '', controls, onAction, onClose, dismiss = true }) {
    const dialog = document.createElement('dialog');
    dialog.className = 'ly-app-dialog';
    dialog.setAttribute('aria-labelledby', 'ly-app-dialog-title');
    if (description) dialog.setAttribute('aria-describedby', 'ly-app-dialog-description');
    dialog.innerHTML = `<div class="ly-app-panel">
      ${dismiss ? `<button class="ly-app-close" type="button" aria-label="关闭" data-app-action="close">${icon('close')}</button>` : ''}
      ${SEAL}<h2 id="ly-app-dialog-title" tabindex="-1"></h2>
      <p id="ly-app-dialog-description" ${description ? '' : 'hidden'}></p>
      <div class="ly-app-actions">${controls}</div>
    </div>`;
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('p').textContent = description;
    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      if (dialog.open) dialog.close();
      dialog.remove();
      onClose?.();
    }
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (dismiss) close();
    });
    dialog.addEventListener('close', close);
    dialog.addEventListener('click', event => {
      const button = event.target.closest('[data-app-action]');
      if (!button) return;
      audio.play('click');
      if (button.dataset.appAction === 'close') close();
      else onAction(button.dataset.appAction, close, button);
    });
    trapTab(dialog);
    overlays.append(dialog);
    dialog.showModal();
    (dialog.querySelector('.ly-app-primary') ?? dialog.querySelector('h2'))?.focus({ preventScroll: true });
    return { close };
  }

  function trapTab(area) {
    area.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const items = [...area.querySelectorAll('button:not([disabled])')];
      const first = items[0];
      const last = items.at(-1);
      if (event.shiftKey && (document.activeElement === first || !items.includes(document.activeElement))) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    });
  }

  function chooseLobby(actionName) {
    host.querySelector(`.ly-lobby [data-action="${actionName}"]`)?.click();
  }

  function showRules(chapter = 'first', returnToMenu, table) {
    if (overlay || (table && table !== game)) return;
    const view = table?.curtain || table?.status === 'closed' ? null : table?.view;
    let handSnapshot;
    if ((view?.stage === 'turn' || view?.stage === 'claim') && [0, 1, 2, 3].includes(view.seat)) {
      const player = view.players?.[view.seat];
      const pendingKan = view.claim?.type === 'kakan' && view.claim.seat === view.seat ? view.claim.tile : undefined;
      handSnapshot = snapshotForBook(player?.hand, player?.melds, pendingKan);
    }
    audio.play('click');
    openOverlay(onClose => openBook(overlays, {
      chapter: handSnapshot ? 'mirror' : chapter, handSnapshot, onClose,
      onPlay: lobby ? () => chooseLobby('solo') : undefined,
      playSound: audio.play,
      reducedMotion: settings.reducedMotion,
    }), { after: returnToMenu });
  }

  function showOnline(inviteCode) {
    openOverlay(onClose => openOnline(overlays, {
      profile, settings, inviteCode, playSound: audio.play,
      onClose: () => { removeSearch('room'); onClose(); },
      onGame: startOnline,
      onLocal: () => { discardOverlay(); removeSearch('room'); chooseLobby('local'); },
    }));
  }

  function disposeBoard(current) {
    current.board?.destroy();
    current.board = null;
    current.tableHost.replaceChildren();
  }

  function showLobby() {
    discardOverlay();
    if (saveKey !== 'local') {
      saveKey = 'local';
      saved = read(saveKey);
      if (!isLocalMatch(saved)) saved = null;
    }
    if (new URLSearchParams(win.location.search).has('play')) removeSearch('play');
    if (game) {
      game.local?.destroy();
      game.unsubscribe?.();
      game.session?.disconnect();
      disposeBoard(game);
      game = null;
    }
    host.replaceChildren();
    lobby?.destroy();
    lobby = mountLobby(host, {
      onStart: startLocal,
      onOnline: () => showOnline(),
      onRules: () => showRules(),
      onResume: () => { if (saved) startSaved(saved); },
      onSettings: changeSettings,
      onProfile: changeProfile,
      playSound: audio.play,
    });
    const resume = saved ? { mode: saved.mode, length: saved.state.length } : null;
    lobby.update({ profile, settings, resume, history: completedHistory() });
  }

  function makeGame(mode, avatars) {
    discardOverlay();
    lobby?.destroy();
    lobby = null;
    const area = document.createElement('div');
    area.className = 'ly-play-area';
    const tableHost = document.createElement('div');
    tableHost.className = 'ly-app-table';
    const connection = document.createElement('p');
    connection.className = 'ly-room-notice';
    connection.setAttribute('role', 'status');
    connection.hidden = true;
    area.append(tableHost, connection);
    host.replaceChildren(area);
    return { mode, avatars: avatars.map(portrait), area, tableHost, connection, board: null, view: null, curtain: null };
  }

  function localFrame(current, { view, handover }) {
    if (game !== current) return;
    if (handover) {
      current.view = null;
      disposeBoard(current);
      unveilFor(current, handover);
      return;
    }
    const fromCurtain = Boolean(current.curtain);
    current.curtain?.remove();
    current.curtain = null;
    current.view = view;
    current.recordSeat = view.seat;
    if (view.event?.type === 'start' && view.stage === 'turn') {
      current.hasRecord = false;
      current.lastRecordId = null;
    }
    if (view.stage === 'result' || view.stage === 'end') current.noCalls = false;
    const skip = declinedCall(current, view);
    drawBoard(current);
    if (skip) {
      // Defer the submission until the last real discard has been painted.
      win.queueMicrotask(() => {
        if (game === current && !overlay && current.view === view && current.noCalls) current.local.submit(skip);
      });
    }
    if (fromCurtain) focusTable();
  }

  // Deliberately narrow: never dismiss a win, robbing a kan, a draw,
  // a self-declared kan, or an action in a shared seat or an online room.
  function declinedCall(current, view) {
    return current.noCalls && current.mode === 'solo' && view.stage === 'claim' &&
      view.claim?.type === 'discard' && view.actions.length > 1 &&
      view.actions.every(a => ['pass','chi','pon','minkan'].includes(a.type))
      ? view.actions.find(a => a.type === 'pass') : null;
  }

  function unveilFor(current, { seat, name, avatar, wind }) {
    if (current.curtain?.dataset.seat === String(seat)) return;
    current.curtain?.remove();
    const curtain = document.createElement('section');
    curtain.className = 'ly-handover';
    curtain.dataset.seat = String(seat);
    curtain.setAttribute('role', 'dialog');
    curtain.setAttribute('aria-modal', 'true');
    curtain.setAttribute('aria-labelledby', 'ly-handover-title');
    curtain.setAttribute('aria-describedby', 'ly-handover-help');
    curtain.innerHTML = `<div class="ly-app-panel ly-handover-panel">
      <div class="ly-handover-portrait"><img alt=""><span></span></div>
      <h2 id="ly-handover-title" tabindex="-1">请交给 <b></b></h2>
      <p id="ly-handover-help">接手后即可查看你的手牌。</p>
      <div class="ly-app-actions">
        ${action('ready', '查看手牌', icon('tile'), 'ly-app-primary')}
        ${action('lobby', '保存并返回大厅', RETURN_ICON, 'ly-app-quiet')}
      </div>
    </div>`;
    curtain.querySelector('img').src = portrait(avatar);
    curtain.querySelector('.ly-handover-portrait span').textContent = `${wind}家`;
    curtain.querySelector('h2 b').textContent = name;
    curtain.querySelector('[data-app-action="ready"]').addEventListener('click', () => {
      if (game !== current || overlay) return;
      audio.play('click');
      current.local.acknowledge(seat);
    });
    curtain.querySelector('[data-app-action="lobby"]').addEventListener('click', () => {
      audio.play('click');
      showLobby();
    });
    trapTab(curtain);
    current.curtain = curtain;
    current.area.append(curtain);
    curtain.querySelector('h2').focus({ preventScroll: true });
  }

  function drawBoard(current) {
    let view = current.view;
    if (!view) return;
    if (current.session && !['ok', 'waiting'].includes(current.status)) view = { ...view, actions: [] };
    if (declinedCall(current, view)) view = { ...view, actions: [] };
    if (!current.board) {
      current.board = mountBoard(current.tableHost, {
        hapticsEnabled: () => settings.haptics && Number(win.navigator?.maxTouchPoints) > 0 && typeof win.navigator?.vibrate === 'function',
        onAction: choice => {
          if (game !== current || overlay || current.curtain) return false;
          return current.local ? current.local.submit(choice) : sendOnline(current, choice);
        },
        onMenu: () => showMenu(),
        onSpeed: current.local ? () => {
          const next = {normal:'fast', fast:'slow', slow:'normal'}[settings.speed];
          changeSettings({speed:next});
          audio.play('select');
        } : undefined,
        onCalls: current.mode === 'solo' ? () => {
          current.noCalls = !current.noCalls;
          audio.play('select');
          const pending = declinedCall(current, current.view);
          if (pending) current.local.submit(pending);
          else drawBoard(current);
        } : undefined,
        onRematch: current.local ? () => {
          if (game !== current || current.view?.stage !== 'end' || overlay) return;
          const options = current.rematch;
          current.local.destroy();
          disposeBoard(current);
          startLocal(options);
        } : undefined,
        hasReplay: () => Boolean(current.hasRecord && current.lastRecordId && current.recordKey === roundKey(current.view) && win.location.protocol !== 'file:'),
        onReplay: win.location.protocol !== 'file:' ? () => {
          if (current.hasRecord && current.lastRecordId && current.recordKey === roundKey(current.view)) win.open(`./study.html?record=${encodeURIComponent(current.lastRecordId)}`, '_blank', 'noopener');
        } : undefined,
        onRules: () => showRules('first', undefined, current),
        onSound: () => {
          changeSettings({ muted: !settings.muted });
          audio.play('click');
        },
        onExit: () => {
          if (current.session) leaveOnline(current);
          else showLobby();
        },
        playSound: audio.play,
        onError: error => reportLocalError(error),
      });
    }
    current.board.update(view, { ...settings, noCalls: !!current.noCalls, avatars: current.avatars });
  }

  function reportLocalError(error) {
    console.error(error);
    notify('这一步未能完成，请通过菜单继续对局。');
  }

  function startLocal(options) {
    try { startSaved(newLocalMatch(options, profile.avatar)); }
    catch (error) { reportLocalError(error); }
  }

  function startSaved(record) {
    try {
      const current = makeGame(record.mode, record.avatars);
      current.rematch = {
        mode:record.mode, humans:record.humans, length:record.state.length,
        names:record.state.players.map(p => p.name), tieBreak:record.state.tieBreak
      };
      current.local = createLocalTable(record, {
        speed: settings.speed,
        onFrame: frame => localFrame(current, frame),
        onSave: saveLocal,
        onHandRecord: hand => {
          const handKey = roundKey(hand.frames.at(-1)?.view);
          saveRecord(hand).then(() => {
            if (hand.seat === (current.recordSeat ?? 0) && current.view && roundKey(current.view) === handKey) {
              current.lastRecordId = hand.id;
              current.hasRecord = true;
              current.recordKey = handKey;
            }
            if (game === current && current.view && ['result', 'end'].includes(current.view.stage)) drawBoard(current);
          }).catch(error => {
            notify('本局已结束，但牌谱保存失败；请检查浏览器存储空间或权限。');
          });
        },
        onError: reportLocalError,
      });
      game = current;
      current.local.resume();
      saveLocal(record);
      focusTable();
    } catch (error) {
      console.error(error);
      showLobby();
      notify('暂时无法读取这场对局。可在大厅开始一场新对局。');
    }
  }

  function showMenu(previous = document.activeElement) {
    if (!game || overlay) return;
    if (game.status === 'closed') { showClosedRoom(game); return; }
    const current = game;
    const room = Boolean(current.session);
    const canHaptics = Number(win.navigator?.maxTouchPoints) > 0 && typeof win.navigator?.vibrate === 'function';
    const returnToMenu = () => showMenu(previous);
    audio.play('click');
    openOverlay(onClose => appDialog({
      title: room ? '对局菜单' : '对局已暂停',
      description: `${MODE_NAMES[current.mode]} · ${LENGTH_NAMES[current.view?.length] ?? ''}`,
      controls: `${action('resume', '继续对局', icon('resume'), 'ly-app-primary')}
        <div class="ly-app-action-pair">${action('settings', '设置', icon('settings'))}${action('rules', '规则书', icon('book'))}</div>
        ${win.location.protocol !== 'file:' ? action('records', '我的牌谱', icon('book')) : ''}
        ${canHaptics ? action('haptics', `触感反馈 · ${settings.haptics ? '开' : '关'}`, icon('diamond')).replace('<button ', `<button aria-pressed="${settings.haptics}" `) : ''}
        ${action('lobby', room ? '离开房间' : '保存并返回大厅', RETURN_ICON, 'ly-app-quiet')}`,
      onClose,
      onAction(name, close, button) {
        if (name === 'resume') { close(); return; }
        if (name === 'haptics' && canHaptics) {
          const enabled = !settings.haptics;
          changeSettings({ haptics: enabled });
          button.setAttribute('aria-pressed', String(enabled));
          button.querySelector('span:last-child').textContent = `触感反馈 · ${enabled ? '开' : '关'}`;
          if (enabled) { try { win.navigator.vibrate(12); } catch {} }
          return;
        }
        if (name === 'records') { win.open('./study.html?mine=1', '_blank', 'noopener'); return; }
        discardOverlay();
        if (name === 'rules') showRules('first', returnToMenu, current);
        if (name === 'settings') {
          openOverlay(finish => openSettings(overlays, settings, changeSettings, finish), { after: returnToMenu });
        }
        if (name === 'lobby') {
          if (!room) showLobby();
          else confirmExit(current, returnToMenu);
        }
      },
    }), { previous });
  }

  function confirmExit(current, returnToMenu) {
    openOverlay(onClose => appDialog({
      title: '离开房间？', description: '离开后，该座位将交给电脑。',
      controls: `${action('stay', '留在房间', icon('resume'), 'ly-app-primary')}${action('leave', '离开房间', RETURN_ICON, 'ly-app-quiet')}`,
      onClose,
      onAction(name, close) {
        if (name === 'stay') close();
        else leaveOnline(current);
      },
    }), { after: returnToMenu });
  }

  function startOnline(session) {
    // The room panel removes itself on handoff. Its onClose is reserved for dismissal.
    overlay = null;
    syncInert();
    const current = makeGame('online', session.avatars);
    current.session = session;
    current.status = 'ok';
    game = current;
    const url = new URL(win.location.href);
    url.searchParams.set('room', session.code);
    try { win.history.replaceState(null, '', url); } catch { /* Navigation still works in this tab. */ }
    onlineFrame(current, { view: session.initialView, status: 'ok' });
    current.unsubscribe = session.subscribe(packet => onlineFrame(current, packet));
    focusTable();
  }

  function onlineFrame(current, { view, status, message }) {
    if (game !== current) return;
    current.status = status ?? current.status;
    if (view) {
      const snapshot = publicResult(view);
      current.view = snapshot;
      const terminalKey = ['result', 'end'].includes(snapshot.stage)
        ? `${roundKey(snapshot)}:${snapshot.stage}:${snapshot.event?.serial ?? ''}` : null;
      const duplicateTerminal = terminalKey && current.lastOnlineTerminalKey === terminalKey;
      if (snapshot.event?.type === 'start' && current.onlineFrames?.length === 1 && current.onlineFrames[0].view.stage === 'end') {
        current.onlineFrames = [];
      }
      if (!duplicateTerminal) {
        if (current.onlinePending) current.onlinePending.views.push(snapshot);
        else appendOnline(current, snapshot, null);
      }
    }
    if (current.view?.stage === 'end') {
      const standing = current.view.standings?.find(entry => entry.seat === current.session.seat);
      recordMatch(`room-${current.session.id ?? current.session.code}-${current.session.seat}`, 'online', current.view.length, standing);
    }
    if (!current.onlinePending) finishOnlineRecord(current);
    current.connection.hidden = current.status !== 'reconnecting';
    current.connection.textContent = current.status === 'reconnecting' ? message || '正在重新连接房间…' : '';
    drawBoard(current);
    if (current.status === 'closed') {
      current.closedMessage = message;
      showClosedRoom(current);
    }
  }

  function showClosedRoom(current) {
    if (current !== game || overlay) return;
    openOverlay(onClose => appDialog({
      title: '房间已关闭', description: current.closedMessage || '当前房间已结束或已过期。',
      controls: action('lobby', '返回大厅', RETURN_ICON, 'ly-app-primary'),
      dismiss: false, onClose,
      onAction() { removeSearch('room'); showLobby(); },
    }));
  }

  async function sendOnline(current, choice) {
    if (current.sending || current.status !== 'ok') return false;
    current.sending = true;
    const prior = current.view;
    let pending = null;
    const nextTransition = prior?.stage === 'result' && choice.type === 'next';
    if (nextTransition) {
      pending = { nextTransition: true, views: [] };
      current.onlinePending = pending;
    } else if (prior && !(prior.actions?.length === 1 && prior.actions[0].type === 'pass')) {
      pending = { view: prior, action: JSON.parse(JSON.stringify(choice)), views: [] };
      current.onlinePending = pending;
    }
    try {
      const accepted = await current.session.act(choice);
      if (pending) {
        if (pending.nextTransition) flushOnlineNext(current, pending, accepted);
        else {
          if (accepted) appendOnline(current, pending.view, pending.action);
          for (const snapshot of pending.views) appendOnline(current, snapshot, null);
        }
        if (current.onlinePending === pending) current.onlinePending = null;
        finishOnlineRecord(current);
      }
      return accepted;
    }
    catch (error) {
      if (pending) {
        if (pending.nextTransition) flushOnlineNext(current, pending, false);
        else for (const snapshot of pending.views) appendOnline(current, snapshot, null);
        if (current.onlinePending === pending) current.onlinePending = null;
        finishOnlineRecord(current);
      }
      if (game === current) notify('操作未送达，请稍后重试。');
      return false;
    } finally {
      current.sending = false;
    }
  }

  function appendOnline(current, view, action) {
    if (!view || view.seat !== current.session.seat) return;
    const frames = current.onlineFrames ?? (current.onlineFrames = []);
    const frame = { view: JSON.parse(JSON.stringify(view)), action: action ? JSON.parse(JSON.stringify(action)) : null };
    if (frames.length && JSON.stringify(frames.at(-1)) === JSON.stringify(frame)) return;
    frames.push(frame);
  }

  function flushOnlineNext(current, pending, accepted) {
    const nextViews = pending.views.filter(view => !['result', 'end'].includes(view.stage));
    if (!accepted && !nextViews.length) return;
    current.onlineFrames = [];
    for (const view of nextViews) appendOnline(current, view, null);
  }

  function roundKey(view) {
    return view ? `${view.roundWind}:${view.handNumber}:${view.honba}` : '';
  }

  function finishOnlineRecord(current) {
    const view = current.view;
    if (!view || !current.onlineFrames?.length || !['result', 'end'].includes(view.stage)) return;
    if (view.stage === 'end' && current.onlineFrames.length < 2) return;
    const terminalKey = `${roundKey(view)}:${view.stage}:${view.event?.serial ?? ''}`;
    if (current.lastOnlineTerminalKey === terminalKey) return;
    current.lastOnlineTerminalKey = terminalKey;
    const hand = { id: globalThis.crypto?.randomUUID?.() ?? `online-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      mode: 'online', date: new Date().toISOString(), seat: current.session.seat, frames: current.onlineFrames };
    current.onlineFrames = [];
    saveRecord(hand).then(() => {
      if (current.view && roundKey(current.view) === roundKey(hand.frames.at(-1)?.view)) {
        current.lastRecordId = hand.id;
        current.hasRecord = true;
        current.recordKey = roundKey(current.view);
      }
      if (game === current) drawBoard(current);
    }).catch(() => notify('本局已结束，但牌谱保存失败；请检查浏览器存储空间或权限。'));
  }

  async function leaveOnline(current) {
    if (game !== current || current.leaving) return;
    current.leaving = true;
    discardOverlay();
    openOverlay(onClose => appDialog({
      title: '正在离开房间', controls: '', dismiss: false, onClose,
    }));
    try {
      await current.session.leave();
      if (game === current) {
        removeSearch('room');
        showLobby();
      }
    } catch {
      if (game === current) {
        discardOverlay();
        showMenu();
        notify('未能离开房间，请检查连接后重试。');
      }
    } finally {
      current.leaving = false;
    }
  }

  function onStorage(event) {
    if (event.key?.startsWith(STORAGE + 'history.')) lobby?.update({ history: completedHistory() });
  }
  win.addEventListener('storage', onStorage);
  const params = new URLSearchParams(win.location.search);
  if (!params.has('room') && !params.has('rules') &&
      (params.get('play') === 'solo' || document.body.hasAttribute('data-open-table'))) {
    if (saved && saved.mode !== 'solo') {
      saveKey = 'quick';
      saved = read(saveKey);
      if (!isLocalMatch(saved) || saved.mode !== 'solo') saved = null;
    }
    if (saved) startSaved(saved);
    else startLocal({ mode:'solo', length:'single', names:[profile.name] });
  } else {
    showLobby();
    if (params.has('room')) showOnline(params.get('room'));
    else if (params.has('rules')) showRules(params.get('rules'));
  }

  return { destroy() {
    discardOverlay();
    game?.local?.destroy();
    game?.unsubscribe?.();
    game?.session?.disconnect();
    if (game) disposeBoard(game);
    game = null;
    lobby?.destroy();
    lobby = null;
    host.replaceChildren();
    win.clearTimeout(noticeTimer);
    notice.hidden = true;
    win.removeEventListener('storage', onStorage);
    audio.destroy();
  } };
}

const app = typeof document === 'undefined' ? null : document.querySelector('#ly-app');
if (app) mountApp(app, document.querySelector('#ly-overlays'), document.querySelector('#ly-notice'));
