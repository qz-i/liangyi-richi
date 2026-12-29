import { act, newGame, viewFor } from '../dist/core/game.js';
import { BASE, makePolicy } from './policy.mjs';
import { writeFile } from 'node:fs/promises';

const profiles = [
 {id:1,name:'初学者·稳步',a:{...BASE,noise:4.7,riichi:.36,defense:.12},b:{...BASE,noise:5.4,riichi:.52,defense:.48}},
 {id:2,name:'初学者·进张',a:{...BASE,noise:4.8,riichi:.40,defense:.18,pair:3.0,near:1.45},b:{...BASE,noise:5.3,riichi:.50,defense:.42,pair:3.4,near:1.65}},
 {id:3,name:'初学者·价值',a:{...BASE,noise:4.6,riichi:.38,defense:.15,dora:1.5,honor:.55},b:{...BASE,noise:5.5,riichi:.53,defense:.45,dora:1.8,honor:.42}},
];

/** Serially compare two policies per profile over identical ten South matches.
 * candidates: optional array of {id,name,a,b}, opponents: optional 3 policy funcs/weights, seed: prefix.
 * Returns {group,selected,results}; each score is points per hand across the ten-match experiment.
 */
export function train(candidates=profiles, opponents=[BASE,BASE,BASE], seed='league-g1') {
 const rows=[];
 for(const model of candidates){
  const tested=[];
  for(const [label,weights] of [['a',model.a],['b',model.b]]){
   const refs=opponents.map(o=>typeof o==='function'?o:makePolicy(o));
   const policies=[makePolicy(weights),...refs];
   const result=runTen(policies,`${seed}-${model.id}`);
   tested.push({candidate:label,weights:{...weights},finalNetPoints:result.net,meanRank:result.rank/10,firstPlaces:result.first});
  }
  const selected=tested[1].finalNetPoints>tested[0].finalNetPoints?'b':'a';
  rows.push({id:model.id,name:model.name,noise:testd(tested,selected,'noise'),pair:testd(tested,selected,'pair'),near:testd(tested,selected,'near'),gap:testd(tested,selected,'gap'),center:testd(tested,selected,'center'),honor:testd(tested,selected,'honor'),dora:testd(tested,selected,'dora'),defense:testd(tested,selected,'defense'),call:testd(tested,selected,'call'),riichi:testd(tested,selected,'riichi'),kan:testd(tested,selected,'kan'),mirror:testd(tested,selected,'mirror'),results:{candidates:tested,selected,selectedWeights:tested.find(x=>x.candidate===selected).weights}});
 }
 return rows;
}
function testd(tested,selected,key){return tested.find(x=>x.candidate===selected).weights[key];}

function runTen(policies,prefix){let net=0,rank=0,first=0;
 for(let i=0;i<10;i++){
  const start=i%4,dealer=Math.floor(i/4)%4,roles=[0,1,2,3].map(seat=>(seat-start+4)%4);
  const state=newGame({seed:`两仪-policy-${prefix}-${i}`,dealer,length:'south'});let ticks=0;
  while(state.stage!=='end'){
   if(++ticks>25000)throw new Error(`Match exceeded action limit (${prefix}-${i})`);
   const seats=state.stage==='turn'?[state.turn]:[0,1,2,3];let advanced=false;
   for(const seat of seats){const view=viewFor(state,seat);if(!view.actions.length)continue;
    const choice=policies[roles[seat]](view);if(!view.actions.includes(choice))throw new Error('Policy returned an unavailable action');
    act(state,seat,choice);advanced=true;if(state.stage==='result')break;
   }
   if(!advanced)throw new Error(`No seat could act (${state.stage})`);
  }
  const candidateSeat=start;net+=state.players[candidateSeat].points-25000;
  const standing=state.standings.find(s=>s.seat===candidateSeat);rank+=standing.rank;if(standing.rank===1)first++;
 }
 return{net,rank,first};
}

if(import.meta.url===`file://${process.argv[1]}`){
 const start=Date.now(); const rows=train();
 await writeFile(new URL('./g1.json',import.meta.url),JSON.stringify(rows,null,2)+'\n');
  console.log(JSON.stringify({file:'g1.json',groups:rows.length,elapsedMs:Date.now()-start,selected:rows.map(r=>({id:r.id,weights:r.results.selectedWeights,results:r.results.candidates.map(c=>({candidate:c.candidate,finalNetPoints:c.finalNetPoints,meanRank:c.meanRank}))}))},null,2));
}
