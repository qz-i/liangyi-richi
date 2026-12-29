"""Shared-deal challenger development. This is always training, not verification.
Record policy, opponent assignments, exact asset version, game-level scores,
and promotion diagnostics. Regenerate the same partial run safely."""
from route_trial import *
import itertools,os,csv,math
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def bundle(network,fit,choice):
 original=prepare(network)
 out=folder/'bundles'/f'{network}-{fit}-{choice}';out.mkdir(exist_ok=True,parents=True)
 for src in [*original.glob('*.tree'),original/'policy.net',original/'supply-v1.supply',folder/'fitted'/fit/(choice+'.linear')]:
  at=out/(src.name if src.suffix!='.linear' else 'judge.linear')
  if not at.exists():shutil.copyfile(src,at)
  assert digest(src)==digest(at)
 return out
def challenger(goal,number):
 variant=number%6;seed=build(goal,variant)
 m=seed['v'];c=seed['adjust'][32:];seed['revision']=300+goal
 w=[.84,1.,.93,.89,1.,.34,3100.,72.,440.,460.]+[0.]*22
 c[3:9]=[47.,.12,.88,1.25,1.27,.75]
 c[11]=1.;c[17]=.92;c[18]=140.;c[19]=15.;c[20:23]=[180.,125.,75.]
 if variant==1:
  c[3:9]=[0.,0.,1.,1.,1.,1.]
  w[0:9]=[1.,1.,1.,1.,1.,0.,4800.,0.,480.]
  c[12]=.65;c[24]=1.
 if variant==2:
  c[3:9]=[85.,.22,.75,.90,1.,.68];c[11]=.61
  w[5]=.14
 if variant==3:
  c[3:9]=[37.,.06,.82,1.,1.22,.78];c[11]=.36
  w[0:6]=[.76,1.,1.,1.,.95,.42]
 if variant==4:
  c[3:9]=[145.,.19,.58,.86,1.,.46];c[11]=1.
  w[0:6]=[.83,1.,1.,1.,.93,.14]
 if variant==5:
  c[3:9]=[85.,.18,.59,1.04,1.16,.58];c[11]=.44
  w[0:6]=[1.,1.,1.,1.,1.08,.34]
 if number>=6:
  # Force preservation of speed when the alternate learner asks for a
  # confident hand-shape reversal on weak evidence.
  c[3]*=1.45;c[4]*=1.35;c[11]=1.;w[7]=210.
  c[5]=.45;c[6]*=1.15;c[7]*=1.1;c[8]*=.78
 seed['adjust']=[0.]*32+c+w
 return seed
def lineup(a,code,goal,out):
 if code.startswith('pool'):return roster['pool'][int(code[4:])]
 if code=='old':return legacy(goal)
 if code.startswith('old'):return json.loads((folder/'search'/f'iter5_{goal}'/('candidate-'+code[3:]+'.json')).read_text())
 if code.startswith('plain'):return build(goal,int(code[5:]))
 if code.startswith('learn'):return curriculum(a,challenger(goal,int(code[5:])),out/(code+'-fit.json'))
 if code.startswith('vary'):
  return json.loads((out.parent/'variants'/code[4:]).with_suffix('.json').read_text())
 return challenger(goal,int(code))
def resultfile(place,name):return place/(name+'.json')
def launch(args):
 bundlePath=bundle(args.network,args.fit,args.judge);target=folder/'ladder'/args.name
 target.mkdir(exist_ok=True,parents=True)
 plan=allocate('ladder-'+args.name,args.seed,args.n,True)
 signature=dict(n=args.n,seed=args.seed,goal=args.goal,assets={p.name:digest(p)for p in bundlePath.iterdir()if p.is_file()},
    bundle=bundlePath.name,exe=digest(folder/args.exe),pool=fingerprint(roster['pool']))
 path=target/'lock.json'
 if path.exists():assert signature==json.loads(path.read_text())
 else:path.write_text(json.dumps(signature,indent=1))
 started=time.monotonic()
 with Arena(args.exe)as a:
  load(a,bundlePath)
  for name in args.variants:
   m=lineup(a,name,args.goal,target);trace=target/(name+'.csv')
   done=resultfile(target,name)
   if done.exists():
    assert json.loads(done.read_text())['model']==m
    continue
   diagnostics=errors(a,m)if m['revision']>=100 else {}
   a.add(8,m);t=time.monotonic();result=a.play(plan,trace)
   duration=time.monotonic()-t;lines=trace.read_text().splitlines()
   assert len(lines)==args.n+1
   info=dict(model=m,bundle=bundlePath.name,stats=result,report=report(result,args.n),diagnostics=diagnostics,
      seconds=duration,score=utility(args.goal,result,args.n))
   done.write_text(json.dumps(info,indent=1))
   print(name,round(time.monotonic()-started,2),round(duration/args.n*1000,2),summary(result),diagnostics.get('weightedLoss','na'),flush=True)
def cli():
 p=argparse.ArgumentParser();p.add_argument('name');p.add_argument('fit');p.add_argument('--network',default='pilot')
 p.add_argument('--judge',default='rigid');p.add_argument('--goal',type=int,default=2);p.add_argument('--exe',default='pathmatch')
 p.add_argument('--n',type=int,default=640);p.add_argument('--seed',type=int,default=197712004)
 p.add_argument('--variants',nargs='+',default=['0','old','pool0','1','2','3','4','5','learn0','learn5'])
 return p.parse_args()
if __name__=='__main__':launch(cli())
