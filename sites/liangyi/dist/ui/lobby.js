import { lobbyIcon as icon } from './icons.js';
import { mountLobbyMotion } from './lobby-motion.js';

const MATCHES = { single: '一局战', east: '东风战', south: '半庄战' };
const MODES = { solo: '单人对局', local: '同屏对局', online: '在线对战' };
const SPEEDS = { slow: '舒缓', normal: '标准', fast: '快速' };
const PORTRAITS = [
  { name: '白狐' },
  { name: '云鹤', style: '均衡' },
  { name: '小栗', style: '速攻' },
  { name: '墨夜', style: '守备' },
];
const DEFAULT_SETTINGS = {
  speed: 'normal',
  hints: true,
  twoClick: false,
  reducedMotion: false,
  muted: false,
};

const formatScore = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
const formatPoints = new Intl.NumberFormat('zh-CN', {
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});
const formatDate = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const decoration = '<span class="ly-rule" aria-hidden="true"><i></i></span>';
let dialogCount = 0;

function art(file) {
  return globalThis.__LY_FILES__?.[`art/${file}`] || `./art/${file}`;
}

function portrait(index) {
  return art(`player-${index}.webp`);
}

function profileData(profile = {}) {
  const avatar = Number(profile.avatar);
  return {
    name: typeof profile.name === 'string' ? profile.name.trim().slice(0, 12) || '行舟' : '行舟',
    avatar: Number.isInteger(avatar) && avatar >= 0 && avatar < PORTRAITS.length ? avatar : 0,
  };
}

// Quarter of the little carved window found on the white-dragon tile.
const corner = '<path d="M11 23v-7l5-6h24M16 10c0 9 5 14 15 14 0-4 2-6 6-6 0-3 3-6 6-6M16 18c-4 2-2 7 1 7 4 0 5-5 1-6m4 2q2-7 8-9m-6 2c-2-3-5-2-5 0s3 2 3 .3M31 23q-4-2-1-5 1-1 3 0"/>';
const setting = `<g class="ly-sign-stone">
  <path d="M16 21Q18 27 25 31Q18 35 16 41Q14 35 7 31Q14 27 16 21Z"/>
  <circle cx="16" cy="31" r="3.4"/><circle cx="15" cy="30" r=".9"/>
</g>`;
function signFrame() {
  return `<svg class="ly-sign-frame" viewBox="0 0 360 62" preserveAspectRatio="none" aria-hidden="true">
    <path d="M12 1H348l11 11v38l-11 11H12L1 50V12Z"/>
    <path d="M16 5H344l11 11v30l-11 11H16L5 46V16Z"/>
    <g class="ly-sign-corner">
      ${corner}
      <g transform="translate(360) scale(-1 1)">${corner}</g>
      <g transform="translate(0 62) scale(1 -1)">${corner}</g>
      <g transform="translate(360 62) scale(-1)">${corner}</g>
    </g>
    ${setting}<g transform="translate(360) scale(-1 1)">${setting}</g>
    <path class="ly-sign-glint" pathLength="100" d="M12 1H348l11 11v38l-11 11H12L1 50V12Z"/>
  </svg>`;
}

const boxIcon = `<svg class="ly-icon" viewBox="0 0 32 30" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round">
  <path d="M4 13h24v11l-2 2H6l-2-2zM4 17h9m6 0h9M14 16h4v4h-4zM4 13 2 6l2-2h24l2 2-2 7M7 10 6.5 7h19l-.5 3M8 26v1m16-1v1"/>
  <path d="M9 19l2 3H7zm14 0 2 3h-4z" stroke="none" fill="currentColor"/>
</svg>`;

const sealTile = `<svg class="ly-icon" viewBox="0 0 26 26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">
  <g transform="rotate(10 13 13)">
    <rect x="6.5" y="2.5" width="14.7" height="19" rx="2.3"/>
    <path d="M4.3 5.5v15.4q0 3 3.1 3h11.3"/>
    <path d="m9.8 9.1 8.1-.6-.5 5.2-7.1.4zM13.8 6.3v11.2"/>
  </g>
</svg>`;

