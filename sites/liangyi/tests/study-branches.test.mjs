import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { framesFor } from '../dist/study/archive.js';
import { engine, timeline, readBranches, packBranches, PILOT_COUNT } from '../dist/study/analysis.js';

const root = new URL('../dist/study/', import.meta.url);

test('study public menus and branch packing', async () => {
  const archive = JSON.parse(await readFile(new URL('archive.json', root), 'utf8'));
  // Fixed, portable archive rows (chosen offline); no review/cache fixture is needed.
  const samples = [[0, 2], [1, 1], [2, 1], [3, 3], [9, 0]].map(([i, seat]) => ({ ...archive[i], seat }));
  assert.equal(samples.length, 5);
  const config = JSON.parse(await readFile(new URL('model.json', root), 'utf8'));
  assert.deepEqual(config.pool.map(p => p.no), [381,115,352,312,48,230,141,272]);
  assert.equal(new Set(config.pool.map(p => p.no)).size, 8);
  assert.ok(!Object.hasOwn(config, 'opponents'));
  const wasm = await readFile(new URL('engine.wasm', root));
  const model = await engine(wasm, config);
  const seen = new Set(); let checked = 0;
  for (const r of samples) {
    const h = timeline(framesFor(r, r.seat));
    for (const f of h.frames.filter(x => x.position?.extra)) {
      const e = model.evaluate(f.position); const x = f.position.extra;
      assert.ok(e.items.length >= 2, `archive ${r.idx}: menu lacks a real alternative`);
      assert.ok(Number.isInteger(e.actual) && e.actual >= 0);
      if (x.options.some(a => ['chi','pon','minkan','ankan','kakan','ron','tsumo','pass'].includes(a.type))) checked++;
      const types = new Set(e.items.map(a => a.type));
      const fresh = [...types].some(type => !seen.has(type));
      for (const type of types) seen.add(type);
      if (fresh) {
        const a = model.alternatives(PILOT_COUNT + 4); const packed = packBranches(e, a.scores, 4);
        const decoded = readBranches(packed, e, 4);
        assert.ok(decoded && decoded.items.length === e.items.length, `archive ${r.idx}: packed branches unreadable`);
        assert.equal(decoded.actual, decoded.items.findIndex(i => i.type === e.items[e.actual].type && i.tile === e.items[e.actual].tile));
      }
    }
  }
  for (const type of ['chi','pon','minkan','ankan','kakan','ron','tsumo','pass'])
    assert.ok(seen.has(type), `archive samples did not expose ${type}`);
  assert.ok(checked >= 4, 'too few public claim menus');
});

test('claim and tsumo alternatives keep the public model stable', async () => {
  const archive = JSON.parse(await readFile(new URL('archive.json', root), 'utf8'));
  const config = JSON.parse(await readFile(new URL('model.json', root), 'utf8'));
  const model = await engine(await readFile(new URL('engine.wasm', root)), config);
  const find = (idx, seat, type) => timeline(framesFor({ ...archive[idx], seat }, seat)).frames
    .find(f => f.position?.extra?.options.some(a => a.type === type));
  const ron = find(2, 1, 'ron');
  const tsumo = find(0, 2, 'tsumo');
  assert.ok(ron && tsumo);
  for (const [frame, replacement] of [[ron, { type: 'pass' }], [tsumo, tsumo.position.extra.forced]]) {
    const original = model.evaluate(frame.position);
    const before = model.alternatives(4);
    const changed = model.evaluate({ ...frame.position, action: replacement });
    assert.equal(changed.seed, original.seed);
    assert.deepEqual(changed.items, original.items);
    const after = model.alternatives(4);
    assert.equal(after.seed, before.seed);
    assert.deepEqual(after.scores, before.scores);
  }
});
