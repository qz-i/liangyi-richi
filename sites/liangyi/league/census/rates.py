"""Incidence, conditional draw probabilities and clustered uncertainty."""
from mass import *
from scipy.stats import chi2, t as student
def ratio(x,n):
 return float(x)/float(n) if n else None
def div(x,n,p=5):
 return round(float(x)/float(n),p) if n else None
def pct(x,n,p=6):
 return div(x*100,n,p)
def inv(x):return 1/x if x else None
def garwood(k,n):
 if not n:return [None,None,None]
 return [float(k/n),float(0 if not k else .5*chi2.ppf(.025,2*k)/n),float(.5*chi2.ppf(.975,2*(k+1))/n)]
def cond_interval(rounds,key='conditional',den='hands'):
 if not rounds:return [None]*3
 contrib=np.array([z[key] for z in rounds],float)
 denom=np.array([z[den] for z in rounds],float)
 m=len(contrib);x=float(contrib.sum()/denom.sum())
 if m<2 or x<=0 or np.count_nonzero(contrib)<4:return [x,None,None]
 # Cluster ratio standard error (complete round as the primary cluster). The
 # log scale keeps the interval non-negative for a very rare event.
 rel=float(np.sqrt((m/(m-1))*np.sum((contrib-x*denom)**2))/contrib.sum())
 radius=float(student.ppf(.975,m-1))*rel
 return [x,x*math.exp(-radius),x*math.exp(radius)]
def brief(rounds):
 if not rounds:return {}
 s={k:sum(z[k] for z in rounds) for k in FIELDS[1:20]+['liveExpectation','candidateHands']}
 s['matchedRounds']=sum(z['six']>0 for z in rounds);s['rounds']=len(rounds)
 s['rate']=garwood(s['six'],s['hands'])
 s['fourRate']=garwood(s['four'],s['hands'])
 s['winRate']=garwood(s['six'],s['wins'])
 s['seatRate']=garwood(s['six'],s['hands']*4)
 s['conditionRate']=cond_interval(rounds)
 s['conditionalWins']=cond_interval(rounds,den='wins')
 s['liveRate']=cond_interval(rounds,'liveExpectation')
 s['rawByRound']=cond_interval(rounds,'six')
 return s
def by_day(z):
 rounds=z.rounds;summary=brief(rounds);probes=z.offers
 active={};groups={};seed={};freq=defaultdict(int)
 for x in probes:
  val=x['remaining']/(x['wall']+13)
  k=(x['hand'],x['seat']);groups[k]=groups.get(k,0)+val
  seed[x['handSeed']]=seed.get(x['handSeed'],0)+val
  freq[(x['handSeed'],x['hand'])]+=1
  if x['remaining']:active[k]=active.get(k,0)+1
 summary['distinctPotential']=len(groups)
 summary['livePotential']=len(active)
 summary['distinctSeeds']=len(seed)
 summary['wallRepeats']=len(freq)-len(seed)
 summary['hitSeeds']=len(set(x['handSeed'] for x in probes if x['hit']))
 summary['activeDraws']=sum(z['remaining']>0 for z in probes)
 summary['liveDraws']=sum(z['live']>0 for z in probes)
 summary['weightMax']=max(seed.values(),default=0)
 summary['ess']=div(sum(seed.values())**2,sum(t*t for t in seed.values()),2)
 summary['winLong']=sum(r['hands'] for r in rounds if not r['six'])
 def s(values):return [sum(values)/len(values),int(np.median(values)),int(min(values)),int(max(values))] if values else []
 summary['offerTurns']=s([x['turn'] for x in probes])
 summary['drawTurns']=s([x['turn'] for x in probes if x['hit']])
 out=summary['conditionRate']
 summary['relRange']=ratio((out[2]-out[1])/2,out[0]) if out[1] else None
 summary['seedError']=math.sqrt(sum(a*a for a in seed.values()))/summary['hands']
 allHits=[x for x in z.hits if x['type']=='six']
 summary['extraYaku']=sum(bool(x['mask']&((1<<30)-1)&~ROLE) for x in allHits)
 summary['exactSix']=summary['six']-summary['extraYaku']
 summary['beforeTurn']=sum(x['turn']<=12 and x['hit'] for x in probes)
 summary['sixPaired']=sum(bool(x['hit']) and not x['fourSame'] for x in probes)
 summary['shapeRTP']=sum(bool(x['mask']&1) and bool(x['mask']&(1<<13)) for x in z.hits if x['type']!='four')
 summary['period']=max(1,math.ceil(z.end/12))
 step=summary['period']
 summary['curve']=[]
 for i in list(range(step,z.end,step))+[z.end]:
  sample=brief(rounds[:i])
  summary['curve'].append([i,sample['hands'],sample['six'],*[float(v*1e8) if v is not None else None for v in [*sample['rate'],*sample['conditionRate']]]])
 return summary
