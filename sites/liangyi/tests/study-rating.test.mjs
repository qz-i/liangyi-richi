import test from 'node:test';
import assert from 'node:assert/strict';
import { handRating, summarize } from '../dist/study/analysis.js';
import { impactIndex, logGap, relativeSupport } from '../dist/study/metrics.js';

function rows(values) {
  // Interleaved path scores, one [actual, alternative, alternative] per trial.
  return Int32Array.from(values.flat());
}

test('logGap uses the continuous display scale', () => {
  assert.equal(logGap(100), 1);
  assert.equal(logGap(300), 2);
});

test('impact remains continuous around the 2500 threshold', () => {
  assert.ok(impactIndex(2499) < impactIndex(2500));
  assert.ok(impactIndex(2500) < impactIndex(2501));
  assert.equal(Math.round(impactIndex(1000)), 10);
  assert.equal(Math.round(impactIndex(3000)), 50);
  assert.equal(Math.round(impactIndex(9000)), 90);
});

test('relative support stays continuous across point-gap magnitudes', () => {
  assert.equal(relativeSupport(100), 50);
  assert.equal(relativeSupport(300), 25);
  assert.ok(relativeSupport(0.001) > relativeSupport(0.002));
  assert.ok(relativeSupport(0.002) > 0);
  assert.ok(relativeSupport(1e9) > 0);
});

test('summarize detects high impact when the means match without charging regret', () => {
  const stats = summarize(rows(Array.from({ length: 8 }, (_, i) => [i % 2 ? -2500 : 2500, i % 2 ? 2500 : -2500, 0])), 8, 0);
  assert.equal(stats.paths[0].mean, 0);
  assert.equal(stats.paths[1].mean, 0);
  assert.equal(stats.regret, 0);
  assert.equal(stats.impact, 5000);
  const rating = handRating([{ actual: 0, stats }]);
  assert.equal(rating.score, 100);
  assert.equal(rating.impact, impactIndex(5000) / 1);
});

test('summarize charges a small but significant paired gap', () => {
  const stats = summarize(rows(Array.from({ length: 8 }, () => [0, 400, 0])), 8, 0);
  assert.equal(stats.regret, 400);
  assert.ok(handRating([{ actual: 0, stats }]).score < 100);
});

test('handRating scores an actual move that is third among the paths', () => {
  const stats = summarize(rows(Array.from({ length: 4 }, () => [2000, 1000, 0])), 4, 2);
  assert.equal(stats.regret, 2000);
  assert.equal(handRating([{ actual: 2, stats }]).cost, 2000);
});

test('handRating penalizes when the second choice is better than the actual move', () => {
  const stats = summarize(rows(Array.from({ length: 4 }, () => [0, 1000, -1000])), 4, 0);
  assert.equal(stats.regret, 2000);
  assert.equal(handRating([{ actual: 0, stats }]).cost, 2000);
});

test('paired noise without a confident gap does not reduce the rating', () => {
  const stats = summarize(rows(Array.from({ length: 100 }, (_, i) => [0, i % 2 ? -1000 : 1000, 0])), 100, 0);
  assert.equal(stats.regret, 0);
  assert.equal(handRating([{ actual: 0, stats }]).score, 100);
});

test('positive paired gaps are smoothed by their standard error', () => {
  const stable = summarize(rows(Array.from({ length: 8 }, () => [0, 400, 0])), 8, 0);
  const noisy = summarize(rows(Array.from({ length: 8 }, (_, i) => [0, i % 2 ? 800 : 0, 0])), 8, 0);
  assert.equal(stable.regret, 400);
  assert.ok(noisy.regret < stable.regret);
});

test('no scored decisions returns null', () => {
  assert.equal(handRating([]), null);
  assert.equal(handRating([{ stats: { n: 1, regret: 999 } }]), null);
});

test('each rating call is derived only from the supplied hand decisions', () => {
  const make = regret => ({ actual: 0, stats: { n: 2, regret, impact: 0 } });
  const handA = [make(300)];
  const first = handRating(handA);
  handRating([make(9000)]);
  assert.deepEqual(handRating(handA), first);
  assert.equal(handRating([make(0)]).score, 100);
});

test('rating weights and count are isolated per supplied hand', () => {
  const a = { actual: 0, stats: { n: 2, regret: 300, impact: 0 } };
  const b = { actual: 1, stats: { n: 2, regret: 900, impact: 5000 } };
  const one = handRating([a]);
  const both = handRating([a, b]);
  assert.equal(one.count, 1);
  assert.equal(one.weight, 1);
  assert.equal(both.count, 2);
  assert.ok(both.weight > one.weight);
  assert.equal(handRating([a]).mean, 300);
});

test('rating uses continuous impact weights across hands', () => {
  const a = { actual: 0, stats: { n: 2, regret: 300, impact: 1000 } };
  const b = { actual: 1, stats: { n: 2, regret: 900, impact: 2000 } };
  const wa = 1 + impactIndex(a.stats.impact) / 100;
  const wb = 1 + impactIndex(b.stats.impact) / 100;
  const expected = (a.stats.regret * wa + b.stats.regret * wb) / (wa + wb);
  const rating = handRating([a, b]);
  assert.ok(Math.abs(rating.mean - expected) < 1e-12);
  assert.ok(rating.mean > 300 && rating.mean < 900);
});
