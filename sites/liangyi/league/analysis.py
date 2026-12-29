from defs import *
import csv,math,time
T=OUT/'tables';T.mkdir(exist_ok=True)
start=time.time()
models=sum([readg(i) for i in range(1,9)],[])
P=['全体']+[str(a['id']).zfill(2)+' '+a['name'] for a in models]
D={}
def store(k,header,rows):
 rows=[list(t) for t in rows]; el=[header.split(),*rows];D[k]=el
 with (T/(k+'.csv')).open('w',encoding='utf-8-sig',newline='') as f:csv.writer(f).writerows(el)
def div(a,b,r=3):return round(float(a)/float(b),r) if b else None
def pct(a,b):return div(float(a)*100,b,5)
def avg(x,r=2):return round(float(x.mean()),r) if len(x) else None
def rel(x):return pct(x.sum(),len(x))
def total(x):return int(np.sum(x,dtype=np.int64))
m,h,w=load();M=len(m);N=len(h);K=len(w)
mi=m['ids'].copy().ravel();pids=h['ids'].copy();si=pids.ravel();rr=h['s'].copy().ravel()
hi=w['hand'].copy();ws=w['seat'].copy();who=pids[hi,ws];lev=(who-1)//3+1
deal=(h['dealer'][hi]==ws);draw=(w['from']==255);v=w['points'].astype('i4');y=w['y'].copy()
op=w['opened'].astype(bool);han=w['han'].astype(int);fu=w['fu'].astype(int);raw=w['raw'].astype(int);nat=w['yak'].astype(int);plus=w['plus'].astype(int)
rd=h['round'].copy();nw=h['nw'].copy();turn=w['turn'].copy();ready=rr['ri'].astype(bool);rix=ready[hi*4+ws]
def hit(j):return (y&(1<<j))!=0
def base(han,fu,bonus=True):
 raw=han+2;t=raw+np.where((raw>=6)&bonus,(fu>=70).astype(int)+(fu>=100),0)
 return np.select([t>=15,t>=13,t>=10,t>=8,t>=7],[8000,6000,4000,3000,2000],default=np.minimum(2000,fu*(1<<np.maximum(0,t))))
def pay(b,ix):
 d=deal[ix];tl=draw[ix];rup=lambda x:((x+99)//100)*100
 return np.where(tl,rup(2*b)*(1+2*d)+rup(b)*2*(~d),rup(b*(4+2*d)))
print('load',time.time()-start,flush=True)
assert np.array_equal(pay(w['base'].astype(int),slice(None)),v)
def rar(n,k):
 if not n:return (None,None)
 p=k/n;z=1.959964;a=1+z*z/n;b=p+z*z/(2*n);e=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))
 return round(100*(b-e)/a,6),round(100*(b+e)/a,6)
