"""Compare the point correction in fixed hands with a complete match rerun."""
from defs import *
import csv,collections,sys
from extract import record
old=Path(sys.argv[1])
old_m,old_h,old_w=[np.memmap(old/'raw'/f'{n}.bin',mode='r',dtype=d) for n,d in [('matches',match),('hands',hand),('wins',win)]]
m,h,w=load()
for k in ('match','seed','ids','first'):assert np.array_equal(m[k],old_m[k])
with open(OUT/'changes.csv') as fp:changes=[{k:int(v) for k,v in r.items()} for r in csv.DictReader(fp)]
a=json.loads((OUT/'stats.json').read_text())
def put(title,cols,rows,main=True):
 data=[cols.split()]+rows
 if main:a['tables'][title]=data
 with (OUT/'tables'/(title+'.csv')).open('w',encoding='utf-8-sig',newline='') as f:csv.writer(f).writerows(data)
def gain(r,k):return (r['new_y']&(1<<k)) and not (r['old_y']&(1<<k))
wind='　东南西北'
old_eyes=lambda r: wind[r['guest']]
nonempty=lambda x: sum(1 for r in changes if x(r))
direct=[
 ['进位前符数变化',len(changes),'同一手按两套规则分别选最高计分'],
 ['新增门前平和',nonempty(lambda r:gain(r,13)),'每手平和 1 翻'],
 ['其中荣和',nonempty(lambda r:gain(r,13) and not r['tsumo']),'40 符降至 30 符'],
 ['其中自摸',nonempty(lambda r:gain(r,13) and r['tsumo']),'30 符降至 20 符'],
 ['新增副露平和形',nonempty(lambda r:gain(r,49)),'按规则加 10 符，不能单独起和'],
 ['进位后符数变化',nonempty(lambda r:r['new_fu']!=r['old_fu']),'含补回平和和其他跨档'],
 ['附翻变化',nonempty(lambda r:r['new_plus']!=r['old_plus']),'70 符或 100 符分界'],
 ['实际打点改变',nonempty(lambda r:r['new_points']!=r['old_points']),'打点不含本场与供托'],
 ['其中增加',nonempty(lambda r:r['new_points']>r['old_points']),'与旧版同一和牌比较'],
 ['其中减少',nonempty(lambda r:r['new_points']<r['old_points']),'与旧版同一和牌比较'],
 ['打点不变',nonempty(lambda r:r['new_points']==r['old_points']),'仅指进位前符数有变的手']]
put('原手复算','分类 和牌手数 解释',direct)
fu=collections.defaultdict(list)
for r in changes:fu[(r['old_fu'],r['new_fu'])].append(r)
put('符数变动','旧符 新符 手数 补回平和 变更打点 打点净差',[[o,n,len(rr),sum(bool(gain(r,13)) for r in rr),sum(r['old_points']!=r['new_points'] for r in rr),sum(r['new_points']-r['old_points'] for r in rr)] for (o,n),rr in sorted(fu.items())])
detailed=[]
for r in changes:
 detailed.append([r['hand'],r['match'],r['ordinal'],r['player'],wind[r['round']],wind[r['seat']],wind[r['guest']],'自摸' if r['tsumo'] else '荣和','副露' if r['open'] else '门前','平和' if gain(r,13) else '副露平和形' if gain(r,49) else '',*[r[k] for k in 'old_raw new_raw old_fu new_fu old_han new_han old_plus new_plus old_points new_points'.split()],r['new_points']-r['old_points']])
put('客风逐手明细','旧局号 半庄号 半庄内局序 程序 场风 自风 客风雀头 和法 门副 新增 旧原符 新原符 旧进位 新进位 旧牌翻 新牌翻 旧附翻 新附翻 旧打点 新打点 净差',detailed,False)
def stat(mm,hh,ww):
 natural=ww['yak']>0
 return [len(mm),len(hh),len(ww),int((hh['nw']==0).sum()),int(((ww['y']>>13)&1).sum()),int(((ww['fu']==20)&~natural).sum()),int(((ww['fu']>=70)&~natural).sum()),int(((ww['plus']>0)&~natural).sum()),int(natural.sum()),int(((ww['y']>>53)&1).sum()),round(float(ww['points'].mean()),2)]
