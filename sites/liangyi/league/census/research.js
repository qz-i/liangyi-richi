import {tile} from '../../dist/ui/tiles.js';
const $=id=>document.getElementById(id);
const {info:I,tables:T,examples}=JSON.parse($('snapshot').textContent);
const A=I.raw,S=I.p,R=I.roles,W=A.wins,N=A.hands;
const rows=key=>T[key].slice(1);
const roles=rows('役种总览');
const f=(value,dp=0)=>value==null||!Number.isFinite(+value)?'—':(+value).toLocaleString('zh-CN',{maximumFractionDigits:dp});
const pct=(x,d=2)=>x==null?'—':(+x>0&&+x<10**(-d)?'<'+(10**-d).toFixed(d):f(x,d))+'%';
const sign=(x,dp=0)=>(x>0?'+':'')+f(x,dp);
const big=n=>f(n/10000);
const percentage=(x,n,d=2)=>pct(n?100*x/n:null,d);
const esc=s=>String(s??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const el=(id,s)=>{$(id).innerHTML=s};
const option=(xs,id=0)=>xs.map((x,i)=>`<option value="${i}" ${i===id?'selected':''}>${esc(x)}</option>`).join('');
const note=t=>`<p class="note">${t}</p>`;
const txt=(...t)=>`<div class="densecopy">${t.map(q=>`<p>${q}</p>`).join('')}</div>`;
const stats=a=>`<div class="stats">${a.map(([caption,b,tip])=>`<div class="value"><span>${caption}</span><b>${b}</b>${tip?`<small>${tip}</small>`:''}</div>`).join('')}</div>`;
const meter=(v,m)=>`<span class="meter"><i style="width:${v&&m?Math.min(100,v*100/m):0}%;min-width:${v?1:0}px"></i></span>`;
function segment(id,names,run,sel=0){
 const parent=$(id);
 parent.innerHTML=names.map((s,i)=>`<button type="button" data-i="${i}">${esc(s)}</button>`).join('');
 function change(i){[...parent.children].forEach((e,j)=>e.setAttribute('aria-pressed',String(j===i)));run(i)}
 parent.onclick=e=>{const b=e.target.closest('[data-i]');if(b)change(+b.dataset.i)};
 change(sel);return change;
}
const hlink=x=>'replay.html#hand='+x;
const mini=(heads,values,extra='')=>`<div class="tablebox compact ${extra}" tabindex="0" aria-label="可横向滚动的表格"><table><thead><tr>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${values.map(row=>`<tr>${row.map(v=>`<td>${v??'—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
function lines(arr,format){
 const scale=Math.max(0,...arr.map(q=>q[1]||0));return arr.map(([k,v])=>`<div class="linear"><span>${esc(k)}</span>${meter(v,scale)}<b>${v==null?'—':format(v)}</b></div>`).join('');
}
function renderCell(v,h){
 if(v==null)return '—';
 if(typeof v!=='number')return esc(v);
 if(h.endsWith('%'))return pct(v,v>0&&v<.001?9:v>0&&v<.1?5:3);
 return f(v,Number.isInteger(v)?0:Math.abs(v)<.01?8:Math.abs(v)<100?4:2);
}
function grid(id,headers,source,cfg={}){
 const node=$(id);let key=cfg.sort??-1,desc=cfg.down!==false,page=0;const length=cfg.limit||12;
 const pages=Math.max(1,Math.ceil(source.length/length));
 function paint(){
  const arr=source.slice();
  if(key>=0)arr.sort((a,b)=>{let x=a[key],y=b[key];if(x==null||y==null)return x==null?(y==null?0:1):-1;const c=typeof x==='number'?x-y:String(x).localeCompare(String(y),'zh');return desc?-c:c});
  const current=arr.slice(page*length,(page+1)*length);
  const heads=headers.map((v,i)=>`<th aria-sort="${i!==key?'none':desc?'descending':'ascending'}"><button class="${i===key?'asc':''}" data-sort="${i}">${esc(v)} ${i===key?(desc?' ▾':' ▴'):' ⌄'}</button></th>`).join('');
  const body=current.map((r,j)=>`<tr class="${cfg.hi&&cfg.hi(r)?'marked':''}">${r.map((v,i)=>`<td>${!i&&cfg.pick?`<button type="button" class="linky" data-select="${j}">${esc(v)}</button>`:cfg.format?.(v,i,r)??renderCell(v,headers[i])}</td>`).join('')}</tr>`).join('');
  const index=pages>1?`<div class="query"><button data-page="0" ${page?'':'disabled'}>上一页</button><label><input type="number" aria-label="页码" min="1" max="${pages}" value="${page+1}"> / ${pages}</label><button data-page="1" ${page+1>=pages?'disabled':''}>下一页</button></div>`:'';
  const left=node.querySelector('.tablebox')?.scrollLeft||0;
  node.innerHTML=(body?`<div class="tablebox ${cfg.tall?'tall':''}" tabindex="0" aria-label="横向滚动查看其余列"><table><thead><tr>${heads}</tr></thead><tbody>${body}</tbody></table></div>`:'<div class="empty">未找到匹配项，试试缩短关键词。</div>')+`<div class="line tableNav"><span>${f(source.length)} 行　·　点表头可排序</span>${index}</div>`;
  const frame=node.querySelector('.tablebox');if(frame)frame.scrollLeft=left;
  node.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   if('sort'in b.dataset){const i=+b.dataset.sort;desc=key===i?!desc:typeof source[0]?.[i]==='number';key=i;page=0;paint()}
   else if('page'in b.dataset){page=Math.min(pages-1,Math.max(0,page+(+b.dataset.page?1:-1)));paint()}
   else if('select'in b.dataset)cfg.pick(current[+b.dataset.select]);
  };
  node.onchange=e=>{if(e.target.type==='number'){page=Math.min(pages-1,Math.max(0,Math.floor(+e.target.value)-1));paint()}};
 }
 paint();
}
const example=examples.find(v=>v.type==='six'),orig=example.hand;
const ab='一二三四五六七八九';
const code=(r,s)=>(s*9+r-1)*4+1;
const tileKind=t=>{
 const n=ab.indexOf(t[0]),s='万筒索'.indexOf(t[1]);
 if(n>=0&&s>=0)return code(n+1,s);
 if(t[0]==='赤')return [16,52,88]['万筒索'.indexOf(t.at(-1))];
 return Math.max(0,27+'东南西北白发中'.indexOf(t[0]))*4;
};
const rack=seq=>`<div class="rack">${seq.map(group=>`<span>${group.map(t=>tile(t)).join('')}</span>`).join('')}</div>`;
const hands=rows('六役逐层筛选'),fraction=rows('前后两段');
$('heroLead').textContent='立直自摸，兼有混一色、平和、全带幺九与两般高。让 24 个程序照常打牌，看看这六个役会在同一手里相遇几次。';
el('heroOdds',`<div class="over">全桌实测　·　平均每</div><div class="big-num">${big(1/S.rate[0])}<small>万局一次</small></div><p>每亿局 ${f(S.rate[0]*1e8,2)} 次，95% 区间为 ${f(S.rate[1]*1e8,2)} 至 ${f(S.rate[2]*1e8,2)} 次。</p><div class="line"><span>按摸牌机会估计</span><b>约 ${big(1/S.conditionRate[0])} 万局一次</b></div>`);
const one=code(1,1),two=code(2,1),three=code(3,1),seven=code(7,1),eight=code(8,1),nine=code(9,1);
if(orig!==43809502||example.tiles.join(' ')!=='1p 1p 2p 2p 3p 3p 7p 7p 8p 8p 9p 9p 2z 2z')throw Error('first-hand verification');
el('heroHand',`<div><div class="handName">第一次 · 自摸九筒</div><div class="details">东二局，西家第 ${example.turn} 巡</div></div>${rack([[one,two,three],[one,two,three],[seven,eight,nine],[seven,eight],[112,113],[nine]])}<a href="${hlink(orig)}" class="toRecord">第 ${f(orig)} 局<br><span class="details">${example.limit}　${f(example.points)} 点</span></a>`);
el('totals',[[I.matches,'完整半庄'],[N,'牌局 · 含流局'],[W,'和牌手数 · 多家分计'],[S.six,'六役同和']].map(([n,l])=>`<div><span>${l}</span><b>${f(n)}</b></div>`).join(''));
el('leadChance',`从第 1 局开始，保留找到第一例的 ${f(orig)} 局，再接上 ${f(N-orig)} 局。整份报告使用同一批 ${f(N)} 局。赛程按 ${f(I.end)} 个完整轮次统计，连庄和流局都保留。`);
segment('denom',['每局','每手和牌','每人参局'],i=>{
 const labels=['局','手和牌','人次参局'],unit=labels[i],factor=[1,1,4][i];
 const actual=[S.rate,S.winRate,S.seatRate][i];
 const computed=i===1?S.conditionalWins:S.conditionRate.map(x=>x==null?null:x/factor);
 const max=Math.max(actual[2]||0,computed[2]||0)*1.10;
 const display=(name,row,method)=>`<div class="est"><span class="label">${name}　/　每亿${unit}</span><b>${f(row[0]*1e8,3)}<em>次</em></b><p>约每 ${big(1/row[0])} 万${unit}一次</p>${row[1]!=null?`<div class="range"><i style="left:${row[1]*100/max}%;width:${(row[2]-row[1])*100/max}%"></i><s style="left:${row[0]*100/max}%"></s></div><div class="sub">95% 区间　${f(row[1]*1e8,3)} – ${f(row[2]*1e8,3)} 次<br>${method}</div>`:'<div class="sub">有效轮数不足，暂不估计区间。</div>'}</div>`;
 el('estimates',`<div class="estimate-grid">${display('实测频率',actual,'按实际次数计算的泊松区间')}${display('条件估计',computed,'以整个赛程轮次为单位估计波动')}</div>`);
 el('methodShort',[
 `这里把四人打一局当作一次机会，连流局也算。一局至多有一位赢家自摸，因此 ${S.six} 手目标和牌正好对应 ${S.six} 局。`,
 `从全部 ${f(W)} 手和牌中随机抽一手。两人同时荣和会留下两手和牌，所以这个分母与局数不同。`,
 `每局有四名参与者，共 ${f(4*N)} 人次。这里估算随机一人参与一局并亲自和出这副牌的频率。`][i]+' 这个平均间隔不保证在相应局数内一定出现。');
});
function plot(){
 const p=S.curve;const width=485,height=216,pad=36,end=width-17;
 const high=Math.max(...p.flatMap(q=>[q[3],q[6]]));const step=Math.max(1,Math.ceil(high/4)),top=step*4;
 const x=i=>pad+(end-pad)*i/(p.length-1),y=v=>height-31-(height-50)*v/top;
 let svg=`<svg viewBox="0 0 ${width} ${height}" class="chart" role="img" aria-label="六役累计实测与条件估计，单位为每亿局次数">`;
 for(let i=0;i<=4;i++)svg+=`<path d="M${pad} ${y(i*step)}H${end}" stroke="#dce7da" stroke-width="1"/><text x="${pad-9}" y="${y(i*step)+4}" text-anchor="end">${i*step}</text>`;
 p.forEach((r,i)=>{if(i===p.length-1||!(i%3))svg+=`<text x="${x(i)}" y="${height-7}" text-anchor="middle">${r[0]}</text>`});
 for(let j of [6,3]){
  const stroke=j===3?'#0a684e':'#b67e31';svg+=`<path d="${p.map((q,i)=>(i?'L':'M')+x(i)+' '+y(q[j])).join(' ')}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" fill="none" ${j===6?'stroke-dasharray="5 4"':''}/>`;
  for(let i=0;i<p.length;i++){const q=p[i];svg+=`<circle cx="${x(i)}" cy="${y(q[j])}" r="3.2" fill="${stroke}" stroke="#fff" stroke-width="1.25"><title>第 ${q[0]} 轮，共 ${f(q[1])} 局，${j===3?'实测':'估计'}每亿局 ${f(q[j],3)} 次</title></circle>`}
 }
 el('history',svg+'</svg><div class="keyline"><span><i class="dot"></i>累计实测</span><span><i class="dot amber"></i>累计条件估计</span></div>'+note('逐段的新增局数、实际次数及期望值见「分段进度」表。'));
}
plot();
el('parts',mini(['样本','局数','命中','每亿局'],fraction.slice(0,3).map((q,j)=>[[ '至首例','首例之后','合计'][j],f(q[1]),q[6],f(q[8],3)]))+txt(`从第 37 轮开始，另取 ${f(I.follow.hands)} 局作核对，命中 <b>${I.follow.six} 次</b>，折合每亿局 ${f(I.follow.rate[0]*1e8,2)} 次。`)+note('这段数据完全避开了集中寻找首例的前 36 轮。已经包含在合计中。'));
el('probNotes',txt(`程序共遇到 <b>${f(S.distinctPotential)} 手</b>具备目标听型的普通立直，随后有 ${f(S.offers)} 次真实摸牌。其中 ${f(S.activeDraws)} 次仍有目标牌的位置未确定，${f(S.liveDraws)} 次活墙里确实有目标牌。一手牌可能连续摸好几次。`,
 '先扣去四家手牌、牌河、鸣牌和已经翻开的指示牌。若此时还有 2 张目标牌没有定位，活墙有 37 张，加上 13 个尚未翻开的死墙位置，在理想均匀洗牌下，本次命中机会就是 2 ÷ 50，即 4%。这里使用复盘时才能看到的四家信息。',
 `把每个机会的概率相加，得到期望命中 <b>${f(S.conditional,3)} 次</b>。另按活墙里真正剩下的目标牌张数除以余墙张数，得到 ${f(S.liveExpectation,3)} 次。全程实际命中 ${S.six} 次。这三种算法都来自同一批牌。`,
 `实测的计数区间采用泊松近似。条件估计按完整轮次汇总波动，避免将相邻的摸牌当成独立实验。机会涉及 ${f(S.distinctSeeds)} 个不同的牌山种子，命中涉及 ${f(S.hitSeeds)} 个。有限伪随机数和相同程序的重复出场可能引入相关性。`));

el('funnel',`<div class="trail">${hands.map(([k,v,base,rate],i)=>`<div><strong>${k}</strong><b>${f(v)}</b>${meter(rate,100)}<span class="tiny">${i?'保留上步 ':'占全部和牌 '}${pct(rate,3)}</span></div>`).join('')}</div>`+note('每格按实际和牌手数筛选。进度条表示本步保留比例，首格的分母为全部和牌。六项必须由同一位赢家在同一手牌中获得，额外的役与宝牌照计。'));
const th=rows('三役全部拆分');
const by=key=>rows('六役摸牌机会').filter(a=>a[0]===key);
el('howSix',txt('混一色要求花色相同并且有字牌。平和要求四副顺子，字牌只能放在雀头，而且得用既非自风也非场风的客风。全带幺九又把顺子限定成 123 或 789。',
 '两般高要求两组重复的顺子，所以常见的构形是两副 123 配两副 789。四副相同的 123 或 789 也符合。两面自摸只能落在一或九，抓到另一端的四或六就会失去全带幺九。',
 `${f(S.shape)} 手同时有混一色、全带幺九和两般高。其中 ${f(S.shapeRT)} 手已立直自摸，只有 <b>${S.six} 手</b>还满足平和。双立直替代普通立直的情形另有 ${S.dbl} 手。`)+
 mini(['目标和张','涉及手数','摸牌机会','和出'],by('摸和张').map(x=>[x[1],f(x[2]),f(x[3]),x[5]])));
el('kanPath',`<div class="big">${f(S.four)} <small>手　·　约每 ${big(N/S.four)} 万局一次</small></div>`+
 txt(`全桌合计四杠出现 <b>${f(S.all4)} 局</b>。其中同一人独占四杠的有 ${f(S.single4)} 局，最终由此人和牌的比例为 <b>${percentage(S.four,S.single4)}</b>。开完四杠还要单骑和牌，才能拿到双倍役满。`)+
 mini(['口径','次数','每亿局'],[['全桌四杠',S.all4],['一人四杠',S.single4],['四杠子和牌',S.four],['三杠子和牌',S.three]].map(([label,k])=>[label,f(k),f(k*1e8/N,2)]))+
 txt(`四杠子实测每亿局 ${f(S.fourRate[0]*1e8,2)} 次，95% 区间为 ${f(S.fourRate[1]*1e8,2)} 至 ${f(S.fourRate[2]*1e8,2)} 次。三杠子与四杠子按最终杠数分开结算。`));
const highlights=[
 [167964666,'第八巡的一发','东家赤枫立直后，下一摸就是九索。南风作雀头，一发再加两枚里宝，48,000 点。'],
 [1418624784,'表宝和里宝各两枚','与首例一样是南南作雀头、自摸九筒。这次表宝、里宝各两枚，16 牌翻，是这批六役中最高的一手。'],
 [1198079603,'南四局的九万','南四局三本场，开局已有四根供托。东家流光自摸九万，和牌打点 48,000，整局净收 54,900。'],
 [412630098,'第十巡就开完四杠','两副暗杠、一副加杠、一副大明杠。北家凝霜单骑四万，9 号放铳。可在回放里按四次开杠的顺序看。'],
 [76081406,'四副加杠，净收逾十万','中、四筒、白、二万全部由碰转为加杠。第十九巡，24 号打出六万，东家白鹭单骑荣和。'],
 [984922566,'第二十巡的四筒','南一局，东家霜刃把四副碰全部加杠，直到第二十巡才等来 19 号打出的四筒。']
].map(([id,title,note])=>({v:examples.find(r=>r.hand===id),title,note})).filter(x=>x.v);
if(highlights.length===6)document.querySelector('.gallery').insertAdjacentHTML('beforebegin',
 '<div class="splitTitle"><h3>从这六局看起</h3><span>点牌例进入逐打回放</span></div><div class="features highlights">'+highlights.map(({v,title,note})=>
 '<a href="'+hlink(v.hand)+'"><div class="line"><span class="at">'+(v.type==='six'?'六役同和':'四杠子')+'　·　第 '+f(v.hand)+' 局</span>'+tile(tileKind(v.win))+'</div><h4>'+title+'</h4><p>'+note+'</p><div class="at">净收支 '+sign(v.net)+' 点　↗</div></a>').join('')+'</div>');
if(I.album){
 const bamboo=n=>code(n,2);
 const view=rack([[2,3,4].map(bamboo),[3,4].map(bamboo),[6,7,8].map(bamboo),[6,7,8].map(bamboo),[88,89],[bamboo(2)]]);
 document.querySelector('.gallery').insertAdjacentHTML('afterend',
  '<section class="card contrast rareFeature"><div class="eyebrow">大牌选集　/　第 393,825,527 局</div><h3>海底的二索，拼出二十四翻</h3><div id="rareHand">'+view+'</div><p>两副 234 和两副 678 正好互为镜像，一对五索居中。南家在第十八巡摸到最后一张二索，集齐两仪和、两般高、清一色、平和等八个役。19 翻再加五枚宝牌，全程只有这一手达到 24 牌翻。</p><div class="line"><a class="primary" href="highlights.html#hand=393825527">看海底自摸　↗</a><a href="highlights.html#hand=7363985">看字一色与大四喜　↗</a></div><p class="sub">选集收录 '+f(I.album.count)+' 手，包含全部 '+I.album.counts.triple+' 手三倍役满和 '+I.album.counts.high+' 手至少 20 牌翻的累计役满。打开即看，无需载入分卷。</p></section>');
}
const filterList=[['六役同和','six'],['四杠子','four'],['差一役','near'],['双立直','double']].filter(([,key])=>examples.some(q=>q.type===key));
segment('group',filterList.map(([s,k])=>s+' '+examples.filter(q=>q.type===k).length),i=>{
 const sample=examples.filter(q=>q.type===filterList[i][1]);let page=0;
 function show(){
 const cursor=page*6;
 el('featured',sample.slice(cursor,cursor+6).map(v=>{
  const tag=v.type==='near'?(v.yaku.includes('平和')?'差自摸':'差平和'):v.type==='four'?v.yakuman+' 倍役满':v.limit;
  return `<a href="${hlink(v.hand)}"><div class="line"><span class="at">第 ${f(v.hand)} 局</span><span class="at"><mark>${tag}</mark></span></div><div class="line"><div><div class="price">${f(v.points)} <small>点</small></div><div class="seat">${v.round} · ${v.wind}家 ${v.player} 号 · 第 ${v.turn} 巡</div><div class="at">${v.source}　${v.win}　·　净收支 ${sign(v.net)}</div></div>${tile(tileKind(v.win))}</div></a>`;
 }).join(''));
 el('shotsNav',`<div class="sub">第 ${cursor+1}–${Math.min(sample.length,cursor+6)} 例，共 ${sample.length} 例</div><div class="query"><button id="earlier" ${page?'':'disabled'}>上一页</button><button id="later" ${cursor+6<sample.length?'':'disabled'}>下一页</button></div>`);
 $('earlier').onclick=()=>{page--;show()};$('later').onclick=()=>{page++;show()};
 }
 show();
});
const ly=roles[8],ry=roles[15];
el('leadRoles',`两仪和出现 ${f(ly[3])} 手，约占和牌的 ${pct(ly[4],5)}，平均 ${f(ly[6])} 点。两般高出现 ${f(ry[3])} 手，平均 ${f(ry[6])} 点。下面同时列出达成难度、实际打点和固定牌姿移除一项时少拿的点数。`);
const filters=['全部项目',...new Set(roles.map(r=>r[1]))];
el('roleType',option(filters));el('inspect',option(R,8));el('roleA',option(R,8));el('roleB',option(R,15));
const norm=t=>t.toLowerCase().replaceAll('两杯口','两般高').replaceAll('二杯口','两般高').replaceAll('一杯口','一般高').replaceAll('一盃口','一般高').replaceAll('二盃口','两般高').replaceAll('全帶','全带').replaceAll('兩儀和','两仪和').replaceAll('兩般高','两般高').replaceAll('兩盃口','两般高').replaceAll('自摸和','自摸').replaceAll(' ','');
function renderRoles(){
 const kind=+($('roleType').value),needle=norm($('roleQuery').value);
 const lookup=roles.filter(t=>(kind===0||t[1]===filters[kind])&&norm(t[0]+t[1]).includes(needle));
 const subset=lookup.map(r=>[r[0],r[2],r[3],r[4],r[5],r[6],r[7],r[8],r[12]]);
 grid('roleTable',['计分项目','翻值 / 规定','次数','占和牌%','每万局','平均打点','移除均损','改变支付%','平均巡目'],subset,{limit:10,sort:2,hi:r=>['两仪和','两般高','三色同刻','混老头','四杠子'].includes(r[0]),
 pick:r=>{$('inspect').value=R.indexOf(r[0]);inspect();$('inspectTitle').parentElement.parentElement.parentElement.scrollIntoView({block:'start'})},
 format:(v,j)=>j===3?pct(v,v<.001?7:5):j===4?f(v,5):j===5||j===6?f(v):undefined});
}
$('roleQuery').oninput=renderRoles;$('roleType').onchange=renderRoles;renderRoles();
$('roleTip').textContent='点项目名查看分档和复合。斜线前后分别是门清与副露翻值。平均打点不含本场及供托，移除均损只改变该项计分，不重选拆法。';
const findRole=(key,name)=>rows(key).filter(row=>row[0]===name);
function inspect(){
 const i=+$('inspect').value,r=roles[i],name=r[0];
 $('inspectTitle').textContent=name+'　·　'+r[1];
 const g=findRole('分档明细',name),env=findRole('对手强度',name);
 const common=findRole('复合关系',name).filter(a=>R.indexOf(a[1])<46).slice(0,5);
 const fu=findRole('役种与符数',name).sort((a,b)=>b[2]-a[2]).slice(0,4);
 const frequent=common.length?'最常同时出现的役有 '+common.map(y=>y[1]+'（'+pct(y[3],2)+'）').join('、')+'。':'没有可展示的常规复合役。';
 const statement=fu.length?'按出现手数，最常见的是 '+fu.slice(0,2).map(v=>v[1]+' 符（'+pct(v[3])+'）').join('、')+'。':'天然役满的支付按倍数计算，不纳入普通符数分布。';
 el('roleBody',stats([['和牌手数',f(r[3])],['占和牌',pct(r[4],r[4]<.01?7:4)],['门清 / 副露',f(r[9])+' / '+f(r[10])],['自摸占比',pct(r[11])],['平均打点',f(r[6])],['满贯及以上',pct(r[21])]])+
 `<div class="twocol"><div><h4>按自己档位 · 占该档和牌</h4>${lines(g.map(t=>['第 '+t[1]+' 档',t[4]]),v=>pct(v,v<.01?6:3))}</div><div><h4>按另三家平均档位 · 占该环境和牌</h4>${lines(env.map(t=>[t[1].replaceAll(' ',''),t[4]]),v=>pct(v,v<.01?6:3))}<p class="note">${r[3]?statement+frequent:'本次未出现，无法估算平均价值。'}</p></div></div>`+note('档位按训练时每三人分组。各条形按本列最大值缩放，对手档位为同桌其余三家的平均值。'));
}
$('inspect').onchange=inspect;inspect();
const matrix=rows('复合矩阵');
function join(){
 const a=+$('roleA').value,b=+$('roleB').value,alpha=roles[a][3],beta=roles[b][3];
 const actual=matrix[a][b+1],expected=alpha*beta/W,lift=expected?actual/expected:null;
 const v=findRole('复合关系',R[a]).find(r=>r[1]===R[b]);
 const story=a===b?'同一个项目的交集就是它自己。请另选一项比较。':(!expected?'至少一项未出现，现有样本无法估计复合强度。':`全样本里，如果两者独立出现，按各自占比预计同手出现 ${f(expected,3)} 次。实际 ${f(actual)} 次。${v?'这批复合手平均 '+f(v[8])+' 点，自摸占 '+pct(v[10])+'。':''}${actual<20?'观察次数太少，暂时不宜据此判断两者是否相互促进。':'役种之间有时存在结构上的包含或排斥，相关性不能证明因果。'}`);
 el('matchup',stats([['同现手数',f(actual)],['有'+R[a]+'时含'+R[b],percentage(actual,alpha,5)],['有'+R[b]+'时含'+R[a],percentage(actual,beta,5)],['相对独立假设',a===b||lift==null?'—':f(lift,3)+' 倍']])+txt(story));
}
$('roleA').onchange=join;$('roleB').onchange=join;
$('swap').onclick=()=>{const a=$('roleA').value;$('roleA').value=$('roleB').value;$('roleB').value=a;join()};
[[8,15],[10,21],[25,21],[8,29]].forEach(([i,j])=>{
 const b=document.createElement('button');b.textContent=R[i]+' · '+R[j];b.onclick=()=>{$('roleA').value=i;$('roleB').value=j;join()};$('roleCombos').append(b);
});join();
const minus=rows('降一翻试算');
el('demote',mini(['项目','现行均点','降后均点','每手少计','减幅'],minus.map(t=>[t[0],f(t[3]),f(t[5]),f(t[4]),pct(t[6])]))+note('满贯档位会吸收部分翻值变化。同样少一翻，已经封顶的手牌可能一分也不变。'));
const biggest=minus.toSorted?minus.toSorted((a,b)=>b[4]-a[4])[0]:[...minus].sort((a,b)=>b[4]-a[4])[0];
const lowest=[...minus].sort((a,b)=>a[2]-b[2])[0];
el('roleArgument',txt(`四项中，<b>${lowest[0]}</b>出现最少，共 ${f(lowest[2])} 手。但少一翻时，每手减少点数最多的是 <b>${biggest[0]}</b>，平均少 ${f(biggest[4])} 点。`,
 `混老头与对对和同现 ${f(matrix[10][22])} 手，与七对子同现 ${f(matrix[10][30])} 手。看它的整手均点时，要同时考虑这些伴随役。`,
 '我建议先保留这四项现值作为对照。若下一轮要调翻，先对每手影响最大的一项作独立试验，允许程序重选鸣牌与防守策略，再比较十战净素点。'));

const bonuses=rows('加符附翻');
const noNat=I.normal;
el('leadFu',`在 ${f(noNat)} 手按符翻计分的和牌里，${f(I.fu70)} 手至少有 70 符，其中 ${f(I.fu100)} 手达到 100 符。还要满足牌翻条件才会获得附翻，获得附翻后又可能仍在原来的支付档。`);
function bars(target,data,fmt,small=false){
 const max=Math.max(...data.map(q=>q[2])),peak=data.findIndex(t=>t[2]===max);
 const ceiling=small?110:150;
 el(target,`<div class="barchart ${small?'small':''}">${data.map((t,j)=>`<button type="button" class="baritem" data-row="${j}" aria-label="${esc(fmt(t[0]))}，${pct(t[2],6)}" title="${esc(fmt(t[0]))} · ${f(t[1])} ${small?'次':'手'} · ${pct(t[2],6)}"><b>${pct(t[2],1)}</b><i style="--height:${ceiling*t[2]/max}px"></i><span>${esc(fmt(t[0]))}</span></button>`).join('')}</div><div id="${target}View"></div>`);
 function select(j){
  const t=data[j];$(target).querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',i===j?'true':'false'));
  if(small){
   el(target+'View',target==='turnRi'?txt(`第 <b>${t[0]} 巡</b>成立立直 ${f(t[1])} 次，占全部立直的 ${pct(t[2])}。此后和牌率 ${pct(t[3])}，放铳率 ${pct(t[5])}，平均净收支 <b>${sign(t[7],1)}</b> 点。`):txt(`第 <b>${t[0]} 巡</b>和牌 ${f(t[1])} 手，占全部和牌的 ${pct(t[2])}。平均打点 <b>${f(t[3])}</b>，自摸占 ${pct(t[4])}，副露占 ${pct(t[5])}。`));
   return;
  }
  el(target+'View',stats([[fmt(t[0])+' · 和牌手数',f(t[1])],['占比',pct(t[2],t[2]<.01?7:3)],['平均打点',f(t[3])],['平均巡目',f(t[6],2)],['自摸占比',pct(t[4])],['副露占比',pct(t[5])]]));
 }
 $(target).onclick=e=>{const b=e.target.closest('button');if(b)select(+b.dataset.row)};select(peak);
}
segment('distributionSwitch',['符数','翻数','满贯','打点','和牌状态'],i=>{
 const key=['符数','翻数','满贯分布','打点','和牌状态'][i];
 $('distributionName').textContent=['进位后的符数','牌翻 · 含宝牌','满贯与役满','每手打点','和牌时的状态'][i];
 $('distributionDenom').textContent=(i<=1?'不含天然役满，共 '+f(noNat)+' 手。':'全部 '+f(W)+' 手和牌。')+(i===3?'按点数区间合并，精确点值见下方数据表。':'点选柱形查看细节。');
 let values=rows(key);
 if(i===3){
  const cuts=[0,2000,4000,8000,12000,16000,24000,32000,48000,64000,Infinity],out=[];
  for(let j=0;j<cuts.length-1;j++){
   const items=values.filter(t=>t[0]>=cuts[j]&&t[0]<cuts[j+1]),w=items.reduce((a,t)=>a+t[1],0);
   if(!w)continue;
   const average=k=>items.reduce((a,t)=>a+t[1]*t[k],0)/w;
   out.push([j===0?'低于 2 千':(cuts[j]/1000)+' 千起',w,w*100/W,...[3,4,5,6].map(average)]);
  }values=out;
 }
 bars('bars',values,k=>i===0?k+' 符':i===1?k+' 翻':k);
 $('focusStat').innerHTML=note(i===0?'七对子固定 25 符。平和自摸 20 符，连风雀头 4 符，客风雀头 0 符。':i===1?'牌翻不含两翻底和附翻。含底附翻达到 15 翻，按累计役满支付。':i===3?'每个区间含下端，不含下一档起点。点数已按支付方进位，不计本场与供托。':'各手按最终得点最高的合法拆法计数一次。');
});
el('extra',mini(['计分项','获得手数','其中支付增加','加点占比','每手增加','推至满贯','推至累计役满'],bonuses.map(t=>[t[0],f(t[1]),f(t[3]),pct(t[4]),f(t[5],1),f(t[8]),f(t[9])]))+txt(
 `副露平和形或副露一般高加符，令 <b>${f(bonuses[3][3])} 手</b>实际多得点。高符附翻令 <b>${f(bonuses[6][3])} 手</b>实际多得点，另有 ${f(bonuses[6][1]-bonuses[6][3])} 手虽然附翻，支付仍然相同。`,
 `在获得附二翻的手牌中，${pct(bonuses[5][4])} 实现了加点。两档附翻合计把 ${f(bonuses[6][9])} 手推上累计役满。`));
el('kanTable',mini(['开杠','人次','和牌率','放铳率','局均收支'],rows('开杠与收支').map(t=>[t[0]+' 杠',f(t[1]),pct(t[4]),pct(t[7]),sign(t[9],1)]))+note('按本人当局开杠次数分组。高杠数的牌本就特殊，不能据此认为多开一杠必然提高胜率。'));
el('riTable',mini(['立直','局数','流局率','自摸局率','多家和率'],rows('全桌立直').map(t=>[t[0]+' 家',f(t[1]),pct(t[4]),pct(t[5]),pct(t[6])]))+note('允许四家立直后继续打牌。这里只算宣言牌通过后成立的立直，流局率的分母是各行局数。'));
const allPlayers=rows('程序战绩'),batches=rows('八档对比'),rich=rows('立直统计'),bank=rows('连庄与攻守');
const ordered=allPlayers.slice(1).sort((a,b)=>b[34]-a[34]);
const best=ordered[0],bestPT=[...ordered].sort((a,b)=>b[3]-a[3])[0];
el('leadPlayers',`共 ${f(I.groups)} 组十战，每组按四人各自的终局净素点之和排名。<b>${best[0]}</b> 的十战夺组率最高，为 ${pct(best[34])}。按场均 PT 排名，第一位是 ${bestPT[0]}（${sign(bestPT[3],2)} PT）。每三个程序为一个训练档，保留了各自的打法。`);
el('player',option(rich.map(a=>a[0])));
function playerProfile(){
 const k=+$('player').value,row=rich[k],b=bank[k],p=k<25?allPlayers[k]:batches[k-25];
 el('playerFocus',stats([['平均立直巡目',f(row[7],2)],['平均和牌巡目',f(p[17],2)],['立直率',pct(row[3])],['先制率',pct(row[8])],['连庄率',pct(b[4])],['每庄段追加局数',f(b[5],3)]])+
 `<div class="twocol"><div><h4>立直后</h4>${lines([['和牌',row[6]],['自摸',row[22]],['一发',row[12]],['放铳',row[5]],['流局',row[11]],['被追立',row[9]]],pct)}</div><div><h4>成立一回立直</h4>${txt(`平均收入 <b>${f(row[24])}</b> 点，支出 <b>${f(row[25])}</b> 点，平均净收支 <b>${sign(row[26])}</b> 点。宣言牌放铳率为 ${pct(row[4])}，不计入已成立立直。`,
 `宣言时平均可见信息之外有 ${f(row[18],2)} 枚和张，其中真正还在活墙的有 ${f(row[19],2)} 枚。立直和牌里 ${pct(row[14])} 命中了里宝牌。`,
 `共 ${f(b[1])} 个庄段，最长追加 ${b[7]} 局。庄家每局平均收支 ${sign(b[9])} 点。`)}</div></div>`+note('图中各项以成立立直次数为分母，部分项目可同时发生。更完整的逐家拆分见「立直统计」「连庄与攻守」与「收支来源」表。'));
}
$('player').onchange=playerProfile;playerProfile();
segment('playerGroups',['24 个程序','8 个档位'],i=>{
 const table=(i?batches:allPlayers.slice(1)).map(t=>[t[0],t[34],t[35],t[3],t[6],t[7],t[8],t[9],t[10],t[11],t[12],t[13],t[14],t[18],t[19]]);
 grid('players',['对象','十战夺组率%','场均净素点','场均PT','均顺','一位率%','二位率%','三位率%','四位率%','连对率%','和牌率%','放铳率%','平均打点','立直率%','副露率%'],table,{limit:8,sort:i?-1:1,pick:r=>{$('player').value=rich.findIndex(t=>t[0]===r[0]);playerProfile();$('playerFocus').parentElement.scrollIntoView({block:'start'})},format:(v,k)=>k===2||k===3?sign(v,k===3?2:0):k===4?f(v,3):k===12?f(v):undefined});
});
bars('turnRi',rows('立直巡目细分'),String,true);bars('turnWin',rows('和牌巡目'),String,true);
const keys=Object.keys(T);
el('leadFiles',`网页收录 ${keys.length} 张可检索表。下载包合计 ${Object.keys(I.counts).length} 张 CSV，还包括 10,626 种阵容的累计成绩、分轮原数、所有候选摸牌与罕见牌例的明细。选择表名，点击表头可排序。`);
el('sheet',option(keys,keys.indexOf('概率估计')));
function sheetData(){
 const k=keys[+$('sheet').value],a=T[k],s=norm($('filter').value);
 return [k,a[0],a.slice(1).filter(r=>!s||norm(r.join(' ')).includes(s))];
}
function sheet(){
 const [k,h,a]=sheetData();grid('sheetView',h,a,{limit:15,tall:true,format:(v,i,r)=>k==='全部目标牌例'&&i===1?`<a class="linky" href="${hlink(v)}">${f(v)}</a>`:undefined});
}
$('filter').oninput=sheet;$('sheet').onchange=()=>{$('filter').value='';sheet()};sheet();
$('saveCSV').onclick=()=>{
 const [k,h,arr]=sheetData();const contents='\ufeff'+[h,...arr].map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([contents],{type:'text/csv;charset=utf-8'}));a.download=k+($('filter').value?'_筛选':'')+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6000);
};
el('methods',`<h4>赛程怎样接上？</h4><p>每轮遍历从 24 个程序中任选 4 个的全部 10,626 种无序组合，每组打 10 个完整半庄。各轮由固定排程产生，策略在统计期间冻结。以同一套修正规则还原先前对局，前 35 个完整轮次和先前保存的 ${I.audit.records} 条关键记录逐项核对。第一例六役恰在第 ${f(orig)} 局，后面按原赛程继续。报告的所有累计数据从第 1 局算起。</p>
<h4>什么算一手？</h4><p>共 ${f(N)} 局，荒牌流局 ${f(A.exhaustive)} 局，两家和 ${f(A.duo)} 局，三家和 ${f(A.triple)} 局。多人和时每位赢家各记一手，合计 ${f(W)} 手。一手可能同时包含多个役，计分项目逐项记一次。天然役满只记结算役满，符数与翻数分布只统计普通计分及累计役满。</p>
<h4>规则与点数</h4><p>客风雀头 0 符，连风雀头 4 符。无杠宝，赤宝三枚，有一发与里宝。两仪和与两般高副露 3 翻、门清 4 翻，混老头与三色同刻 3 翻。累计 15 翻封顶，含 2 翻底与符合条件的附翻。三杠子一倍役满，四杠子与大四喜双倍役满。重复对七对子与两般高只取最高得点的一种拆法。</p>
<p>打点不含供托和本场，实际局收支计入两者。25,000 点起、30,000 点返，头名赏 20 PT，顺位点为 +20、+10、−10、−20 PT，同点平分。全赛程终局净素点之和为 ${f(I.net)}，总 PT 为 ${f(I.pt)}。十战的夺组率按净素点评定，冠军并列时均分。</p>
<h4>结果适用于谁？</h4><p>这些是 24 个固定程序在本规则下的长期表现。程序能够合法和牌就接受，主动见逃率为零。副露、立直和开杠的选择会改变役种的分布，真人牌桌未必相同。对手强度是另三家训练档位的平均值。比较各档时不假定编号严格等于实战水平。</p>
<p>每轮保存汇总、罕见和牌索引和局种子。逐打牌谱包覆盖天然役满、累计役满、两仪和及混一色与全带幺九、两般高的复合，共 ${f(A.rareSeats)} 条赢家记录，重叠条件对同一赢家只收录一次。普通对局没有逐局保存全部操作。</p>`);
if('IntersectionObserver'in window){
 const observer=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+e.target.id))}),{rootMargin:'-18% 0px -68%'});
 for(const id of ['home','chance','roles','score','people','tables'])observer.observe($(id));
}


const sixDefinitions=rows('六役口径对照'),sixTotals=rows('六役按翻数');
$('funnel').insertAdjacentHTML('afterend',`<div class="duo"><article class="card"><h3>只允许这六个役，概率会怎样？</h3>${mini(['同一手的要求','手数','每亿局','约每多少万局'],sixDefinitions.slice(0,3).map((r,i)=>[['可有额外役和宝牌','无其他役，可有宝牌','无其他役，也无宝牌'][i],f(r[1]),f(r[3],3),big(r[6])]))}${txt('三种要求依次收紧，同一手牌可以同时出现在三行。两般高也叫两杯口。双立直另列。')}</article><article class="card"><h3>还差一翻，就能累计役满</h3>${mini(['牌翻','连底翻','手数','有一发','平均打点'],sixTotals.map(r=>[r[0],r[1],r[2],r[5],f(r[9])]))}${txt(`六役合计 12 翻，加 2 翻底是三倍满。再有一发或一张宝牌就到累计役满。实战里达到累计役满的有 <b>${f(sixDefinitions[4][1])} 手</b>，占 ${pct(sixDefinitions[4][2])}。`)}</article></div>`);
import {printEdition} from './print.js';
function preparePrint(){
 printEdition({I,A,S,W,N,roles,R,rows,examples,f,big,pct,percentage,sign,esc,orig,by,matrix,minus,bank,rich,ordered,batches,bonuses,example,best,bestPT,highlights});
 const host=$('monograph');
 if(!host.offsetWidth)return;
 for(const page of host.children){
  const article=page.querySelector('.article'),foot=page.querySelector('.folio');
  article.style.zoom='1';
  const box=page.getBoundingClientRect(),pad=parseFloat(getComputedStyle(page).paddingBottom);
  const excess=()=>foot.getBoundingClientRect().bottom-box.bottom+pad;
  for(let i=0;i<4&&excess()>0.8;i++){
   const h=article.getBoundingClientRect().height;
   article.style.zoom=String(Math.max(.76,Number(article.style.zoom)*(h-excess()-5)/h));
  }
 }
}
window.addEventListener('beforeprint',preparePrint);
window.matchMedia('print').addEventListener?.('change',e=>{if(e.matches)preparePrint()});
$('printBook').onclick=()=>{preparePrint();window.print()};
window.preparePrint=preparePrint;
