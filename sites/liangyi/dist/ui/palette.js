import { tileBack } from './tiles.js';
import { tableColors, originalColor, customColor, isColor } from './table-colors.js';

const storageKey = 'liangyi.v1.tablePalette';
const browserChoices = new WeakMap();
let serial = 0;

function preference(win) {
  let saved = browserChoices.get(win);
  if (!saved) {
    try { saved = win.localStorage.getItem(storageKey); }
    catch { /* Storage access may be disabled. */ }
  }
  let value;
  try { value = JSON.parse(saved); } catch { /* Damaged preferences have no effect on a saved game. */ }
  const custom = isColor(value?.custom) ? value.custom : null;
  const item = value?.id === 'custom' && custom
      ? customColor(custom)
      : tableColors.find(c => c.id === value?.id) || originalColor;
  return {item, custom};
}

function remember(win, id, custom) {
  const value = JSON.stringify({id, custom});
  try {
    win.localStorage.setItem(storageKey, value);
    browserChoices.delete(win);
  } catch {
    // A full quota can prevent writes even if old preferences are readable.
    browserChoices.set(win, value);
  }
}

// The same luminance transfer as the lens shader. Only the original cloth
// sits behind this filter, so tiles, avatars, text and their hit boxes are intact.
function backing(table, uid) {
  const doc = table.ownerDocument;
  const node = doc.createElement('div');
  node.className = 'ly-palette-backing';
  node.setAttribute('aria-hidden', 'true');
  const row = '.295278 .993333 .100278 0 -.152778 ';
  node.innerHTML = `<svg width="0" height="0" aria-hidden="true" focusable="false">
    <defs><filter id="${uid}-tint" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="${row.repeat(3)}0 0 0 1 0"/>
      <feComponentTransfer><feFuncR type="table"/><feFuncG type="table"/><feFuncB type="table"/></feComponentTransfer>
    </filter></defs>
  </svg>`;
  const curves = [...node.querySelector('feComponentTransfer').children];
  table.prepend(node);
  return item => {
    node.hidden = item === originalColor;
    if (node.hidden) return;
    curves.forEach((curve, i) => curve.setAttribute('tableValues', item.ramp.map(stop => stop[i].toFixed(5)).join(' ')));
    node.style.filter = 'url(#' + uid + '-tint)';
  };
}

function panelMarkup(uid) {
  const options = tableColors.map(({id, name, paint, pale}) => `
    <button type="button" role="radio" data-palette-id="${id}" tabindex="-1"
      style="--sw-shadow:${paint.shade};--sw-base:${paint.base};--sw-light:${paint.light};--sw-rim:${paint.rim};--sw-ink:${pale ? paint.dark : '#fff'}">
      <i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4.4 4.5L19 7"/></svg></i>
      <span>${name}</span>
    </button>`).join('');
  return `<section class="ly-palette-panel" role="dialog" id="${uid}" aria-label="牌桌配色" hidden>
    <div class="ly-palette-title">
      <strong>牌桌配色</strong><span class="ly-palette-current" aria-live="polite"></span>
      <div class="ly-palette-sample" aria-hidden="true">${tileBack({decorative:true})}</div>
      <button type="button" class="ly-palette-close" aria-label="关闭配色" title="关闭配色">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15"/></svg>
      </button>
    </div>
    <div class="ly-palette-grid" role="radiogroup" aria-label="预设颜色">${options}</div>
    <div class="ly-palette-custom">
      <label title="打开取色器"><input type="color" aria-label="自选牌桌颜色"></label>
      <button type="button" class="ly-palette-recall" title="使用自选色">自选色</button>
      <input type="text" maxlength="7" inputmode="text" spellcheck="false" autocapitalize="off" autocomplete="off"
         aria-label="十六进制颜色" title="输入六位十六进制颜色，例如 #74B8D4">
      <button type="button" class="ly-palette-reset" title="恢复默认的苍翠牌桌">恢复默认</button>
    </div>
    <div class="ly-photo-settings">
      <div><input type="url" placeholder="粘贴图片链接" aria-label="背景图片链接" autocomplete="off">
        <button type="button" data-photo="apply">应用</button>
        <button type="button" data-photo="file">上传图片</button>
        <input type="file" accept="image/*" hidden>
      </div>
      <div class="ly-photo-alpha" hidden>透明度<input type="range" min="0" max="100" value="45" aria-label="背景图片透明度"><output>45%</output>
        <button type="button" data-photo="remove">移除</button>
      </div>
      <small role="status"></small>
    </div>
  </section>`;
}

