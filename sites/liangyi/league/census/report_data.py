"""Generate every statistical table from the per-round census, with explicit denominators."""
from rates import *
from snapshot import save_snapshot,read_snapshot
from rare_archive import names_from_defs
import argparse, itertools, io, zipfile, hashlib
from collections import Counter
names=names_from_defs()
models=sum([json.loads((HOME.parent/f'g{g}.json').read_text()) for g in range(1,9)],[])
P=['全体']+[f"{m['id']:02} {m['name']}" for m in models]
assert [m['id'] for m in models]==list(range(1,25))
DEFS=['1','2','1','1','1','1','1','1','4 / 3','1','3','3 / 2','6 / 5','1','1','4 / 3','1','1','1','1','1','2','2','2','2 / 1','3','2 / 1','2 / 1','3 / 2','2']
LIMITS=['未满贯','满贯','跳满','倍满','三倍满','累计役满','一倍役满','双倍或复合役满']
ARENAS=['1 至不足 3','3 至不足 5','5 至不足 7','7 至 8']
WAITS=['单骑','双碰','两面','嵌张','边张','国士单面','国士十三面']
HANDS=[a+b+'局' for a in '东南' for b in '一二三四']
BONUS=['副露平和形','副露一般高','两项同时加符','至少一项加符','70–90 符附一翻','100 符以上附二翻','全部附翻']
def role_label(j):
 if j<30:return '常规役',DEFS[j]
 if j<46:return '天然役满',('双倍' if j in (40,43) else '一倍')
 return [('宝牌','逐张'),('宝牌','逐张'),('宝牌','逐张'),('加符','10 符'),('加符','10 符'),('附翻','1'),('附翻','2'),('封顶','四倍满贯'),('特殊形','七对子内')][j-46]
def numeric(v):
 if isinstance(v,(np.integer,)):return int(v)
 if isinstance(v,(np.floating,)):return float(v)
 raise TypeError(type(v))
def write_json(file,obj):
 file.write_text(json.dumps(obj,ensure_ascii=False,allow_nan=False,separators=(',',':'),default=numeric),encoding='utf8')
def sumrows(rows):
 return dict(zip(rows[0],map(sum,zip(*(r.values() for r in rows)))))
