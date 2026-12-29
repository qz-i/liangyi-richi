"""Empirical response-surface search. No personal/player profiles. Each
sample is a frozen synthetic policy evaluated against the reference trio
on a separate full 1,000-hanchan block. The model sees only that policy's
32 parameters and revision. Outcomes and individual hands never enter the
web engine. This selector is used only in offline training.
"""
import os
os.environ.update(OPENBLAS_NUM_THREADS='1',OMP_NUM_THREADS='1',MKL_NUM_THREADS='1')
import numpy as np
from frontier import *
def sparse(m):
 v=np.asarray(m['v'])
 rev=m['revision']
 return np.r_[np.log(np.maximum(.001,v)),[rev==6,rev==7,rev>=8,rev>=9,rev>=10,rev>=11,rev>=13,rev in (11,15),rev in (12,14)]]
def response(rows,proposals):
 x=np.stack([sparse(r['model']) for r in rows]);raw=np.stack([sparse(z)for z in proposals])
 # Conservative regularization of curvature, avoid chasing either very
 # rare variants or a single unusually favorable table of deals.
 mean=x.mean(axis=0);scale=np.maximum(x.std(axis=0),.21)
 x=np.clip((x-mean)/scale,-2.7,2.7);raw=np.clip((raw-mean)/scale,-2.7,2.7)
 z=np.column_stack([x,.63*x*x]);p=np.column_stack([raw,.63*raw*raw])
 center=np.mean(z,axis=0)
 z-=center;p-=center
 y=np.asarray([r['first']*.43+5.2*r['pt']+.004*r['net'] for r in rows])
 # Outliers are still logged in full. Their leverage on the next
 # generation is capped at 2.5 standard deviations.
 y-=np.mean(y);y=np.clip(y,-2.5*y.std(),2.5*y.std())
 reg=np.eye(z.shape[1])*max(200,len(rows)*.55)
 im=np.linalg.inv(z.T@z+reg)
 linear=p@(im@z.T@y)
 return linear-2.*np.sqrt(np.sum((p@im)*p,axis=1)),raw
def propose(rows,stage,step):
 rng=random.Random(20261227+1243019*stage+14041*step)
 top=known(rows);strong=top[:min(50,len(top))]
 pro=[]
 for _ in range(560):
  a,b=rng.choice(strong),rng.choice(strong[:18])
  base=deepcopy(a);beta=rng.uniform(.21,.87)
  base['v']=[round(beta*h+(1.-beta)*k,6)for h,k in zip(a['v'],b['v'])]
  group=rng.choices([a['revision'],b['revision'],8,9,10,13,14],[.2,.2,.10,.12,.16,.15,.07])[0]
  base['revision']=group
  pro.append(adjust_global(base,rng,rng.choice([.09,.15,.25,.38,.55])))
 values,features=response(rows,pro)
 choices=[]
 for h in range(8):
  best=int(np.argmax(values));choices.append(pro[best])
  radius=np.mean((features-features[best])**2,axis=1)
  values-=3.*np.exp(-radius/.35);values[best]=-1e9
 return choices
def run(stage,blocks):
 previous=sorted(sum([history(i) for i in range(1,stage)],[]),key=lambda x:(x['stage'],x['no']))
 training=FRESH/f'source-{stage}.json'
 if training.exists():
  source=set(json.loads(training.read_text()));previous=[r for r in previous if r['digest'] in source]
  assert len(source)==len(previous)
 else:training.write_text(json.dumps([r['digest'] for r in previous]))
 rivals=[actor(),actor()]
 try:
  with ThreadPoolExecutor(2) as pool:
   for b in range(blocks):
    if (FRESH/'qualified.json').exists():return
    schedule=FRESH/f'plan-{stage}-{b:04d}.json'
    if not schedule.exists():
     picked=propose(previous,stage,b)
     schedule.write_text(json.dumps([skeleton(q)for q in picked],separators=(',',':')))
    else:picked=[restore(m)for m in json.loads(schedule.read_text())]
    group=[]
    for h in range(0,len(picked),2):
     fs=[pool.submit(duelOne,rivals[c],m,stage,8*b+h+c)for c,m in enumerate(picked[h:h+2])]
     result=[f.result() for f in fs]
     for r in result:
      assert r['digest'] not in {x['digest']for x in previous}
      if r['first']>=350:
       if not (FRESH/'qualified.json').exists():(FRESH/'qualified.json').write_text(json.dumps(r,indent=1))
       print('QUALIFIED',stage,r['no'],r['first'],flush=True);return
     group+=result
    previous+=group
    print('stage',stage,b+1,'first',*[r['first']for r in group],'mean',round(mean(r['first']for r in group),2),'pt',round(mean(r['pt']for r in group),3),'peak',max(r['first']for r in previous),flush=True)
 finally:
  for a in rivals:a.close()
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--stage',type=int,default=5);p.add_argument('--blocks',type=int,default=16)
 opt=p.parse_args();run(opt.stage,opt.blocks)
