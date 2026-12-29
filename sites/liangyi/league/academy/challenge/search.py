"""Population search. Compare every policy on the same deals per generation,
keep survivors, then challenge on independent development schedules.
Fresh certification schedules are created only after search, in protocol.py."""
from train import *
import argparse,concurrent.futures,array,itertools
from collections import defaultdict
def opponentset(a,opps):
 if opps:
  for j,m in enumerate(opps):a.add(j+9,m)
  return [9,10,11]
def report(q,n):
 return dict(n=n,p1=q['first']/n,p2=q['top2']/n,rank=q['rank'],pt=q['pt'],net=q['net'],win=q['won']/q['hands'],dealt=q['dealt']/q['hands'])
def utility(goal,q,n):
 # Expected tournament conditions are the main target. Smooth lower-variance
 # secondary returns reduce the temptation to chase lucky one-off jackpots.
 r=report(q,n);p1=r['p1']-.25;p2=r['p2']-.5;rank=(2.5-r['rank'])*.30;pt=r['pt']/77.;d=r['net']/44500
 # Goal 1 is specifically exclusive first place. Keep a small smooth
 # placement/points tie-break, but don't let chip gain overwhelm the target.
 components={0:(.21,.29,.24,.10,.16),1:(.90,.02,.06,.01,.01),2:(.02,.05,.80,.04,.09),3:(.01,.85,.10,.02,.02)}
 return sum(x*y for x,y in zip(components[goal],[p1,p2,rank,pt,d]))
def joined(q,n,r,m):
 out={k:q[k]+r[k] for k in q}
 for k in ['rank','pt','net']:out[k]=(q[k]*n+r[k]*m)/(n+m)
 return out
def clamp(x,lo,hi):return min(hi,max(lo,x))
lo=[.47,.32,0, -2,-380,-70,-15,-100, .0,0.,0,-120,-50,-5,-5, -300,0,-290,-300,-140,-40,0,-180,0, -650,-200,-280,-280,-100,0,0,-220]
hi=[1.75,1.8,1.6, 16,750,165,210,330, 2.,1.,1300,355,180,18,9, 1250,1400,1300,770,460,170,1.,1200,1.45, 460,700,650,580,360,1400,1700,610]
scale=[.19,.23,.32,3.5,184,40,58,81,.47,.26,288,86,43,3.,2.4,310,352,355,245,112,33,.27,300,.42,164,158,160,116,89,350,335,145]
assert len(scale)==len(lo)==len(hi)==32
def mutate(r,a,b,amt):
 m=dict(a);z=r.random()*.9;v=[]
 for k,(x,y)in enumerate(zip(a['v'],b['v'])):
  w=(x if r.random()<.38 else x+z*(y-x))+r.gauss(0,scale[k]*amt)*(1 if r.random()<.58 else .15)
  v.append(round(clamp(w,lo[k],hi[k]),6))
 m['v']=v
 m['adjust']=[round(x*(1.-z)+y*z,5)for x,y in itertools.zip_longest(a['adjust'],b['adjust'],fillvalue=0.)]
 if len(m['adjust'])>=49:
  settings=[(0.,1.,.175),(-60.,220.,50.),(300.,4000.,310.),(0.,640.,80.),(.01,1.75,.18),(.05,2.,.36),(.05,2.,.32),(.05,2.,.34),(.05,2.,.34),(0.,500.,93.),(-200.,600.,115.),(.0,1.,.23),(.0,1.2,.23),(0.,1.7,.28),(0.,1.8,.32),(.0,2.,.48),(0.,1.,0.)]
  for j,(low,high,sd) in enumerate(settings):
   k=j+32
   if j==0 and not a['adjust'][k] and not b['adjust'][k]:continue
   if j==16:
    m['adjust'][k]=float(r.random()>.16);continue
   m['adjust'][k]=round(clamp(m['adjust'][k]+r.gauss(0,sd*amt)*(1 if r.random()<.55 else .12),low,high),5)
 if len(m['adjust'])>=64:
  # The learned call evaluator has its own public input scale and call
  # gate. Mutate both so the population can back away from a noisy call.
  knobs=[(0.,1.,.22),(-850.,850.,210.),(-400.,500.,155.),(-1.,1.,.25),(-.8,.8,.20),(-.8,.8,.20)]
  for j,(low,high,sd) in enumerate(knobs):
   k=49+j
   m['adjust'][k]=round(clamp(m['adjust'][k]+r.gauss(0.,sd*amt)*(1. if r.random()<.6 else .2),low,high),5)
 return m
def playlist(a,schedule,models):
 rows=[]
 for m in models:
  a.add(8,m);q=a.play(schedule)
  rows.append(q)
 return rows
