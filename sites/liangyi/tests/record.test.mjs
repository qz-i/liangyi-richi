import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLocalTable, newLocalMatch } from '../dist/core/local.js';
import { metadataForRecord } from '../dist/study/record.js';

test('record metadata includes round, honba, and seat delta while old records remain readable', () => {
  const record = { id: 'r1', mode: 'local', date: '2026-12-27T10:00:00.000Z', seat: 1, frames: [
    { view: { roundWind: 28, handNumber: 3, honba: 2, result: { deltas: [100, -300, 100, 100] } }, action: null },
  ] };
  assert.deepEqual(metadataForRecord(record), {
    id: 'r1', mode: 'local', date: record.date, seat: 1,
    title: '同屏 · 南三局', round: '南三局', honba: 2, delta: -300,
  });
  assert.deepEqual(metadataForRecord({ id: 'old', mode: 'solo', date: '2020-01-01', seat: 0, frames: [] }), {
    id: 'old', mode: 'solo', date: '2020-01-01', seat: 0,
    title: '单人 · 第1席', round: null, honba: null, delta: null,
  });
});

test('completed solo hand stores seat views, real actions, and a terminal result frame', () => {
  const match = newLocalMatch({ mode: 'solo', length: 'single', names: ['复盘测试'] }, 0, 'record-test');
  const timers = new Map();
  const records = [];
  const frames = [];
  let timerId = 0;
  const table = createLocalTable(match, {
    speed: 'fast', random: () => 0,
    onFrame: frame => frames.push(frame),
    onHandRecord: record => records.push(record),
    setTimer(callback) { const id = ++timerId; timers.set(id, callback); return id; },
    clearTimer(id) { timers.delete(id); },
    onError(error) { throw error; },
  });
  table.resume();
  for (let step = 0; step < 500 && records.length === 0; step++) {
    const frame = frames.at(-1);
    if (frame.view?.stage === 'result') {
      const next = frame.view.actions.find(action => action.type === 'next');
      if (next) table.submit(next);
    } else if (frame.view?.actions.length && timers.size === 0) {
      const action = frame.view.actions.find(item => ['tsumo', 'ron', 'discard', 'pass', 'tenpai'].includes(item.type)) ?? frame.view.actions[0];
      table.submit(action);
    } else if (timers.size) {
      const [id, callback] = timers.entries().next().value;
      timers.delete(id);
      callback();
    }
  }
  assert.equal(records.length, 1);
  const record = records[0];
  assert.equal(record.mode, 'solo');
  assert.equal(record.seat, 0);
  assert.ok(Number.isFinite(Date.parse(record.date)));
  assert.ok(record.frames.length > 1);
  assert.ok(record.frames.at(-1).view.result);
  assert.ok(record.frames.at(-1).view.players[record.seat].hand, "the owner retains their own final tiles");
  for (const frame of record.frames) {
    assert.equal(frame.view.seat, 0);
    if (frame.action) assert.ok(frame.view.actions.some(action => JSON.stringify(action) === JSON.stringify(frame.action)));
    if (frame.view.stage !== 'result' && frame.view.stage !== 'end') {
      for (let seat = 1; seat < 4; seat++) assert.equal(frame.view.players[seat].hand, null);
    }
  }
  const next = frames.at(-1).view.actions.find(action => action.type === 'next');
  assert.ok(next);
  assert.equal(table.submit(next), true);
  assert.equal(records.length, 1, 'advancing from a result to end must not create an end-only hand record');
  table.destroy();
});