entries=['完整半庄','总局数','和牌手数','荒牌流局','平和','20 符','70 符及以上','附翻','天然役满','累计役满','平均打点']
put('原赛程重跑','统计项 旧赛程 修正后 净变化',[[name,o,n,round(n-o,2)] for name,o,n in zip(entries,stat(old_m,old_h,old_w),stat(m,h,w))])
before=np.any(m['end']!=old_m['end'],axis=1)
rank=np.any(m['rank']!=old_m['rank'],axis=1)
first=np.any((m['end']==m['end'].max(axis=1,keepdims=True))!=(old_m['end']==old_m['end'].max(axis=1,keepdims=True)),axis=1)
put('半庄结果变化','项目 半庄数',[[k,int(v.sum())] for k,v in [('至少一家终局点数改变',before),('至少一家名次改变',rank),('最高点者集合改变（含并列）',first),('半庄局数改变',m['hands']!=old_m['hands'])]])
put('半庄改分明细','半庄号 程序号 旧终局点 新终局点 旧顺位 新顺位 旧PT 新PT',[[int(i+1),int(m['ids'][i,s]),*[round(float(x[k][i,s]),5) for k in ('end','rank','pt') for x in (old_m,m)]] for i in np.flatnonzero(before) for s in range(4) if any(old_m[k][i,s]!=m[k][i,s] for k in ('end','rank','pt'))],False)
# Count only exact event prefixes, identical starting positions and a real new PIN-only ron.
oh=old_h['match'].astype('int64')*256+old_h['num']
old_evt=np.memmap(old/'raw'/'events.bin',mode='r',dtype='u1')
evt=np.memmap(OUT/'raw'/'events.bin',mode='r',dtype='u1')
onlypin=(w['y']&((1<<30)-1))==(1<<13)
missed=[]
for win in w[onlypin & (w['from']!=255)]:
 i=int(win['hand']);z=h[i];key=int(z['match'])*256+int(z['num'])
 j=np.searchsorted(oh,key)
 if j>=len(oh) or oh[j]!=key:continue
 q=old_h[j]
 if any(z[k]!=q[k] for k in ('dealer','round','seed','pot','honba')) or (z['s']['before']!=q['s']['before']).any():continue
 l=int(z['bytes']);o1=int(z['offset']);o2=int(q['offset'])
 if int(q['bytes'])<l or not np.array_equal(evt[o1:o1+l],old_evt[o2:o2+l]):continue
 if int(q['bytes'])==l and q['s']['won'][win['seat']]:continue
 missed.append([int(z['match'])+1,int(j)+1,i+1,int(z['ids'][win['seat']]),int(win['points']),int(win['fu']),int(win['han'])])
put('原先跳过的平和','半庄号 原局号 新局号 程序 打点 符 牌翻',missed)
print('matches',a['tables']['半庄结果变化'],'only pin direct',len(missed))
print(direct)
a['info']['missed']=len(missed)
(OUT/'stats.json').write_text(json.dumps(a,ensure_ascii=False,allow_nan=False,separators=(',',':')))
# Real scenarios covering the corrected scoring and boundary consequences.
refs=[]
for title,test in [('荣和补计平和',lambda r:gain(r,13) and not r['tsumo'] and r['new_points']!=r['old_points']),('自摸补计平和',lambda r:gain(r,13) and r['tsumo'] and r['new_points']!=r['old_points']),('跨越附翻门槛',lambda r:r['new_plus']!=r['old_plus'] and r['new_points']!=r['old_points'] and r['new_fu']==60),('副露平和加符',lambda r:gain(r,49))]:
 for r in changes:
  if not test(r):continue
  i=r['hand']-1
  j=int(np.searchsorted(h['match'],r['match']-1))+r['ordinal']-1
  if h[j]['match']!=r['match']-1 or old_h[i]['seed']!=h[j]['seed'] or old_h[i]['bytes']!=h[j]['bytes'] or h[j]['nw']!=1:continue
  rec=record(j)
  if rec['high']!=r['new_points'] or rec['awarded'][0][1]!=r['new_fu']:continue
  refs.append(dict(title=title,previous=r,record=rec));break
if missed:refs.append(dict(title='原本被跳过的荣和',record=record(missed[0][2]-1)))
(OUT/'examples.json').write_text(json.dumps(refs,ensure_ascii=False,allow_nan=False,separators=(',',':')))
print([(r['title'],r['record']['idx']+1) for r in refs])
