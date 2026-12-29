import { readFile, writeFile } from 'node:fs/promises';
import { train } from './trainer.mjs';

const previousRows = JSON.parse(await readFile(new URL('./g3.json', import.meta.url), 'utf8'));
const keys = ['noise','pair','near','gap','center','honor','dora','defense','call','riichi','kan','mirror'];
const previous = previousRows.map(row => Object.fromEntries(keys.map(key => [key, row.results.selectedWeights[key]])));
const make = (id, name, source, a, b) => ({id, name, a:{...source,...a}, b:{...source,...b}});
const candidates = [
  make(10, '苍鹭', previous[0],
    {noise:1.78,pair:3.06,near:1.58,gap:.84,center:.48,honor:.52,dora:1.34,defense:1.52,call:.48,riichi:.84,kan:.58,mirror:.06},
    {noise:1.96,pair:3.22,near:1.68,gap:.96,center:.43,honor:.56,dora:1.48,defense:1.72,call:.55,riichi:.89,kan:.63,mirror:.08}),
  make(11, '惊鸿', previous[1],
    {noise:2.04,pair:3.32,near:1.72,gap:1.02,center:.39,honor:.48,dora:1.56,defense:1.30,call:.64,riichi:.90,kan:.70,mirror:.09},
    {noise:1.72,pair:2.92,near:1.49,gap:.76,center:.46,honor:.54,dora:1.22,defense:1.58,call:.51,riichi:.80,kan:.60,mirror:.05}),
  make(12, '夜航', previous[2],
    {noise:1.88,pair:3.38,near:1.65,gap:.90,center:.41,honor:.60,dora:1.42,defense:1.78,call:.50,riichi:.87,kan:.66,mirror:.04},
    {noise:2.08,pair:2.84,near:1.54,gap:1.04,center:.47,honor:.45,dora:1.28,defense:1.38,call:.61,riichi:.82,kan:.72,mirror:.10}),
];
const rows = train(candidates, previous, 'league-g4');
await writeFile(new URL('./g4.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n');
console.log(JSON.stringify(rows.map(row => ({id:row.id,name:row.name,selected:row.results.selected,selectedWeights:row.results.selectedWeights,candidates:row.results.candidates.map(item=>({candidate:item.candidate,finalNetPoints:item.finalNetPoints,meanRank:item.meanRank,firstPlaces:item.firstPlaces}))})), null, 2));
