import { readFile, writeFile } from 'node:fs/promises';
import { train } from './trainer.mjs';

const previousRows = JSON.parse(await readFile(new URL('./g5.json', import.meta.url), 'utf8'));
const keys = ['noise','pair','near','gap','center','honor','dora','defense','call','riichi','kan','mirror'];
const previous = previousRows.map(row => Object.fromEntries(keys.map(key => [key, row.results.selectedWeights[key]])));
const make = (id, name, source, a, b) => ({id, name, a:{...source,...a}, b:{...source,...b}});
const candidates = [
  make(16, '霜刃', previous[0],
    {noise:.34,pair:2.42,near:1.54,gap:.76,center:.46,honor:.38,dora:.89,defense:2.55,call:.46,riichi:.97,kan:.60,mirror:.05},
    {noise:.62,pair:2.68,near:1.66,gap:.84,center:.40,honor:.31,dora:.99,defense:3.08,call:.40,riichi:.99,kan:.56,mirror:.04}),
  make(17, '流萤', previous[1],
    {noise:.48,pair:2.36,near:1.49,gap:.73,center:.47,honor:.44,dora:.82,defense:2.38,call:.61,riichi:.96,kan:.68,mirror:.09},
    {noise:.75,pair:2.58,near:1.60,gap:.81,center:.42,honor:.35,dora:1.02,defense:2.92,call:.52,riichi:.98,kan:.62,mirror:.06}),
  make(18, '远岫', previous[2],
    {noise:.27,pair:2.75,near:1.58,gap:.78,center:.50,honor:.29,dora:.77,defense:3.32,call:.37,riichi:.95,kan:.55,mirror:.03},
    {noise:.56,pair:2.48,near:1.69,gap:.86,center:.43,honor:.46,dora:1.06,defense:2.72,call:.63,riichi:.99,kan:.66,mirror:.08}),
];
const rows = train(candidates, previous, 'league-g6');
await writeFile(new URL('./g6.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n');
console.log(JSON.stringify(rows.map(row => ({id:row.id,name:row.name,selected:row.results.selected,selectedWeights:row.results.selectedWeights,candidates:row.results.candidates.map(item=>({candidate:item.candidate,finalNetPoints:item.finalNetPoints,meanRank:item.meanRank,firstPlaces:item.firstPlaces}))})), null, 2));
