import { chooseBotAction } from './bot.js';
import { act, actions, newGame, viewFor } from './game.js';

const SEATS = [0, 1, 2, 3];
const WINDS = ['东', '南', '西', '北'];
const FALLBACK_NAMES = ['行舟', '云鹤', '小栗', '墨夜'];
const LENGTHS = ['single', 'east', 'south'];
const SPEEDS = {
  slow: { turn: [790, 1030], claim: [260, 420], pass: [80, 135], auto: 660 },
  normal: { turn: [400, 550], claim: [225, 285], pass: [44, 82], auto: 430 },
  fast: { turn: [210, 270], claim: [155, 195], pass: [20, 44], auto: 245 },
};

export function newLocalMatch({ mode, length, tieBreak, names, humans }, avatar = 0, seed) {
  const count = mode === 'solo' ? 1 : humans;
  if ((mode !== 'solo' && mode !== 'local') || !Number.isInteger(count) || count < 1 || count > 4 ||
      (mode === 'local' && count < 2)) throw new TypeError('Invalid local table options');
  const playerNames = FALLBACK_NAMES.map((fallback, seat) =>
    typeof names?.[seat] === 'string' ? names[seat].trim().slice(0, 12) || fallback : fallback);
  const avatars = [...SEATS];
  avatars[0] = SEATS.includes(avatar) ? avatar : 0;
  const humanPortraits = SEATS.filter(portrait => portrait < count && portrait !== avatars[0]);
  for (let seat = 1; seat < count; seat++) {
    avatars[seat] = humanPortraits.includes(seat) ? seat : humanPortraits.find(portrait => !avatars.slice(0, seat).includes(portrait));
  }
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const state = newGame({ names: playerNames, length, seed, dealer: 0, tieBreak: Boolean(tieBreak) && length !== 'single' });
  return {
    version: 1, id, mode, humans: count, avatars,
    state, opening: JSON.parse(JSON.stringify(state)), actions: [],
  };
}

export function isLocalMatch(match) {
  return match?.version === 1 && typeof match.id === 'string' && Boolean(match.id) &&
    ((match.mode === 'solo' && match.humans === 1) || (match.mode === 'local' && [2, 3, 4].includes(match.humans))) &&
    Array.isArray(match.avatars) && match.avatars.length === 4 && match.avatars.every(avatar => SEATS.includes(avatar)) &&
    LENGTHS.includes(match.state?.length) && ['turn', 'claim', 'draw', 'result', 'end'].includes(match.state.stage) &&
    Array.isArray(match.state.players) && match.state.players.length === 4;
}

export function publicResult(view) {
  if (view.stage !== 'result' && view.stage !== 'end') return view;
  return {
    ...view,
    players: view.players.map((player, seat) => ({
      ...player,
      hand: view.result?.revealed?.[seat] ?? null,
      draw: null,
    })),
  };
}

function matches(legal, action) {
  return action && legal.type === action.type && legal.tile === action.tile &&
    (legal.tiles ? Array.isArray(action.tiles) && legal.tiles.length === action.tiles.length &&
      legal.tiles.every((tile, index) => tile === action.tiles[index]) : action.tiles === undefined);
}

