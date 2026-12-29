// 抽取线上已有的精选牌谱集合，供本地验证或离线导出使用。
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const root = resolve(import.meta.dirname, '../..');
const highlights = await readFile(resolve(root, 'dist/highlights.html'), 'utf8');
const replay = await readFile(resolve(root, 'dist/replay.html'), 'utf8');
const games = JSON.parse(highlights.match(/<script id="collection" type="application\/json">([\s\S]*?)<\/script>/)[1]).games;
const rows = JSON.parse(replay.match(/window\.READINGS=(\{[\s\S]*?\});/)[1]).rows;
const labels = { six: '六役同和', four: '四杠子', near: '近似牌例', kanCombo: '三杠子复合', triple: '三倍役满以上', high: '二十翻以上', plusTwo: '两仪和与附二翻', honCombo: '混老头与三色同刻', mirrorHon: '两仪和与混老头', terminals: '清老头' };
const unique = [...new Map([...games, ...rows].map(r => [r.idx, r])).values()].sort((a,b) => a.idx-b.idx)
  .map((r, idx) => ({ ...r, sourceIdx: r.idx, idx, title: labels[r.type] || '精选牌例', tags: [labels[r.type] || '精选牌例'], seat: Number.isInteger(r.seat) ? r.seat : 0 }));
const out = resolve(root, 'dist/study/archive.json');
await mkdir(resolve(root, 'dist/study'), { recursive: true });
await writeFile(out, JSON.stringify(unique));
console.log(`${unique.length} 条，${(Buffer.byteLength(JSON.stringify(unique))/1024).toFixed(1)} KiB → ${out}`);