def probability(z,out):
 r=z.rounds;s=by_day(z);pop=[]
 for title,n,k,res,method in [
 ('实际 · 每局',s['hands'],s['six'],s['rate'],'泊松计数'),
 ('实际 · 每手和牌',s['wins'],s['six'],s['winRate'],'泊松计数'),
 ('实际 · 每人参局',s['hands']*4,s['six'],s['seatRate'],'泊松计数'),
 ('条件估计 · 每局',s['hands'],s['conditional'],s['conditionRate'],'整轮聚类'),
 ('条件估计 · 每手和牌',s['wins'],s['conditional'],s['conditionalWins'],'整轮聚类'),
 ('活墙交叉核对 · 每局',s['hands'],s['liveExpectation'],s['liveRate'],'整轮聚类'),
 ('四杠子 · 每局',s['hands'],s['four'],s['fourRate'],'泊松计数')]:
  pop.append([title,n,round(k,8),*[round(v*1e8,5) if v is not None else None for v in res],round(inv(res[0])) if res[0] else None,method])
 out('概率估计','口径 分母 命中或期望 每亿次 95%下界每亿次 95%上界每亿次 约每多少次一次 区间方法',pop)
 periods=[]
 def period(name,t):
  row=[name,*[t[k] for k in ('hands','wins','shape','shapePin','shapeRT','six','four')],div(t['six']*1e8,t['hands'],5),div(t['four']*1e8,t['hands'],5)]
  periods.append(row)
 if z.end>=36:
  limit=z.prefix['through']
  ph=[v for v in z.hits if v['hand']<=limit]
  prog=[v for v in ph if v['type']!='four']
  end=next(v for v in prog if v['hand']==limit and v['type']=='six')
  prev={'hands':limit,'wins':end['winners'],'six':sum(v['type']=='six' for v in prog),'four':len(ph)-len(prog),'shape':len(prog),'shapePin':sum(bool(v['mask']&8192) for v in prog),'shapeRT':sum((v['mask']&9)==9 for v in prog)}
  period('原 43,809,502 局',prev)
  period('原停点之后',{k:s[k]-v for k,v in prev.items()})
 period('合并全部',s)
 if z.end>36:period('另验 · 第 37 轮起',brief(r[36:]))
 out('前后两段','区段 局数 和牌手数 三役同和 三役加平和 三役加立直自摸 六役同和 四杠子 每亿局六役 每亿局四杠子',periods)
 out('分轮原数','轮次 局数 和牌手数 全桌四杠 单家四杠 三杠子 四杠子 三役同和 三役加平和 三役加立直 三役加门前自摸 三役加立直自摸 六役同和 双立直替代 平和 两般高 副露平和 荒牌流局 摸牌机会 条件期望 活墙期望 末局号 和牌累计',[[*[c[k] for k in FIELDS[:19]],round(c['conditional'],10),round(c['liveExpectation'],10),c['lastHand'],c['lastWin']] for c in r],False)
 ranges=[]
 for i in range(0,z.end,s['period']):
  portion=r[i:i+s['period']];b=brief(portion);q=brief(r[:i+len(portion)])
  ranges.append([str(i+1)+'–'+str(i+len(portion)),b['hands'],b['wins'],b['offers'],b['candidateHands'],b['six'],round(b['conditional'],3),b['four'],q['hands'],q['six'],round(q['rate'][0]*1e8,5),round(q['conditionRate'][0]*1e8,5)])
 out('分段进度','轮次 局数 和牌手数 摸牌机会 涉及牌局 六役命中 条件期望 四杠子 累计局数 累计六役 累计每亿实测 累计每亿估计',ranges)
 z.hits.sort(key=lambda v:(v['hand'],v['seat']))
 def passes(mask):return sum((h['mask']&mask)==mask for h in z.hits if h['type']!='four')
 g=1<<15|1<<11|1<<27
 m=s['shape'];a=s['shapePin'];v=passes(g|1<<13|1);count=s['six']
 n0=s['ryan'];n1=int(z.a['pairings'][11*55+15,0]);n2=s['shape']
 path=[('两般高',n0,s['wins']),('同时混一色',n1,n0),('再有全带幺九',n2,n1),('再有平和',a,m),('再有普通立直',v,a),('再自摸，集齐六役',count,v)]
 out('六役逐层筛选','保留条件 手数 上层手数 上层保留率% 占全部和牌% 每亿局次数',[[t,n,p,pct(n,p),pct(n,s['wins'],10),div(n*1e8,s['hands'],6)] for t,n,p in path])
 assert s['six']==passes(ROLE)
 mix=[]
 for ri in range(3):
  for ts in (0,1):
   for pi in (0,1):
    a=[h for h in z.hits if h['type']!='four' and bool(h['mask']&8)==bool(ts) and bool(h['mask']&8192)==bool(pi) and (1 if h['mask']&1 else 2 if h['mask']&2 else 0)==ri]
    mix.append([['未立直','立直','双立直'][ri],['荣和','自摸'][ts],['无平和','平和'][pi],len(a),pct(len(a),m),div(sum(h['points'] for h in a),len(a),1)])
 out('三役全部拆分','立直状态 和牌方式 平和 手数 三役之内% 平均打点',mix)
 grouped=[]
 for dim,vals,fn in [('摸和张',[0,8,9,17,18,26],lambda z:z['key']),('雀头',[27,28,29,30],lambda z:z['pair']),('花色',[0,1,2],lambda z:z['key']//9),('两般高构成',[0,1],lambda z:z['fourSame']),('立直巡目',range(4),lambda z:min(3,(z['declared']-1)//5)),('振听',[0,1],lambda z:z['furiten']),('自家档位',range(8),lambda z:(z['actor']-1)//3)]:
  for val in vals:
   q=[t for t in z.offers if fn(t)==val]
   label={'摸和张':lambda:'一二三四五六七八九'[val%9]+'万筒索'[val//9],'雀头':lambda:'东南西北'[val-27],'花色':lambda:'万筒索'[val],'两般高构成':lambda:['123×2 与 789×2','四副同顺'][val],'立直巡目':lambda:['1–5','6–10','11–15','16 及以后'][val],'振听':lambda:['未振听','振听'][val],'自家档位':lambda:'第 '+str(val+1)+' 档'}[dim]()
   grouped.append([dim,label,len(set((x['hand'],x['seat']) for x in q)),len(q),sum(t['remaining']>0 for t in q),sum(x['hit'] for x in q),round(sum(t['remaining']/(t['wall']+13) for t in q),6)])
 out('六役摸牌机会','分组 取值 立直手数 真实摸牌次数 尚有未见牌次数 命中 条件期望',grouped)
 details=[]
 for v in z.offers:
  details.append([v['cycle'],v['hand'],v['match'],v['actor'],'东南西北'[v['roundWind']-27],'东南西北'[v['seatWind']-27],('东南西北'[v['pair']-27])*2,'一二三四五六七八九'[v['key']%9]+'万筒索'[v['key']//9],v['declared'],v['turn'],v['wall'],v['remaining'],v['live'],v['hit'],round(v['remaining']/(v['wall']+13),10),round(v['live']/v['wall'],10),v['handSeed']])
 out('全部机会明细','轮次 局号 半庄号 程序 场风 座风 雀头 目标和张 立直巡目 摸牌巡目 余墙 未定位张数 活墙实存 命中 条件概率 活墙概率 局种子',details,False)
 return s
