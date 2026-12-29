// The print edition uses the same snapshot and table rows as the interactive article.
export function printEdition({I,A,S,W,N,roles,R,rows,examples,f,big,pct,percentage,sign,esc,orig,by,matrix,minus,bank,rich,ordered,batches,bonuses,example,best,bestPT,highlights}){
 const host=document.getElementById('monograph');if(host.childElementCount)return;
 const site='https://liangyi-riichi.viq2347.chatgpt.site';
 const link=(idx,show=f(idx))=>`<a class="indexLink" href="${site}/replay.html#hand=${idx}">${show}</a>`;
 const pages=[];
 const num=(x,dp=2)=>f(x,dp),rate=(x,dp=2)=>pct(x,dp);
 const H=x=>`<h3>${x}</h3>`,p=x=>`<p>${x}</p>`,q=x=>`<div class="annotation">${x}</div>`;
 const call=(title,content,warm=false)=>`<div class="spot${warm?' amber':''}">${title?`<h4>${title}</h4>`:''}${p(content)}</div>`;
 const nums=items=>`<div class="numbers">${items.map(([tag,v,u])=>`<div class="number"><span>${tag}</span><strong>${v}${u?`<em>${u}</em>`:''}</strong></div>`).join('')}</div>`;
 const t=(header,body,cls='',mark=()=>false)=>`<table class="${cls}"><thead><tr>${header.split(' ').map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${body.map((row,i)=>`<tr class="${mark(i,row)?'emph':''}">${row.map(x=>`<td>${x??'—'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
 const dbl=(a,b)=>`<div class="duet"><div>${a}</div><div>${b}</div></div>`;
 const image=document.querySelector('#heroHand .rack').outerHTML;
 const hand=`<div class="miniHand">${image}</div>`;
 const icon=document.querySelector('.brand svg').outerHTML;
 const section=(section,title,summary,body)=>pages.push({section,title,body:`<h2>${title}</h2><p class="standfirst">${summary}</p>${body}`});
 const axis=rows('六役口径对照'),det=rows('六役逐例'),base=rows('前后两段'),plus=rows('六役按翻数'),af=rows('分段进度'),leg=rows('六役逐层筛选');
 const K=I.normal,fn=rows('符数'),limit=rows('满贯分布'),turn=rows('和牌巡目'),prefix=I.audit,focus=rows('概率估计');
 const rowchart=`<div class="rowchart">${document.querySelector('#history svg').outerHTML}${document.querySelector('#history .keyline').outerHTML}</div>`;
 pages.push({section:'四人南场 · 客风雀头 0 符',title:'两仪立直联赛研究',body:`<h1>六役同和，<br>需要等多久<span>？</span></h1>
 <p class="introtype">立直自摸，同时做成混一色、平和、全带幺九和两般高。<br>24 个固定程序，${f(I.end)} 轮完整赛程。</p>
 <div class="sash"><span class="tag">全桌实测　/　平均每</span><div class="herofigure">${big(1/S.rate[0])}<em>万局一次</em></div>
 <p>按实际摸牌机会估计，约每 ${big(1/S.conditionRate[0])} 万局一次。</p>
 ${hand}<p>首例出现在第 ${f(orig)} 局。东二局西家，第 ${example.turn} 巡自摸九筒。</p></div>
 <div class="counts">${[[I.matches,'完整半庄'],[N,'全部牌局'],[W,'和牌手数'],[S.six,'六役同和']].map(x=>`<div><span>${x[1]}</span><strong>${f(x[0])}</strong></div>`).join('')}</div>`});
 section('概率实测','约两千万局，才遇见一次',`同一位赢家要在同一手牌里集齐六役。从全桌看，实测每亿局 ${num(S.rate[0]*1e8,3)} 次。把视角换成牌桌上的随机一人，亲自和出它的频率还要再除以四。`,
 nums([['全桌实测',num(S.rate[0]*1e8,3),'次 / 亿局'],['条件估计',num(S.conditionRate[0]*1e8,3),'次 / 亿局'],['四杠子',num(S.fourRate[0]*1e8,3),'次 / 亿局']])+
 H('同一批牌，三个分母')+t('观察口径 分母 实测次数 每亿次 95%区间 平均间隔',focus.slice(0,3).map((r,i)=>[['全桌每局','每手和牌','每人参局'][i],f(r[1]),r[2],num(r[3],3),num(r[4],3)+' – '+num(r[5],3),big(r[6])+' 万']),'smalltable')+
 q('每局可有多人荣和，每位赢家各算一手。六役同和必须自摸，一局至多一次。区间按泊松计数估计。')+
 H('首例之前和之后')+t('区段 局数 和牌手数 六役 四杠子 每亿局六役',base.map((r,i)=>[['至首例（含）','首例之后','合计','另验 · 第 37 轮起'][i],f(r[1]),f(r[2]),r[6],r[7],num(r[8],3)]),'smalltable',i=>i===2)+
 q('另验段已包含在合计中。它避开了首次寻找目标的第 1 至 36 轮，不与主表相加。')+
 call('只看第一次，会把间隔估得过长',`第一次等了 ${f(orig)} 局，约为全样本平均间隔的 ${num(orig*S.rate[0])} 倍。随机事件的等待时间有长有短。按实测频率作独立稀有事件近似，打满一个平均间隔仍有约 37% 的机会一次也见不到。`,true)+
 H('这是谁的概率')+p('结论适用于本规则、这 24 个固定程序和指定的轮换赛程。程序没有为了寻找目标而刻意做牌。换成真人、改变起和要求或打法，都可能改变结果。'));
 section('首例复盘','同样是两面听，为什么要九筒？',`第 ${link(orig)} 局，${example.player} 号${example.name}坐西家。两张南风既非自风也非场风，作雀头计 0 符。门清、四顺子、两面和张，平和可以成立。`,
 hand+q('实战牌姿按两组相同顺子重排。最右一张为自摸九筒。')+
 H('每一步还剩多少手')+t('新增条件 保留手数 上一步手数 保留比例 每亿局出现',leg.map(x=>[x[0],f(x[1]),f(x[2]),pct(x[3],3),num(x[5],3)]),'smalltable',i=>i===5)+
 H('两面听可以摸六筒，也可以摸九筒')+p('摸六筒时，两个高位顺子是 678 和 789，前者没有幺九牌，两般高也不成立。摸九筒则得到两副 789，正好与两副 123 配成两般高，四个面子都带幺九。')+
 call('差一张牌，支付相差 16,000 点','实战自摸九筒，六役合计 12 翻，两张南风都是表宝牌，加到 14 翻。连底 16 翻，闲家累计役满 32,000 点。若只把和张换为六筒重算，是 9 翻 20 符，闲家倍满 16,000 点。')+
 q('九筒和牌后也可按七对子拆解。以最高得点的合法拆法计一次，两般高与七对子不重叠累计。'));
 section('目标牌型','把六个役拆开看',`有 ${f(S.shape)} 手同时具备混一色、全带幺九和两般高。其中 ${f(S.shapeRT)} 手又满足普通立直与自摸，但只有 ${f(S.six)} 手保留平和。`,
 nums([['三役齐全后保留平和',percentage(S.shapePin,S.shape)],['立直自摸后保留平和',percentage(S.six,S.shapeRT)],['六役同时有一发',f(axis[3][1]),'手']])+
 H('三役齐全后，赢家有没有立直、平和和自摸？')+t('立直状态 和法 无平和 有平和 小计 有平和比例',Array.from({length:6},(_,i)=>{const b=rows('三役全部拆分'),x=b[2*i],y=b[2*i+1];return [x[0],x[1],f(x[3]),f(y[3]),f(x[3]+y[3]),percentage(y[3],x[3]+y[3])]}),'smalltable',i=>i===3)+
 H('若不允许额外役或宝牌')+t('统计边界 手数 占六役 每亿局 约每多少局一次',axis.slice(0,3).map((x,i)=>[['六役齐全，可带其他项','只有六役，可带宝牌','只有六役，且无宝牌'][i],x[1],pct(x[2]),num(x[3],3),f(x[6])]),'smalltable')+
 q('这三行逐层包含。主结果允许一发、海底等额外役和宝牌。双立直替代普通立直另列，本次为 '+f(S.dbl)+' 手。')+
 H('六役打点怎样跨过累计役满线')+t('牌翻 连底翻 手数 庄家 一发 含表宝 含里宝 累计役满 平均打点',plus.map(x=>[x[0],x[1],x[2],x[4],x[5],x[6],x[7],x[8],f(x[9])]),'tight')+
 q('六役本身 12 翻，连底 14 翻，已是三倍满。再加一翻即可达到累计役满。本牌型没有五，无法带赤宝牌。'));
 section('条件估计','看清每一次可能的摸牌',`记录每次普通立直后确实轮到立直者摸牌、而且摸对一张就能和出目标的时刻。共 ${f(S.distinctPotential)} 手立直，${f(S.offers)} 次摸牌机会，命中 ${f(S.six)} 次。`,
 H('只有一与九能同时保住两面和全带')+
 t('目标和张 涉及立直手数 摸牌机会 尚有未定位牌 实际命中 条件期望',by('摸和张').map(r=>[r[1],r[2],r[3],r[4],r[5],num(r[6],3)]),'smalltable')+
 dbl(H('按客风雀头')+t('雀头 立直手数 实际命中 期望',by('雀头').map(r=>[r[1]+'风',r[2],r[5],num(r[6],2)]),'tight'),H('按宣言巡目')+t('巡目 立直手数 实际命中 期望',by('立直巡目').map(r=>[r[1],r[2],r[5],num(r[6],2)]),'tight'))+
 call('为什么余墙之外还要加 13？','以复盘视角扣掉四家手牌、牌河、鸣牌和已知指示牌。牌山还有 37 张时，死墙尚有 13 个未翻开的位置。如果目标牌还有 2 张未定位，理想均匀洗牌下这一摸的机会就是 2 ÷ (37 + 13) = 4%。')+
 H('把每次机会相加')+p(`${f(S.activeDraws)} 次摸牌还有未定位的目标牌。相加得到 ${num(S.conditional,3)} 次期望命中，约每 ${big(1/S.conditionRate[0])} 万局一次。按实际活墙剩余张数交叉核对，则为 ${num(S.liveExpectation,3)} 次。两种估计与实测取自相同牌局，不能相加。`)+
 q('重复摸牌不当成独立观察。条件估计的 95% 区间按完整轮次聚类，在对数尺度计算。区间只衡量本次实验的抽样波动。'));
 section('分段核验','频率有没有趋稳？',`每段独立列出新增局数与命中，右侧两列从第 1 局累计。实测每亿局 ${num(S.rate[0]*1e8,2)} 次，按摸牌机会估计每亿局 ${num(S.conditionRate[0]*1e8,2)} 次。`,
 rowchart+H('每段增量与累计频率')+t('轮次 新增局数 机会 六役 条件期望 四杠子 累计实测 累计估计',af.map(r=>[r[0],f(r[1]),f(r[3]),r[5],num(r[6],3),r[7],num(r[10],3),num(r[11],3)]),'tight')+
 q(`横轴为累计轮次，图中纵轴与表中最后两列的单位均为次 / 亿局。摸牌机会对应 ${f(S.distinctSeeds)} 个不同的牌山种子，${S.six} 次命中对应 ${S.hitSeeds} 个不同种子。`)+
 call('两种不确定性要分开读',`实际次数的 95% 区间为每亿局 ${num(S.rate[1]*1e8,3)} 至 ${num(S.rate[2]*1e8,3)} 次。按摸牌机会估计为 ${num(S.conditionRate[1]*1e8,3)} 至 ${num(S.conditionRate[2]*1e8,3)} 次。后者减少最后一摸的随机波动，但依赖均匀洗牌的前提。`));


 const four=examples.filter(a=>a.type==='four'),sixin=examples.filter(a=>a.type==='six');
 const paid=four.filter(a=>a.source==='自摸').length,extra=four.filter(a=>a.yakuman>2).length;
 const kans=rows('开杠与收支'),ts=roles[39],ds=roles[41];
 section('杠子与役满','开完四杠，还差一次和牌',`全桌四杠不再强制流局。一个人开满四杠的 ${f(A.own4)} 局里，最终本人和出 ${S.four} 手。只有这 ${S.four} 手计作四杠子。`,
 nums([['全桌开满四杠',f(A.table4),'局'],['一人开完四杠',f(A.own4),'局'],['四杠子和牌率',percentage(S.four,A.own4)]])+
 H('同一家开杠后的结果')+t('本人开杠 参局人次 和牌手数 和牌率 放铳率 流局率 局均收支',kans.map(a=>[a[0]+' 次',f(a[1]),f(a[3]),pct(a[4]),pct(a[7]),pct(a[8]),sign(a[9],1)]),'smalltable',i=>i>=3)+
 q('按和牌或流局时本人已经开出的杠数分组。能开出三杠、四杠的牌本来就有特殊结构，不能用这张表反推任意一次开杠的效果。')+
 H('四杠子与其他罕见役满')+
 t('项目 实际手数 每亿局次数 平均间隔局数 单手均点',[37,38,41,39,43,40,33].map(j=>[R[j],f(roles[j][3]),num(roles[j][3]*1e8/N,2),f(N/roles[j][3]),f(roles[j][6])]),'smalltable',i=>i===5)+
 call('同样是杠，稀有程度相差很大',`三杠子和牌 ${f(S.three)} 手，是四杠子的 ${num(S.three/S.four,1)} 倍，大三元又约为三杠子的 ${num(ds[3]/S.three,1)} 倍。四杠子中有 ${paid} 手自摸，${S.four-paid} 手荣和，${extra} 手还与其他天然役满复合。`)+
 q(`首例四杠子在第 ${link(four[0].hand)} 局。四杠子计双倍役满，取代三杠子。四暗刻单骑按一倍役满单列。`));
 if(highlights.length===6){
  section('实战选看','先看这六局', '三手六役同和，三手四杠子。点击局号看逐巡回放，也可以在牌谱页直接输入局号。打点不含本场和供托，净收按赢家整局点数变化计算。',
  highlights.map(({v,title,note},i)=>'<div class="callRow"><em>'+(i+1)+'</em><div><strong>'+title+'　·　'+link(v.hand)+'</strong><p>'+note+'</p><small>'+v.round+'　'+v.wind+'家　'+v.player+' 号'+v.name+'　　打点 '+f(v.points)+'　　净收 '+sign(v.net)+'</small></div></div>').join('')+
  call('第 76,081,406 局为什么能收 101,600 点？','东家双倍役满荣和 96,000 点。二本场再加 600 点，开局已有四根供托，本局又有一人立直成立，共收 5,000 点供托。合计 101,600 点。',true)+
  q('逐打回放会显示四家手牌，便于从各家视角复核决策。程序实际决策只读取自己的手牌和公开信息。'));
 }
 if(I.album){
  const list=I.album,details={high:'20 牌翻及以上',triple:'三倍役满',kanCombo:'三杠子与其他天然役满',honCombo:'混老头、三色同刻与累计役满',terminals:'清老头',plusTwo:'两仪和、附二翻与累计役满',mirrorHon:'两仪和、混老头与累计役满'};
  const jump=id=>'<a class="indexLink" href="'+site+'/highlights.html#hand='+id+'">'+f(id)+'</a>';
  section('大牌选集','海底的二索，拼出二十四翻','第 '+jump(393825527)+' 局，东一局南家。8 号流萤第十八巡自摸二索。这张海底牌让手中的三索、四索完成第二副 234。它是本次联赛中唯一一手 24 牌翻。',
  '<div class="miniHand">'+document.querySelector('#rareHand .rack').outerHTML+'</div>'+
  H('同一副牌，可以看成两种形状')+
  p('二索到八索各两张，恰好是七对子。把它拆成两副 234 和两副 678，再以五索作雀头，又能算两般高与平和。四副顺子关于五索对称，两仪和也成立。计分采用得点最高的合法拆法。')+
  call('19 翻役，加 5 枚宝牌','清一色 6 翻，两仪和、两般高各 4 翻。立直、门前清自摸和、海底摸月、断幺九、平和各 1 翻。再加表宝 2、赤宝 1、里宝 2，共 24 牌翻。自摸平和 20 符，闲家累计役满 32,000 点。')+
  H('七组选例，点击局号回放')+
  t('选录条件 符合手数 代表局号 和牌巡 打点',list.show.map(([k,n,id,turn,points])=>[details[k],f(n),jump(id),turn,f(points)]),'smalltable')+
  q('每组完整收录满足条件的赢家，跨组去重后共 '+f(list.count)+' 手。打点取所列代表牌例，不含本场与供托。大牌选集可在网页按条件筛选，或离线打开 highlights.html。')+
  p('第 '+jump(7363985)+' 局则是另一种封顶。北风开杠，东南西各一刻，白板为雀头。大四喜算两倍，字一色再加一倍，庄家和牌打点 144,000 点。'));
 }
 const category=[8,15,10,25],ly=roles[8],ry=roles[15];
 const mark=(i,row)=>category.map(j=>R[j]).includes(row[0]);
 section('新规与价值','两仪和与两般高，哪一个更难？',`两仪和要求除五万、五筒、五索和白板外，各镜像牌的张数相同。两般高即两杯口，要求两组相同顺子。两者都按门清 4 翻、副露 3 翻结算。`,
 nums([['两仪和',f(ly[3]),'手'],['两般高',f(ry[3]),'手'],['两者同手',f(matrix[8][16]),'手']])+
 H('同时比较频率与价值')+
 t('役种 和牌占比 每万局 平均打点 移除均损 满贯及以上',category.map(i=>{const y=roles[i];return [y[0],pct(y[4],5),num(y[5],4),f(y[6]),f(y[7]),pct(y[21])]}),'smalltable')+
 p(`在这套打法下，两仪和的达成数为两般高的 ${percentage(ly[3],ry[3])}，平均打点则高出 ${f(ly[6]-ry[6])} 点。两仪和有 ${percentage(ly[10],ly[3])} 是副露和牌，两般高的副露占比为 ${percentage(ry[10],ry[3])}。`)+
 H('同一副牌，若少算一翻')+t('项目 当前翻值 现行均点 降后均点 每手少计 减幅 每万局少计',minus.map(a=>[a[0],a[1],f(a[3]),f(a[5]),f(a[4]),pct(a[6]),f(a[8])]),'smalltable')+
 call('每手的变化和全桌的影响不一样',`把三色同刻减一翻，平均每手少 ${f(minus[3][4])} 点。两般高单手减少 ${f(minus[2][4])} 点，但达成次数多，对全桌支付的影响更大，每万局相差 ${f(minus[2][8])} 点。`,true)+
 H('对翻值的判断')+
 p('建议保留现值作为下一组对照。三色同刻和混老头都难做，但混老头天然会伴随对对和或七对子。它的高平均打点有一部分来自这些伴随役。若再调翻，应允许程序重新选择吃碰与防守，比较十战净素点的变化。')+
 q('移除或降翻试算固定赢家、和张、拆法和其他计分条件。它测量已完成牌局的支付敏感性，不能预言改规则后的策略与胜率。'));
 function roleTable(start,end){
  return t('计分项目 翻值 手数 占和牌 平均打点 移除均损 自摸占比 和牌巡目',roles.slice(start,end).map(r=>[r[0],r[2],f(r[3]),pct(r[4],r[4]<.001?7:4),f(r[6]),f(r[7]),pct(r[11],1),num(r[12])]),'micro',mark);
 }
 section('全部计分项目','常规役的频率与打点',`以 ${f(W)} 手和牌为分母。每手同一项目只计一次，允许复合，因此各行之和超过 100%。斜线前为门清翻值，后为副露翻值。`,
 roleTable(0,30)+q('移除均损为去掉该役后每手平均少得的点数。若失去唯一的起和役，支付按 0 计。平和自摸移除平和时补回自摸符。天然役满只列实际结算的役满项目。'));
 section('全部计分项目','天然役满、宝牌与特殊计分',`天然役满合计 ${f(A.natural)} 手，累计役满 ${f(A.kazoe)} 手。天然役满可以复合。表宝、赤宝、里宝均按含有该种宝牌的和牌手数计。`,
 roleTable(30,55)+
 call('两类封顶怎样读','天然役满按实际倍数结算，只扣该项对应的倍数来估算移除均损。累计役满用三倍满作对照。重复对七对子是七对子中的特殊形状，表里没有给它虚设一个可以单独移除的翻值。')+
 q('一般高即一杯口。副露平和形和副露一般高只加符，无独立起和翻。连风雀头 4 符，客风雀头 0 符。'));
 const combo=[ [8,15],[8,29],[8,9],[8,11],[8,21],[15,13],[15,11],[15,27],[10,21],[10,29],[10,11],[25,21],[25,22],[25,9],[39,37],[39,38],[40,37],[49,50],[49,9],[50,9] ];
 const cross=rows('复合关系');
 const matrixRows=combo.map(([j,k])=>{
  const z=cross.find(t=>t[0]===R[j]&&t[1]===R[k]);const a=matrix[j][k+1];
  return [R[j],R[k],f(a),percentage(a,roles[j][3],4),percentage(a,roles[k][3],4),num(a*W/(roles[j][3]*roles[k][3]),3),z?f(z[8]):'—'];
 });
 section('役种复合','同一对役，换个方向看',`如果已经和出甲，再看其中有乙的比例，分母是甲的次数。反过来则以乙的次数为分母。这两个比例通常并不相同。`,
 t('甲 乙 同现手数 甲中含乙 乙中含甲 提升倍数 均点',matrixRows,'tight')+
 call('两仪和与两般高',`两项同现 ${f(matrix[8][16])} 手。在两仪和中，两般高占 ${percentage(matrix[8][16],ly[3],3)}。换个方向看，已和出的两般高里有 ${percentage(matrix[8][16],ry[3],3)} 也符合两仪和。`)+
 H('为什么稀有役更容易出现惊人的倍数')+
 p('提升倍数等于实际同现次数除以两项独立时的预期同现次数。若某一项本身极罕见，预期同现数可能小于 1，偶然的一次复合就会得出很大倍数。判断时应先看同现手数。')+
 q('未观察到不代表规则禁止。完整复合矩阵保留零次数，非零组合的双向条件率与相关系数另见复合关系表。'));
 const share=data=>t('档位 手数 占比 平均打点 自摸占比 副露占比 平均巡目',data.map(r=>[r[0],f(r[1]),pct(r[2],r[2]<.01?5:3),f(r[3]),pct(r[4]),pct(r[5]),num(r[6])]),'tight');
 section('符数与点数','进位后，最常见的是几符？',`按符翻结算的和牌共 ${f(K)} 手，平均 ${num(I.avgFu,2)} 符。七对子固定 25 符。天和、四暗刻等按役满支付的牌不纳入这张符数表。`,
 H('进位后符数')+share(fn.map(r=>[r[0]+' 符',...r.slice(1)]))+
 H('满贯与役满分布')+share(limit)+
 q('上表只统计按符翻计分的牌，下表包含所有和牌。打点按照支付方逐一进位，不含本场与供托。双倍或复合役满按最终总倍数归类，每手只占一行。')+
 call('两种分母',`全部和牌中，达到满贯或更高的有 ${percentage(W-limit[0][1],W)}。按符翻结算的牌中，70 符以上有 ${percentage(I.fu70,K,4)}，100 符以上有 ${percentage(I.fu100,K,5)}。`));
 section('加符与附翻','增加一翻，可能不多拿一分',`副露平和形和副露一般高各加 10 符。达到 4 牌翻，即连底 6 翻后，70 至 90 符附一翻，100 符起附二翻。这两档按进位后的符数判断。`,
 nums([['获得附翻',f(bonuses[6][1]),'手'],['实际增加支付',f(bonuses[6][3]),'手'],['加点比例',pct(bonuses[6][4])]])+
 t('机制 获得手数 增加支付 加点比例 每手增点 推至累计役满',bonuses.map(x=>[x[0],f(x[1]),f(x[3]),pct(x[4]),f(x[5]),f(x[9])]),'smalltable',i=>i===3||i===6)+
 q('每手增点以获得该机制的所有和牌为分母，包含支付不变的和牌。两项同时加符与至少一项加符均按去掉全部相应加符重算。各行不可直接相加。')+
 H('看一个不加点的例子')+
 p('牌翻 4 翻、进位后 70 符，连底 6 翻，原本已经达到满贯。附一翻后变成 7 翻，仍是满贯。同样是 70 符，若牌翻为 5 翻，则从连底 7 翻增到 8 翻，跨入跳满。')+
 call('机制的实际落点',`在获得 70 至 90 符附一翻的和牌中，${pct(bonuses[4][4])} 因此多得点。100 符以上附二翻的和牌中，这个比例是 ${pct(bonuses[5][4])}。两档合计将 ${f(bonuses[6][9])} 手推至累计役满。`,true)+
 H('副露加符更常改变实际支付')+
 p(`副露加符的 ${f(bonuses[3][1])} 手中，有 ${f(bonuses[3][3])} 手实际增加支付。以每万局计，副露加符增加 ${f(bonuses[3][10])} 点，高符附翻增加 ${f(bonuses[6][10])} 点。两者可能在同一手发生。`));


 const intervals=rows('立直巡目细分'),rp=rich[0],ba=bank[0];
 const rankValue=q=>[q[0],pct(q[34]),sign(q[35]),sign(q[3],2),num(q[6],3),pct(q[7]),pct(q[11]),pct(q[12]),pct(q[13])];
 section('十战联赛','按十战净素点确定冠军',`${f(I.groups)} 组十战，每组由相同的四个程序打满 10 个半庄。组冠军按终局净素点之和评定。每个程序共打 ${f(ordered[0][1])} 个半庄，参与 ${f(ordered[0][36])} 组。平分时按人数分摊冠军。`,
 t('程序 夺组率 场均净点 场均PT 均顺 一位率 连对率 和牌率 放铳率',ordered.map(rankValue),'micro',i=>i<3)+
 call('和牌与争先是两个目标',`${best[0]} 的十战夺组率为 ${pct(best[34])}，平均每半庄净素点 ${sign(best[35])} 点。按场均 PT 比较，${bestPT[0]} 最高，为 ${sign(bestPT[3],2)} PT。`)+
 q('场均净点以 25,000 点为原点。PT 以 30,000 点为返还点，头名赏 20 PT，顺位点依次为 +20、+10、−10、−20 PT。每个半庄的净素点与 PT 均独立核对零和。'));
 const tier=rows('分档明细');
 section('分档比较','不同打法，做出的役也不同',`24 个程序按训练时的分组归入八档，每档三人。相同程序延续同一策略。这里按原档位呈现，避免用本次胜率重新分组。`,
 H('按自身档位')+
 t('档位 夺组率 场均净点 场均PT 均顺 一位率 连对率 和牌率 放铳率',batches.map(rankValue),'tight')+
 H('同一档的全部和牌中，以下各役占多少？')+
 t('档位 两仪和 两般高 混老头 三色同刻 平和 七对子 三杠子',batches.map((row,i)=>[row[0],...[8,15,10,25,13,29,39].map(j=>pct(tier.find(x=>x[0]===R[j]&&x[1]===i+1)[4],j===39?5:4))]),'micro')+
 H('换到不同强度的牌桌')+
 t('另三家平均档位 两仪和 两般高 混老头 三色同刻 平和 七对子',Array.from({length:4},(_,i)=>[['1 至不足 3','3 至不足 5','5 至不足 7','7 至 8'][i],...[8,15,10,25,13,29].map(j=>pct(rows('对手强度')[j*4+i][4],4))]),'tight')+
 q('第一张表的夺组率按出战席次统计。后两张表按和牌手数求占比，分别用本档赢家的和牌手数和该对手环境下的和牌手数作分母。相同席次不保证相同局数，连庄也会改变样本量。'));
 section('立直与巡目','平均第几巡立直？',`全体程序共成功立直 ${f(A.ri)} 次，平均第 ${num(rp[7])} 巡宣言。平均和牌巡目为 ${num(I.turn)}。立直后和牌率 ${pct(rp[6])}，立直后的自摸率 ${pct(rp[22])}。`,
 nums([['立直率',pct(rp[3])],['宣言牌放铳率',pct(rp[4])],['立直后放铳率',pct(rp[5])]])+
 H('不同巡目成立立直之后')+
 t('第几巡 成立次数 占比 和牌率 自摸率 放铳率 流局率 净期望 活墙张数',intervals.slice(0,20).map(v=>[v[0],f(v[1]),pct(v[2],2),pct(v[3]),pct(v[4]),pct(v[5]),pct(v[6]),sign(v[7]),num(v[9])]),'micro')+
 q('表列前 20 巡。活墙张数是立直时牌山里仍能摸到的和张数。宣言牌已被荣和的立直不会成立。晚巡立直的净额同时受流局与供托影响。')+
 call('先看分母，再看一发和里宝',`成立立直后有 ${pct(rp[12])} 最终一发和牌。只看立直成功和牌的手数，一发占 ${pct(rp[13])}，命中至少一张里宝占 ${pct(rp[14])}。立直和牌平均获得 ${num(rp[15],3)} 枚里宝。`));
 section('各家立直','先制、追立和净回报',`每次成立立直平均收入 ${f(rp[24])} 点，支出 ${f(rp[25])} 点，净收支 ${sign(rp[26])} 点。所有数字保留未和牌、流局或放铳的立直。`,
 t('程序 立直率 立直巡 先制率 被追率 一发率 里宝率 流局率 净收支',rich.slice(1,25).map(r=>[r[0],pct(r[3]),num(r[7]),pct(r[8]),pct(r[9]),pct(r[12]),pct(r[14]),pct(r[11]),sign(r[26])]),'micro')+
 H('立直时还剩多少枚和张？')+
 p(`平均能听 ${num(rp[17])} 种牌，按自家可见信息还有 ${num(rp[18])} 枚未见，其中真正留在活墙里的平均为 ${num(rp[19])} 枚。零活张率 ${pct(rp[21])}，振听立直率 ${pct(rp[16])}。`)+
 q('先制是本局最先成立的立直。被追分母为自己的全部成立立直。程序遇到合法和牌即接受，因此见逃率为零。无役成形和振听不算主动见逃。'));
 section('连庄与收支','庄家能坐多久？',`每次坐庄，从第一局到庄家轮换算一段。全赛程共 ${f(ba[1])} 个庄段，每段平均打 ${num(ba[6],3)} 局，其中 ${num(ba[5],3)} 局是连庄追加局。最长连庄 ${ba[7]} 次。`,
 t('程序 连庄率 段均追加 最长 庄和率 庄局净收 被炸率 副露后和率 支出/收入',bank.slice(1,25).map(r=>[r[0],pct(r[4]),num(r[5],3),r[7],pct(r[8]),sign(r[9]),pct(r[10]),pct(r[12]),num(r[20],3)]),'micro')+
 call('计数时，把本场与连续坐庄分清',`连庄率按所有庄局计算，本次为 ${pct(ba[4])}。荒牌流局可能追加本场但不连庄。庄家被闲家自摸的比例为 ${pct(ba[10])}，被自摸时平均净损 ${f(ba[11])} 点。`)+
 q('庄局净收为每局平均实际收支，包括本场与供托。支出收入比按同一程序全部参局的负收支绝对值合计除以正收支合计。收入份额与放铳份额见收支来源表。'));
 const allTurns=det.map(x=>x[9]);const spread=det.map(v=>v[22]),median=arr=>{const a=arr.slice().sort((x,y)=>x-y);return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2};
 const nPages=Math.ceil(det.length/27),count=Math.ceil(det.length/nPages);
 for(let a=0;a<nPages;a++){
  const subset=det.slice(a*count,(a+1)*count);
  section('六役同和 · 逐例索引',`每一次命中　${a+1} / ${nPages}`,`第 ${a*count+1} 至 ${a*count+subset.length} 例。点击局号可进入对应的实战回放。和牌巡目从第 ${Math.min(...allTurns)} 至 ${Math.max(...allTurns)} 巡，中位数为 ${median(allTurns)} 巡。`,
  t('序号 局号 程序 座风 雀头 自摸 宣言巡 和牌巡 牌翻 打点',subset.map((r,i)=>[a*count+i+1,link(r[0]),r[3].split(' ')[0],r[5],r[6],r[7],r[8],r[9],r[15],f(r[18])]),'tight')+
  q('所有牌例均按 20 符平和自摸计分。牌翻含宝牌，不含两翻底。网页可切到四杠子、只差平和及只差自摸的对照牌局。打印版可在牌谱页面按局号查找。'));
 }
 section('口径与复核','从这份报告回到原始牌局',`统计覆盖 ${f(I.end)} 轮、${f(I.matches)} 个完整半庄。修正客风雀头后，前 ${prefix.rounds} 轮的累计数字和 ${prefix.records} 条历史牌例逐一核对，首例六役对应第 ${f(example.match)} 个半庄。`,
 H('按问题选择材料')+
 t('想核对的内容 对应文件或页面',[
 ['实测命中与区间','概率估计、分段进度、前后两段'],
 ['六役如何计入','六役口径对照、六役逐例、六役按翻数'],
 ['实际摸牌机会','全部机会明细、分轮原数、opportunities.tsv'],
 ['役种和复合','役种总览、分档明细、复合矩阵、复合关系'],
 ['符、翻与每手支付','进位前符数、符翻组合、打点、加符附翻'],
 ['每个程序的表现','程序战绩、立直统计、连庄与攻守、组合成绩'],
 ['按局号回到牌桌','精选回放、稀有和牌索引与离线牌谱库']
 ],'smalltable')+
 H('逐局核对的口径')+
 p(`共 ${f(A.single)} 局由一人和牌，${f(A.duo)} 局两家和，${f(A.triple)} 局三家和，${f(A.exhaustive)} 局荒牌流局。和牌手数按赢家分别计。每局结束时核对四家点数和供托，每个半庄核对终局净素点与 PT。`)+
 H('如何看牌谱')+
 p(`全部六役和四杠子的回放由程序逐步核对和张、翻符、基本点与四家结算。另存 ${f(A.rareSeats)} 条稀有和牌记录，覆盖天然役满、累计役满、两仪和及三役同和。同一位赢家在一局内满足多项时只存一次。`)+
 call('什么仍然不确定','程序使用固定的伪随机序列，座次、打法与策略池有限。不同手牌之间可能相关，尤其是同一半庄内的连续局。区间只描述当前模拟条件下的抽样波动。规则变化还可能改变做牌意愿，需要另作对照。',true)+
 q(`<a href="${site}/league.html" class="indexLink">两仪立直 · 交互报告</a>　　 <a href="${site}/replay.html" class="indexLink">六役同和与四杠子精选回放</a>`));
 host.innerHTML=pages.map(({section,title,body},i)=>`<section data-page-title="${esc(title)}" class="leaf ${i?'':'jacket'}"><div class="running">${i?'<span>两仪立直　/　联赛研究</span>':`<span class="logo">${icon}两仪立直　联赛研究</span>`}<span>${section}</span></div><div class="article">${body}</div><div class="folio"><span>${i?f(N)+' 局　·　'+f(W)+' 手和牌':'两仪立直规则　/　客风雀头 0 符'}</span><strong>${String(i+1).padStart(2,'0')}　/　${pages.length}</strong></div></section>`).join('');
}
