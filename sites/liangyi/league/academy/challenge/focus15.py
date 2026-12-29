"""Blind, paired re-sampling of 37's largest public-board mistakes.
Discovery expands to all distinct legal discards. Confirmation uses fresh RNG.
"""
from parallel14 import *
from combo14 import choice
from errors import label
import argparse
def code(action):
 a,t=action.split('-')
 return int(t)+(136 if a=='riichi'else 0)
def name(v):
 return ('立直' if v>=136 else '')+label(v%136)
def legal(e):
 d=e['position']['data'];i=10+d[9]
 acts=list(dict.fromkeys([code(r['action'])for r in e['options']]+d[i+1:i+1+d[i]]))
 return list({name(t):t for t in acts}.values())
def simulate(ar,e,acts,n,seed,model=8):
 d=e['position']['data']
 ar.send(9,model,seed,n,len(acts),len(d),*d,*acts)
 line=ar.proc.stdout.readline().split()
 if not line:raise RuntimeError(('study15',ar.proc.poll(),e['index']))
 it=iter(line);done=int(next(it));size=int(next(it));assert done==n and size==len(acts)
 stats=[];pairs=[]
 for j in range(size):
  tile=int(next(it));assert name(tile)==name(acts[j])
  row=dict(code=tile,action=name(tile))
  for fld in 'ev income loss win deal draw riichi ready open'.split():row[fld]=int(next(it))/max(1,n)
  for fld in 'shanten live merit value risk'.split():row[fld]=float(next(it))
  stats.append(row)
  for k in range(j):
   a,sq,change,wins=[int(next(it))for _ in range(4)]
   val=row['ev']-stats[k]['ev']
   se=math.sqrt(max(0.,sq/max(1,n)-val*val)/max(1,n-1))
   avg=a/max(1,n);adj=val/(1.+(1.96*se/max(.0001,abs(val)))**2)
   pairs.append(dict(a=j,b=k,d=val,abs=avg,se=se,impact=100.*avg**2/(avg**2+3000.**2),
      adjusted=adj,changed=change/max(1,n),better=wins/max(1,n)))
 assert next(it,None) is None
 return dict(n=n,seed=seed,options=stats,pairs=pairs)
def relative(z,j,k):
 a,b=max(j,k),min(j,k);q=next(q for q in z['pairs']if q['a']==a and q['b']==b)
 if j>k:return q
 return dict(q,a=b,b=a,d=-q['d'],better=q['changed']-q['better'],adjusted=-q['adjusted'])
def run(a):
 m=choice(2,0)
 root=folder/'focus'/a.name
 base=get(folder/'examples.json')
 es=[e for e in base if 'extra' not in e['position'] and len(e['options'])==2]
 if a.indices:es=[e for e in es if e['index'] in set(map(int,a.indices.split(',')))]
 else:es=es[:a.top]
 for e in es:assert len(legal(e))>=2
 spec=dict(pilot=a.pilot,confirm=a.confirm,model=m,program=digest(folder/a.exe),pool=digest(folder/'pool.json'),source=digest(folder/'examples.json'),
  indices=[e['index']for e in es],seed=a.seed)
 if (root/'spec.json').exists():assert spec==get(root/'spec.json')
 else:save(root/'spec.json',spec)
 t=time.perf_counter()
 with Team(a.exe,workers=a.workers,weights=folder/'bundles/offers15')as team:
  def work(e):
   i=e['index'];out=root/f'{i}.json'
   if out.exists():return get(out)
   arena=team.arena();arena.add(8,m)
   orig=code(e['actual']);allActs=legal(e)
   pilot=simulate(arena,e,allActs,a.pilot,a.seed+i*2)
   def key(a):return name(a)
   baseline=next(t for t in allActs if key(t)==key(orig))
   other=next(t for t in allActs if key(t)!=key(orig))
   ranked=sorted(range(len(allActs)),key=lambda j:-pilot['options'][j]['ev'])
   final=list(dict.fromkeys([baseline,other]+[allActs[j]for j in ranked[:3]]))
   check=simulate(arena,e,final,a.confirm,a.seed+i*2+1)
   pair=relative(check,1,0)
   top=next((j for j,t in enumerate(final)if allActs[ranked[0]]==t))
   pred=relative(check,top,0) if top else None
   res=dict(index=i,deal=e['deal'],turn=e['turn'],originalGap=e['gap'],originalLoss=e['loss'],originalScoreLoss=e['scoreLoss'],
      actual=key(orig),other=key(other),pair=pair,selected=key(final[top]),selectedComparison=pred,discovery=pilot,confirmation=check)
   save(out,res)
   print(i,res['actual'],'vs',res['other'],round(pair['d']),'+-',round(1.96*pair['se']),'swing',round(pair['abs']),
    'pilot->',res['selected'],round(pred['d'])if pred else 0,'sec',round(time.perf_counter()-t,1),flush=True)
   return res
  records=list(team.pool.map(work,es))
  save(root/'summary.json',[{k:v for k,v in r.items()if k not in ('discovery','confirmation')}for r in records])
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('--top',type=int,default=10);p.add_argument('--indices',default='')
 p.add_argument('--seed',type=int,default=39867323);p.add_argument('--pilot',type=int,default=1024)
 p.add_argument('--confirm',type=int,default=8192);p.add_argument('--workers',type=int,default=5)
 p.add_argument('--exe',default='pathrollfocus15.exe')
 run(p.parse_args())