export function createLocalTable(match, {
  onFrame,
  onSave = () => {},
  onHandRecord = () => {},
  onError = () => {},
  speed = 'normal',
  random = Math.random,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  if (!isLocalMatch(match)) throw new TypeError('Invalid local match');
  const record = JSON.parse(JSON.stringify(match));
  const { state, humans } = record;
  let viewer = record.mode === 'solo' ? 0 : null;
  let pendingHandover = null;
  let waitingHuman = null;
  let active = false;
  let destroyed = false;
  let timer = null;
  let frame = null;
  let delays = SPEEDS[speed] ?? SPEEDS.normal;
  let handFrames = rebuildFrames();

  function rebuildFrames() {
    const frames = new Map();
    if (!record.opening || !Array.isArray(record.actions)) {
      record.opening = JSON.parse(JSON.stringify(state));
      record.actions = [];
      return frames;
    }
    try {
      const replay = JSON.parse(JSON.stringify(record.opening));
      for (const entry of record.actions) {
        if (!Array.isArray(entry) || entry.length !== 2 || !SEATS.includes(entry[0])) throw new Error('Invalid local action log');
        const [seat, choice] = entry;
        const legal = actions(replay, seat);
        const offered = legal.find(option => matches(option, choice));
        if (!offered) throw new Error('Invalid local action log');
        const forcedPass = legal.length === 1 && legal[0].type === 'pass';
        const nextTransition = replay.stage === 'result' && offered.type === 'next';
        if (!forcedPass && !nextTransition) {
          const viewers = record.mode === 'solo' ? [0] : SEATS.slice(0, humans);
          for (const viewerSeat of viewers) appendFrameTo(frames, viewerSeat,
            publicResult(viewFor(replay, viewerSeat)), viewerSeat === seat ? offered : null);
        }
        const wasOngoing = replay.stage !== 'result' && replay.stage !== 'end';
        act(replay, seat, offered);
        if (wasOngoing && replay.stage === 'result') {
          const viewers = record.mode === 'solo' ? [0] : SEATS.slice(0, humans);
          for (const viewerSeat of viewers) appendFrameTo(frames, viewerSeat,
            viewFor(replay, viewerSeat), null);
        }
        if (nextTransition) frames.clear();
      }
      if (JSON.stringify(replay) !== JSON.stringify(state)) throw new Error('Local continuation did not match its action log');
    } catch {
      record.opening = JSON.parse(JSON.stringify(state));
      record.actions = [];
      frames.clear();
    }
    return frames;
  }

  function cancelPending() {
    if (frame !== null) cancelAnimationFrame(frame);
    if (timer !== null) clearTimer(timer);
    frame = null;
    timer = null;
  }

  function candidateSeats() {
    if (state.stage === 'turn') return [state.turn];
    if (state.stage === 'claim') return [1, 2, 3].map(offset => (state.turn + offset) % 4);
    return SEATS;
  }

  function updates(privateResponse = false) {
    const showingResult = state.stage === 'result' || state.stage === 'end';
    const seats = candidateSeats();
    const bySeat = seats.map(seat => ({ seat, legal: actions(state, seat) })).filter(entry => entry.legal.length);
    const forcedPass = ({ legal }) => legal.length === 1 && legal[0].type === 'pass';
    const people = bySeat.filter(entry => entry.seat < humans && !forcedPass(entry));
    waitingHuman = people.find(({ seat }) => seat === viewer) ?? people[0] ?? null;
    pendingHandover = !showingResult && waitingHuman && waitingHuman.seat !== viewer ? waitingHuman.seat : null;

    if (pendingHandover !== null) {
      const seat = pendingHandover;
      onFrame({ view: null, handover: { seat, name: state.players[seat].name, avatar: record.avatars[seat],
        wind: WINDS[(seat - state.dealer + 4) % 4] } });
      return;
    }

    const view = publicResult(viewFor(state, showingResult ? viewer ?? 0 : viewer));
    if (!showingResult && viewer !== waitingHuman?.seat) view.actions = [];
    if (!privateResponse) onFrame({ view, handover: null });
    if (!active || showingResult) return;

    const human = waitingHuman;
    if (human) {
      const [only] = human.legal;
      const player = view.players[human.seat];
      if (view.stage === 'turn' && player.riichi && human.legal.length === 1 && only.type === 'discard' && player.draw === only.tile) {
        schedule(delays.auto, () => commit(human.seat, only));
      }
      return;
    }
    const bot = bySeat[0];
    if (!bot) return;
    if (forcedPass(bot)) {
      schedule(0, () => commit(bot.seat, bot.legal[0]));
      return;
    }

    const roll = random();
    const duration = ([low, high]) => Math.round(low + (high - low) * roll);
    const claim = state.stage === 'claim';
    const delay = duration(claim ? delays.pass : state.stage === 'turn' ? delays.turn : delays.claim);
    const start = performance.now();
    let choice = bot.legal.length === 1 ? bot.legal[0] : null;
    // Give the discard a paint before thinking. The timer still works when
    // animation frames are suspended, and includes thinking in the wait.
    if (!choice && globalThis.requestAnimationFrame) {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          frame = null;
          choice = botAction(bot);
        });
      });
    }
    schedule(delay, () => {
      choice ??= botAction(bot);
      const play = () => commit(bot.seat, choice);
      if (claim && choice.type !== 'pass') {
        // A visible call should land after the incoming tile has settled.
        const remaining = duration(delays.claim) - Math.max(delay, performance.now() - start);
        if (remaining > 0) return schedule(remaining, play);
      }
      play();
    });
  }

  function botAction({ seat, legal }) {
    try {
      const choice = chooseBotAction(viewFor(state, seat), seat);
      const offered = legal.find(action => matches(action, choice));
      if (offered) return offered;
    } catch (error) {
      onError(error);
    }
    return legal.find(action => action.type === 'pass') ?? legal.find(action => action.type === 'discard') ?? legal[0];
  }

  function commit(seat, action) {
    cancelPending();
    const wasOngoing = state.stage !== 'result' && state.stage !== 'end';
    const nextHandTransition = state.stage === 'result' && action.type === 'next';
    const offered = actions(state, seat);
    const forcedPass = offered.length === 1 && offered[0].type === 'pass';
    if (!forcedPass && !nextHandTransition) {
      const viewers = record.mode === 'solo' ? [0] : SEATS.slice(0, humans);
      for (const viewerSeat of viewers) {
        const view = publicResult(viewFor(state, viewerSeat));
        const chosen = seat === viewerSeat ? JSON.parse(JSON.stringify(action)) : null;
        appendFrame(viewerSeat, view, chosen);
      }
    }
    const botResponse = state.stage === 'claim' && seat >= humans;
    if (!nextHandTransition) record.actions.push([seat, JSON.parse(JSON.stringify(action))]);
    act(state, seat, action);
    if (wasOngoing && state.stage === 'result') finishHandRecord();
    if (nextHandTransition) {
      if (state.stage === 'turn' || state.stage === 'claim' || state.stage === 'draw') {
        record.opening = JSON.parse(JSON.stringify(state));
        record.actions = [];
        handFrames = new Map();
      } else {
        record.opening = null;
        record.actions = [];
        handFrames = new Map();
      }
    }
    onSave(record);
    // Other bots still deciding on the same discard cannot change the viewer's board.
    if (active) updates(botResponse && state.stage === 'claim');
    return true;
  }

  function appendFrame(seat, view, action) {
    appendFrameTo(handFrames, seat, view, action);
  }

  function appendFrameTo(target, seat, view, action) {
    const frames = target.get(seat) ?? [];
    const frame = { view, action };
    const previous = frames.at(-1);
    if (previous && JSON.stringify(previous) === JSON.stringify(frame)) return;
    frames.push(frame);
    target.set(seat, frames);
  }

  function finishHandRecord() {
    const viewers = record.mode === 'solo' ? [0] : SEATS.slice(0, humans);
    for (const viewerSeat of viewers) {
      appendFrame(viewerSeat, viewFor(state, viewerSeat), null);
      const frames = handFrames.get(viewerSeat) ?? [];
      if (frames.length) {
        const opening = record.opening ?? state;
        const handId = `${record.id}:hand:${opening.roundIndex ?? 0}:${opening.handNumber ?? 1}:${opening.honba ?? 0}:${viewerSeat}`;
        onHandRecord({ id: handId, mode: record.mode, date: new Date().toISOString(), seat: viewerSeat,
          frames: JSON.parse(JSON.stringify(frames)) });
      }
      handFrames.set(viewerSeat, []);
    }
  }

  function schedule(delay, task) {
    const id = setTimer(() => {
      if (timer !== id) return;
      timer = null;
      cancelPending();
      if (!active || pendingHandover !== null) return;
      try {
        task();
      } catch (error) {
        active = false;
        onError(error);
      }
    }, delay);
    timer = id;
  }

  return {
    resume() {
      if (active || destroyed) return;
      active = true;
      updates();
      if (state.stage === 'result' && [...handFrames.values()].some(frames => frames.length)) finishHandRecord();
      if (!match.opening || !Array.isArray(match.actions)) onSave(record);
    },
    pause() {
      active = false;
      cancelPending();
    },
    setSpeed(value) {
      const next = SPEEDS[value] ?? SPEEDS.normal;
      if (next === delays) return;
      delays = next;
      cancelPending();
      if (active) updates();
    },
    acknowledge(seat) {
      if (!active || pendingHandover === null || pendingHandover !== seat) return false;
      viewer = seat;
      updates();
      return true;
    },
    submit(action) {
      if (!active || !waitingHuman || pendingHandover !== null) return false;
      const { seat, legal } = waitingHuman;
      const offered = legal.find(option => matches(option, action));
      if (!offered) return false;
      return commit(seat, offered);
    },
    destroy() {
      this.pause();
      destroyed = true;
      waitingHuman = null;
      pendingHandover = null;
    },
  };
}