function sign(action, label, glyph, gold = false) {
  return `<button type="button" class="ly-sign${gold ? ' ly-sign--gold' : ''}" data-action="${action}">
    <i class="ly-lustre" aria-hidden="true"></i>
    ${signFrame()}<span class="ly-sign-label">${glyph === 'tile' ? sealTile : icon(glyph)}<span>${label}</span></span>
  </button>`;
}

function toolButton(action, label, glyph) {
  return `<button type="button" class="ly-tool" data-action="${action}" title="${label}" aria-label="${label}">
    ${icon(glyph)}
  </button>`;
}

function setTool(button, label, glyph) {
  button.title = label;
  button.setAttribute('aria-label', label);
  button.innerHTML = icon(glyph);
}

function makeDialog(host, title, onClose) {
  const dialog = document.createElement('dialog');
  const titleId = `ly-dialog-${++dialogCount}`;
  const previousFocus = document.activeElement;
  dialog.className = 'ly-dialog';
  dialog.setAttribute('aria-labelledby', titleId);
  dialog.innerHTML = `<div class="ly-sheet">
    <div class="ly-sheet-ribbon" aria-hidden="true"></div>
    <header class="ly-sheet-heading">
      <h2 id="${titleId}"></h2>
      <button type="button" class="ly-sheet-x" aria-label="关闭" title="关闭">${icon('close')}</button>
      ${decoration}
    </header>
    <div class="ly-sheet-content"></div>
  </div>`;
  const heading = dialog.querySelector('h2');
  const closeButton = dialog.querySelector('.ly-sheet-x');
  const content = dialog.querySelector('.ly-sheet-content');
  let finished = false;
  let restoreFocus = true;
  let backdropDown = false;
  heading.textContent = title;

  function finish() {
    if (finished) return;
    finished = true;
    dialog.remove();
    if (restoreFocus && previousFocus instanceof HTMLElement && previousFocus.isConnected) {
      previousFocus.focus({ preventScroll: true });
    }
    onClose?.();
  }

  function close(focus = true) {
    restoreFocus = focus;
    if (dialog.open) dialog.close();
    finish();
  }

  function onBackdrop(event) {
    if (event.target !== dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom;
  }

  let closing = false;
  function dismiss() {
    if (closing || finished) return;
    if (!dialog.animate || dialog.closest('[data-reduced-motion="true"]') ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      close();
      return;
    }
    closing = true;
    dialog.classList.add('ly-sheet-closing');
    const animation = dialog.animate([
      { opacity: 1, transform: 'perspective(960px) rotateX(0deg)' },
      { opacity: 0, transform: 'perspective(960px) translateY(13px) scale(.965) rotateX(6deg)' },
    ], { duration: 144, easing: 'cubic-bezier(.34,.08,.63,.47)', fill: 'forwards' });
    // Also release the dialog if the browser cancels its outgoing animation.
    const done = () => { if (!finished) close(); };
    animation.finished.then(done, done);
  }

  closeButton.addEventListener('click', dismiss);
  dialog.addEventListener('close', finish);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('pointerdown', (event) => {
    backdropDown = onBackdrop(event);
  });
  dialog.addEventListener('click', (event) => {
    if (backdropDown && onBackdrop(event)) dismiss();
    backdropDown = false;
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const controls = [...dialog.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), a[href], select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'
    )].filter((element) => element.getClientRects().length);
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  });

  return {
    dialog,
    content,
    heading,
    close,
    dismiss,
    show() {
      host.append(dialog);
      dialog.showModal();
      closeButton.focus({ preventScroll: true });
    },
  };
}

function segments(name, options, value) {
  return `<div class="ly-segments">${Object.entries(options).map(([id, label]) =>
    `<label><input type="radio" name="${name}" value="${id}"${id === String(value) ? ' checked' : ''}><span>${label}</span></label>`
  ).join('')}</div>`;
}

function switchControl(name, label, detail = '') {
  return `<label class="ly-switch">
    <span class="ly-switch-copy"><strong>${label}</strong>${detail ? `<small>${detail}</small>` : ''}</span>
    <input type="checkbox" name="${name}">
    <span class="ly-toggle" aria-hidden="true"></span>
  </label>`;
}

function sheetActions(label) {
  return `<footer class="ly-sheet-actions">
    <button type="button" class="ly-sheet-secondary" data-dismiss>取消</button>
    <button type="submit" class="ly-sheet-primary">${label}</button>
  </footer>`;
}

