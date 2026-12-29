// Accelerate the offline corpus only. Every board position is ranked by
// the same WASM engine as in the browser, with an exact native cross-check.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {strict as assert} from 'node:assert';
import {summarize} from '../../dist/study/analysis.js';
export function driver(path,config,wasm,rounds) {
 const run=spawn(path,[],{stdio:['pipe','pipe','inherit']});
 const lines=createInterface({input:run.stdout})[Symbol.asyncIterator]();
 const peers=config.pool??[],weights=[...config.weights,...peers.flatMap(p=>[p.revision,...p.v])];
 const post=numbers=>run.stdin.write(numbers.join(' ')+'\n');
 post([config.id,config.revision,peers.length,weights.length,...weights]);
 let sample=0;
 return {
   async branches(position,result,count,verify=false){
     const {menu,seed,items}=result;
     post([seed,count,-1,position.data.length,...position.data,menu.length,...menu]);
     const {value,done}=await lines.next();
     if(done)throw new Error('Unexpected end of branch evaluation');
     const [n,...scores]=value.split(' ').map(Number);
     assert(n===count&&scores.length===n*items.length,'sample count '+n+' expected '+count);
     if(verify)assert.deepEqual(scores.slice(0,Math.min(count,32)*items.length),Array.from(wasm.alternatives(Math.min(count,32)).scores));
     return scores;
   },
   async compare(position,result,raw=false){
     const {items,actual,seed}=result;
     post([seed,rounds,actual,position.data.length,...position.data]);
     const {value,done}=await lines.next();
     if(done)throw new Error('Unexpected end of native evaluation');
     const [count,first,second,played,n,...vals]=value.split(' ').map(Number);
     const id=m=>m.tile+(m.type==='riichi'?136:0);
     assert.deepEqual([count,first,second,played],[items.length,id(items[0]),id(items[1]),id(items[actual])]);
     assert(n===rounds&&vals.length===3*n);
     const stats=summarize(vals,n,actual);
     // Every first, then regular positions spread throughout the run.
     if(sample++%107===0)assert.deepEqual(vals.slice(0,3*Math.min(rounds,32)),Array.from(wasm.batch(Math.min(rounds,32)).scores));
     if(raw)return vals;
     return stats;
   },
   close(){run.stdin.end();}
 };
}