def main(args):
 path=folder/'search'/args.name;path.mkdir(parents=True,exist_ok=args.resume)
 if (path/'screen.json').exists():raise FileExistsError(path/'screen.json')
 goal=args.goal;r=random.Random(args.seed);start=time.time()
 inputs=[json.loads(Path(p).read_text()) for p in args.initial]
 opps=[json.loads(Path(p).read_text())for p in args.opponents]
 h=path/'work.jsonl'
 count=0;used=set();saved=defaultdict(list)
 if args.resume and h.exists():
  for line in h.read_text().splitlines():
   rec=json.loads(line);saved[rec.pop('stage')].append(rec)
 seedfile=folder/('training-seeds-'+args.name+'.bin')
 known=array.array('I');offset=0
 if args.resume and seedfile.exists():known.frombytes(seedfile.read_bytes())
 with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers)as pool:
  machines=[Arena()for _ in range(args.workers)]
  for a in machines:load(a,args.weights);rivals=opponentset(a,opps)
  def compete(models,n,reuse=False):
   nonlocal count,offset
   schedule=fixture(r.getrandbits(64),n,8,rivals,used)
   seeds=array.array('I',(row[0]for row in schedule))
   if offset<len(known):
    assert known[offset:offset+n]==seeds,'Different training schedule'
   else:
    assert not reuse,'Missing checkpoint seeds'
    with seedfile.open('ab')as f:seeds.tofile(f)
   offset+=n
   count+=n*len(models)
   if reuse:return
   results=[pool.submit(playlist,mach,schedule,models[i::len(machines)]) for i,mach in enumerate(machines)]
   sums=[job.result()for job in results]
   return [sums[j%len(machines)][j//len(machines)]for j in range(len(models))]
  def train(m):
   z=dict(m,revision=100+goal)
   return curriculum(machines[0],z) if args.refit else z
  pop=[train(m)for m in inputs]
  if not pop:
   pop=[curriculum(machines[0],policy(goal,k),path/('initial-'+str(k)+'.json'))for k in [0,1,2,3]]
  cache={}
  for gen in range(args.rounds):
   trial=pop[:]
   while len(trial)<args.width:
    amt=.95*max(.45,1.-gen*.085)
    child=mutate(r,r.choice(pop),r.choice(pop),amt)
    trial.append(train(child) if args.each_generation else child)
   def rank(q):return utility(goal,q['q'],q['n'])
   if gen in saved:
    scores=saved[gen]
    assert sorted(map(fingerprint,trial))==sorted(fingerprint(z['model'])for z in scores)
    top=sorted(scores[:args.keep],key=rank,reverse=True)
    compete(trial,args.small,True)
    if args.more:compete(top,args.more,True)
    assert all(z['n']==args.small+args.more for z in top)
    print('restored',gen,count,flush=True)
   else:
    rr=compete(trial,args.small)
    scores=[dict(model=m,q=q,n=args.small)for m,q in zip(trial,rr)]
    scores.sort(key=rank,reverse=True)
    top=scores[:args.keep]
    if args.more:
     second=compete([z['model']for z in top],args.more)
     for z,b in zip(top,second):z['q']=joined(z['q'],z['n'],b,args.more);z['n']+=args.more
    top.sort(key=rank,reverse=True)
    (path/f'best-{gen}.json').write_text(json.dumps(top[0]['model'],indent=1))
    tmp=path/'work.tmp'
    tmp.write_text((h.read_text() if h.exists() else '')+''.join(json.dumps(dict(stage=gen,**z))+'\n' for z in scores))
    tmp.replace(h)
   for z in scores:
    key=fingerprint(z['model']);b=cache.get(key)
    cache[key]=dict(z) if b is None else dict(model=z['model'],q=joined(z['q'],z['n'],b['q'],b['n']),n=b['n']+z['n'])
   pop=[z['model']for z in top[:max(2,args.keep//2)]]
   print('round',gen,'matches',count,'sec',round(time.time()-start,1),'dev n',top[0]['n'],summary(top[0]['q']),flush=True)
  finalists=sorted([z for z in cache.values()if z['n']>=args.small+args.more],key=lambda z:rank(z)-.50/math.sqrt(z['n']),reverse=True)[:args.finalists]
  final=compete([k['model']for k in finalists],args.finish)
  hold=[dict(model=m['model'],q=q,n=args.finish)for m,q in zip(finalists,final)]
  hold.sort(key=rank,reverse=True)
  (path/'screen.json').write_text(json.dumps(dict(total=count,finalists=hold),indent=1))
  for j,v in enumerate(hold):
   (path/f'candidate-{j}.json').write_text(json.dumps(v['model'],indent=1))
   print('screen',j,summary(v['q']),flush=True)
  print('elapsed',round(time.time()-start,3),'matches',count,flush=True)
  for a in machines:a.close()
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('goal',type=int)
 p.add_argument('--resume',action='store_true')
 p.add_argument('--each-generation',action='store_true',help='Refit each new child on the critical mistakes, implies --refit')
 for k,v in dict(rounds=6,width=12,keep=4,small=310,more=490,finalists=4,finish=1300,workers=2,seed=317174).items():p.add_argument('--'+k,type=int,default=v)
 p.add_argument('--refit',action='store_true');p.add_argument('--weights',default=str(folder));p.add_argument('--initial',nargs='*',default=[]);p.add_argument('--opponents',nargs='*',default=[])
 args=p.parse_args()
 args.refit |= args.each_generation
 main(args)