export function openSettings(host, initial = {}, onSettings, onClose) {
  const sheet = makeDialog(host, '设置', onClose);
  const state = { ...DEFAULT_SETTINGS, ...initial };
  sheet.content.innerHTML = `<form class="ly-form ly-settings-form">
    <fieldset class="ly-fieldset">
      <legend>对局速度</legend>
      ${segments('speed', SPEEDS, state.speed)}
    </fieldset>
    <div class="ly-switch-list">
      ${switchControl('hints', '出牌提示', '标记可用操作与听牌提示')}
      ${switchControl('twoClick', '二次确认出牌', '先选中牌张，再点一次打出')}
      ${switchControl('reducedMotion', '减少动效')}
      ${switchControl('muted', '静音')}
    </div>
    <footer class="ly-sheet-actions"><button type="button" class="ly-sheet-primary" data-dismiss>完成</button></footer>
  </form>`;
  const form = sheet.content.querySelector('form');

  function update(next = {}) {
    Object.assign(state, next);
    for (const input of form.elements) {
      if (input instanceof HTMLInputElement) {
        input.checked = input.type === 'radio' ? input.value === state[input.name] : Boolean(state[input.name]);
      }
    }
    sheet.dialog.dataset.reducedMotion = state.reducedMotion ? 'true' : 'false';
  }

  form.addEventListener('change', ({ target }) => {
    if (!(target instanceof HTMLInputElement)) return;
    const patch = { [target.name]: target.type === 'radio' ? target.value : target.checked };
    update(patch);
    onSettings?.(patch);
  });
  form.addEventListener('submit', (event) => event.preventDefault());
  form.querySelector('[data-dismiss]').addEventListener('click', sheet.dismiss);
  update();
  sheet.show();
  return { update, close: sheet.close };
}

function openProfile(host, profile, onSave, onClose) {
  const sheet = makeDialog(host, '玩家资料', onClose);
  sheet.content.innerHTML = `<form class="ly-form">
    <label class="ly-name-field">昵称
      <input type="text" name="name" maxlength="12" autocomplete="off" required dir="auto">
    </label>
    <fieldset class="ly-fieldset">
      <legend>头像</legend>
      <div class="ly-avatar-grid">
        ${PORTRAITS.map(({ name }, index) => `<label class="ly-avatar-option">
          <input type="radio" name="avatar" value="${index}"${index === profile.avatar ? ' checked' : ''}>
          <span class="ly-avatar-preview"><img src="${portrait(index)}" alt=""><i>${icon('check')}</i></span>
          <span>${name}</span>
        </label>`).join('')}
      </div>
    </fieldset>
    ${sheetActions('保存')}
  </form>`;
  const form = sheet.content.querySelector('form');
  const nameInput = form.elements.namedItem('name');
  nameInput.value = profile.name;
  nameInput.addEventListener('input', () => nameInput.setCustomValidity(''));
  form.querySelector('[data-dismiss]').addEventListener('click', sheet.dismiss);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.setCustomValidity('请输入昵称');
      nameInput.reportValidity();
      return;
    }
    const avatar = Number(new FormData(form).get('avatar'));
    onSave({ name, avatar });
    sheet.close();
  });
  sheet.show();
  return sheet;
}

