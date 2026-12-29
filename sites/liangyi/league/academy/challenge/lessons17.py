"""Hard-example residual training. Calibrate on individual, independently
confirmed pairs, and measure generalization by leaving whole deals out."""
from arena16 import *
import argparse
from focus15 import name,code
exe17='pathrollready17.exe'
def pack17(name,wait='middle16',advance=None,cal='initial16/w12000',second=None,extra=None):
 extras={}
 for kind,key in [('wait',cal),('advance',second)]:
  if key:extras[kind+'.linear']=folder/'correction'/(key+'.bin')
 if extra:extras.update(extra)
 return bundle(name,'focus15-0024',wait,advance,extras)
def student(role,style=0):
 m=create(role,style)
 m['extra'][30]=1.
 m['extra'][45:50]=[.82,.70,0.,0.,260.]
 m['extra'].extend([0.]*64)
 return m
def inspect(a,e):
 d=e['position']['data']
 a.send(14,8,len(d),*d);reply=a.proc.stdout.readline().split()
 if not reply:raise RuntimeError(('inspect failed',a.proc.poll(),e['index']))
 arr=np.array(reply[2:-1],'d').reshape(int(reply[0]),73)
 assert np.isfinite(arr).all()
 return {tile(r[0]):r for r in arr}
def reviewpairs(z):
 # Every estimate uses a new confirmation batch. The exploration rollouts
 # decide which moves to try but never appear in a confirmation estimate.
 v=z['confirmation'];names=[r['action']for r in v['options']]
 return [(names[p['b']],names[p['a']],p['d'],p['se'],p['abs'],v['n']) for p in v['pairs']]
def pool(pairs):
 result={}
 for a,b,d,se,mag,n in pairs:
  if a>b:a,b,d=b,a,-d
  out=result.setdefault((a,b),[0.,0.,0.,0.])
  out[0]+=d*n;out[1]+=se**2*(n-1)*n+n*d*d;out[2]+=mag*n;out[3]+=n
 for (a,b),(s,v,t,n) in result.items():
  d=s/n
  yield a,b,d,(max(.0,v-s*d)/(n*(n-1)))**.5,t/n
def recall(a,m,original=True,archive=True):
 a.add(8,m)
 base=get(folder/'examples.json')
 exempt={r['index']for r in base};pairs=[]
 def select(e,deck,collection,special):
  cuts=inspect(a,e)
  candidates=list(pool(collection))
  for x,y,d,se,mag in candidates:
   if x not in cuts or y not in cuts:continue
   u,v=cuts[x],cuts[y]
   if d<0:u,v=v,u;d=-d
   shrink=d/(1.+(1.96*se/max(.01,d))**2)
   if shrink<8.:continue
   impact=mag**2/(9e6+mag**2)
   factor=1.+1.5*impact
   repeat=max(1.,math.sqrt(len(candidates)))
   w=factor*(.5+min(4.5,shrink/135.))
   if special:w*=3.4*(1.+min(2.,e['scoreLoss']*.32))/repeat
   pairs.append((v[9:]-u[9:],v[3]-u[3],shrink,w,impact,deck,special,e['index'],x,y))
 if original:
  for e in base:
   if 'extra'in e['position']or len(e['options'])!=2:continue
   j=e['index'];items=[];l,r=e['options']
   impact=e['weight']-1.;mag=3000.*math.sqrt(impact/(1.-impact))
   items.append((name(code(l['action'])),name(code(r['action'])),r['mean']-l['mean'],e['uncertainty'],mag,8192))
   for source in ['detail15','origin37','hard17']:
    path=folder/'focus'/source/f'{j}.json'
    if path.exists():items.extend(reviewpairs(get(path)))
   select(e,e['deal'],items,True)
 if archive:
  source=folder.parent/'v12';cases=get(source/'cases.json')['unique']
  root=source/'interim-p2-e94a8f44'
  for row in csv.DictReader((root/'decisions.csv').open()):
   i=int(row['sampleId'])
   if i in exempt or 'extra' in cases[i] or int(row['samples'])!=8192:continue
   if not all(row[k].startswith(('discard-','riichi-')) for k in ['first','second']):continue
   exempt.add(i)
   x,y=(name(code(row[k]))for k in ('second','first'))
   d,se,A=[float(row[k])for k in ('firstMinusSecond','firstVsSecondSE','impactPoints')]
   if abs(d)<max(18.,se*.65):continue
   select(dict(position=cases[i],index=i),row['hand'],[(x,y,d,se,A,8192)],False)
 return pairs
