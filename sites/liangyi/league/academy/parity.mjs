import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {framesFor} from '../../dist/study/archive.js';
import {engine,timeline,summarize} from '../../dist/study/analysis.js';
const [log,report,count]=process.argv.slice(2);
const data=JSON.parse(await readFile(log,'utf8'));
const get=path=>readFile(new URL('../../dist/study/'+path,import.meta.url));
const config=JSON.parse(await get('model.json'));
const model=await engine(await get('engine.wasm'),config);
assert.equal(model.id,37);
let decisions=0,checks=0,menus=0,menuChecks=0;
for (const sample of data) {
  const pov=sample.seat;
  assert.equal(sample.ids[pov],37);
  const {frames,decisions:turns}=timeline(framesFor(sample,pov));
  assert.deepEqual(frames.at(-1).view.result.deltas,sample.delta,'settlement at hand '+sample.idx);
  for(const i of turns){
    const pos=frames[i].position;
    if(pos.extra){
      // Menus are ranked with separate pilot draws. A live training bot
      // and this ranking are not expected to pick the same action.
      const result=model.evaluate(pos);
      assert(result.items.length>1&&result.actual>=0);
      if(menus++%211===0){
        const full=model.alternatives(96);
        const first=model.alternatives(32);
        const rest=model.alternatives(64,first.seed);
        assert.deepEqual([...first.scores,...rest.scores],[...full.scores]);
        assert.equal(rest.seed,full.seed);
        menuChecks++;
      }
      continue;
    }
    const {items,actual}=model.evaluate(pos);
    assert.equal(actual,0,'top choice at hand '+sample.idx+', frame '+i);
    assert.equal(items.reduce((v,a)=>v+a.votes,0),64);
    decisions++;
    if(decisions%557!==1)continue;
    const expected=model.compare(96);
    let seed,n=0,scores=[];
    for(let j=0;j<3;j++){
      const piece=model.batch(32,seed);
      seed=piece.seed;n+=piece.n;scores.push(...piece.scores);
    }
    assert.equal(n,96);
    assert.deepEqual(summarize(scores,n,actual),expected);
    checks++;
  }
}
assert(decisions>0&&checks>0);
const result={id:model.id,revision:config.revision,matches:Number(count),hands:data.length,decisions,agreement:decisions,chunkedChecks:checks,menus,menuChecks};
console.log(result);
await writeFile(report,JSON.stringify(result,null,2));