// Local to one live table. Changing the palette never calls into the match,
// the lobby's preferences, the room transport or the game action dispatcher.
export function mountPalette(state, refraction) {
  const {table, header} = state.elements;
  const doc = table.ownerDocument, win = doc.defaultView;
  const uid = 'ly-palette-' + (++serial);
  const trigger = header.querySelector('[data-command="palette"]');
  const layer = doc.createElement('div');
  layer.className = 'ly-palette-layer';
  layer.hidden = true;
  table.append(layer);
  const tint = backing(table, uid);
  const ctrl = new win.AbortController();
  const on = (node, event, fn, capture = false) => node.addEventListener(event, fn, {capture, signal:ctrl.signal});
  let {item, custom} = preference(win);
  let panel, chips, current, picker, field, recall, observer;
  function render() {
    const {id, paint, pale, name} = item;
    table.dataset.palette = id;
    if (item === originalColor) delete table.dataset.tone;
    else table.dataset.tone = pale ? 'light' : 'dark';
    for (const [key, value] of Object.entries(paint)) table.style.setProperty('--pt-' + key, value);
    tint(item);
    refraction.setPalette(item === originalColor ? null : item.ramp);
    trigger.title = '牌桌配色 · ' + name;
    trigger.setAttribute('aria-label', trigger.title);
    if (panel) displayChoice();
  }
  function displayChoice() {
    current.textContent = item.name;
    chips.forEach((chip, i) => {
      const chosen = chip.dataset.paletteId === item.id;
      chip.setAttribute('aria-checked', String(chosen));
      chip.tabIndex = chosen || (item.id === 'custom' && i === 0) ? 0 : -1;
    });
    recall.setAttribute('aria-pressed', String(item.id === 'custom'));
    const color = custom || item.paint.base;
    picker.value = color;
    picker.parentNode.style.setProperty('--picked', color);
    if (doc.activeElement !== field) field.value = color.toUpperCase();
  }
  function select(next) {
    if (!next) return;
    item = next;
    if (item.id === 'custom') custom = item.paint.base;
    remember(win, item.id, custom);
    render();
  }
  function hexInput() {
    const code = '#' + field.value.trim().replace(/^#/, '');
    if (isColor(code)) select(customColor(code.toLowerCase()));
  }
  function place() {
    layer.style.top = header.offsetHeight + 'px';
  }
  let photo, loading;
  function release(image) {
    if (!image) return;
    image.onload = image.onerror = null;
    image.remove();
    if (image.src.startsWith('blob:')) win.URL.revokeObjectURL(image.src);
  }
  function setupPhoto() {
    const get = selector => panel.querySelector(selector);
    const url = get('input[type=url]'), file = get('input[type=file]');
    const alpha = get('.ly-photo-alpha'), slider = get('input[type=range]');
    const message = get('.ly-photo-settings small');
    function opacity() {
      get('output').textContent = slider.value + '%';
      if (photo) photo.style.opacity = 1 - slider.value / 100;
    }
    function load(source) {
      release(loading);
      const image = loading = new win.Image();
      image.alt = '';
      image.className = 'ly-table-photo';
      image.referrerPolicy = 'no-referrer';
      message.textContent = '载入中…';
      image.onload = () => {
        release(photo);
        photo = image;
        loading = null;
        opacity();
        header.before(photo);
        alpha.hidden = false;
        message.textContent = '';
      };
      image.onerror = () => {
        release(image);
        loading = null;
        message.textContent = '图片无法载入，请更换链接或文件';
      };
      image.src = source;
    }
    function apply() {
      try {
        const address = new win.URL(url.value.trim());
        if (!['https:', 'http:'].includes(address.protocol)) throw new Error();
        load(address.href);
      } catch { message.textContent = '请输入有效的图片网址'; }
    }
    on(get('[data-photo=apply]'), 'click', apply);
    on(get('[data-photo=file]'), 'click', () => file.click());
    on(file, 'change', () => {
      if (!file.files[0]) return;
      load(win.URL.createObjectURL(file.files[0]));
      file.value = url.value = '';
    });
    on(slider, 'input', opacity);
    on(get('[data-photo=remove]'), 'click', () => {
      release(loading);
      release(photo);
      photo = loading = null;
      alpha.hidden = true;
      url.value = message.textContent = '';
      url.focus();
    });
  }
  function build() {
    layer.innerHTML = panelMarkup(uid);
    panel = layer.firstElementChild;
    setupPhoto();
    trigger.setAttribute('aria-controls', uid);
    chips = [...panel.querySelectorAll('[data-palette-id]')];
    current = panel.querySelector('.ly-palette-current');
    picker = panel.querySelector('input[type=color]');
    field = panel.querySelector('input[type=text]');
    recall = panel.querySelector('.ly-palette-recall');
    on(layer, 'click', event => {
      event.stopPropagation();
      const target = event.target;
      if (target === layer || target.closest('.ly-palette-close')) close();
      else if (target.closest('.ly-palette-reset')) select(originalColor);
      else if (target.closest('.ly-palette-recall')) select(customColor(picker.value));
      else {
        const chip = target.closest('[data-palette-id]');
        if (chip) select(tableColors[chips.indexOf(chip)]);
      }
    });
    const pick = () => {
      if (item.id !== 'custom' || item.paint.base !== picker.value) select(customColor(picker.value));
    };
    on(picker, 'input', pick);
    on(picker, 'change', pick);
    on(field, 'input', hexInput);
    on(field, 'focus', () => field.select());
    on(field, 'blur', () => {field.value = picker.value.toUpperCase();});
    if (win.ResizeObserver) observer = new win.ResizeObserver(place);
    else on(win, 'resize', place);
    displayChoice();
  }
  function open() {
    if (state.drag || table.closest('[hidden],[inert]') || header.hasAttribute('inert')) return;
    if (!panel) build();
    place();
    observer?.observe(header);
    layer.hidden = panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    const selected = item.id === 'custom' ? recall : chips.find(chip => chip.tabIndex === 0);
    selected.focus({preventScroll:true});
    selected.scrollIntoView?.({block:'nearest', inline:'nearest'});
  }
  function close(focus = true) {
    if (layer.hidden) return;
    layer.hidden = panel.hidden = true;
    observer?.disconnect();
    trigger.setAttribute('aria-expanded', 'false');
    if (focus) trigger.focus({preventScroll:true});
  }
  function keydown(event) {
    if (layer.hidden || table.closest('[inert],[hidden]')) return;
    // Clicking a non-focusable area (e.g. the caption) can leave focus on
    // the document body. Keep its shortcuts away from the game as well.
    if (event.target !== doc && event.target !== doc.body && !table.contains(event.target)) return;
    event.stopImmediatePropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      const stops = [...panel.querySelectorAll('button:not([tabindex="-1"]), input')].filter(el => !el.closest('[hidden]'));
      const i = stops.indexOf(doc.activeElement);
      event.preventDefault();
      stops[(i + (event.shiftKey ? stops.length - 1 : 1)) % stops.length].focus();
    } else if (event.target.type === 'url' && event.key === 'Enter') {
      event.preventDefault();
      panel.querySelector('[data-photo=apply]').click();
    } else if (event.target === field && event.key === 'Enter') {
      event.preventDefault();
      hexInput();
      recall.focus({preventScroll:true});
    } else if (event.target.matches?.('[data-palette-id]')) {
      const step = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-6, ArrowDown:6}[event.key];
      if (!step && event.key !== 'Home' && event.key !== 'End') return;
      event.preventDefault();
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? chips.length - 1 :
        (chips.indexOf(event.target) + step + chips.length) % chips.length;
      select(tableColors[index]);
      chips[index].focus();
    }
  }
  on(trigger, 'click', event => {
    event.stopPropagation();
    if (layer.hidden) open(); else close();
  });
  on(header, 'click', e => { if (!trigger.contains(e.target)) close(false); }, true);
  on(doc, 'keydown', keydown, true);
  render();
  return {
    paint() {
      if (header.hasAttribute('inert') || table.closest('[inert],[hidden]')) close(false);
    },
    destroy() { release(loading); release(photo); observer?.disconnect(); ctrl.abort(); }
  };
}
