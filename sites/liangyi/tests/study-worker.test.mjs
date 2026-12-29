import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('worker ranks every cut before simulations and isolates focus and begin', async () => {
  const source = (await readFile(new URL('../dist/study/worker.js', import.meta.url), 'utf8'))
    .replace(/^import \{engine, SAMPLE_COUNT, summarize, PILOT_COUNT, packBranches, readBranches\}.*\n/, '')
    .replace(/^import \{assetTag,pack,unpack,SHARD_SIZE\}.*\n/, '')
    .replaceAll('import.meta.url', "'https://offline.invalid/study/worker.js'");
  const timers = [], messages = [], batches = [];
  const context = {
    SAMPLE_COUNT: 1, SHARD_SIZE: 64,
    engine: async () => ({
      id: 'stub', chunkable: true,
      evaluate: position => ({items: [{type:'discard',tile:position.id}], actual: position.id+100}),
      batch: n => { batches.push(n); return {n, seed: 0, scores: new Int32Array(n*3)}; },
    }),
    assetTag: () => 'tag', pack: () => null,
    unpack: stored => stored==='cached'?{n:1,actual:109,source:'cached'}:null,
    summarize: (_scores,n,actual) => ({n,actual}),
    fetch: async url => ({ok:true, arrayBuffer:async()=>new ArrayBuffer(0),
      json:async()=>String(url).includes('precalc/')?{tag:'tag',rows:{0:{9:'cached'}}}:{}}),
    postMessage: message => messages.push(message),
    setTimeout: callback => timers.push(callback),
    performance: {now: () => 0}, URL,
    self: {}, Map, Promise, Math, Number, Int32Array, Error,
  };
  vm.runInNewContext(source, context);
  await Promise.resolve(); await Promise.resolve();
  const send = data => context.self.onmessage({data});
  const step = async () => { const callback = timers.shift(); assert.ok(callback); await callback(); await Promise.resolve(); };

  const jobs = [{index:0,position:{id:0}}, {index:1,position:{id:1}}, {index:2,position:{id:2}}];
  send({type:'begin',stamp:1,jobs});
  send({stamp:1,index:2});
  await step(); // focused choice
  send({stamp:1,index:0}); // change focus while choices are being warmed
  for (let i=0; messages.filter(m=>m.type==='choice').length < 3 && i<20; i++) {
    if (timers.length) await step(); else await Promise.resolve();
  }
  assert.equal(messages.filter(m=>m.type==='choice').length, 3, JSON.stringify({messages,timers:timers.length}));
  assert.deepEqual(messages.filter(m=>m.type==='choice').map(m=>m.index), [2,0,1]);
  assert.equal(batches.length, 0);

  send({type:'begin',stamp:2,archiveIndex:0,jobs:[{index:9,position:{id:9}},{index:8,position:{id:8}}]});
  send({stamp:2,index:9});
  for (let i=0; messages.filter(m=>m.stamp===2 && m.type==='stats').length<2 && i<20; i++) {
    if (timers.length) await step(); else await Promise.resolve();
  }
  assert.equal(messages.filter(m=>m.stamp===2 && m.type==='stats').length, 2, JSON.stringify({messages,timers:timers.length}));
  const stats = messages.filter(m=>m.type==='stats');
  assert.deepEqual(stats.map(m=>[m.stamp,m.index,m.stats.actual,m.stats.n]), [[2,9,109,1],[2,8,108,1]]);
  assert.equal(stats[0].stats.source, 'cached');
  assert.ok(messages.some(m=>m.type==='choice' && m.stamp===2 && m.index===8));
  assert.equal(messages.some(m=>m.stamp===1 && m.type==='stats'), false);
});
