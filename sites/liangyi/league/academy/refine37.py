"""Guided training for later #37 challengers.
The search sees only aggregate outcomes from earlier frozen candidates.
Paired continuation estimates, when enabled, were trained entirely on
separate simulated positions. No audit/estimate seeds enter this script.
"""
from guided import *
from pathlib import Path
import guided
from collections import defaultdict
BASE={16:9,17:10,18:13,19:14}
# The stage 6 cohorts favored some coefficients near their previous
# bounds. Expand the range before evaluating any new challenger.
LIMITS=[(1,15),(.012,.28),(.03,1.7),(.18,3.1),(.3,2.65),(.22,2.3),(.04,1.7),(.05,1.7),
        (.05,2.35),(.02,.94),(.04,1.45),(.045,1.22),(3.5,26.),(1.,19.),(.32,3.5),(.38,6.4),
        (.44,14.),(.02,3.5),(.1,4.),(.04,2.75),(.03,3.6),(.06,4.),(.02,1.9),(1.,19.),(.08,3.2),
        (.05,3.7),(.1,4.8),(.09,.98),(.03,5.),(.05,4.4),(.1,8.3),(.5,16.)]
assert len(LIMITS)==len(K)
def features(m):
 v=np.asarray(m['v'],dtype=float).copy();rev=m['revision'];base=BASE.get(rev,rev)
 # WALL is used as the blend for paired values in the new revisions.
 v[K.index('wall')]=v[K.index('wall')]if rev in BASE else .57
 # A small group of interactions captures how the risk surface scales
 # with the prior and how claim benefit offsets the price of opening.
 r=np.log(np.maximum(.001,v))
 R=lambda k:r[K.index(k)]
 b=[R('risk')+R('back'),R('risk')+R('visible'),R('wait')+R('back'),R('accept')+R('back'),
    R('progress')+R('back'),R('claim')-R('opening'),R('declare')+R('back'),R('fold')+R('back'),
    R('simple')+R('link'),R('value')-R('accept'),R('dora')+R('back'),R('wall')*int(rev in BASE)]
 return np.r_[r,b,[base>=7,base>=8,base>=9,base>=10,base in (11,12,14,15),base>=13,rev in BASE]]
def estimate(rows,items):
 f=np.stack([features(r['model']) for r in rows]);cand=np.stack([features(o)for o in items])
 scale=np.maximum(f.std(axis=0),.25);mid=f.mean(axis=0)
 both=np.clip((np.r_[f,cand]-mid)/scale,-3.25,3.25)
 joint=np.c_[both,.44*both**2]
 joint-=joint[:len(rows)].mean(axis=0)
 x,p=joint[:len(rows)],joint[len(rows):]
 y=np.array([.53*r['first']+5.55*r['pt']+.0037*r['net'] for r in rows])
 y-=np.mean(y);y=np.clip(y,-2.65*y.std(),2.65*y.std())
 ridge=max(90,130*(len(rows)/800)**.56)
 cov=np.linalg.inv(x.T@x+np.eye(x.shape[1])*ridge)
 pred=p@(cov@(x.T@y))
 se=np.sqrt(((p@cov)*p).sum(axis=1))
 return pred-3.*se,both[len(rows):]
def proposal(rows,stage,step):
 rng=random.Random(11900728+stage*485311+step*2571)
 ranked=sorted(rows,key=lambda a:.57*a['first']+6.1*a['pt']+.004*a['net'],reverse=True)
 close=ranked[:max(25,min(124,len(ranked)//7))]
 broad=ranked[:min(len(ranked),270)]
 pool=[];seen={z['digest']for z in rows}
 canUsePair=(ROOT/'delta-table.hpp').exists()
 paired_dev=BUILD/'pair-development.json'
 if canUsePair and paired_dev.exists():
  source=json.loads(paired_dev.read_text())
  strongest=max(source,key=lambda r:(r['first'],r['pt']))
  paired_seed=strongest['model']
 else:paired_seed=None
 prior=defaultdict(list)
 for r in rows:
  if r['stage']>=7:prior[r['model']['revision']].append(r['first']+5*r['pt'])
 weights=[(k,((.15 if k==9 else .23 if k==10 else .1 if k==13 else .05)*
       math.exp(max(-1.7,min(1.65,(sum(a-337 for a in prior[k])/(len(prior[k])+45))/5.5)))))
       for k in ([9,10,13,14,16,17,18,19] if canUsePair else [9,10,13,14])]
 while len(pool)<560:
  a=rng.choice(close if rng.random()<.82 else broad)['model']
  b=rng.choice(close[:24])['model']
  focus=paired_seed and rng.random()<(0.32 if step<12 else .13)
  if focus:a=paired_seed
  t=rng.uniform(.25,.93);m=restore(deepcopy(a))
  family=paired_seed['revision'] if focus else rng.choices([k for k,w in weights],weights=[w for k,w in weights])[0]
  m['revision']=family
  spread=rng.choice([.1,.15,.23,.33,.46,.6])
  change=rng.uniform(.17,.88)
  for i,(low,high)in enumerate(LIMITS):
   v=t*a['v'][i]+(1-t)*b['v'][i]
   if rng.random()<change:v=v*math.exp(rng.gauss(0,spread))+(high-low)*rng.gauss(0,.043*spread)
   if i==27 and family in BASE:v=rng.gauss(.51,.12)if rng.random()<.78 else rng.uniform(.14,.96)
   m['v'][i]=round(min(high,max(low,v)),6)
  key=encode(m)
  if key not in seen:seen.add(key);pool.append(m)
 utility,x=estimate(rows,pool)
 picked=[]
 if stage==7 and step==0 and paired_seed:
  winner=restore(paired_seed)
  if encode(winner)not in seen:picked.append(winner)
 for i in range(len(picked),8):
  score=utility.copy()
  if canUsePair and step<14:
   paired=np.array([z['revision']in BASE for z in pool])
   score[paired!=(i<3)]=-1.e10
  if i==7:
   score+=np.array([rng.gauss(0,1.25) for _ in pool])
  j=int(np.argmax(score));picked.append(pool[j])
  distance=np.mean((x-x[j])**2,axis=1)
  utility-=5.8*np.exp(-distance/.32)
  utility[j]=-1.e9
 assert len({encode(q)for q in picked})==len(picked)
 return picked
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--stage',type=int,default=7);p.add_argument('--blocks',type=int,default=120)
 opt=p.parse_args();assert 7<=opt.stage<=79 and 0<opt.blocks<=1200
 guided.propose=proposal;guided.run(opt.stage,opt.blocks)
