import { mountWater } from './water.js';

// Move lacquer, title, airborne gold and water in four planes. Pointer and
// wheel inputs share a single frame and never capture the native scroll.
export function mountLobbyMotion(root, url, signal) {
  const view = root.ownerDocument.defaultView;
  const policy = view.matchMedia('(prefers-reduced-motion: reduce)');
  const art = root.querySelector('.ly-painting');
  const light = root.querySelector('.ly-light');
  const title = root.querySelector('.ly-title');
  const water = mountWater(root, art, url);
  const options = { passive: true, signal };
  let reduceByChoice = false;
  let lastWaterMode;
  let paused = false;
  let frame = 0;
  let wheelReturn = 0;
  let wheel = 0;
  let pointer = null;
  let current = null;
  const limit = (number, bound = 1) => Math.max(-bound, Math.min(number, bound));
  const unit = (number, suffix = 'px') => number.toFixed(2) + suffix;

  function resetPlaque(next) {
    if (current && current !== next) {
      for (const property of ['--gleam-x', '--gleam-y', '--tilt', '--turn', '--attract-x', '--attract-y']) {
        current.style.removeProperty(property);
      }
    }
    current = next;
  }

  function retire() {
    pointer = null;
    wheel = 0;
    view.clearTimeout(wheelReturn);
    if (frame) view.cancelAnimationFrame(frame);
    frame = 0;
    resetPlaque(null);
    art.style.removeProperty('--ly-pan-x');
    art.style.removeProperty('--ly-pan-y');
    light.style.removeProperty('transform');
    title.style.removeProperty('--ly-letter-x');
    title.style.removeProperty('--ly-letter-y');
  }

  function syncMotion() {
    const reduced = policy.matches || reduceByChoice;
    paused = reduced || root.ownerDocument.hidden || !!root.closest('[inert]') || !!root.querySelector('dialog[open]');
    if (paused) retire();
    root.classList.toggle('ly-lobby-paused', paused);
    if (lastWaterMode !== reduced) {
      lastWaterMode = reduced;
      water.update(reduced);
    }
  }

  function draw() {
    frame = 0;
    if (paused || !root.isConnected) return;
    const bounds = root.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = pointer ? limit((pointer.x - bounds.left) * 2 / bounds.width - 1) : 0;
    const y = pointer ? limit((pointer.y - bounds.top) * 2 / bounds.height - 1) : 0;
    const depth = wheel + Math.min(root.scrollTop * .13, 36);
    const plaque = pointer?.plaque || null;
    const rect = plaque?.getBoundingClientRect();

    art.style.setProperty('--ly-pan-x', unit(-7.5 * x));
    art.style.setProperty('--ly-pan-y', unit(-4 * y + depth));
    light.style.transform = 'translate3d(' + unit(11 * x) + ',' + unit(10 * y - depth * .3) + ',0)';
    title.style.setProperty('--ly-letter-x', unit(2.3 * x));
    title.style.setProperty('--ly-letter-y', unit(1.8 * y - depth * .22));
    resetPlaque(plaque);
    if (!rect?.width || !rect.height) return;
    const localX = limit(2 * (pointer.x - rect.left) / rect.width - 1);
    const localY = limit(2 * (pointer.y - rect.top) / rect.height - 1);
    plaque.style.setProperty('--gleam-x', unit((localX + 1) * 50, '%'));
    plaque.style.setProperty('--gleam-y', unit((localY + 1) * 50, '%'));
    plaque.style.setProperty('--turn', unit(localX * 1.9, 'deg'));
    plaque.style.setProperty('--tilt', unit(localY * -4, 'deg'));
    plaque.style.setProperty('--attract-x', unit(localX * 2.6));
    plaque.style.setProperty('--attract-y', unit(localY * 1.6 - 1.8));
  }

  function schedule() {
    if (!paused && !frame && view.requestAnimationFrame) frame = view.requestAnimationFrame(draw);
  }
  root.addEventListener('pointermove', event => {
    if (paused || event.pointerType !== 'mouse') return;
    pointer = { x: event.clientX, y: event.clientY, plaque: event.target.closest?.('.ly-sign') };
    schedule();
  }, options);
  root.addEventListener('pointerleave', () => { pointer = null; schedule(); }, options);
  root.addEventListener('pointercancel', () => { pointer = null; schedule(); }, options);
  root.addEventListener('scroll', schedule, options);
  root.addEventListener('wheel', event => {
    if (paused || event.ctrlKey || event.defaultPrevented) return;
    wheel = limit(wheel - event.deltaY * (event.deltaMode ? .9 : .035), 5);
    schedule();
    view.clearTimeout(wheelReturn);
    wheelReturn = view.setTimeout(() => { wheel = 0; schedule(); }, 240);
  }, options);
  policy.addEventListener?.('change', syncMotion, { signal });
  root.ownerDocument.addEventListener('visibilitychange', syncMotion, { signal });
  // App-level overlays suspend the backdrop, even those mounted outside the lobby.
  const observer = new view.MutationObserver(syncMotion);
  observer.observe(root.parentElement, { attributes: true, attributeFilter: ['inert'] });
  observer.observe(root, { childList: true });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    policy.removeEventListener?.('change', syncMotion);
    retire();
    water.destroy();
  }, { once: true });
  return reduced => {
    reduceByChoice = !!reduced;
    syncMotion();
  };
}
