"""Compare the call-value family to frozen tactical bases on new blocks."""
import refine37 as previous
from refine37 import *
def features(m):
 rev=m['revision']
 use_call=rev>=20
 if use_call:
  source=[9,10,13,16,17,18][rev-20]
  m={**m,'revision':source}
 return np.r_[previous_features(m),int(use_call)]
previous_features=previous.features
def combine(rows,stage,step):
 r=random.Random(6711047+308203*stage+step*2115721)
 first=(BUILD/'call-development.json')
 dev=json.loads(first.read_text());baseline=max(dev,key=lambda x:(x['first'],x['pt']))
 ranks=sorted(rows,key=lambda x:x['first']*.6+5.32*x['pt']+.0031*x['net'],reverse=True)
 seeds=ranks[:32];wide=ranks[:max(140,len(ranks)//8)]
 seen={x['digest']for x in rows};pro=[]
 estimates=defaultdict(list)
 for rec in rows:
  if rec['stage']<7:continue
  estimates[rec['model']['revision']].append(rec['first']+4.75*rec['pt'])
 def options(revs):
  scores=[]
  for rev in revs:
   t=estimates[rev]
   scores.append(math.exp(max(-1.55,min(1.75,(sum(x-335 for x in t)/(len(t)+36))/5.5))))
  return r.choices(revs,weights=scores)[0]
 while len(pro)<470:
  a=r.choice(seeds)['model'];b=r.choice(wide)['model']
  if r.random()<.17:a=baseline['model']
  w=r.uniform(.28,.96)
  paired=r.random()<.28
  calls=r.random()<.64
  branches=([23,24,25]if paired else [20,21,22])if calls else ([16,17,18]if paired else [9,10,13])
  rev=options(branches)
  m=restore(deepcopy(a));m['revision']=rev
  spread=r.choice([.1,.15,.19,.3,.42,.6])
  for i,(lo,hi)in enumerate(LIMITS):
   v=w*a['v'][i]+(1.-w)*b['v'][i]
   if r.random()<.53:v=v*math.exp(r.gauss(0,spread))+(hi-lo)*r.gauss(0,.046*spread)
   if i==27 and paired:v=r.uniform(.19,.8)
   if calls and r.random()<.65:
    if i==17:v=r.uniform(.04,1.9)
    if i==18:v=r.uniform(.6,2.25)
   m['v'][i]=round(min(hi,max(lo,v)),6)
  key=encode(m)
  if key not in seen:seen.add(key);pro.append(m)
 utility,x=estimate(rows,pro)
 choices=[]
 if stage==8 and step==0:
  for row in dev:
   z=restore(row['model'])
   if z['revision']>=20 and encode(z)not in seen:choices.append(z)
 for j in range(len(choices),8):
  scores=utility.copy()
  if step<14:
   force=j<5 if step>0 else j<4
   scores[np.array([z['revision']>=20 for z in pro])!=force]=-1.e10
  if j>=6:scores+=np.array([r.gauss(0,.95)for _ in pro])
  best=int(np.argmax(scores));choices.append(pro[best])
  utility-=5.6*np.exp(-np.mean((x-x[best])**2,axis=1)/.35)
  utility[best]=-1.e9
 assert len({encode(m)for m in choices})==8
 return choices
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--stage',type=int,default=8);p.add_argument('--blocks',type=int,default=124)
 args=p.parse_args();assert 8<=args.stage<=79 and 0<args.blocks<=1200
 previous.features=features
 guided.propose=combine;guided.run(args.stage,args.blocks)
