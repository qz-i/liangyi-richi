import { readFile, writeFile } from 'node:fs/promises';
import { train } from './trainer.mjs';

const previousRows = JSON.parse(await readFile(new URL('./g2.json', import.meta.url), 'utf8'));
const keys = ['noise','pair','near','gap','center','honor','dora','defense','call','riichi','kan','mirror'];
const previous = previousRows.map(row => Object.fromEntries(keys.map(key => [key, row.results.selectedWeights[key]])));
const make = (id, name, source, a, b) => ({id, name, a:{...source,...a}, b:{...source,...b}});
const candidates = [
  make(7, '霜刃', previous[0],
    {noise:2.62,pair:3.18,near:1.55,gap:.86,center:.42,honor:.48,dora:1.66,defense:.92,call:.55,riichi:.72,kan:.66,mirror:.07},
    {noise:2.91,pair:3.28,near:1.62,gap:.82,center:.40,honor:.51,dora:1.72,defense:1.18,call:.52,riichi:.79,kan:.63,mirror:.05}),
  make(8, '流萤', previous[1],
    {noise:2.74,pair:3.44,near:1.72,gap:.88,center:.45,honor:.47,dora:1.71,defense:.78,call:.62,riichi:.70,kan:.69,mirror:.08},
    {noise:2.96,pair:3.30,near:1.60,gap:.80,center:.39,honor:.53,dora:1.63,defense:1.06,call:.50,riichi:.81,kan:.62,mirror:.04}),
  make(9, '远山', previous[2],
    {noise:2.58,pair:3.12,near:1.48,gap:.92,center:.46,honor:.59,dora:1.57,defense:1.25,call:.53,riichi:.68,kan:.71,mirror:.09},
    {noise:2.87,pair:3.31,near:1.66,gap:.78,center:.41,honor:.50,dora:1.68,defense:.84,call:.60,riichi:.77,kan:.64,mirror:.05}),
];
const rows = train(candidates, previous, 'league-g3');
await writeFile(new URL('./g3.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n');
console.log(JSON.stringify(rows.map(row => ({id:row.id,name:row.name,selected:row.results.selected,selectedWeights:row.results.selectedWeights,candidates:row.results.candidates.map(item=>({candidate:item.candidate,finalNetPoints:item.finalNetPoints,meanRank:item.meanRank,firstPlaces:item.firstPlaces}))})), null, 2));