function openSetup(host, mode, profile, hasResume, onStart, onClose) {
  const local = mode === 'local';
  const sheet = makeDialog(host, MODES[mode], onClose);
  sheet.content.innerHTML = `<form class="ly-form">
    <fieldset class="ly-fieldset">
      <legend>局制</legend>
      ${segments('length', MATCHES, 'east')}
      <div class="ly-tiebreak">${switchControl('tieBreak', '加赛决胜', '终局并列第一时，四家再轮一圈庄')}</div>
    </fieldset>
    ${local ? `<fieldset class="ly-fieldset">
      <legend>同屏玩家</legend>
      ${segments('humans', { 2: '2 人', 3: '3 人', 4: '4 人' }, 2)}
      <div class="ly-seat-inputs">${['东', '南', '西', '北'].map((seat, index) => `
        <label class="ly-name-field" data-seat="${index}">${seat}家
          <input type="text" name="seat${index}" maxlength="12" autocomplete="off" dir="auto">
        </label>`).join('')}
      </div>
      <p class="ly-help" data-bot-help>同屏轮流操作，其余座位由电脑补齐。</p>
    </fieldset>` : `<fieldset class="ly-fieldset">
      <legend>对手</legend>
      <div class="ly-bots">
        ${PORTRAITS.slice(1).map(({ name, style }, index) => `<div class="ly-bot">
          <img src="${portrait(index + 1)}" alt="">
          <strong>${name}</strong><small>${style}</small>
        </div>`).join('')}
      </div>
    </fieldset>`}
    ${sheetActions('开始对局')}
  </form>
  <section class="ly-confirm" hidden>
    <p>开始新对局将覆盖当前存档。</p>
    <footer class="ly-sheet-actions">
      <button type="button" class="ly-sheet-secondary" data-back>返回设置</button>
      <button type="button" class="ly-sheet-primary" data-confirm>覆盖并开始</button>
    </footer>
  </section>`;
  const form = sheet.content.querySelector('form');
  const confirm = sheet.content.querySelector('.ly-confirm');
  const tiebreak = form.querySelector('.ly-tiebreak');
  const defaultNames = [profile.name, '玩家二', '玩家三', '玩家四'];
  let pending = null;

  function syncFields() {
    const data = new FormData(form);
    const single = data.get('length') === 'single';
    tiebreak.hidden = single;
    tiebreak.querySelector('input').disabled = single;
    if (!local) return;
    const humans = Number(data.get('humans'));
    for (const seat of form.querySelectorAll('[data-seat]')) {
      seat.hidden = Number(seat.dataset.seat) >= humans;
      seat.querySelector('input').disabled = seat.hidden;
    }
    form.querySelector('[data-bot-help]').textContent = humans === 4 ?
      '同屏轮流操作。' : '同屏轮流操作，其余座位由电脑补齐。';
  }

  function start(options) {
    sheet.close(false);
    onStart(options);
  }

  if (local) {
    defaultNames.forEach((name, index) => {
      form.elements.namedItem(`seat${index}`).value = name;
    });
  }
  syncFields();
  form.addEventListener('change', syncFields);
  form.querySelector('[data-dismiss]').addEventListener('click', sheet.dismiss);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const humans = local ? Number(data.get('humans')) : 1;
    const length = data.get('length');
    const names = defaultNames.map((name, index) => {
      if (index >= humans) return PORTRAITS[index].name;
      return local ? String(data.get(`seat${index}`) ?? '').trim() || name : name;
    });
    pending = { mode, length, humans, names, tieBreak: length !== 'single' && data.has('tieBreak') };
    if (!hasResume()) {
      start(pending);
      return;
    }
    sheet.heading.textContent = '替换存档';
    form.hidden = true;
    confirm.hidden = false;
    confirm.querySelector('[data-back]').focus();
  });
  confirm.querySelector('[data-back]').addEventListener('click', () => {
    pending = null;
    sheet.heading.textContent = MODES[mode];
    confirm.hidden = true;
    form.hidden = false;
    form.querySelector('[type="submit"]').focus();
  });
  confirm.querySelector('[data-confirm]').addEventListener('click', () => {
    if (pending) start(pending);
  });
  sheet.show();
  return sheet;
}

function makeHistoryEntry(entry) {
  const item = document.createElement('li');
  item.innerHTML = '<div class="ly-record-match"><strong></strong><time></time></div><div class="ly-record-score"><strong></strong><small></small></div>';
  const [match, score] = item.querySelectorAll('strong');
  const time = item.querySelector('time');
  const rank = Number(entry.rank);
  const scoreValue = Number(entry.score);
  const points = Number(entry.points);
  const date = new Date(entry.date ?? NaN);
  const validDate = Number.isFinite(date.getTime());
  match.textContent = [MODES[entry.mode], MATCHES[entry.length]].filter(Boolean).join(' · ') || '对局';
  if (validDate) {
    time.dateTime = date.toISOString();
    time.textContent = formatDate.format(date);
  }
  score.textContent = entry.score != null && Number.isFinite(scoreValue) ? `${formatScore.format(scoreValue)} 点` : '';
  item.querySelector('small').textContent = [
    Number.isInteger(rank) && rank > 0 ? `第 ${rank} 名` : '',
    entry.points != null && Number.isFinite(points) ? `结算 ${formatPoints.format(points)}` : '',
  ].filter(Boolean).join(' · ');
  return item;
}

