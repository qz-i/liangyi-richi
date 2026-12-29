const CLIPS = {
  tile: ['tile1.mp3', 'tile2.mp3', 'tile3.mp3'],
  draw: ['draw.mp3'],
  select: ['select.mp3'],
  win: ['win.mp3'],
  riichi: ['riichi.mp3'],
  deal: ['deal.mp3'],
  call: ['tile2.mp3'],
  pass: ['tile1.mp3'],
  click: ['tile1.mp3']
};
const VOLUME = { tile:0.24, draw:0.20, select:0.22, win:0.25, riichi:0.22, deal:0.20, call:0.18, pass:0.15, click:0.12 };

export function createSound() {
  const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
  let context = null;
  let master = null;
  let muted = false;
  let destroyed = false;
  let tileVariant = 0;
  const buffers = new Map();
  const loading = new Map();
  const voices = new Set();
  const lastAt = new Map();
  let unlockHandler;

  const resolve = (file) => globalThis.__LY_FILES__?.['audio/' + file] || './audio/' + file;
  const ensureContext = () => {
    if (context || !AudioContextClass || destroyed) return context;
    try {
      context = new AudioContextClass({ latencyHint:'interactive' });
      master = context.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(context.destination);
    } catch {
      context = null;
      master = null;
    }
    return context;
  };
  const load = (file, ctx) => {
    if (buffers.has(file)) return Promise.resolve(buffers.get(file));
    if (loading.has(file)) return loading.get(file);
    const task = (async () => {
      try {
        const response = await fetch(resolve(file));
        if (!response.ok) throw new Error(`Audio request failed: ${file}`);
        const bytes = await response.arrayBuffer();
        const buffer = await ctx.decodeAudioData(bytes);
        if (!destroyed) buffers.set(file, buffer);
        return buffer;
      } catch {
        return null;
      } finally {
        loading.delete(file);
      }
    })();
    loading.set(file, task);
    return task;
  };
  const unlock = async () => {
    if (destroyed) return Promise.resolve(false);
    const ctx = ensureContext();
    if (!ctx) return Promise.resolve(false);
    try {
      if (ctx.state === 'suspended') await ctx.resume();
    } catch {
      return false;
    }
    if (destroyed || ctx.state !== 'running') return false;
    // Warm the short samples during the first gesture. Each play still waits
    // only for its own buffer, even if a large celebration clip is pending.
    if (!muted) for (const file of new Set(Object.values(CLIPS).flat())) void load(file, ctx);
    return true;
  };
  const mute = (value) => {
    muted = Boolean(value);
    if (master) master.gain.value = muted ? 0 : 1;
  };
  const play = (key) => {
    if (destroyed || muted || !CLIPS[key]) return;
    const now = globalThis.performance?.now?.() ?? Date.now();
    const previous = lastAt.get(key) ?? -Infinity;
    if (now - previous < (key === 'tile' ? 45 : 70)) return;
    lastAt.set(key, now);
    let files = CLIPS[key];
    if (key === 'tile') {
      files = [files[tileVariant % files.length]];
      tileVariant++;
    }
    const requestedAt = now;
    void (async () => {
      const ctx = ensureContext();
      if (!ctx) return;
      // Do not queue user gestures while autoplay policy keeps the context suspended.
      if (ctx.state !== 'running') {
        try { await ctx.resume(); } catch { return; }
      }
      if (ctx.state !== 'running' || destroyed || muted) return;
      const buffer = await load(files[0], ctx);
      const elapsed = (globalThis.performance?.now?.() ?? Date.now()) - requestedAt;
      if (!buffer || elapsed > 220 || ctx.state !== 'running' || destroyed || muted) return;
      // Keep short UI sounds responsive without allowing a rapid pileup of voices.
      if (voices.size >= 5) {
        const oldest = voices.values().next().value;
        try { oldest.stop(); } catch {}
      }
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      gain.gain.value = VOLUME[key] ?? 0.16;
      source.connect(gain);
      gain.connect(master);
      voices.add(source);
      source.onended = () => { voices.delete(source); source.disconnect(); gain.disconnect(); };
      source.start();
    })().catch(() => {});
  };
  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    if (unlockHandler) {
      document.removeEventListener('pointerdown', unlockHandler);
      document.removeEventListener('keydown', unlockHandler);
    }
    for (const source of voices) { try { source.stop(); } catch {} }
    voices.clear();
    if (context) { try { void context.close().catch(() => {}); } catch {} }
    buffers.clear();
    loading.clear();
  };
  unlockHandler = () => { void unlock(); };
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', unlockHandler, { once:true, passive:true });
    document.addEventListener('keydown', unlockHandler, { once:true });
  }
  return { play, mute, unlock, destroy };
}
