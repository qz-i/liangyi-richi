"""Additional #37 training after the first fixed-course pass.

The first model and its failed blind check remain available. Optimize on
fresh rotating practice groups. Meet the same fixed-course target again.
Pre-register model choice using a separate 8000-match development set,
then do the second independent audit once with a disjoint seed stream.
"""
from train import *
from statistics import mean
from pathlib import Path
import traceback
Q=BUILD/'development'
Q.mkdir(parents=True,exist_ok=True)
IDS=[37,34,35,36]; FIXED=stream(37,2)
DEV=3200105631
AUDIT=3904363217
STUDY=ROOT.parent.parent/'dist/study'
def write(name,obj):(Q/name).write_text(json.dumps(obj,separators=(',',':')))
def get(name):return json.loads((Q/name).read_text())
def original():
 if not (Q/'original.json').exists():
  write('original.json',read(37))
  for branch in ('challenge','blind','search'):
   (Q/f'original-{branch}.csv').write_bytes((D/f'37-{branch}.csv').read_bytes())
 return get('original.json')
def mixed(models, shrink=1.0):
 x=deepcopy(models[0])
 x['id']=37;x['parent']=34
 x['v']=[mean(z) for z in zip(*(m['v'] for m in models))]
 x['tweak']=[[shrink*mean(z) for z in zip(*(expanded(m)[j] for m in models))] for j in range(48)]
 return x
def practice(a,prior):
 if (Q/'practice.json').exists():return get('practice.json')
 rng=random.Random(1470285)
 family=[read(i)['model'] for i in IDS[1:]]
 base=mixed(family,.55)
 flat=mixed([rootModel(37)])
 flat['parent']=34
 pool=[prior,base,flat,mixed([family[0]],.72),mixed([family[1]],.72),mixed([family[2]],.72)]
 # Favor rapid progress and selective folding; validate each family on
 # rotating walls instead of inferring quality from a single deck.
 styles=[
 {'accept':.34,'progress':20.,'link':.55,'dora':1.2,'opening':1.6,'claim':1.75,'risk':4.5,'fold':6.,'wait':1.1},
 {'accept':.25,'progress':9.,'link':.55,'dora':1.38,'opening':1.35,'claim':1.58,'risk':5.4,'fold':6.5,'wait':.8},
 {'accept':.16,'progress':7.,'link':.6,'dora':.85,'opening':1.44,'claim':2.45,'risk':7.,'fold':7.,'declare':1.7},
 {'accept':.23,'progress':11.,'link':.5,'dora':1.4,'opening':2.9,'claim':.62,'risk':5.6,'wait':1.36,'fold':6.7},
 {'accept':.15,'progress':7.5,'link':.58,'dora':.80,'opening':1.67,'claim':1.95,'risk':9.,'fold':8.,'wait':.85},
 {'accept':.28,'progress':15.,'link':.51,'dora':1.,'opening':1.50,'claim':1.96,'risk':10.,'fold':11.,'declare':2.0}]
 for style in styles:
  x=deepcopy(flat)
  for key,z in style.items():x['v'][K.index(key)]=z
  pool.append(x)
 def tryout(x,seed,n,stage):
  a.add(x);score=a.duel(IDS,seed,n)
  acc=100*score['first']/n+score['pt']*.54+score['net']*.00065
  log.writerow([stage,seed,n,score['first'],score['pt'],score['net'],acc])
  return acc
 with (Q/'practice.csv').open('w',buffering=1) as f:
  log=csv.writer(f);log.writerow(['block','seed','count','first','pt','net','objective'])
  for b in range(5):
   seed=1100473883+8713213*b
   if b:
    winners=pool[:3]
    pool=winners+[mixed(winners,.9)]
    for j in range(8):
     parent=winners[rng.choice([0,0,0,1,1,2])]
     pool.append(adjust(parent,rng,True,[.12,.22,.35,.48][j%4]))
   order=sorted([(tryout(x,seed,640,b),i) for i,x in enumerate(pool)],reverse=True)
   finalists=sorted(set([i for _,i in order[:4]]+[0]))
   rank=sorted([(tryout(pool[i],seed+2311122,1450,b+.5),i) for i in finalists],reverse=True)
   pool=[pool[i] for _,i in rank[:3]]
   print('practice',b,[(round(n,2),i)for n,i in rank],flush=True)
  # Finalists all see the same fresh 4,000 games.
  order=sorted([(tryout(x,1650308171,4000,6),i) for i,x in enumerate(pool)],reverse=True)
  x=pool[order[0][1]]
  print('finalists',order,flush=True);write('practice.json',x);return x
def qualify(a,m):
 if (Q/'qualified.json').exists():return get('qualified.json')
 rng=random.Random(411760317)
 path=[];best=None;start=time.time()
 with (Q/'selection.csv').open('w',buffering=1) as f:
  log=csv.writer(f);log.writerow(['stage','seed','matches','first','meanRank','pt','net'])
  for step in range(1,8001):
   if step==1:x=deepcopy(m)
   else:
    # Only small public-position residual changes. The common playing
    # style from the rotating practice set remains frozen throughout.
    amp=rng.choice([.008,.014,.026,.05,.083,.16,.21])
    x=adjust(m,rng,False,amp,rng.randrange(48))
   a.add(x);r=a.duel(IDS,FIXED,incremental=True)
   log.writerow(['challenge',FIXED,1000,r['first'],r['rank'],r['pt'],r['net']])
   if not best or (r['first'],r['pt'])>(best['first'],best['pt']):
    m=x;best=r;path.append([step,r['first'],r['pt']])
   if step%300==0 or step==1 or best['first']>=350:
    a.add(m);assert a.duel(IDS,FIXED)==best
    print('fixed check',step,best['first'],round(time.time()-start),flush=True)
   if best['first']>=350:
    record=dict(model=m,steps=step,score=best,evolution=path,seed=FIXED,ids=IDS)
    write('qualified.json',record);return record
 return None
def run():
 old=original();a=Arena()
 for ref in IDS[1:]:assign(a,ref)
 first=practice(a,old['model']);new=qualify(a,first)
 if new is None:
  print('No further qualifying model');a.close();return
 a.add(old['model']);before=a.duel(IDS,DEV,8000)
 a.add(new['model']);after=a.duel(IDS,DEV,8000)
 assert new['score']==a.duel(IDS,FIXED,trace=Q/'new-challenge.csv')
 # Choice is fixed before the second independent run. No stopping or
 # retraining based on the results of either independent audit.
 select=(after['first']>=before['first']+120 and after['pt']>max(0,before['pt']) and after['net']>0)
 decision=dict(old=before,new=after,selected=select,count=8000,seed=DEV)
 write('decision.json',decision);print('selection',decision,flush=True)
 new['blindSeed']=AUDIT;new['blind']=a.duel(IDS,AUDIT,trace=Q/'new-blind.csv')
 write('new.json',new);print('replication',new['blind'],flush=True)
 a.close()
if __name__=='__main__':run()
