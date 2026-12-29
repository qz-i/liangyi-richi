"""Train on successive, never reused 1000-hanchan blocks. A policy is
frozen and fingerprinted before each block. The complete sequence,
including misses, remains public. A later proof run is kept separate.

This is sequential model selection, so the best block must never be used
as an estimate of the underlying win probability.
"""
from development import *
import argparse
from concurrent.futures import ThreadPoolExecutor
FRESH=BUILD/'fresh';FRESH.mkdir(exist_ok=True)
# Reserve disjoint bands of the deck generator's internal counter. The
# multiplier is the league PRNG increment; adjacent blocks cannot overlap.
# Also reject any 32-bit game seed previously used in the prior published
# checks when preparing a proof run.
def counter(stage,step):
 return (0x382547eb+(stage*15000000+step*1400)*0x6D2B79F5)&0xffffffff
def skeleton(m):
 return {k:v for k,v in m.items() if k!='tweak'}
def restore(m):return {**m,'tweak':[[0.]*len(K) for _ in range(48)]}
def adjust_global(m,r,e):
 bounds={
 'progress':(2,12),'accept':(.03,.38),'wait':(.2,2.6),'value':(.08,1.6),'dora':(.3,3.4),
 'link':(.22,1.45),'duo':(.05,1.3),'yaku':(.25,2.3),'simple':(.1,2.8),'isolate':(.015,1.0),
 'honor':(.06,2.4),'back':(.005,.57),'risk':(1.7,14.),'fold':(2.,17.),'visible':(.22,2.5),
 'declare':(.28,3.8),'furiten':(1.,12.),'opening':(.45,5.),'claim':(.25,4.),'advantage':(.1,2.7),
 'endgame':(.15,3.6),'danger':(.2,3.),'flush':(.08,1.9),'badwait':(2.,16.),'shape':(.1,2.6),
 'pairs':(.2,4.5),'sacrifice':(.3,4.1),'wall':(.25,2.5),'limit':(.15,4.8),'side':(.2,4.),'push':(.25,6.8),'last':(1.,12.)
 }
 x=deepcopy(m);amount=r.choice([.22,.38,.7,.95]);changed=False
 for j,k in enumerate(K):
  if r.random()>amount:continue
  l,h=bounds[k]
  cur=x['v'][j]
  x['v'][j]=round(max(l,min(h,cur*math.exp(r.gauss(0,e))+r.gauss(0,(h-l)*e*.035))),6)
  changed|=cur!=x['v'][j]
 return x if changed else adjust_global(m,r,e)
def seeds0():
 z=[]
 def add(rev,risk,back,**g):
  d=dict(visible=.87,fold=7.,opening=2.95,claim=1.5,back=back,advantage=1.05,risk=risk)
  z.append(model(revision=rev,**{**d,**g}))
 add(8,7.6,.18,dora=1.24,claim=1.75,opening=2.6)
 add(8,6.2,.16,visible=.82,advantage=1.1,accept=.13,declare=1.42,wait=1.23,opening=3.,claim=1.45)
 add(8,9.4,.06,visible=.92,advantage=1.6,wait=.76)
 add(8,5.5,.22,dora=1.44,opening=1.88,claim=2.18,declare=2.12)
 add(6,6.5,.26,fold=6.,visible=.91,opening=1.7,claim=1.55)
 add(8,7.,.10,dora=1.65,opening=2.41,claim=1.95,wait=1.61,advantage=1.45)
 add(8,6.,.17,dora=1.28,opening=1.7,claim=2.2,wait=1.05,accept=.2,progress=5.3)
 add(8,5.,.12,dora=1.44,opening=2.6,claim=1.8,wait=.58,push=4.9,declare=2.2)
 return z
def grade(row):
 return row['first']+2.1*row['pt']+.003*row['net']
def duelOne(arena,m,stage,j):
 seed=counter(stage,j);code=encode(m);prefix=FRESH/f's{stage}-{j:05d}'
 meta=prefix.with_suffix('.json')
 if meta.exists():
  rec=json.loads(meta.read_text())
  assert seed==rec['seed'] and code==rec['digest'] and m==restore(rec['model'])
  return rec
 plan=dict(stage=stage,no=j,digest=code,seed=seed,count=1000,ids=IDS,model=skeleton(m))
 prefix.with_suffix('.plan').write_text(json.dumps(plan,separators=(',',':')))
 arena.add(m)
 result=arena.duel(IDS,seed,trace=prefix.with_suffix('.csv'))
 rec=dict(**plan,**result)
 prefix.with_suffix('.tmp').write_text(json.dumps(rec,separators=(',',':')))
 prefix.with_suffix('.tmp').replace(meta)
 prefix.with_suffix('.plan').unlink()
 return rec
def evolve(stage,starters,blocks,batch=8,jobs=2):
 assert len(starters)==batch
 rng=random.Random(34725719+stage*2470621)
 actors=[actor()for _ in range(jobs)];seen=set();history=[];parents=[]
 beginning=FRESH/f'init-{stage}.json'
 if not beginning.exists():beginning.write_text(json.dumps([skeleton(i)for i in starters],separators=(',',':')))
 assert [skeleton(i)for i in starters]==json.loads(beginning.read_text())
 try:
  with ThreadPoolExecutor(jobs) as pool:
   for b in range(blocks):
    pop=[]
    if not b:pop=starters
    else:
     for j in range(batch):
      new=parents[rng.choice([0,0,1,1,2,3])]
      if j%3==2:
       other=parents[rng.randrange(4)]
       new=deepcopy(new);new['v']=[round((a+c)*.5,6) for a,c in zip(new['v'],other['v'])]
      z=adjust_global(new,rng,[.075,.13,.21,.34,.36,.25,.49,.58][j%8])
      while encode(z) in seen:z=adjust_global(new,rng,.19)
      pop.append(z)
    for m in pop:
     assert encode(m) not in seen
     seen.add(encode(m))
    rows=[]
    for q in range(0,len(pop),jobs):
     fs=[pool.submit(duelOne,actors[h],m,stage,b*batch+q+h)for h,m in enumerate(pop[q:q+jobs])]
     out=[f.result()for f in fs];rows.extend(out);history.extend(out)
     win=next((r for r in out if r['first']>=350),None)
     if win:
      print('NEW QUALIFICATION',win['stage'],win['no'],win['first'],flush=True)
      (FRESH/'qualified.json').write_text(json.dumps(win,indent=1))
      return win
    rank=sorted(rows,key=grade,reverse=True)
    parents=[restore(i['model'])for i in rank[:3]]
    # Anchor to the strongest of the previous four batches.
    parents.append(restore(max(history[-4*batch:],key=grade)['model']))
    print('step',stage,b+1,'first',*[r['first']for r in rows],'mean',round(mean(r['first']for r in rows),2),'pt',round(mean(r['pt']for r in rows),3),'peak',max(r['first'] for r in history),flush=True)
 finally:
  for a in actors:a.close()
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--stage',type=int,default=1);p.add_argument('--blocks',type=int,default=12);p.add_argument('--jobs',type=int,default=2)
 args=p.parse_args();stage=args.stage
 seeds=seeds0() if stage==1 else [restore(i)for i in json.loads((FRESH/f'init-{stage}.json').read_text())]
 evolve(stage,seeds,args.blocks,jobs=args.jobs)
