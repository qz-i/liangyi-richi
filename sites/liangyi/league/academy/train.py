"""Evolve public tactics. The same 1000 hanchan challenge is used throughout
one lineage's selection. The independent repeat never feeds the optimizer."""
from runner import *
from copy import deepcopy
from concurrent.futures import ProcessPoolExecutor
import csv, argparse
D=BUILD/'run'
D.mkdir(parents=True,exist_ok=True)
# Fixed, disjoint seed streams for groups: practice, qualification and audit.
def stream(id,phase):
 return 20261227+id*10000019+phase*71192891
def read(id):
 return json.loads((D/f'{id}.json').read_text())
def assign(a,id):
 if id<=24:return
 model=read(id)['model']
 assign(a,model['parent']);a.add(model)
def challenge(id):
 refs=list(range(22+3*((id-25)//3),25+3*((id-25)//3)))
 return [id,*refs]
def adjust(model,rng,base=True,step=.2,group=None):
 z=deepcopy(model)
 v=z['v']
 change=[i for i,k in enumerate(K) if rng.random()<rng.choice([.35,.65,.9])]
 if not change:change=[rng.randrange(len(K))]
 if group is None:group=rng.randrange(12)
 for i in change:
  aug=step*baseline[i]*rng.gauss(0,1)
  if base:v[i]=round(max(.3*baseline[i],min(2.75*baseline[i],v[i]+aug)),6)
  else:
   w=z['tweak'][group]
   w[i]=round(min(.9*baseline[i],max(-.8*v[i],w[i]+aug)),6)
 return z
def selectStart(id,a,ids,rng,log):
 lineage=id-3
 if id==37:lineage=34
 m=rootModel(id) if id<=27 else deepcopy(read(lineage)['model'])
 m['id']=id;m['parent']=lineage
 # New generation: partially shrink the fitted tactical deviations,
 # preserve global weights and ancestral pair / gap preferences.
 for j in range(len(m['tweak'])):
  m['tweak'][j]=[round(x*.66,6) for x in m['tweak'][j]]
 if id==37:
  peers=[read(x)['model'] for x in [34,35,36]]
  m['v']=[sum(v)/3 for v in zip(*(x['v'] for x in peers))]
  m['tweak']=[[sum(v)/5 for v in zip(*(expanded(x)[j] for x in peers))] for j in range(48)]
 # Practice on rotating fresh groups; winning the table is the primary
 # utility, with mean net and mean PT used for lower-variance comparison.
 def practice(m,seed,n):
  a.add(m);r=a.duel(ids,seed,n)
  log.writerow(['practice',seed,n,r['first'],r['rank'],r['pt'],r['net']])
  return 100*r['first']/n+.41*r['pt']+.00046*r['net']
 for block in range(4):
  seed=stream(id,1)+block*913357
  options=[m]+[adjust(m,rng,True,scale) for scale in [.07,.1,.15,.23,.29,.38,.42,.55]]
  select=sorted([(practice(z,seed,280),k) for k,z in enumerate(options)],reverse=True)[:3]
  trial={i for _,i in select}|{0}
  scores=[(practice(options[i],seed+31823,850),i) for i in sorted(trial)]
  m=options[max(scores)[1]]
 return m
def run(id,maxit=8000):
 ids=challenge(id)
 if (D/f'{id}.json').exists():return
 a=Arena()
 for who in ids[1:]:assign(a,who)
 rng=random.Random(90301301+17*id)
 prefix=stream(id,2)
 print('training',id,'vs',ids[1:],'challenge',prefix,'blind',stream(id,3),flush=True)
 st=time.time()
 prev=D/f'{id}.progress'
 def seq(t):return tuple(map(seq,t)) if isinstance(t,list) else t
 if prev.exists():
  rec=json.loads(prev.read_text());assert rec['seed']==prefix and rec['ids']==ids
  assert 'state' in rec
  rng.setstate(seq(rec['state']))
  m,steps,best,path=rec['model'],rec['steps'],rec['score'],rec['evolution']
  a.add(m);assert a.duel(ids,prefix)==best
  csvpath=D/f'{id}-search.csv'
  rows=csvpath.read_text().splitlines()
  practice=sum(1 for line in rows if not line.startswith('challenge'))
  csvpath.write_text('\n'.join(rows[:practice+steps])+'\n')
  print('resuming',id,steps,flush=True)
 with open(D/f'{id}-search.csv','a' if prev.exists() else 'w',buffering=1) as f:
  log=csv.writer(f)
  if not prev.exists():
   log.writerow(['stage','seed','matches','first','meanRank','pt','net'])
   m=selectStart(id,a,ids,rng,log)
   best=None;steps=0;path=[]
  def saveProgress():
   tmp=D/f'{id}.tmp'
   tmp.write_text(json.dumps(dict(model=m,steps=steps,score=best,seed=prefix,ids=ids,evolution=path,state=rng.getstate())))
   tmp.replace(D/f'{id}.progress')
  while steps<maxit and (not best or best['first']<350):
   if steps==0:z=m
   else:
    scale=rng.choice([.01,.025,.05,.09,.14,.22,.32])*(1 if steps<200 else .7)
    scope=(rng.random()<.21)
    if scope:scale*=.22
    if steps>=270 and id>=28:
     scale*=rng.choice([.015,.04,.09,.15,.23,.44,1.])
    # Additional degrees of freedom for public score positions. All earlier
    # policies are exactly equal across the four score contexts; expand
    # only after the initial shared-weight optimization.
    if id>=28 and steps>=180:
     if len(m['tweak'])==12:m['tweak']=[g.copy() for g in expanded(m)]
     if scope and rng.random()<.94:scope=False
     cat=rng.randrange(48)
     if steps<1200:scale=rng.choice([.01,.025,.06,.095,.17,.25])
     elif steps<3500:scale=rng.choice([.003,.012,.03,.065,.13,.2])
     else:scale=rng.choice([.001,.005,.012,.028,.045,.06,.12])
     z=adjust(m,rng,scope,scale,cat)
    else:z=adjust(m,rng,scope,scale)
   a.add(z);r=a.duel(ids,prefix,incremental=True)
   steps+=1
   log.writerow(['challenge',prefix,1000,r['first'],r['rank'],r['pt'],r['net']])
   if not best or (r['first'],r['pt'])>(best['first'],best['pt']):
    m=z;best=r;path.append([steps,r['first'],r['pt']]);saveProgress()
    if len(path)<3 or steps%5==0 or best['first']>=350:
     print('selection',id,steps,best['first'],round(best['pt'],3),int(time.time()-st),'s',flush=True)
   if steps%25==0:saveProgress()
   if steps%300==0 or steps==190:
    a.add(m);control=a.duel(ids,prefix)
    if control!=best:raise RuntimeError(('inconsistent',id,steps,control,best))
    print('checked',id,steps,best['first'],int(time.time()-st),'s',flush=True)
   if best['first']>=350:break
  if best['first']<350:
   print('needs work',id,steps,best,flush=True);a.close();return
  a.add(m)
  frozen=a.duel(ids,prefix,trace=D/f'{id}-challenge.csv')
  assert frozen==best
  untouched=a.duel(ids,stream(id,3),trace=D/f'{id}-blind.csv')
  out=dict(ids=ids,seed=prefix,blindSeed=stream(id,3),steps=steps,score=frozen,blind=untouched,evolution=path,model=m)
  (D/f'{id}.json').write_text(json.dumps(out,indent=1))
  print('frozen',id,'challenge',best,'blind',untouched,'rounds',steps,flush=True)
  a.close()
if __name__=='__main__':
 args=argparse.ArgumentParser();args.add_argument('--start',default=25,type=int);args.add_argument('--end',type=int,default=37);args.add_argument('--jobs',type=int,default=2)
 opts=args.parse_args()
 for gen in range(25,38,3):
  work=[i for i in range(gen,gen+3) if i<=opts.end and i>=opts.start]
  if work:
   with ProcessPoolExecutor(opts.jobs) as pool:list(pool.map(run,work))
   if any(not (D/f'{i}.json').exists() for i in work):break