test('hot-seat hand records are per human seat and never expose another seat hand', () => {
  const match = newLocalMatch({ mode: 'local', humans: 2, length: 'single', names: ['甲', '乙'] }, 0, 'record-hotseat');
  const timers = new Map();
  const records = [];
  const frames = [];
  let timerId = 0;
  const table = createLocalTable(match, {
    speed: 'fast', random: () => 0,
    onFrame: frame => frames.push(frame),
    onHandRecord: record => records.push(record),
    setTimer(callback) { const id = ++timerId; timers.set(id, callback); return id; },
    clearTimer(id) { timers.delete(id); },
    onError(error) { throw error; },
  });
  table.resume();
  for (let step = 0; step < 500 && records.length < 2; step++) {
    const frame = frames.at(-1);
    if (frame.handover) table.acknowledge(frame.handover.seat);
    else if (frame.view?.stage === 'result') {
      const next = frame.view.actions.find(action => action.type === 'next');
      if (next) table.submit(next);
    } else if (frame.view?.actions.length && timers.size === 0) {
      const choice = frame.view.actions.find(item => ['tsumo', 'ron', 'discard', 'pass', 'tenpai'].includes(item.type)) ?? frame.view.actions[0];
      table.submit(choice);
    } else if (timers.size) {
      const [id, callback] = timers.entries().next().value;
      timers.delete(id);
      callback();
    }
  }
  assert.deepEqual(records.map(record => record.seat).sort(), [0, 1]);
  assert.equal(new Set(records.map(record => record.id)).size, 2);
  for (const record of records) {
    for (const frame of record.frames) {
      assert.equal(frame.view.seat, record.seat);
      const otherHuman = record.seat === 0 ? 1 : 0;
      if (frame.view.stage !== 'result' && frame.view.stage !== 'end') assert.equal(frame.view.players[otherHuman].hand, null);
      if (frame.action) assert.ok(frame.view.actions.some(action => JSON.stringify(action) === JSON.stringify(frame.action)));
    }
  }
  table.destroy();
});

test('resuming a local save reconstructs the current hand frames from opening and actions', () => {
  function play(reload) {
    const match = newLocalMatch({ mode: 'solo', length: 'single', names: ['续局测试'] }, 0, 'record-resume');
    match.id = 'record-resume-shared-id';
    let latest = structuredClone(match);
    let currentFrame;
    let table;
    let timerId = 0;
    const timers = new Map();
    const records = [];
    let reloaded = false;
    function start(saved) {
      table = createLocalTable(saved, {
        speed: 'fast', random: () => 0,
        onFrame: frame => { currentFrame = frame; },
        onSave: value => { latest = structuredClone(value); },
        onHandRecord: value => records.push(value),
        setTimer(callback) { const id = ++timerId; timers.set(id, callback); return id; },
        clearTimer(id) { timers.delete(id); },
        onError(error) { throw error; },
      });
      table.resume();
    }
    start(latest);
    for (let step = 0; step < 500 && records.length === 0; step++) {
      if (reload && !reloaded && latest.actions.length >= 8) {
        reloaded = true;
        table.destroy();
        timers.clear();
        start(structuredClone(latest));
        continue;
      }
      if (currentFrame.view?.stage === 'result') break;
      if (currentFrame.view?.actions.length && timers.size === 0) {
        const choice = currentFrame.view.actions.find(item => ['tsumo', 'ron', 'discard', 'pass', 'tenpai'].includes(item.type)) ?? currentFrame.view.actions[0];
        table.submit(choice);
      } else if (timers.size) {
        const [id, callback] = timers.entries().next().value;
        timers.delete(id);
        callback();
      }
    }
    table.destroy();
    assert.equal(records.length, 1);
    if (reload) assert.equal(reloaded, true);
    return records[0].frames;
  }
  assert.deepEqual(play(true), play(false));
});

test('ordinary hands get distinct record IDs', () => {
  const match = newLocalMatch({ mode: 'solo', length: 'east', names: ['ID测试'] }, 0, 'record-id-uniqueness');
  const records = [];
  const timers = new Map();
  let timerId = 0;
  let currentFrame;
  const table = createLocalTable(match, {
    speed: 'fast', random: () => 0,
    onFrame: frame => { currentFrame = frame; },
    onHandRecord: record => records.push(record),
    setTimer(callback) { const id = ++timerId; timers.set(id, callback); return id; },
    clearTimer(id) { timers.delete(id); },
    onError(error) { throw error; },
  });
  table.resume();
  for (let step = 0; step < 1600 && records.length < 2; step++) {
    if (currentFrame.view?.stage === 'result') {
      const next = currentFrame.view.actions.find(action => action.type === 'next');
      if (next) table.submit(next);
    } else if (currentFrame.view?.actions.length && timers.size === 0) {
      const choice = currentFrame.view.actions.find(item => ['tsumo', 'ron', 'discard', 'pass', 'tenpai'].includes(item.type)) ?? currentFrame.view.actions[0];
      table.submit(choice);
    } else if (timers.size) {
      const [id, callback] = timers.entries().next().value;
      timers.delete(id);
      callback();
    }
  }
  assert.equal(records.length, 2);
  assert.notEqual(records[0].id, records[1].id);
  table.destroy();
});
