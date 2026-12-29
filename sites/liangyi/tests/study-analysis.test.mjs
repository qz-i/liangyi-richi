import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { framesFor } from '../dist/study/archive.js';
import { engine, handRating, timeline, visibleKey } from '../dist/study/analysis.js';

// The WASM build is single-threaded. Keep common native math runtimes at one thread too.
process.env.OMP_NUM_THREADS = '1';
process.env.OPENBLAS_NUM_THREADS = '1';
process.env.MKL_NUM_THREADS = '1';

const configPath = process.env.STUDY_MODEL || fileURLToPath(new URL('../dist/study/model.json', import.meta.url));
test('WASM timeline and low-cost sample decisions', { skip: !existsSync(configPath) && `set STUDY_MODEL or provide ${configPath}` }, async () => {
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  const wasm = await readFile(new URL('../dist/study/engine.wasm', import.meta.url));
  const model = await engine(wasm, config);
  const archive = JSON.parse(await readFile(new URL('../dist/study/archive.json', import.meta.url), 'utf8'));
  const get = sourceIdx => {
    const r = archive.find(row => row.sourceIdx === sourceIdx);
    assert.ok(r, `missing archive sourceIdx ${sourceIdx}`);
    return r;
  };
  const pick = (sourceIdx, predicate = () => true) => {
    const r = get(sourceIdx), raw = framesFor(r, r.seat), history = timeline(raw);
    const frame = history.decisions.map(i => history.frames[i]).find(f => !f.position.extra && predicate(f));
    assert.ok(frame?.position, `no eligible cut in ${sourceIdx}`);
    return { r, raw, history, frame };
  };
  const hasMeld = type => f => f.view.players.some(p => p.melds.some(m => m.type === type));
  const cases = [
    ['六役同和', pick(43809501)],
    ['四杠子且他家已立直', pick(5588239, f => f.view.players.some((p, s) => s !== f.view.seat && p.riichi))],
    ['含碰牌', pick(128192, hasMeld('pon'))],
    ['含吃牌', pick(128192, hasMeld('chi'))],
  ];
  const results = [];
  for (const [name, sample] of cases) {
    const { frame } = sample;
    assert.ok(frame.view.actions.some(a => visibleKey(a, frame.action)), `${name}: logged cut must be legal`);
    const evaluated = model.evaluate(frame.position);
    assert.ok(evaluated.items.length >= 2, `${name}: expected at least two legal cuts`);
    assert.equal(evaluated.items.reduce((sum, item) => sum + item.votes, 0), 64, `${name}: votes must sum to 64`);
    assert.ok(evaluated.items.every(item => Number.isInteger(item.votes) && item.votes >= 0 && item.votes <= 64));
    assert.ok(visibleKey(evaluated.items[evaluated.actual], frame.action), `${name}: actual move mapping`);
    const stats = model.compare(4);
    assert.equal(stats.n, 4, `${name}: sample run count`);
    assert.ok(Number.isFinite(stats.regret) && stats.regret >= 0);
    const rating = handRating([{ ...evaluated, stats }]);
    assert.ok(rating && rating.score >= 0 && rating.score <= 100, `${name}: rating range`);
    results.push({ name, sample, evaluated, stats, rating });
  }

  // Later events and private hands of other seats must not alter the same public decision.
  const { raw, history, frame } = results[0].sample;
  const fullIndex = history.frames.indexOf(frame);
  const prefix = timeline(raw.slice(0, fullIndex + 1));
  const prefixPosition = prefix.frames.at(-1)?.position;
  assert.deepEqual(prefixPosition, frame.position, 'future frames changed current position');
  const withHidden = structuredClone(raw);
  for (const f of withHidden) for (let s = 0; s < 4; s++) {
    if (s !== f.view.seat) f.view.players[s].hand = Array(13).fill(0);
  }
  const hiddenFrame = timeline(withHidden).frames[fullIndex];
  assert.deepEqual(hiddenFrame.position, frame.position, 'opponent hidden hands changed current position');
  const baselineEval = model.evaluate(frame.position);
  const hiddenEval = model.evaluate(hiddenFrame.position);
  assert.deepEqual(hiddenEval.items, baselineEval.items, 'hidden hands changed evaluation');

  // Keep a small representative throughput measurement in regression tests.
  model.evaluate(results[0].sample.frame.position);
  const start = performance.now();
  const fullStats = model.compare(8);
  const elapsed = performance.now() - start;
  assert.equal(fullStats.n, 8);
  console.log(`study WASM: 8 trials ${elapsed.toFixed(1)} ms (${(elapsed / fullStats.n).toFixed(3)} ms/trial), n=${fullStats.n}`);
});

test('advance skips the same deterministic segment for ordinary and claim states', { skip: !existsSync(configPath) && `set STUDY_MODEL or provide ${configPath}` }, async () => {
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  const model = await engine(await readFile(new URL('../dist/study/engine.wasm', import.meta.url)), config);
  const archive = JSON.parse(await readFile(new URL('../dist/study/archive.json', import.meta.url), 'utf8'));
  const history = timeline(framesFor(archive[0], archive[0].seat));
  const ordinary = history.frames.find(f => f.position && !f.position.extra);
  const claim = history.frames.find(f => f.position?.extra);
  for (const frame of [ordinary, claim]) {
    assert.ok(frame, 'required deterministic state');
    const evaluated = model.evaluate(frame.position);
    const run = frame.position.extra
      ? rounds => model.alternatives(rounds, evaluated.seed).scores
      : rounds => model.batch(rounds, evaluated.seed).scores;
    const width = frame.position.extra ? evaluated.items.length : 3;
    const whole = run(4);
    const nextSeed = model.advance(2, evaluated.seed);
    const jumped = frame.position.extra
      ? model.alternatives(2, nextSeed).scores
      : model.batch(2, nextSeed).scores;
    assert.deepEqual(jumped, whole.slice(2 * width));
  }
});
