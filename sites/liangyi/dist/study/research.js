import {icon,fmt,pct,scoreText} from './visuals.js';
import {SAMPLE_COUNT,PILOT_COUNT} from './analysis.js';
let pending;
export function benchmarks(){
  return pending??=fetch(new URL('./results.json',import.meta.url)).then(r=>{
    if(!r.ok)throw new Error('暂时无法读取实测记录。');
    return r.json();
  }).catch(e=>{pending=null;throw e;});
}

export function methodPage(model=37){
  return `<article class="prose">
    <p class="lead">先看当时有哪些选择，再看换一种走法，到本局结束可能相差多少点。</p>
    <h3>读懂对数差和支持度</h3>
    <p>首选和次选表示策略顺序。推演收支是从决策前到这局结束，平均能赚多少或亏多少，含本场、供托和不听罚符。推演可能发现次选收益更高。</p>
    <p>把所列方案中最高的平均收支减去本项收支，得到落后点数 D。对数差为 log₂(1 + D / 100)，越小越好。支持度为 100 ÷ (1 + D / 100)，用来比较同一步的几个方案。它不表示概率，各项无需相加为 100。</p>
    <div class="scroller"><table><thead><tr><th>落后点数</th><th>对数差</th><th>支持度</th></tr></thead><tbody>
      <tr><td>0</td><td>0.000</td><td>100.00</td></tr><tr><td>10</td><td>0.138</td><td>90.91</td></tr>
      <tr><td>100</td><td>1.000</td><td>50.00</td></tr><tr><td>300</td><td>2.000</td><td>25.00</td></tr>
      <tr><td>1,500</td><td>4.000</td><td>6.25</td></tr></tbody></table></div>
    <h3>怎样选出对照方案</h3>
    <p>普通切牌保留 ${model} 号原策略的首选、次选和实战。展开可看各候选的策略对数差，即 log₂(1 + 原策略分差)，单位仅适用于本次策略排序。另将权重上下扰动 12% 共 64 次，显示获得首选的票数。即便都得到零票，仍可比较策略分差。</p>
    <p>面对舍牌，分别比较合法的吃法、碰法、大明杠、荣和与放过。吃碰后由 ${model} 号选出下一打，实际副露后的切牌另评。遇到自摸、暗杠、加杠或九种九牌，比较立即行动与按原策略继续切牌。实战若另选了一打，追加为对照。立直后只有摸切时不计分。</p>
    <p>这些行动先用 ${PILOT_COUNT} 组模拟排序，再换一批样本计分。抢加杠、岭上摸牌、同牌多人和、过手振听和鸣牌优先顺序都参与推演。进张枚数只扣除自己和桌面可见的牌。</p>
    <h3>影响大，也可能难分高下</h3>
    <p>每次决策用 ${fmt(SAMPLE_COUNT)} 组新样本计分。每组随机生成符合可见信息的对手手牌和牌山，再给四个座位各抽一个程序。每席独立抽取，允许重复。本席在指定的第一步之后也交给抽到的程序。同一组内所有路线共用这四个程序和同一副牌山。</p>
    <p>抽取范围是 37 号第七批 382 个候选中千场独占一位次数最高的 8 个，同分看场均 PT。入池编号为 381、115、352、312、48、230、141、272。选拔成绩受运气影响，无法证明这 8 个程序长期最强。</p>
    <p>策略偏好与推演收支可以不同。首选减次选的点差旁，± 表示 1.96 倍配对标准误。区间跨过零时，当前样本还难以分清哪种更赚。区间只衡量抽样误差，不涵盖对未知手牌和打法的假设。</p>
    <p>把每组两种走法的收支差取绝对值再平均，得到平均绝对点差。取所有方案对中最大的值 A。影响分为 100 × A² ÷ (A² + 3,000²)。1,000 点对应 10 分，3,000 点对应 50 分，9,000 点对应 90 分。小差异保留在低分段，原始点数始终可见。</p>
    <h3>本局评分怎样计算</h3>
    <p>分别计算首选、次选比实战多得的平均点数 d。d 不大于零时记零，正数按 d ÷ [1 + (1.96 × 标准误 ÷ d)²] 折算。取两者中较大的损失。差距越小、抽样误差越大，折算后的扣分越轻。</p>
    <p>每次决策的权重为 1 + 影响分 ÷ 100。用各次损失乘权重，求和后除以权重之和得到 L。影响大本身不会产生损失。</p>
    <div class="formula">本局评分 = 100 ÷ (1 + L ÷ 300)</div>
    <p>100、3,000 和 300 点是三处换算刻度。只用本局有真实选择且推演完整的决策。分数描述这局的表现，不能推断段位、个人习惯或下一局成绩。</p>
    <h3>推演能知道什么</h3>
    <p>只输入本席手牌、公开动作和当时的合法选项。对手的手牌按副露数、巡数及模拟的向听分布抽样，立直家要求已听。原始牌山、他家暗手和之后的动作不会输入引擎。估计会受抽样模型和后续打法影响。个人牌谱和推演结果保存在当前浏览器。</p>
    <p>旧模拟牌谱只记录生效的鸣牌。能荣和时按原程序和牌，其他未生效的响应按放过还原。若多人同时响应，未生效的意图可能无法确定。个人复盘采用当时记录的操作。</p>
    <h3>操作</h3>
    <p>点击桌面前进一步，拖动进度条定位。← → 单步，↑ ↓ 切换决策，空格播放或暂停，Home 和 End 跳到首尾，A 收起分析栏。</p>
  </article>`;
}
const tabs=tab=>`<nav class="switcher"><button data-training="line" aria-pressed="${tab==='line'}">五轮训练</button><button data-training="tests" aria-pressed="${tab==='tests'}">37 名 AI 同题试打</button></nav>`;
function interval(n,total){
  const p=n/total,z=1.96,den=1+z*z/total;
  const c=(p+z*z/(2*total))/den,h=z*Math.sqrt(p*(1-p)/total+z*z/(4*total*total))/den;
  return pct(c-h)+' 至 '+pct(c+h);
}
function precisionReport(review) {
  if(!review?.stability)return '';
  const {first1024,half4096,medianSE1024,medianSE8192}=review.stability;
  const display=value=>value.toLocaleString('zh-CN',{maximumFractionDigits:1});
  const column=(label,d)=>`<tr><td>${label} 组</td><td>${fmt(d.same)}</td><td>${fmt(d.tied)}</td><td>${fmt(d.opposite)} · ${pct(d.opposite/review.distinct)}</td></tr>`;
  return `<details class="details study-measures">
    <summary>换批样本，收支排序有多稳定？ ${icon('down')}</summary>
    <p>在 ${fmt(review.distinct)} 个不同局面中固定首选和次选。每种样本量分两批推演，比较两次平均收支差的方向。</p>
    <div class="scroller"><table><thead><tr><th>每批</th><th>同向</th><th>有平手</th><th>排序反转</th></tr></thead><tbody>${column('1,024',first1024)}${column('4,096',half4096)}</tbody></table></div>
    <p>用前 1,024 组时，配对标准误的中位数是 ${display(medianSE1024)} 点。用全部 8,192 组时为 ${display(medianSE8192)} 点。表格两行使用了部分相同的样本。排序反转表示抽样有波动，不能由此判断选手打错。</p>
    <h3>四席从哪些程序中抽取</h3>
    <p>每组四次独立抽取，允许同一程序占多个席位。本席按指定动作走完第一步后也使用抽到的程序。下表仅列选拔成绩。</p>
    <div class="scroller"><table><thead><tr><th>第七批编号</th><th>千场一位</th><th>场均 PT</th></tr></thead><tbody>${review.pool.map(p=>`<tr><td>${p.no}</td><td>${p.first}</td><td>${p.pt.toFixed(2)}</td></tr>`).join('')}</tbody></table></div>
  </details>`;
}
export function trainingPage(data,tab,deal=1) {
  if (tab==='tests') {
    if (!Number.isInteger(deal)||deal<1||deal>data.deals)deal=1;
    return tabs(tab)+`<article class="prose">
      <p>原始同题对局中，每名 AI 各打 ${data.matchCount} 个半庄，对手固定为 22、23、24 号。轮换座次，使用相同的起始牌山。同号对手由独立席位运行。</p>
      <p>从前 ${data.deals} 场各取第一局。每组 37 家起手相同，现在按第七批随机四席复盘，只评该局的可选行动。其余两栏是 ${data.matchCount} 场成绩，不参与本局评分。</p>
      ${data.review?.partial?`<p><strong>阶段统计 · ${fmt(data.review.distinct)} / ${fmt(data.review.planned)} 个局面</strong><br>已算完 ${fmt(data.review.hands)} / ${fmt(data.review.plannedHands)} 局。每个纳入统计的局面都有 ${fmt(data.paired)} 组正式推演。当前覆盖的是先算完的局面，整局评分待全部决策算完后公布。点「回看」可在本机继续推演。</p>`:''}
      ${precisionReport(data.review)}
      <div class="choose-deal"><label for="deal">共同开局</label><select id="deal">${Array.from({length:data.deals},(_,j)=>`<option value="${j+1}" ${deal===j+1?'selected':''}>第 ${j+1} 组</option>`).join('')}</select>
      <span>${fmt(data.decisions)} 手已评</span></div>
      <div class="scroller"><table><thead><tr><th>选手</th><th>本局分</th><th>决策数</th><th>独占一位</th><th>场均 PT</th><th>牌谱</th></tr></thead><tbody>${data.tests.map(t=>{
        const c=t.cases[deal-1];
        return `<tr><td>${t.id} 号</td><td>${c.pending?'待补齐':c.score==null?'—':scoreText(c)}</td><td>${c.pending?c.decisions+' / '+(c.decisions+c.pending):c.decisions}</td><td>${t.first}</td><td>${t.pt.toFixed(2)}</td><td><button data-kind="ai" data-deal="${deal}" data-key="${t.id}" aria-label="回看 ${t.id} 号">回看 ${icon('diagonal')}</button></td></tr>`;
      }).join('')}</tbody></table></div>
    </article>`;
  }
  const last=data.line.at(-1);
  const d=data.development;
  const q=data.qualification;
  if (!q) return tabs(tab)+'<article class="prose"><p>选拔尚在进行，定版后再公布独立复测。</p></article>';
  const n=q.estimateCount,long=q.estimate;
  const checked=data.seedAudit;
  const countFirst=s=>fmt(s.first)+'／'+fmt(s.count);
  const auditCount=data.line.slice(0,-1).filter(r=>r.blind>=350).length;
  const delta=f=>(f>0?'+':'')+(100*f).toFixed(2);
  const paired=old=>`${delta(old.pairedDifference)} 个百分点，约 95% 区间为 ${delta(old.pairedDifference-1.96*old.pairedSE)} 至 ${delta(old.pairedDifference+1.96*old.pairedSE)}`;
  return tabs(tab)+`<article class="prose">
    <section class="research-head"><h3>${last.id} 号 · 对阵 ${last.refs.join('、')} 号</h3><div>
    <div><strong>${last.first}</strong><span>选拔千场一位</span></div><div><strong>${last.blind}</strong><span>复测千场一位</span></div>
    <div><strong>${(100*long.first/n).toFixed(2)}%</strong><span>万场独占一位率</span></div></div></section>
    <p class="lead">定版后另打 ${fmt(n)} 个半庄，独占一位 ${fmt(long.first)} 次，场均 ${long.pt.toFixed(2)} PT，平均顺位 ${long.rank.toFixed(3)}。</p>
    <p>万场一位率的 95% 参考区间约为 ${interval(long.first,n)}。只统计独占一位，并列头名不计。每场轮换座次，负分继续打到半庄结束。</p>
    <p class="warning">37 号重训时共试了 ${fmt(q.count)} 版，每版先锁定参数，再各打 1,000 场新牌。首个达到 350 次的候选入选。多次筛选会抬高入选成绩，估计实力请以定版后的万场对照为主。</p>
    <h3>换上同一批牌，重训有多大变化</h3>
    <p>以下是原始训练对照，三版 37 号各自迎战相同的 34、35、36 号。现在的复盘另从第七批抽取四席。对应场次的起始牌山、座次与起庄相同，之后的鸣牌、和牌与连庄由实际选择决定。</p>
    <div class="scroller"><table><thead><tr><th>版本</th><th>独占一位</th><th>一位率</th><th>场均 PT</th><th>平均顺位</th></tr></thead>
    <tbody>${[...q.previous,long].map((t,i)=>`<tr class="${i===2?'split':''}"><td>${['初版','二版','复盘用定版'][i]}</td><td>${fmt(t.first)}</td><td>${(t.first*100/n).toFixed(2)}%</td><td>${t.pt.toFixed(2)}</td><td>${t.rank.toFixed(3)}</td></tr>`).join('')}</tbody></table></div>
    <p>逐场配对比较，定版相对初版的一位率变化为 ${paired(q.previous[0])}。相对二版为 ${paired(q.previous[1])}。这些区间只反映抽样波动，对手和规则固定。</p>
    ${checked?`<p>定版的三组牌山互不重合。与其他候选比较，选拔、千场复测和万场对照各有 ${checked.challenge.overlap.length}、${checked.audit.overlap.length}、${checked.estimate.overlap.length} 个起始种子偶然重复。剔除后，独占一位分别为 ${countFirst(checked.challenge)}、${countFirst(checked.audit)} 和 ${countFirst(checked.estimate)}。</p>`:''}
    <h3>五轮传承与独立复测</h3>
    <p>前四轮每组 3 名，每名继承上一组同列选手的权重，对战上一组全员。第五轮由 37 号单独挑战第四组。选拔和复测每栏各为 1,000 场的独占一位次数。</p>
    <div class="scroller"><table><thead><tr><th>选手</th><th>上一轮对手</th><th>选拔</th><th>独立复测</th><th>复测 PT</th></tr></thead>
    <tbody>${data.line.map((t,i)=>`<tr class="${i%3===0?'split':''}"><td>${t.id} 号</td><td>${t.refs.join(' · ')}</td><td>${t.first}</td><td><strong>${t.blind}</strong></td><td>${t.blindPT.toFixed(2)}</td></tr>`).join('')}</tbody></table></div>
    <p>25 至 36 号在各自的固定牌山上反复选拔。独立复测达到 350 次的有 ${auditCount} 名。37 号的选拔改成每个候选单独使用新牌山，千场复测和万场对照也另用新牌。</p>
    <h3>37 号重训记录</h3>
    ${d?`<p>初版与二版在原选拔中均为 350 次，独立千场为 ${d.initial} 和 ${d.extra} 次。重训加入对放铳代价与切牌后收支的估计，还从相同局面分别打出两种牌，学习它们的局末收支差。</p>`:''}
    <div class="scroller"><table><thead><tr><th>批次</th><th>候选数</th><th>平均一位率</th><th>千场最高</th><th>场均 PT</th></tr></thead>
    <tbody>${q.series.map(t=>`<tr><td>第 ${t.stage} 批</td><td>${fmt(t.n)}</td><td>${pct(t.first/t.matches)}</td><td>${t.max}</td><td>${t.pt.toFixed(2)}</td></tr>`).join('')}</tbody></table></div>
    <p>下载包包含全部候选参数及成绩、入选版和复测的逐场记录、同题决策与评分，以及可复算的引擎。选拔、复测、同题试打三类数据分开保存。</p>
    <a class="download" href="./study/evidence.zip" download>下载记录与复现代码 ${icon('arrow')}</a>
  </article>`;
}