# Honours and bonus indicators are counted once per win, even when worth several han.
spec=[1,2,1,1,1,1,1,1,(4,3),1,3,(3,2),(6,5),1,1,(4,3),1,1,1,1,1,2,2,2,(2,1),3,(2,1),(2,1),(3,2),2]
codes=list(range(len(names)))
freq=[];per=[];corr=np.zeros((len(names),len(names)),int);detail=[];adj=[]
other=(y&((1<<30)-1))
byId=np.bincount(who,minlength=25)
byTier=np.bincount(lev,minlength=9)
bySeats=np.bincount(si,minlength=25)
byT=np.bincount((si-1)//3+1,minlength=9)
otherT=((pids.sum(axis=1)-0)).astype(int)
tableT=(((pids-1)//3+1).sum(axis=1)[hi]-lev)/3
opp=np.digitize(tableT,[3,5,7],right=False)
# Current hand decomposition is held fixed in counterfactuals.
def remove(j,ix,only=0):
 mask=op[ix];f=fu[ix];hn=han[ix];z=nat[ix]
 if j<30:
  k=spec[j];debit=np.where(mask,k[1],k[0]) if isinstance(k,tuple) else k
  debit=debit if not only else np.minimum(debit,only)
  out=base(hn-debit,f)
  if j==13:out=base(hn-debit,np.where(draw[ix],(raw[ix]+11)//10*10,f))
  onlyrole=(other[ix]==(1<<j))&(hn-debit<=w['om'][ix].astype(int)+w['ak'][ix]+w['ur'][ix])
  out=np.where(onlyrole,0,out)
 elif j<46:out=(z-(2 if j in (40,43) else 1))*8000
 elif j<49:out=base(hn-w[['om','ak','ur'][j-46]][ix],f)
 elif j in (49,50):out=base(hn,f-10)
 elif j in (51,52):out=base(hn,f,False)
 elif j==53:out=np.full(len(ix),6000)
 else:out=np.zeros(len(ix),int)
 return v[ix]-pay(out,ix)
for j,nm in enumerate(names):
 ix=np.flatnonzero(hit(j));k=len(ix);r=nat[ix];mask=op[ix];score=v[ix];cnt=0
 for a in range(j+1):
  corr[j,a]=corr[a,j]=np.count_nonzero(y[ix]&(1<<a))
 tag='常规役' if j<30 else '天然役满' if j<46 else '宝牌' if j<49 else '加符' if j<51 else '附翻' if j<53 else '封顶' if j==53 else '特殊形'
 val=spec[j] if j<30 else None
 hn=(str(val[0])+'/'+str(val[1]) if isinstance(val,tuple) else str(val)) if j<30 else ('双倍' if j in (40,43) else '役满') if j<46 else ['逐张','逐张','逐张','10符','10符','1','2','四满','含于七对'][j-46]
 loss=remove(j,ix);dupe=None if j>=46 else int(np.sum((other[ix]==1<<j) if j<30 else (r==(2 if j in (40,43) else 1))))
 rev=remove(j,ix,1) if j in (8,10,15,25) else []
 freq.append([nm,tag,hn,k,pct(k,K),div(k*10000,N,4),avg(score),avg(loss),pct(total(loss>0),k),total(~mask),total(mask),pct(total(draw[ix]),k),avg(turn[ix]),avg(fu[ix]),avg(han[ix]) if j<30 else None,dupe,*rar(K,k),avg(rev)])
 counts=np.bincount(lev[ix],minlength=9)
 per.append([nm]+[pct(counts[t],byTier[t]) for t in range(1,9)])
 for t in range(1,9):
  pos=lev[ix]==t;num=total(pos);detail.append([nm,t,num,int(byTier[t]),pct(num,byTier[t]),div(num*10000,byT[t],5),avg(score[pos]),avg(loss[pos])])
 for t,name in enumerate(['1至不足3','3至不足5','5至不足7','7至8']):
  select=opp[ix]==t;den=total(opp==t);adj.append([nm,name,total(select),den,pct(total(select),den),avg(score[select])])
store('役种总览','项目 性质 门清/副露翻值 次数 和牌占比% 每万局次数 平均打点 移除平均损失 改变打点% 门清次数 副露次数 自摸占比% 平均巡目 平均符 平均牌翻 单独成立次数 占比下界% 占比上界% 降一翻均损',freq)
store('分档达成','项目 '+' '.join(f'第{i}档%' for i in range(1,9)),per)
store('分档明细','项目 自身档位 次数 该档和牌手数 和牌占比% 每万参局次数 平均打点 移除平均损失',detail)
store('对手强度','项目 另三家平均档位 次数 该环境和牌数 占比% 平均打点',adj)
co=[]
for j in codes:
 for l in codes:
  if j==l:continue
  a,b,c=map(int,[corr[j,j],corr[l,l],corr[j,l]])
  if c:co.append([names[j],names[l],c,pct(c,a),pct(c,b),div(c*K,a*b,3),a,b])
store('复合关系','已达成 同时达成 同现次数 条件率% 反向条件率% 提升倍数 前者次数 后者次数',sorted(co,key=lambda x:-x[2]))
store('复合矩阵','项目 '+' '.join(names),[[names[j]]+corr[j].tolist() for j in codes])
print('yaku',time.time()-start,flush=True)
def distr(title,data,labels=None,pos=None):
 if pos is None:pos=np.ones(K,bool)
 vals,cnt=np.unique(data[pos],return_counts=True);rows=[]
 for a,n in zip(vals,cnt):
  ix=pos&(data==a);rows.append([str(labels[a]) if labels is not None else str(a),int(n),pct(n,int(cnt.sum())),avg(v[ix]),rel(draw[ix]),rel(op[ix]),avg(turn[ix]),avg(plus[ix],4)])
 store(title,'档值 次数 占比% 平均打点 自摸占比% 副露占比% 平均巡目 平均附翻',rows)
distr('符数',fu,pos=nat==0);distr('进位前符数',raw,pos=nat==0);distr('打点',v)
distr('翻数',han,pos=nat==0);distr('含底附翻',han+2+plus,pos=nat==0);distr('和牌巡目',turn)
distr('听牌形',w['wait'],['单骑','双碰','两面','嵌张','边张','国士单面','国士十三面'])
distr('宝牌枚数',w['om'].astype(int)+w['ak']+w['ur'],pos=nat==0)
limit=np.select([nat>=2,nat==1,w['base']==8000,w['base']==6000,w['base']==4000,w['base']==3000,w['base']==2000],[7,6,5,4,3,2,1],0)
distr('满贯分布',limit,['未满贯','满贯','跳满','倍满','三倍满','累计役满','单倍役满','复合或双倍役满'])
distr('和牌状态',np.where(rix,0,np.where(op,2,1)),['立直','默听','副露'])
distr('符翻组合',fu*100+han,pos=nat==0)
distr('开杠数',w['kans'])
def addfu():
 rows=[]
 for title,mask in [('副露平和',hit(49)),('副露一般高',hit(50)),('两者复合',hit(49)&hit(50)),('任一加符',hit(49)|hit(50)),('70符附一翻',hit(51)),('100符附二翻',hit(52)),('所有附翻',hit(51)|hit(52))]:
  ix=np.flatnonzero(mask);a=fu[ix];hn=han[ix]
  b=base(hn,a,False) if '附' in title else base(hn,a-10*(hit(49)[ix].astype(int)+hit(50)[ix]) if title in ['两者复合','任一加符'] else a-10)
  loss=v[ix]-pay(b,ix)
  rows.append([title,len(ix),pct(len(ix),K),total(loss>0),rel(loss>0),avg(loss),total(loss),avg(v[ix]),total((w['base'][ix]>=2000)&(b<2000)),total((w['base'][ix]>=8000)&(b<8000))])
 store('加符附翻','机制 达成数 占和牌% 加点手数 加点占比% 每手增加 合计增加 当前均点 推至满贯 推至累计役满',rows)
addfu()
# Match placings give shared places equal fractional credit.
end=m['end'].copy();pt=m['pt'].copy().ravel();rank=m['rank'].copy().ravel()
places=np.zeros((M,4,4),dtype=float)
for j in range(4):
 lo=(end>end[:,j,None]).sum(axis=1);tie=(end==end[:,j,None]).sum(axis=1)
 for t in range(4):places[:,j,t]=((lo<=t)&(lo+tie>t))/tie
places=places.reshape(-1,4)
dealt=rr['dealt'].astype(bool);won=rr['won'].astype(bool);opened=rr['open'].astype(bool)
deltas=rr['delta'].astype('i4');z=np.arange(N)*4+h['dealer'];isDealer=np.zeros(4*N,bool);isDealer[z]=1
isEx=np.repeat(nw==0,4);paid=np.zeros(4*N,int);np.add.at(paid,hi[~draw]*4+w['from'][~draw],v[~draw])
outcomes=[];rich=[];banker=[];more=[];tiers=[];ptsrank=[];newhands=[]
# Allocate winners to their own seat even for a simultaneous ron.
idxlist=[('全体',None,None,None)]
for q in range(1,25):idxlist.append((P[q],q,0,0))
for q in range(1,9):idxlist.append(('第%d档'%q,q,1,0))
r0=(si-1)//3+1;mr=(mi-1)//3+1
for nm,q,g,_ in idxlist:
 ii=np.flatnonzero((r0 if g else si)==q) if q else np.arange(len(si))
 jj=np.flatnonzero((lev if g else who)==q) if q else np.arange(K)
 mm=np.flatnonzero((mr if g else mi)==q) if q else np.arange(len(mi))
 r=rr[ii];e=len(ii);f=len(jj);mt=len(mm);ri=ii[ready[ii]];rw=jj[rix[jj]];o=ii[opened[ii]];ex=ii[isEx[ii]];dd=ii[dealt[ii]]
 bi=ii[isDealer[ii]];bh=bi//4;st=total(h['continues'][bh]==0);re=total(h['repeat'][bh])
 pp=pt[mm];srt=places[mm].mean(axis=0)
 data=[nm,mt,e,avg(pp,4),round(float(pp.sum()),3),round(float(end.ravel()[mm].sum()-25000*mt),2),avg(rank[mm],4),*[round(float(a)*100,4) for a in srt],round(float(sum(srt[:2]))*100,4),pct(f,e),pct(len(dd),e),avg(v[jj]),avg(paid[dd]),rel(draw[jj]),avg(turn[jj],3),pct(len(ri),e),pct(len(o),e),pct(len(ex),e),avg(deltas[ii]),div(total(v[jj])-total(paid[dd]),e),f,len(dd),rel(~rix[jj]&~op[jj]),rel(rix[jj]),rel(op[jj]),rel(rr['ready'][ex]>0),div(total(v[jj]),e),div(total(paid[dd]),e),avg(np.maximum(deltas[ii],0)),avg(np.maximum(-deltas[ii],0))]
 if g:tiers.append(data)
 else:outcomes.append(data)
 a=rr[ri];n=len(ri);d=total(r['decl']);rwins=len(rw);first=ri[a['order']==1];rdp=deltas[ri]
 rich.append([nm,n,d,pct(n,e),pct(d-n,d),rel(dealt[ri]),rel(won[ri]),avg(a['ri'],3),rel(a['order']==1),rel(a['chased']>0),rel(rr['chased'][first]>0),rel(isEx[ri]),pct(total(hit(2)[rw]),n),pct(total(hit(2)[rw]),rwins),rel(w['ur'][rw]>0),avg(w['ur'][rw],4),rel(a['furiten']>0),avg(a['faces'],3),avg(a['unseen'],3),avg(a['live'],3),avg(a['wallri']),rel(a['deadwait']>0),pct(total(draw[rw]),n),rel(draw[rw]),avg(np.maximum(rdp,0)),avg(np.maximum(-rdp,0)),avg(rdp),avg(v[rw]),pct(total(a['missri']),rwins+total(a['missri'])),pct(total(r['miss']),f+total(r['miss'])),total(r['noYaku'])])
 bankr=ii[isDealer[ii]&~won[ii]&(np.repeat(h['from']==255,4)[ii])] if False else bi[(~won[bi])&(h['from'][bh]==255)]
 banker.append([nm,st,len(bi),re,pct(re,len(bi)),div(re,st,4),div(len(bi),st,4),int(h['continues'][bh].max()),rel(won[bi]),avg(deltas[bi]),pct(len(bankr),len(bi)),avg(-deltas[bankr]),rel(won[o]),rel(dealt[o]),rel(isEx[o]),avg(rr['firstcall'][o]),rel(r['kan']>0),rel(ready[dd]),rel(opened[dd]),rel(end.ravel()[mm]<0),rel(deltas[ii]<0),div(total(-np.minimum(deltas[ii],0)),total(np.maximum(deltas[ii],0)),4)])
 if not g:
  newhands.append([nm]+[total(hit(k)[jj]) for k in codes])
  if q:
   for label,nums in [('单场PT',pp),('净素点',end.ravel()[mm]-25000)]:ptsrank.append([nm,label,avg(nums,3),round(float(nums.std()),3),*[round(float(z),3) for z in np.percentile(nums,[0,10,25,50,75,90,100])]])
header='对象 半庄席次 参局数 场均PT 总PT 终局净素点 均顺 1位率% 2位率% 3位率% 4位率% 连对率% 和牌率% 放铳率% 平均打点 平均铳点 自摸占和% 和牌巡目 立直率% 副露率% 流局率% 局收支 净打点效率 和牌手数 放铳局数 默听占和% 立直占和% 副露占和% 流听率% 打点效率 铳点损失 局均正收 局均支出'
store('程序战绩',header,outcomes);store('八档对比',header,tiers)
store('立直统计','对象 成立次数 宣言次数 立直率% 宣言牌铳率% 立直后铳率% 立直后和率% 平均立直巡目 先制率% 被追率% 先制被追率% 立直流局率% 一发率% 一发占立直和% 里宝命中率% 平均里宝枚数 振听立直率% 平均听种 未见枚数 活墙枚数 立直余墙 零活张率% 立直自摸率% 自摸占立直和% 成立均正收 成立均支出 成立净期望 立直和均点 立直见逃率% 见逃率% 无役成形次数',rich)
store('连庄与攻守','对象 庄段 庄局 连庄次数 连庄率% 段均连庄 段均庄局 最长连庄 庄家和率% 庄局收支 被炸率% 被炸均损 副露后和率% 副露后铳率% 副露后流局率% 首鸣巡目 开杠率% 放铳时立直% 放铳时副露% 终局负分率% 负收支局率% 支出收入比',banker)
store('各家役种次数','程序 '+' '.join(names),newhands)
store('半庄分布','程序 指标 均值 标准差 最小 P10 P25 P50 P75 P90 最大',ptsrank)
store('训练参数','程序 '+' '.join(keys),[[P[r['id']]]+[r.get(k,0) for k in keys] for r in models])
block=[];comb=np.sort(m['ids'][::10],axis=1)
assert len(np.unique(comb,axis=0))==10626 and np.all(comb[:,None,:]==np.sort(m['ids'].reshape(-1,10,4),axis=2))
dix=np.argsort(m['ids'],axis=1)
res=np.take_along_axis(end-25000,dix,axis=1).reshape(-1,10,4).sum(axis=1);rpt=np.take_along_axis(m['pt'],dix,axis=1).reshape(-1,10,4).sum(axis=1)
for n,a in enumerate(comb):block.append([n+1,*map(int,a),*[round(float(b),3) for b in res[n]],*[round(float(b),3) for b in rpt[n]],'/'.join(map(str,a[res[n]==max(res[n])]))])
store('组合成绩','组号 甲 乙 丙 丁 甲净点 乙净点 丙净点 丁净点 甲PT 乙PT 丙PT 丁PT 素点冠军',block)
del D['组合成绩']
for q in range(1,25):
 a=(comb==q);wh=res==res.max(axis=1)[:,None];z=(a&wh).sum(axis=1)/wh.sum(axis=1)
 outcomes[q].extend([round(float(z.sum()),3),pct(z.sum(),int(a.sum()))])
outcomes[0].extend([10626,25])
store('程序战绩',header+' 夺组次数折算 十战夺组率%',outcomes)
summary=dict(n=M,h=N,w=K,ron=total(~draw),tsumo=total(draw),draws=total(nw==0),double=total(nw==2),triple=total(nw==3),nat=total(nat>0),kaz=total(hit(53)),money=avg(v),dora=avg(w['om']),turn=avg(turn,3),base20=total((fu==20)&(nat==0)),fu70=total((fu>=70)&(nat==0)),fu100=total((fu>=100)&(nat==0)),fx=total(nat==0),live=total(h['kan']==4),chains=int(h['continues'].max()),kan=total(h['kan']),neg=total(end<0),pt=round(float(pt.sum()),4),total=round(float((end-25000).sum()),4))
(OUT/'stats.json').write_text(json.dumps(dict(info=summary,tables=D),ensure_ascii=False,allow_nan=False,separators=(',',':')))
print(summary,time.time()-start)
