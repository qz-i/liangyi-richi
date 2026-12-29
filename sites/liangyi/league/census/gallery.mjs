import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {replay} from '../replay.mjs';
import {label,short} from '../../dist/core/tiles.js';
const root=path.dirname(fileURLToPath(import.meta.url));
const dir=path.resolve(process.argv[2]);
const read=name=>fs.readFileSync(path.join(dir,name),'utf8');
const games=JSON.parse(read('picks.json')),select=JSON.parse(read('selection.json')),info=JSON.parse(read('figures.json'));
if(info.raw.rareSeats!==select.indexSize||games.length!==select.groups.length)throw Error('picked hands and census disagree');
const labels={high:'20 牌翻以上',triple:'三倍役满',kanCombo:'三杠子复合役满',honCombo:'混老头与三色同刻累计役满',terminals:'清老头',plusTwo:'两仪和附二翻累计役满',mirrorHon:'两仪和与混老头累计役满'};
for(const k in labels)if(select.groups.filter(row=>row.includes(k)).length!==select.counts[k])throw Error(k);
const index=[['分组','全局局号','半庄','局','座风','程序','和牌巡','和法','和张','暗手含和张','鸣牌与暗杠','结算项目','牌翻含宝牌','符','附翻','天然役满倍数','和牌打点','净收支','在线回放']];
for(const [i,r] of games.entries()){
 const {out}=replay(r,false),w=out.winners.find(x=>x.seat===r.seat),s=w.score;
 if(!w||!select.groups[i].includes(r.type))throw Error('missing winner');
 const entry=[select.groups[i].map(k=>labels[k]).join('、'),r.idx+1,r.match+1,'东南'[Math.floor(r.rd/4)]+'一二三四'[r.rd%4]+'局','东南西北'[(r.seat-r.d+4)%4],r.ids[r.seat],r.turn,w.from==null?'自摸':'荣和',label(w.tile),w.hand.map(short).join(' '),w.melds.map(m=>m.type+' '+m.tiles.map(short).join(' ')).join(' / '),s.yaku.map(y=>y.name+(y.yakuman?y.yakuman+'倍':y.han+'翻')).join('、'),s.yakuman?'':s.han,s.yakuman?'':s.fu,s.yakuman?'':s.plus,s.yakuman,r.high,r.delta[r.seat],'https://liangyi-riichi.viq2347.chatgpt.site/highlights.html#hand='+(r.idx+1)];
 index.push(entry);
}
const copy=JSON.stringify({games,labels,...select}).replaceAll('<','\\u003c');
const html=read('library.html')
 .replaceAll('全量牌谱库','大牌选集')
 .replace('本地文件 · 离线回放','<a href="league.html">读联赛报告</a>　<a href="replay.html">六役与四杠子</a>')
 .replace(/<h1>[\s\S]*?<div class="toolbar">/,()=>'<div class="hgroup"><div><h1>从海底的二索，看见二十四翻</h1><p class="intro">第 393,825,527 局，南家在第十八巡自摸最后一张二索，两仪和与两般高同时成立。七组选例来自同一批 '+info.raw.hands.toLocaleString('zh-CN')+' 局，重叠牌例只收录一次。</p></div><div class="bigstat">'+games.length+'<small>手实战<br>逐巡回放</small></div></div><section class="sheet"><div id="collections"></div><details><summary>按局号、程序、役种或打点查找</summary><div class="toolbar">')
 .replace('<span id="matchCount"','<button id="reset">清除条件</button><span id="matchCount"')
 .replace('等待牌谱</span></div>','等待牌谱</span></div><div id="status" class="status" role="status"></div></details>')
 .replace('命中牌例','牌谱目录')
 .replace('</head>',()=>'<style>'+fs.readFileSync(path.resolve(root,'gallery.css'),'utf8')+'</style></head>')
 .replace('</main><script>',()=>'</main><script id="collection" type="application/json">'+copy+'</script><script>');
if(!html.includes('id="collection"')||html.includes('id="archive"'))throw Error('collection markup');
fs.writeFileSync(path.join(dir,'highlights.html'),html);
fs.writeFileSync(path.join(dir,'名局选录.csv'),'\ufeff'+index.map(r=>r.map(s=>'"'+String(s).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n');
console.log(games.length,'verified in the game engine;',Buffer.byteLength(html),'bytes');
