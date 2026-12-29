import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadArchive, framesFor } from '../dist/study/archive.js';

const htmlCache = new Map();
test('loads archive JSON and reconstructs selectable views', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    const name = new URL(url).pathname.split('/').pop();
    const body = htmlCache.get(name) ?? await readFile(new URL(`../dist/study/${name}`, import.meta.url), 'utf8');
    htmlCache.set(name, body);
    return new Response(body, { status: 200 });
  };
  let records;
  try {
    records = await loadArchive();
  } finally {
    if (originalFetch === undefined) delete globalThis.fetch;
    else globalThis.fetch = originalFetch;
  }
  assert.equal(records.length, 1223);
  assert.equal(new Set(records.map(r => r.idx)).size, records.length);
  const six = records.find(r => r.type === 'six');
  const four = records.find(r => r.type === 'four');
  assert.ok(six && four);
  assert.equal(six.sourceIdx, 43809501);
  assert.equal(four.sourceIdx, 5588239);
  for (const r of [six, four]) {
    const frames = framesFor(r);
    assert.ok(frames.length > 2);
    assert.equal(frames.at(-1).view.stage, 'result');
    for (const seat of [0, 1, 2, 3]) {
      const view = framesFor({ ...r, awarded: undefined }, seat)[0].view;
      assert.equal(view.seat, seat);
      for (let i = 0; i < 4; i++) if (i !== seat) assert.equal(view.players[i].hand, null);
    }
  }
});

test('single ron closes pending claim responses before the result frame', async () => {
  const records = await loadArchive();
  const record = records.find(r => r.sourceIdx === 5038183);
  assert.ok(record);
  const frames = framesFor(record, record.seat);
  assert.equal(frames.at(-1).view.stage, 'result');
  assert.deepEqual(frames.at(-1).view.result.deltas, record.delta);
});

test('links every selected legacy hand to its archive seat', async () => {
  const archive = await loadArchive();
  const highlights = await readFile(new URL('../dist/highlights.html', import.meta.url), 'utf8');
  const replay = await readFile(new URL('../dist/replay.html', import.meta.url), 'utf8');
  const picks = JSON.parse(highlights.match(/<script id="collection" type="application\/json">([\s\S]*?)<\/script>/)[1]).games;
  const rows = JSON.parse(replay.match(/window\.READINGS=(\{[\s\S]*?\});/)[1]).rows;
  for (const row of [...picks, ...rows]) {
    const target = `./study.html?hand=${row.idx + 1}&seat=${row.seat}`;
    assert.ok(archive.some(r => r.sourceIdx === row.idx && r.seat === row.seat), target);
  }
  assert.equal(picks.length + rows.length, archive.length);
  assert.match(highlights, /study\.html\?hand=.*?&seat=/);
  assert.match(replay, /u\("studyLink"\)\.href=.*?&seat=/);
});
