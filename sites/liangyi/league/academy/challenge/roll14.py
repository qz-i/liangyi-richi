from parallel14 import *
from route_trial import build
import argparse,shutil

def lock(src,name,ep=None):
 src=folder/'networks'/src
 out=folder/'bundles'/name;out.mkdir(exist_ok=True,parents=True)
 for k in ('risk.tree','value.tree','opening.tree','paired.tree','supply-v1.supply','policy.net'):
  p=src/k if not ep or k!='policy.net' else src/f'epoch-{ep:02d}.net'
  if not (out/k).exists():shutil.copyfile(p,out/k)
  assert digest(out/k)==digest(p)
 return out

def run(args,custom=None):
 out=folder/'paired'/args.name
 plan=folder/'corpora/golden/plan.json';rows=get(plan)['matches']
 if custom:
  net,model,exe,width=custom
 else:
  net=lock(args.net,args.name,args.epoch)
  model=build(2,args.variant)
  exe='pathroll.exe';width=544
 spec=dict(seed=args.seed,prob=args.prob,model=model,base=digest(plan),program=digest(folder/exe),net=digest(net/'policy.net'))
 if custom:spec.update(width=width,assets=get(net/'lock.json'))
 if (out/'spec.json').exists():assert spec==get(out/'spec.json')
 else:save(out/'spec.json',spec)
 data=folder/'raw'/args.name;data.mkdir(exist_ok=True,parents=True)
 t=time.perf_counter()
 with Team(exe,workers=args.workers,weights=net) as team:
  def job(pos):
   label=data/f'{pos:06}.bin';tmp=label.with_suffix('.work');log=out/f'{pos:06}.json'
   if label.exists() and log.exists():assert digest(label)==get(log)['checksum'];return
   s=folder/'raw/golden'/f'{pos:06}'/'play.raw'
   a=team.arena()
   a.add(8,model);a.send(7,tmp,s,args.seed+pos,args.prob)
   a.proc.stdin.write(''.join(' '.join(map(str,f[3:]))+'\n'for f in rows[pos:pos+500]));a.proc.stdin.flush()
   resp=a.proc.stdout.readline().split()
   assert len(resp)==9,(pos,resp)
   q=dict(zip('hands cuts sampled checks n net changed proposed missing'.split(),map(int,resp)))
   assert tmp.stat().st_size==width*q['n']
   q['checksum']=digest(tmp);q['start']=pos
   tmp.replace(label);save(log,q)
   print(pos,round(time.perf_counter()-t,2),*resp,flush=True)
  list(team.pool.map(job,range(getattr(args,'start',0),args.end,500)))
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('--net',default='horizon14');p.add_argument('--epoch',type=int)
 p.add_argument('--workers',type=int,default=20);p.add_argument('--variant',type=int,default=0)
 p.add_argument('--seed',type=int,default=1337261);p.add_argument('--end',type=int,default=64000)
 p.add_argument('--prob',type=int,default=160)
 run(p.parse_args())
