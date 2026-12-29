import { readFile, writeFile } from 'node:fs/promises';
import { train } from './trainer.mjs';

const previousRows = JSON.parse(await readFile(new URL('./g1.json', import.meta.url), 'utf8'));
const keys = ['noise','pair','near','gap','center','honor','dora','defense','call','riichi','kan','mirror'];
const previous = previousRows.map(row => Object.fromEntries(keys.map(key => [key, row.results.selectedWeights[key]])));
const make = (id, name, source, changesA, changesB) => ({
  id, name,
  a: {...source, ...changesA},
  b: {...source, ...changesB},
});
const candidates = [
  make(4, '青岚', previous[0],
    {noise:4.02, pair:3.25, near:1.58, gap:.85, center:.44, honor:.50, dora:1.68, defense:.62, call:.57, riichi:.61, kan:.67, mirror:.07},
    {noise:4.09, pair:3.18, near:1.53, gap:.80, center:.40, honor:.46, dora:1.62, defense:.67, call:.53, riichi:.64, kan:.63, mirror:.05}),
  make(5, '白鹭', previous[1],
    {noise:3.64, pair:3.42, near:1.68, gap:.84, center:.43, honor:.50, dora:1.70, defense:.60, call:.57, riichi:.63, kan:.67, mirror:.07},
    {noise:3.78, pair:3.36, near:1.61, gap:.80, center:.41, honor:.47, dora:1.64, defense:.70, call:.54, riichi:.67, kan:.64, mirror:.06}),
  make(6, '赤枫', previous[2],
    {noise:3.62, pair:3.23, near:1.58, gap:.83, center:.44, honor:.57, dora:1.54, defense:.72, call:.56, riichi:.61, kan:.67, mirror:.07},
    {noise:3.82, pair:3.27, near:1.60, gap:.85, center:.43, honor:.53, dora:1.58, defense:.82, call:.58, riichi:.68, kan:.69, mirror:.08}),
];
const rows = train(candidates, previous, 'league-g2');
await writeFile(new URL('./g2.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n');
console.log(JSON.stringify(rows.map(row => ({
  id: row.id, name: row.name,
  selected: row.results.selected,
  weights: row.results.selectedWeights,
  candidates: row.results.candidates.map(item => ({candidate:item.candidate, finalNetPoints:item.finalNetPoints, meanRank:item.meanRank, firstPlaces:item.firstPlaces})),
})), null, 2));
