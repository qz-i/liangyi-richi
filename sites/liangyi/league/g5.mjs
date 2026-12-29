import { readFile, writeFile } from 'node:fs/promises';
import { train } from './trainer.mjs';

const previousRows = JSON.parse(await readFile(new URL('./g4.json', import.meta.url), 'utf8'));
const keys = ['noise','pair','near','gap','center','honor','dora','defense','call','riichi','kan','mirror'];
const previous = previousRows.map(row => Object.fromEntries(keys.map(key => [key, row.results.selectedWeights[key]])));
const make = (id, name, source, a, b) => ({id, name, a:{...source,...a}, b:{...source,...b}});
const candidates = [
  make(13, '青冥', previous[0],
    {noise:1.18,pair:2.72,near:1.52,gap:.76,center:.45,honor:.55,dora:1.08,defense:2.08,call:.45,riichi:.92,kan:.57,mirror:.05},
    {noise:1.36,pair:2.96,near:1.66,gap:.88,center:.42,honor:.50,dora:1.22,defense:2.32,call:.52,riichi:.95,kan:.62,mirror:.07}),
  make(14, '赤霄', previous[1],
    {noise:1.42,pair:2.84,near:1.70,gap:.91,center:.38,honor:.46,dora:1.27,defense:1.78,call:.66,riichi:.96,kan:.72,mirror:.10},
    {noise:1.24,pair:2.68,near:1.55,gap:.74,center:.44,honor:.53,dora:1.05,defense:2.18,call:.55,riichi:.91,kan:.64,mirror:.06}),
  make(15, '孤舟', previous[2],
    {noise:1.12,pair:3.06,near:1.48,gap:.70,center:.49,honor:.58,dora:.99,defense:2.38,call:.42,riichi:.90,kan:.56,mirror:.04},
    {noise:1.32,pair:2.78,near:1.62,gap:.84,center:.41,honor:.48,dora:1.18,defense:1.92,call:.58,riichi:.94,kan:.69,mirror:.08}),
];
const rows = train(candidates, previous, 'league-g5');
await writeFile(new URL('./g5.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n');
console.log(JSON.stringify(rows.map(row => ({id:row.id,name:row.name,selected:row.results.selected,selectedWeights:row.results.selectedWeights,candidates:row.results.candidates.map(item=>({candidate:item.candidate,finalNetPoints:item.finalNetPoints,meanRank:item.meanRank,firstPlaces:item.firstPlaces}))})), null, 2));
