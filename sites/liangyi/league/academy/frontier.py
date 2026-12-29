"""Later research families. All initial parameter tables are persisted before
the first deal. Use fresh_37.py --stage N to reproduce an existing batch.
"""
from enrich import *
def fit_attack():
 scopes=[]
 for part,num in [(1,44),(1,39),(2,30),(2,5)]:
  s=json.loads((FRESH/f's{part}-{num:05d}.json').read_text())
  scopes.append(restore(s['model']))
 q=[]
 for i,x in enumerate(scopes):
  q.append(model(x,11,risk=max(6.4,x['v'][12]),advantage=1.14,value=.26,back=.15,wait=1.3))
  q.append(model(x,12,shape=[.34,.55,.21,.77][i],risk=7.65,back=.19,value=.36,advantage=1.22))
 return q
def known(a):
 return [restore(q['model']) for q in sorted(a,key=grade,reverse=True)]
def exploitation(stage,lower,upper):
 rows=sum([history(i) for i in range(lower,upper)],[])
 top=known(rows)
 rng=random.Random(54885728+stage)
 pop=[]
 for i in range(8):
  x=deepcopy(top[i])
  for j in range(len(K)):
   x['v'][j]=round((x['v'][j]*.63+mean(z['v'][j]for z in top[:10])*.37),6)
  if i%2==0:x=adjust_global(x,rng,.08)
  pop.append(x)
 return pop
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--stage',type=int,default=3);p.add_argument('--blocks',type=int,default=10);p.add_argument('--jobs',type=int,default=2)
 args=p.parse_args();stage=args.stage
 if (FRESH/'qualified.json').exists():print('Already qualified',flush=True)
 else:
  group=fit_attack() if stage==3 else exploitation(stage,1,stage)
  evolve(stage,add(stage,group),args.blocks,jobs=args.jobs)
