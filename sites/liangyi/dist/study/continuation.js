// This worker receives only the visible decision and an assigned segment.
// No replay identifier, future action, original seed or wall is needed.
import {engine} from './analysis.js';
let ready,positionId;
self.onmessage=async ({data})=>{
  if(data.bytes){
    ready=engine(data.bytes,data.config);
    return;
  }
  try{
    const model=await ready;
    if(positionId!==data.id){
      model.evaluate(data.position);
      positionId=data.id;
    }
    const result=data.menu?model.alternatives(data.n,data.seed):model.batch(data.n,data.seed);
    postMessage(result,[result.scores.buffer]);
  }catch(error){postMessage({error:String(error.message||error)});}
};