function openHistory(host, history, onClose) {
  const sheet = makeDialog(host, '对局记录', onClose);
  if (history.length) {
    const list = document.createElement('ul');
    list.className = 'ly-history';
    list.replaceChildren(...history.map(makeHistoryEntry));
    sheet.content.append(list);
  } else {
    sheet.content.innerHTML = `<div class="ly-history-empty">${icon('history')}<p>暂无对局记录</p></div>`;
  }
  sheet.show();
  return sheet;
}

function fullscreenState() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

export function mountLobby(host, callbacks = {}) {
  const root = document.createElement('div');
  const abortController = new AbortController();
  const { signal } = abortController;
  const settings = { ...DEFAULT_SETTINGS };
  const state = { profile: profileData(), settings, resume: null, history: [] };
  root.className = 'ly-lobby';
  root.innerHTML = `<div class="ly-scenery" aria-hidden="true">
    <div class="ly-painting"></div>
    <div class="ly-scene-shade"></div>
    <div class="ly-light">
      ${Array.from({ length: 12 }, () => '<i class="ly-mote"></i>').join('')}
      <i class="ly-water"></i><i class="ly-water"></i><i class="ly-water"></i>
    </div>
  </div>
  <header class="ly-toolbar">
    <button type="button" class="ly-profile" data-action="profile" title="编辑玩家资料" aria-label="编辑玩家资料">
      <span class="ly-profile-photo"><img src="${portrait(0)}" alt=""></span>
      <span class="ly-profile-name"></span>${icon('edit')}
    </button>
    <div class="ly-tools">
      ${toolButton('audio', '静音', 'audio')}
      ${toolButton('settings', '设置', 'settings')}
      ${toolButton('fullscreen', '全屏', 'fullscreen')}
    </div>
  </header>
  <main class="ly-main">
    <div class="ly-menu">
      <h1 class="ly-title"><span class="ly-ink"><img class="ly-calligraphy" src="${art('title.webp')}" alt="两仪"></span>
        <img class="ly-crest" src="${art('crest.svg')}" alt="立直">
      </h1>
      <p class="ly-subtitle"><span aria-hidden="true"></span>四人立直麻将<span aria-hidden="true"></span></p>
      <nav class="ly-menu-actions" aria-label="主菜单">
        <button type="button" class="ly-resume" data-action="resume" hidden>
          ${icon('resume')}<span>继续对局</span><small></small>
        </button>
        ${sign('solo', MODES.solo, 'tile', true)}
        ${sign('online', MODES.online, 'online')}
        <div class="ly-submenu">
          <button type="button" data-action="local">${icon('screen')}<span>同屏对局</span></button>
          <span aria-hidden="true" class="ly-submenu-divider"></span>
          <button type="button" data-action="rules">${icon('book')}<span>规则书</span></button>
        </div>
      </nav>
    </div>
  </main>
  <footer class="ly-lobby-footer">
    ${callbacks.onGallery ? `<button type="button" class="ly-gallery-key" data-action="gallery">${boxIcon}<span>赏牌</span></button>
      <i class="ly-brass-pin" aria-hidden="true"></i>` : ''}
    <button type="button" data-action="history">${icon('history')}<span>对局记录</span></button>
  </footer>
  <p class="ly-lobby-status" role="status" hidden></p>`;

  host.append(root);
  const audio = root.querySelector('[data-action="audio"]');
  const fullscreen = root.querySelector('[data-action="fullscreen"]');
  const resume = root.querySelector('[data-action="resume"]');
  const profile = root.querySelector('.ly-profile');
  const setMotion = mountLobbyMotion(root, art('moon.webp'), signal);
  const notice = root.querySelector('.ly-lobby-status');
  let active = null;
  let settingsSheet = null;
  let noticeTimeout = 0;

  function endDialog() {
    active = null;
    settingsSheet = null;
  }

  function update(next = {}) {
    if (next.profile) state.profile = profileData({ ...state.profile, ...next.profile });
    if (next.settings) Object.assign(state.settings, next.settings);
    if ('resume' in next) state.resume = next.resume;
    if ('history' in next) state.history = Array.isArray(next.history) ? next.history : [];
    profile.querySelector('img').src = portrait(state.profile.avatar);
    profile.querySelector('.ly-profile-name').textContent = state.profile.name;
    profile.setAttribute('aria-label', `编辑玩家资料，${state.profile.name}`);
    setTool(audio, '声音', state.settings.muted ? 'muted' : 'audio');
    audio.title = state.settings.muted ? '开启声音' : '静音';
    audio.setAttribute('aria-pressed', String(!state.settings.muted));
    root.dataset.reducedMotion = state.settings.reducedMotion ? 'true' : 'false';
    setMotion(state.settings.reducedMotion);
    resume.hidden = !state.resume;
    if (state.resume) {
      resume.querySelector('small').textContent = state.resume.label ||
        [MODES[state.resume.mode], MATCHES[state.resume.length]].filter(Boolean).join(' · ');
    }
    settingsSheet?.update(state.settings);
  }

  function changeSettings(patch) {
    update({ settings: patch });
    callbacks.onSettings?.(patch);
  }

  function openLobbySettings() {
    active?.close();
    settingsSheet = openSettings(root, settings, changeSettings, endDialog);
    active = settingsSheet;
  }

  function playClick() {
    if (!state.settings.muted) callbacks.playSound?.('click');
  }

  function playMatch(options) {
    playClick();
    callbacks.onStart?.(options);
  }

  function syncFullscreen() {
    const element = document.documentElement;
    const supported = document.fullscreenEnabled === true ||
      (document.fullscreenEnabled !== false && typeof element.requestFullscreen === 'function') ||
      (document.webkitFullscreenEnabled !== false && typeof element.webkitRequestFullscreen === 'function');
    fullscreen.hidden = !supported;
    const enabled = fullscreenState();
    setTool(fullscreen, enabled ? '退出全屏' : '全屏', enabled ? 'minimize' : 'fullscreen');
  }

  async function toggleFullscreen() {
    try {
      if (fullscreenState()) {
        const exit = document.exitFullscreen ?? document.webkitExitFullscreen;
        await exit?.call(document);
      } else {
        const element = document.documentElement;
        const enter = element.requestFullscreen ?? element.webkitRequestFullscreen;
        await enter?.call(element);
      }
      syncFullscreen();
    } catch {
      notice.textContent = '当前窗口无法进入全屏';
      notice.hidden = false;
      window.clearTimeout(noticeTimeout);
      noticeTimeout = window.setTimeout(() => { notice.hidden = true; }, 3000);
    }
  }

  document.addEventListener('fullscreenchange', syncFullscreen, { signal });
  document.addEventListener('webkitfullscreenchange', syncFullscreen, { signal });

  root.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-action]');
    if (!button || !root.contains(button)) return;
    const action = button.dataset.action;
    if (action !== 'audio') playClick();
    switch (action) {
      case 'profile':
        active = openProfile(root, state.profile, (next) => {
          update({ profile: next });
          callbacks.onProfile?.(next);
        }, endDialog);
        break;
      case 'audio':
        changeSettings({ muted: !state.settings.muted });
        playClick();
        break;
      case 'settings':
        openLobbySettings();
        break;
      case 'fullscreen':
        void toggleFullscreen();
        break;
      case 'solo':
      case 'local':
        active = openSetup(root, action, state.profile, () => Boolean(state.resume), playMatch, endDialog);
        break;
      case 'resume':
        callbacks.onResume?.();
        break;
      case 'online':
        callbacks.onOnline?.();
        break;
      case 'rules':
        callbacks.onRules?.();
        break;
      case 'gallery':
        callbacks.onGallery?.();
        break;
      case 'history':
        active = openHistory(root, state.history, endDialog);
        break;
    }
  }, { signal });

  syncFullscreen();
  update();

  return {
    update,
    settings: openLobbySettings,
    destroy() {
      active?.close(false);
      abortController.abort();
      window.clearTimeout(noticeTimeout);
      root.remove();
    },
  };
}
