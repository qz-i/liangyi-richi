import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, unpack, assetTag } from '../dist/study/snapshot.js';
import { summarize } from '../dist/study/analysis.js';

const n = 8192;

function sequence(actual) {
  const scores = new Int32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const base = ((i * 7919) % 12001) - 6000;
    const pulse = i % 11 === 0 ? 17000 : i % 7 === 0 ? -13000 : 0;
    const a = base + pulse;
    const b = actual === 0 ? base - 2300 : actual === 1 ? base - 2300 : base + (i % 5) * 1700 - 3400;
    const c = actual === 0 ? a : actual === 1 ? b : base - (i % 9) * 2100 + 5000;
    scores[3 * i] = a;
    scores[3 * i + 1] = b;
    scores[3 * i + 2] = c;
  }
  return scores;
}

function result(actual) {
  const items = [
    { tile: 3, type: 'discard' },
    { tile: 17, type: 'riichi' },
    { tile: 29, type: 'discard' },
  ];
  return { seed: 0x12345678, actual, items };
}

function close(a, b, label) {
  assert.ok(Math.abs(a - b) < 1e-8, `${label}: ${a} != ${b}`);
}

for (const actual of [0, 1, 2]) {
  test(`pack/unpack preserves summary sufficient statistics (actual=${actual})`, () => {
    const r = result(actual);
    const full = summarize(sequence(actual), n, actual);
    const row = pack(r, full);
    const restored = unpack(row, r, n);
    assert.ok(restored, 'valid packed row should unpack');
    assert.equal(restored.n, n);
    assert.equal(restored.actual, actual);
    for (let j = 0; j < 3; j++) close(restored.paths[j].mean, full.paths[j].mean, `path ${j}`);
    for (const key of ['ab', 'ac', 'bc']) {
      close(restored[key].mean, full[key].mean, `${key}.mean`);
      close(restored[key].se, full[key].se, `${key}.se`);
      close(restored[key].swing, full[key].swing, `${key}.swing`);
      close(restored[key].changed, full[key].changed, `${key}.changed`);
    }
    close(restored.regret, full.regret, 'regret');
    close(restored.impact, full.impact, 'impact');
    if (actual === 2) {
      assert.notEqual(full.ab.mean, full.ac.mean);
      assert.notEqual(full.ac.mean, full.bc.mean);
    }
    assert.ok(full.paths.some(path => path.mean < 0), 'sequence includes negative scoring');
  });
}

test('unpack rejects mismatched fingerprints, preferred/played moves, and truncation', () => {
  const r = result(2);
  const row = pack(r, summarize(sequence(2), n, 2));
  const altered = (index, value) => row.map((x, i) => i === index ? value : x);
  assert.equal(unpack(altered(0, row[0] + 1), r, n), undefined, 'seed fingerprint');
  assert.equal(unpack(altered(1, row[1] + 1), r, n), undefined, 'preferred move');
  assert.equal(unpack(altered(3, 1), r, n), undefined, 'played move');
  assert.equal(unpack(row.slice(0, -1), r, n), undefined, 'truncated row');
  assert.equal(unpack(row, r, n - 1), undefined, 'incomplete sample count');
});

test('assetTag is identical for Buffer and equivalent ArrayBuffer bytes', () => {
  const bytes = Buffer.from([0, 1, 2, 127, 128, 254, 255]);
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const config = { id: 41, revision: 5, weights: [0.25, -3, 9] };
  assert.equal(assetTag(bytes, config), assetTag(arrayBuffer, config));
});