def learn(pairs):
 x=np.asarray([r[0] for r in pairs]);p,t,w,i=np.array([r[1:5]for r in pairs]).T
 hand=np.array([r[5]for r in pairs]);special=np.array([r[6]for r in pairs])
 assert len(set(hand[special]))>=10
 # Limit the leverage of nearly identical situations on subsequent turns.
 for k in np.unique(hand[special]):
  use=hand==k;w[use]*=min(1.,120./w[use].sum())
 masks=[hand!=j for j in np.unique(hand[special])]
 def fit(mask,reg):
  X=x[mask];P=p[mask].copy();W=w[mask];T=t[mask]
  y=np.zeros(64);seen=[]
  for _ in range(6):
   residual=np.maximum(0.,np.minimum(T,540.)-P)
   residual=np.clip(residual,0.,550.)
   gram=(X.T*W)@X+np.eye(64)*reg
   fitted=np.linalg.solve(gram,(X.T*W)@residual)
   y+=.46*fitted;P=p[mask]+np.clip(X@y,-290.,290.)
   seen.append(round(float(np.sum(W*T*(P<=0.))),2))
  return y,seen
 def loss(pred,mask):
  return float(np.sum(t[mask]*(1.+i[mask])*(pred[mask]<=0.))/max(1,mask.sum()))
 both=np.ones(len(p),bool);stats={}
 for reg in [900.,360.,140.,55.,21.,9.]:
  y,history=fit(both,reg)
  hold=p.copy()
  for mask in masks:
   other,_=fit(mask,reg);hold[~mask]+=np.clip(x[~mask]@other,-290.,290.)
  tuned=p+np.clip(x@y,-290.,290.)
  stats[str(int(reg))]=dict(weight=y.tolist(),before=loss(p,special),cross=loss(hold,special),inSample=loss(tuned,special),
      archiveBefore=loss(p,~special),archiveAfter=loss(tuned,~special),history=history)
 chosen=min(stats,key=lambda k:stats[k]['cross']+.12*stats[k]['inSample']+.025*stats[k]['archiveAfter'])
 return dict(training=int(special.sum()),other=int((~special).sum()),chosen=chosen,models=stats)
def response(a,m):
 a.add(8,m);results=[]
 for e in get(folder/'examples.json'):
  b=e['position'].get('extra')
  if not b or b['from']<0 or e['actual']in ('ron','tsumo'):continue
  d=e['position']['data']
  a.send(15,8,len(d),b['from'],b['tile'],*d)
  z=a.proc.stdout.readline().split()
  k,l,r=map(int,z[:3])
  def key(t):
   fields=t.split('-')
   return (fields[0],sorted(label(int(i))for i in fields[1:]))
  sel='pass'if not k else ('chi' if k==1 else 'pon' if k==2 else 'kan')+f'-{l}-{r}'
  actual=key(e['actual']);move=key(sel)
  lookup=[q for q in e['options'] if key(q['action'])==move]
  first=next(q['mean']for q in e['options'] if key(q['action'])==actual)
  results.append(dict(index=e['index'],actual=e['actual'],choice=sel,wanted=e['best'],impact=100*(e['weight']-1),gain=lookup[0]['mean']-first if lookup else None))
 return results
def attach(m,report,reg=None,strength=.78):
 q=copy.deepcopy(m);q['extra'][48]=strength;q['extra'][49]=290.
 q['extra'][64:128]=report['models'][reg or report['chosen']]['weight']
 return q
def run(a):
 pack=pack17(a.name,a.wait,a.advance,a.cal,a.second)
 dst=folder/'teaching'/a.name
 with Seat(a.exe)as ar:
  ar.send(5,pack)
  m=student(a.role,a.style)
  pairs=recall(ar,m,True,not a.short)
  result=learn(pairs)
  print('pairs',result['training'],result['other'],'reg',result['chosen'],flush=True)
  for k,z in result['models'].items():print(k,*[round(z[j],2)for j in ['before','cross','inSample','archiveBefore','archiveAfter']],flush=True)
  save(dst/'fit.json',result)
  for tag,stu in [('base',m),('learned',attach(m,result)),('force',attach(m,result,'9',1.0))]:
   z=check_examples(ar,stu);u=response(ar,stu)
   save(dst/(tag+'.json'),dict(model=stu,discard=z,response=u))
   print(tag,z,'calls',len(u),'changed',sum(x['actual']!=x['choice']for x in u),'difference',round(sum(x['gain']or 0. for x in u)),flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('name')
 p.add_argument('--role',type=int,default=2);p.add_argument('--style',type=int,default=0)
 p.add_argument('--exe',default=exe17);p.add_argument('--wait',default='middle16');p.add_argument('--advance')
 p.add_argument('--cal',default='initial16/w12000');p.add_argument('--second')
 p.add_argument('--short',action='store_true');run(p.parse_args())