def uncode(i):return 25 if i==1 else i*10
def add_roles(z,out):
 N=z.total['hands'];K=z.total['wins']
 roles=z.all('roles');lobby=z.all('rivals');actors=z.all('player')
 occ=z.all('specific');env=z.all('opponents')
 freq=[];tiers=[];details=[];oop=[];whole=[];actorRole=[];pull=[]
 bands=[sumrows(actors[i:i+3]) for i in range(0,24,3)]
 human=['全体']+P[1:]+[f'第{i+1}档' for i in range(8)]
 view={t:[] for t in human}
 byfu=z.all('withFu');cross=z.all('pairings')
 counts=[r['n'] for r in roles];matrix=[[0]*55 for _ in names];pairs=[]
 for j,(r,name) in enumerate(zip(roles,names)):
  n=r['n'];loss=div(r['loss'],n,3) if j!=54 else None
  # The ordinary and natural-yakuman categories are distinct settlement bases.
  act=(j<30 or 46<=j<=54)
  # Wilson score interval for an individual share among all winning hands.
  zcrit=1.959963984540054;u=n/K;den=1+zcrit*zcrit/K
  mid=(u+zcrit*zcrit/(2*K))/den
  shift=zcrit*math.sqrt((u*(1-u)+zcrit*zcrit/(4*K))/K)/den
  low,high=max(0.,mid-shift),min(1.,mid+shift)
  vals=[name,*role_label(j),n,pct(n,K,9),div(n*10000,N,7),div(r['points'],n,2),loss,pct(r['payChanged'],n) if j!=54 else None,n-r['open'],r['open'],pct(r['tsumo'],n),div(r['turn'],n,3),div(r['fu'],n,2) if act else None,div(r['han'],n,3) if act else None,r['onlyRole'] if j<46 else None,round(low*100,10),round(high*100,10),div(r['oneLess'],n,3) if j in (8,10,15,25) else None,pct(r['ri'],n),pct(r['dealers'],n),pct(r['mangan'],n),pct(r['kazoe'],n),pct(r['omHits'],n) if act else None,pct(r['akHits'],n) if act else None,pct(r['urHits'],n) if act else None,div(r['loss']*10000,N,3) if j!=54 else None]
  freq.append(vals)
  if j in (8,10,15,25):
   pull.append([name,DEFS[j],n,div(r['points'],n,2),div(r['oneLess'],n,2),div(r['points']-r['oneLess'],n,2),pct(r['oneLess'],r['points'],3),r['oneLess'],div(r['oneLess']*10000,N,2)])
  view[human[0]].append(n)
  for i in range(24):
   a=occ[j*24+i];b=actors[i];t=a['n'];view[P[i+1]].append(t)
   actorRole.append([P[i+1],1+i//3,name,t,b['won'],b['hands'],pct(t,b['won'],8),div(t*10000,b['hands'],7),div(a['points'],t,2),div(a['loss'],t,2) if j!=54 else None,a['open'],a['tsumo']])
  tier=[name]
  for i in range(8):
   a=sumrows(occ[j*24+i*3:j*24+i*3+3]);b=bands[i];t=a['n']
   share=pct(t,b['won'],9);tier.append(share);view[f'第{i+1}档'].append(t)
   details.append([name,i+1,t,b['won'],share,div(t*10000,b['hands'],7),div(a['points'],t,2),div(a['loss'],t,2) if j!=54 else None,a['open'],a['tsumo'],b['hands']])
  tiers.append(tier)
  for i,title in enumerate(ARENAS):
   a=env[j*4+i];den=lobby[i]['n'];t=a['n']
   oop.append([name,title,t,den,pct(t,den,9),div(a['points'],t,2),div(a['turn'],t,3),pct(a['open'],t),pct(a['tsumo'],t)])
  for i in range(20):
   a=byfu[j*20+i];t=a['n']
   if t:whole.append([name,uncode(i),t,pct(t,n),pct(t,z.row('fu',uncode(i))['n'],8),div(a['points'],t,2),pct(a['tsumo'],t),pct(a['open'],t)])
  for i in range(j,55):
   a=cross[j*55+i];t=a['n'];matrix[j][i]=matrix[i][j]=t
   if i==j or not t:continue
   b=counts[i]
   lift=div(t*K,n*b,5)
   den=n*b*(K-n)*(K-b)
   phi=div(t*K-n*b,math.sqrt(den),7) if den else None
   for m,p in [(j,i),(i,j)]:
    pairs.append([names[m],names[p],t,pct(t,counts[m],8),pct(t,counts[p],8),lift,counts[m],counts[p],div(a['points'],t,2),pct(a['open'],t),pct(a['tsumo'],t),div(a['turn'],t,3),phi])
 out('役种总览','项目 性质 门清/副露翻值 次数 和牌占比% 每万局次数 平均打点 移除平均损失 改变打点% 门清次数 副露次数 自摸占比% 平均巡目 平均符 平均牌翻 单独成立次数 占比下界% 占比上界% 降一翻均损 立直占比% 庄家占比% 满贯以上% 累计役满% 有表宝% 有赤宝% 有里宝% 每万局移除损失',freq)
 out('降一翻试算','项目 现行翻值 和牌手数 现行均点 降一翻均损 降后均点 减幅% 合计少计 每万局少计',pull)
 out('分档达成','项目 '+' '.join(f'第{i+1}档%' for i in range(8)),tiers)
 out('分档明细','项目 自身档位 次数 该档和牌手数 和牌占比% 每万参局次数 平均打点 移除平均损失 副露手数 自摸手数 该档参局数',details)
 out('对手强度','项目 另三家平均档位 次数 该环境和牌数 占比% 平均打点 平均巡目 副露占比% 自摸占比%',oop)
 out('各家役种次数','程序 '+' '.join(names),[[k,*a] for k,a in view.items()])
 out('各家役种效率','程序 档位 项目 次数 本人和牌手数 参局数 和牌占比% 每万参局次数 平均打点 移除平均损失 副露手数 自摸手数',actorRole)
 out('役种与符数','项目 符数 同现手数 占该项% 占该符数% 平均打点 自摸占比% 副露占比%',whole)
 out('复合矩阵','项目 '+' '.join(names),[[name,*matrix[j]] for j,name in enumerate(names)])
 out('复合关系','已达成 同时达成 同现次数 条件率% 反向条件率% 提升倍数 前者次数 后者次数 平均打点 副露占比% 自摸占比% 平均巡目 φ相关系数',sorted(pairs,key=lambda x:-x[2]))
 return freq

def add_distributions(z,out):
 K=z.total['wins'];N=z.total['hands'];A=K-z.total['natural']
 def dist(title,key,tag=str,nat=True,first='档值',embed=True):
  arr=z.all(key);n=sum(r['n'] for r in arr)
  def label(i):return tag(i) if callable(tag) else tag[i]
  rows=[]
  for i,q in enumerate(arr):
   t=q['n']
   if not t:continue
   extra=[div(q[k],t,4) if not nat else None for k in ('plus','fu','han')]
   rows.append([label(i),t,pct(t,n,9),div(q['points'],t,2),pct(q['tsumo'],t),pct(q['open'],t),div(q['turn'],t,3),pct(q['ri'],t),*extra,div(t*10000,N,7)])
  if not nat:assert n==A
  out(title,first+' 手数 占比% 平均打点 自摸占比% 副露占比% 平均巡目 立直占比% 平均附翻 平均符 平均牌翻 每万局次数',rows,embed)
 dist('符数','fu',int,False,'进位符')
 dist('进位前符数','raw',int,False,'原符')
 dist('打点','payment',lambda i:i*100,True,'打点')
 dist('翻数','han',int,False,'牌翻')
 dist('含底附翻','allHan',int,False,'总翻')
 dist('和牌巡目','turns',int,True,'和牌巡目')
 dist('听牌形','waitType',WAITS)
 dist('宝牌枚数','doras',int,False,'合计宝牌')
 dist('满贯分布','limits',LIMITS,True,'结算档')
 dist('和牌状态','style',['立直','默听','副露'],True,'和牌时')
 dist('符翻组合','fuHan',lambda i:f'{uncode(i//64)} 符 · {i%64} 翻',False,'进位符与牌翻')
 dist('开杠数','kans',int,True,'和牌者开杠数')
 dist('役满倍数','multiplier',lambda i:(str(i)+' 倍') if i else '非天然役满')
 dist('局别','byRound',HANDS)
 dist('座风','seatWinds',list('东南西北'))
 dist('立直和里宝','ura_byri',int,True,'里宝枚数')
 dist('立直至和牌','winsAfterRi',int,True,'巡目差')
 dist('全桌立直与和牌','riChoice',int,True,'成立立直人数')
 dist('庄闲满贯分布','dealerLimit',lambda i:('庄家' if i>=12 else '闲家')+' · '+LIMITS[i%12])
 extra=[]
 for tag,r in zip(BONUS,z.all('extra')):
  n=r['n'];extra.append([tag,n,pct(n,K,8),r['increased'],pct(r['increased'],n),div(r['delta'],n,3),r['delta'],div(r['points'],n,2),r['toMangan'],r['toKazoe'],div(r['delta']*10000,N,2)])
 out('加符附翻','机制 达成数 占和牌% 加点手数 加点占比% 每手增加 合计增加 当前均点 推至满贯 推至累计役满 每万局增加',extra)
 env=[]
 for i,r in enumerate(z.all('wonByOpp')):
  n=r['n'];den=z.row('offered',i//4)['n'];denOpp=z.row('rivals',i%4)['n']
  env.append([1+i//4,ARENAS[i%4],n,pct(n,den),pct(n,denOpp),div(r['points'],n,2),pct(r['ri'],n),pct(r['open'],n),pct(r['tsumo'],n),div(r['turn'],n,3)])
 out('交叉档位','自身档位 另三家平均档位 和牌手数 占该档和牌% 占该环境和牌% 平均打点 立直占比% 副露占比% 自摸占比% 平均巡目',env)
 table=[];a=z.total
 for i,r in enumerate(z.all('riWhole')):
  n=r['n']
  if n:table.append([i,n,pct(n,N),r['ri'],pct(r['open'],n),pct(r['tsumo'],n),pct(r['plus'],n),div(r['fu'],n,3)])
 out('全桌立直','立直家数 局数 局数占比% 和牌手数 流局率% 自摸局率% 多家和局率% 终局余墙',table)
 waiting=[]
 for i,r in enumerate(z.all('riTurn')):
  n=r['n']
  if n:waiting.append([i,n,pct(n,a['ri']),pct(r['ri'],n),pct(r['tsumo'],n),pct(r['open'],n),pct(r['plus'],n),div(r['points'],n,2),div(r['turn'],n,3),div(r['fu'],n,3),div(r['han'],n,3)])
 out('立直巡目细分','立直巡目 成立次数 占成立% 和牌率% 自摸率% 放铳率% 流局率% 成立净期望 平均余墙 活墙枚数 未见枚数',waiting)
 kan=[]
 for i,r in enumerate(z.all('selfKan')):
  n=r['n']
  kan.append([i,n,pct(n,4*N,8),r['ri'],pct(r['ri'],n),pct(r['tsumo'],n),pct(r['open'],n),pct(r['turn'],n),pct(r['plus'],n),div(r['points'],n,3)])
 out('开杠与收支','本人杠数 人次 占参局% 和牌手数 和牌率% 自摸率% 副露率% 放铳率% 流局率% 局均收支',kan)
 q=a['kan']-2*a['kan2']-3*a['kan3']-4*a['kan4']
 walls=[N-q-a['kan2']-a['kan3']-a['kan4'],q,a['kan2'],a['kan3'],a['kan4']]
 out('全桌杠数','杠数 局数 占全部局% 每万局次数',[[i,n,pct(n,N,8),div(n*10000,N,6)] for i,n in enumerate(walls)])
 assert sum(i*v for i,v in enumerate(walls))==a['kan'] and min(walls)>=0
 assert a['own4won']==a['seenFour']==kan[4][3]
 assert a['own3won']==kan[3][3]==int(z.a['roles'][39,0])
 return extra

def add_people(z,out):
 profiles=z.all('player');results=z.all('results')
 assert sum(r['riWon'] for r in profiles)==int(z.a['style'][0,0])
 ranks=[];bands=[];ri=[];dealer=[];pt=[];payment=[];unusual=[];checks=[]
 scopes=[('全体',0,24)]+[(P[i+1],i,i+1) for i in range(24)]+[(f'第{i+1}档',3*i,3*i+3) for i in range(8)]
 for title,lo,hi in scopes:
  r=sumrows(profiles[lo:hi]);m=sumrows(results[lo:hi]);n=r['hands'];w=r['won'];d=r['dealt'];mt=m['matches'];u=r['open'];q=r['ri'];rw=r['riWon']
  first,second,third,fourth=[m[name+'12'] for name in ('first','second','third','fourth')]
  assert first+second+third+fourth==mt*12
  assert r['dealer']==r['repeat']+r['starts']
  assert r['delta']==r['inc']-r['cost']
  assert 0<=r['riDeal']<=d and q<=r['decl']
  a=[title,mt,n,div(m['pt120'],120*mt,5),div(m['pt120'],120,4),div(m['end120'],120,3),div(m['rank12'],12*mt,5),*[pct(t,12*mt,5) for t in (first,second,third,fourth,first+second)],pct(w,n),pct(d,n),div(r['points'],w,2),div(r['paid'],d,2),pct(r['tsumo'],w),div(r['turn'],w,3),pct(q,n),pct(u,n),pct(r['exhaustive'],n),div(r['delta'],n,3),div(r['points']-r['paid'],n,3),w,d,pct(w-rw-r['openWon'],w),pct(rw,w),pct(r['openWon'],w),pct(r['exReady'],r['exhaustive']),div(r['points'],n,3),div(r['paid'],n,3),div(r['inc'],n,3),div(r['cost'],n,3),div(m['champ12'],12,4),pct(m['champ12'],m['groups']*12),div(m['end120'],120*mt,3),m['groups'],div(r['points'],mt,3)]
  (bands if hi-lo==3 else ranks).append(a)
  ri.append([title,q,r['decl'],pct(q,n),pct(r['decl']-q,r['decl']),pct(r['riDeal'],q),pct(rw,q),div(r['riTurn'],q,3),pct(r['lead'],q),pct(r['chased'],q),pct(r['leadChased'],r['lead']),pct(r['riEx'],q),pct(r['riIppatsu'],q),pct(r['riIppatsu'],rw),pct(r['riUraHit'],rw),div(r['riUra'],rw,4),pct(r['furiten'],q),div(r['faces'],q,3),div(r['unseen'],q,3),div(r['live'],q,3),div(r['wallri'],q,3),pct(r['deadwait'],q),pct(r['riTsumo'],q),pct(r['riTsumo'],rw),div(r['riIncome'],q,3),div(r['riCost'],q,3),div(r['riIncome']-r['riCost'],q,3),div(r['riPoints'],rw,2),pct(r['missri'],rw+r['missri']),pct(r['miss'],w+r['miss']),r['noYaku'],rw,r['riTsumo'],r['riIppatsu'],r['riUraHit'],r['decl']-q,r['riDeal']])
  st=r['starts'];bk=r['dealer'];re=r['repeat'];u=r['open'];mx=int(z.a['streak'][lo:hi,0].max())
  dealer.append([title,st,bk,re,pct(re,bk),div(re,st,5),div(bk,st,5),mx,pct(r['dealerWon'],bk),div(r['dealerNet'],bk,3),pct(r['hitDealer'],bk),div(r['hitLoss'],r['hitDealer'],3),pct(r['openWon'],u),pct(r['openDeal'],u),pct(r['openEx'],u),div(r['callturn'],u,3),pct(r['didKan'],n),pct(r['riDeal'],d),pct(r['openDeal'],d),pct(m['neg'],mt),div(r['cost'],r['inc'],5),r['dealerWon'],r['hitDealer'],pct(r['exReady'],r['exhaustive'])])
  payment.append([title,n,w,r['points'],r['paid'],r['inc'],r['cost'],r['delta'],pct(r['inc'],sum(t['inc'] for t in profiles)),pct(r['cost'],sum(t['cost'] for t in profiles)),pct(r['paid'],sum(t['paid'] for t in profiles)),pct(r['points'],sum(t['points'] for t in profiles))])
  unusual.append([title,r['natural'],r['kazoe'],r['four'],r['six'],div(r['natural']*10000,n,5),div(r['kazoe']*10000,n,5),div(r['four']*1e8,n,4),div(r['six']*1e8,n,4)])
  if hi-lo==1:
   pt.extend([[title,tag,*z.dist_summary(lo+off)] for tag,off in [('单场 PT',0),('净素点',24)]])
   delta=z.byPlayer[:,lo].astype(float)/120/17710
   se=float(np.std(delta,ddof=1)/math.sqrt(z.end)) if z.end>1 else None
   center=float(delta.mean());low=high=None
   if se is not None:
    rad=float(student.ppf(.975,z.end-1)*se);low=round(center-rad,6);high=round(center+rad,6)
   checks.append([title,round(center,6),round(se,6) if se is not None else None,low,high,round(float(np.min(delta)),5),round(float(np.max(delta)),5),int((delta>0).sum()),z.end])
 head='对象 半庄席次 参局数 场均PT 总PT 终局净素点 均顺 1位率% 2位率% 3位率% 4位率% 连对率% 和牌率% 放铳率% 平均打点 平均铳点 自摸占和% 和牌巡目 立直率% 副露率% 流局率% 局收支 净打点效率 和牌手数 放铳局数 默听占和% 立直占和% 副露占和% 流听率% 打点效率 铳点损失 局均正收 局均支出 夺组折算次数 十战夺组率% 场均净素点 十战组席次 场均和牌总打点'
 out('程序战绩',head,ranks)
 out('八档对比',head,bands)
 out('立直统计','对象 成立次数 宣言次数 立直率% 宣言牌铳率% 立直后铳率% 立直后和率% 平均立直巡目 先制率% 被追率% 先制被追率% 立直流局率% 一发率% 一发占立直和% 里宝命中率% 平均里宝枚数 振听立直率% 平均听种 未见枚数 活墙枚数 立直余墙 零活张率% 立直自摸率% 自摸占立直和% 成立均正收 成立均支出 成立净期望 立直和均点 立直见逃率% 见逃率% 无役成形次数 立直和牌 立直自摸 一发和牌 命中里宝 宣言牌放铳 立直后放铳',ri)
 out('连庄与攻守','对象 庄段 庄局 连庄次数 连庄率% 段均连庄 段均庄局 最长连庄 庄家和率% 庄局收支 被炸率% 被炸均损 副露后和率% 副露后铳率% 副露后流局率% 首鸣巡目 开杠率% 放铳时立直% 放铳时副露% 终局负分率% 支出收入比 庄家和牌次数 庄家被炸次数 流听率%',dealer)
 out('收支来源','对象 参局数 和牌手数 和牌总打点 放铳对应打点 正收合计 支出合计 局净收支 收入份额% 支出份额% 放铳份额% 和牌打点份额%',payment)
 out('各家大牌','对象 天然役满 累计役满 四杠子 六役同和 每万参局天然 每万参局累计 每亿参局四杠子 每亿参局六役',unusual)
 out('半庄分布','程序 指标 均值 标准差 最小 P10 P25 P50 P75 P90 最大',pt)
 out('场均稳定性','程序 场均PT 整轮标准误 95%下界 95%上界 最低轮均值 最高轮均值 正收益轮数 总轮数',checks)
 data=(HOME.parent/'fixtures/models.dat').read_text().splitlines()
 out('训练参数','程序 noise pair near gap center honor dora defense call riichi kan mirror advance outs smart',[[P[int(t.split()[0])],*map(float,t.split()[1:])] for t in data])
 comb=[]
 for i,(a,b) in enumerate(zip(itertools.combinations(range(1,25),4),z.a['groups'])):
  assert b[:4].sum()==b[4:8].sum()==0 and b[8:].sum()==12*z.end
  comb.append([i+1,*a,*(round(int(x)/120,4) for x in b[:8]),*(round(int(x)/12,4) for x in b[8:]),z.end])
 out('组合成绩','组号 甲 乙 丙 丁 甲净素点 乙净素点 丙净素点 丁净素点 甲PT 乙PT 丙PT 丁PT 甲夺冠折算 乙夺冠折算 丙夺冠折算 丁夺冠折算 十战组数',comb,False)
 return ranks,ri,dealer

def describe_targets(z,out):
 hitRows=[];primary=[]
 tiles='万筒索';prior={}
 for r in z.hits:
  mask=r['mask'];nameset=[names[i] for i in range(55) if mask>>i&1]
  kind={'six':'六役同和','four':'四杠子','near':'近似牌例','double':'双立直替代','shape':'三役同和'}[r['type']]
  t=r['tile']//4;tile='东南西北白发中'[t-27] if t>=27 else '一二三四五六七八九'[t%9]+tiles[t//9]
  who=r['id'+str(r['seat'])]
  row=[kind,r['hand'],r['cycle'],r['match'],r['num'],P[who],tile,r['points'],r['fu'] if not r['yak'] else None,r['han'] if not r['yak'] else None,r['yak'], '、'.join(nameset),r['handSeed'],r['seed'],r['first'],*[r['id'+str(i)] for i in range(4)]]
  hitRows.append(row)
  if r['type'] in ('six','four','double'):
   primary.append(row[:12]+[r['hand']-prior.get(kind,0)])
   prior[kind]=r['hand']
 label='组别 局号 轮次 半庄号 局序 和牌程序 和张 打点 符 牌翻 天然倍数 计分项目'
 out('全部目标牌例',label+' 距同类上次局数',primary)
 out('三役与四杠逐手',label+' 牌局种子 半庄种子 起庄座位 甲 乙 丙 丁',hitRows,False)
def details_target(z,out):
 # Join the exact before-draw record to the matching win. There is at most
 # one tsumo winner per hand. The role mask stays a 64-bit integer here.
 draws={q['hand']:q for q in z.offers if q['hit']}
 wins=[x for x in z.hits if x['type']=='six'];n=len(wins)
 assert len(draws)==n
 pay=[];split=[];stages=[];last=0;hands=z.total['hands']
 for r in wins:
  x=draws[r['hand']];m=r['mask'];han=r['han'];wind=x['seatWind'];pair=x['pair']
  assert (m&ROLE)==ROLE and r['fu']==20 and han>=12 and pair!=wind and pair!=x['roundWind']
  assert (wind==27 and r['points'] in (36000,48000)) or (wind!=27 and r['points'] in (24000,32000))
  assert (han>=13)==bool(m&(1<<53))
  assert not m&(1<<47)
  at=x['key'];add=[names[i] for i in range(30) if m&(1<<i) and not (ROLE&(1<<i))]
  pay.append([r['hand'],r['cycle'],r['match'],P[x['actor']],'东南西北'[x['roundWind']-27],'东南西北'[wind-27],'东南西北'[pair-27]*2,'一二三四五六七八九'[at%9]+'万筒索'[at//9],x['declared'],x['turn'],x['wall'],x['remaining'],x['live'],x['ip'],x['furiten'],han,han+2,'累计役满' if han>=13 else '三倍满',r['points'],'、'.join(add) or '无',int(bool(m&(1<<46))),int(bool(m&(1<<48))),r['hand']-last,r['handSeed']])
  last=r['hand']
 for j in sorted(set(r['han'] for r in wins)):
  s=[x for x in wins if x['han']==j];t=len(s)
  split.append([j,j+2,t,pct(t,n),sum(draws[x['hand']]['seatWind']==27 for x in s),sum(bool(x['mask']&(1<<2)) for x in s),sum(bool(x['mask']&(1<<46)) for x in s),sum(bool(x['mask']&(1<<48)) for x in s),sum(bool(x['mask']&(1<<53)) for x in s),div(sum(x['points'] for x in s),t,2)])
 for title,cond in [('六役同和，允许额外役',lambda m:True),('六役齐全且无其他普通役',lambda m:not m&((1<<30)-1)&~ROLE),('六役齐全且无其他普通役或宝牌',lambda m:(m&((1<<30)-1|7<<46))==ROLE),('六役同时有一发',lambda m:bool(m&4)),('六役达到累计役满',lambda m:bool(m&(1<<53)))]:
  t=sum(cond(x['mask']) for x in wins);rate,lo,hi=garwood(t,hands)
  stages.append([title,t,pct(t,n),round(rate*1e8,6),round(lo*1e8,6),round(hi*1e8,6),round(hands/t) if t else None])
 out('六役口径对照','定义 手数 占六役% 每亿局 95%下界每亿局 95%上界每亿局 平均间隔局数',stages)
 out('六役按翻数','牌翻 连底翻 手数 占六役% 庄家 一发 含表宝 含里宝 累计役满 平均打点',split)
 out('六役逐例','局号 轮次 半庄号 程序 场风 座风 雀头 和张 宣言巡 和牌巡 摸前余墙 未定位目标牌 活墙目标牌 一发 振听立直 牌翻 连底翻 支付档 打点 其他普通役 含表宝 含里宝 距上次命中局数 牌山种子',pay)

def data(z,folder):
 folder.mkdir(parents=True,exist_ok=True)
 td=folder/'tables';td.mkdir(exist_ok=True)
 tables={};sizes={};paths=[]
 def out(k,head,rows,embed=True):
  rows=[list(t) for t in rows];headers=head.split()
  assert all(len(row)==len(headers) for row in rows),(k,head,len(rows[0]),len(headers))
  assert k not in sizes and len(headers)==len(set(headers)),(k,headers)
  cells=[headers,*rows];sizes[k]=len(rows)
  if embed:tables[k]=cells
  path=td/(k+'.csv');paths.append(path)
  with path.open('w',encoding='utf-8-sig',newline='') as f:csv.writer(f).writerows(cells)
 s=probability(z,out)
 freq=add_roles(z,out)
 extra=add_distributions(z,out)
 ranks,ri,bank=add_people(z,out)
 describe_targets(z,out)
 details_target(z,out)
 a=z.total;w=a['wins'];n=a['hands'];normal=w-a['natural']
 study=brief(z.rounds[36:])
 info={'end':z.end,'roundSize':106260,'matches':z.end*106260,'groups':z.end*10626,
       'raw':a,'p':s,'follow':study,'audit':z.prefix,'roles':names,
       'normal':normal,'average':div(a['points'],w,2),'turn':div(a['turn'],w,4),'avgFu':div(sum(int(v)*i for i,v in enumerate(z.series('fu','n'))),normal,3),
       'fu70':int(z.a['fu'][70:,0].sum()),'fu100':int(z.a['fu'][100:,0].sum()),
       'maxStreak':max(int(x) for x in z.a['streak'][:,0]),'negative':int(z.series('results','neg').sum()),
       'ordinaryMangan':int(z.a['limits'][1:6,0].sum()),'omote':div(a['omote'],w,4),'aka':div(a['aka'],w,4),'ura':div(a['ura'],w,4),
       'pt':int(z.series('results','pt120').sum()),'net':int(z.series('results','end120').sum()),'counts':sizes}
 rates0=[]
 for j,x in enumerate(freq):
  density=cond_interval([dict(wins=r['wins'],n=int(z.per[i,j])) for i,r in enumerate(z.rounds)],'n','wins')
  rates0.append([names[j],x[3],*[round(y*100,10) if y is not None else None for y in density],int((z.per[:,j]>0).sum()),z.end,int(z.per[:,j].min()),int(z.per[:,j].max())])
 out('役种轮间波动','计分项目 总手数 和牌占比% 聚类下界% 聚类上界% 出现轮数 总轮数 单轮最少 单轮最多',rates0)
 out('每轮各役原数','轮次 局数 和牌手数 '+' '.join(names),[[t+1,r['hands'],r['wins'],*map(int,z.per[t])] for t,r in enumerate(z.rounds)],False)
 out('每轮各家总PT','轮次 '+' '.join('程序%02d'%i for i in range(1,25)),[[i+1,*[round(int(p)/120,5) for p in row]] for i,row in enumerate(z.byPlayer)],False)
 out('局与和牌','指标 总量 分母 比例%',[[label,x,y,pct(x,y,8)] for label,x,y in [
 ('全部牌局',n,n),('一人和牌',a['single'],n),('两家和',a['duo'],n),('三家和',a['triple'],n),('荒牌流局',a['exhaustive'],n),('至少一家立直',a['anyRi'],n),('四家立直',a['allRi'],n),('连庄',a['repeat'],n),('和牌手数',w,w),('自摸',a['tsumo'],w),('荣和',a['ron'],w),('天然役满',a['natural'],w),('累计役满',a['kazoe'],w),('两仪和',freq[8][3],w),('六役同和',s['six'],w),('四杠子',s['four'],w),('70 符及以上',info['fu70'],normal),('100 符及以上',info['fu100'],normal)]])
 assert sum(row[1] for row in tables['满贯分布'][1:])==w
 assert ranks[0][1]==z.end*4*106260 and (ranks[0][3],ranks[0][4])==(0,0)
 assert a['seenSix']==s['six'] and a['own4won']==s['four'] and int(z.a['roles'][53,0])==a['kazoe']
 assert sum(x[3] for x in freq[:30])>=normal
 write_json(folder/'stats.json',dict(info=info,tables=tables))
 write_json(folder/'figures.json',info)
 save_tsv(folder/'targets.tsv',HIT,z.hits)
 save_tsv(folder/'opportunities.tsv',OFFER,z.offers)
 write_json(folder/'summary-by-cycle.json',z.rounds)
 with zipfile.ZipFile(folder/'Tables.zip','w',compression=zipfile.ZIP_DEFLATED,compresslevel=7) as zipf:
  for p in paths:zipf.write(p,'CSV/'+p.name)
  for p in ('stats.json','figures.json','summary-by-cycle.json','targets.tsv','opportunities.tsv'):zipf.write(folder/p,p)
  for p in ('PLAN.md','NOTES.md'):
   if (HOME/p).exists():zipf.write(HOME/p,p)
 return info
if __name__=='__main__':
 parser=argparse.ArgumentParser()
 parser.add_argument('source',type=Path);parser.add_argument('dest',type=Path);parser.add_argument('--end',type=int)
 args=parser.parse_args()
 if args.source.is_file():
  z=read_snapshot(args.source)
  n=z.end
  assert args.end in (None,n)
 else:
  n=args.end or available(args.source)
  assert n>0
  z=Mass(args.source,n)
  args.dest.mkdir(parents=True,exist_ok=True)
  save_snapshot(z,args.dest/'Census.npz')
 info=data(z,args.dest)
 print('cycles',n,'tables',len(info['counts']),'prefix',z.prefix)
 print({k:info['p'][k] for k in ('hands','wins','six','four','offers','conditional','conditionRate')})
