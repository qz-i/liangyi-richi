"""Development trials for the payoff network. All versions play the same
schedule on a screen, none of these fixtures is allowed into verification."""
from train import *
from search import summary,report,utility
from corpus import allocate
import shutil,argparse
def prepare(network):
 path=folder/'networks'/network
 assert (path/'policy.net').exists()
 for filename in ['risk.tree','value.tree','opening.tree','paired.tree','supply-v1.supply']:
  dst=path/filename
  if not dst.exists():shutil.copyfile(folder/filename,dst)
 return path
def legacy(goal):
 return json.loads((folder/'search'/f'iter5_{goal}'/'candidate-0.json').read_text())
def build(goal=2,variant=0):
 # offsets used by the residual fit, risk of an immediate discard,
 # shape correction, and payoff-to-placement conversion.
 v=[1.,.92,.74, 3.1,60.,15.,50.,58.,.39,.42,140.,35.,17.,1.2,1.8,
    190.,440.,275.,85.,85.,35.,.87,160.,.7, -85.,80.,120.,100.,48.,220.,250.,120.]
 c=[.15,.16,67.,0.,.0,1.,1.,1.,.6,0.,0.,.0,.72,.92,0.,0.,1.,0.,0.,0.,0.,0.,0.,0.,
    1.,85.,330.,.75,64.,18.,140.,95.]
 if variant==1:
  # Minimal positional/shape corrections.
  v[3:8]=[0.]*5;v[10:21]=[0.]*11;v[22:]=[0.]*10
  c[0:3]=[0.]*3;c[12]=0.;c[24]=2.;c[25:27]=[0.,0.];c[29:32]=[0.,0.,0.]
 if variant==2:
  # Protect the reliable shape knowledge of the fixed tactical policy.
  c[3:8]=[110.,.13,.36,.78,1.25];c[11]=.53
 if variant==3:
  # Rate of acquisition, dora retention and open yaku.
  v[3:8]=[7.2,140.,28.,110.,100.]
  v[11:15]=[62.,48.,3.2,3.4]
  v[24:29]=[50.,105.,120.,145.,60.]
  c[1:3]=[.25,105.];c[24]=0.
 if variant==4:
  v[0:4]=[1.27,1.16,1.07,4.8]
  v[4:8]=[-25.,14.,60.,60.]
  v[20]=58.;v[24]=-160.
  c[11]=.31;c[12]=.90
 if variant==5:
  # Fewer shortcuts, fewer speculative calls.
  v[0:4]=[1.05,.75,.52,6.]
  v[4:8]=[190.,18.,105.,118.];v[15:20]=[200.,870.,340.,-35.,165.]
  c[1:3]=[.18,84.];c[11]=1.;c[17]=1.;c[18]=150.;c[24]=0.
 if goal==1:
  v[4]+=68;v[9]+=.14;v[30]+=115
 if goal==3:
  v[8]+=.18;v[29]+=130;v[20]+=12
 return dict(revision=200+goal,v=v,adjust=[0.]*32+c)
def errors(a,model):
 examples=json.loads((folder/'examples.json').read_text())
 examples=[e for e in examples if 'extra' not in e['position'] and len(e['options'])==2]
 rows=choices(a,model,examples)
 # Noise-aware regret on the hard examples. This is an in-sample
 # diagnostic only, never a proxy for the qualification thresholds.
 err=tot=bad=pos=correct=wrong=0
 for e,v,b,gap,w,allopts in rows:
  diff=b[3]-v[3]
  tot+=abs(gap)*w;err+=abs(gap)*w*(diff*gap<=0)
  bad+=gap>0 and diff<=0;pos+=gap>0
  correct+=gap!=0 and diff*gap>0;wrong+=gap!=0 and diff*gap<=0
 return dict(examples=len(rows),mistakes=int(pos),unfixed=int(bad),correct=int(correct),wrong=int(wrong),weightedLoss=round(err/max(1,tot),5))
def main(args):
 path=folder/'trials'/args.name;path.mkdir(exist_ok=True,parents=True)
 policy=prepare(args.network);plans=allocate('trial-'+args.name,args.seed,args.n,True)
 begin=time.monotonic();goal=args.goal
 with Arena(args.exe)as a:
  load(a,policy)
  for name in args.variants:
   out=path/(name+'.json')
   if out.exists():continue
   if name=='old':m=legacy(goal)
   elif name=='reference':m=roster['pool'][0]
   elif name.isdigit():m=build(goal,int(name))
   else:
    assert name.startswith('fit')
    m=curriculum(a,build(goal,int(name[3:])),path/(name+'-training.json'))
   same=errors(a,m) if m['revision']>=100 else {}
   a.add(8,m);t=time.monotonic();result=a.play(plans,path/(name+'.csv'))
   duration=time.monotonic()-t
   info=dict(model=m,weights=policy.name,stats=result,report=report(result,args.n),mistakes=same,
     seconds=duration,score=utility(goal,result,args.n))
   out.write_text(json.dumps(info,indent=1))
   print(name,round(time.monotonic()-begin,2),round(duration/args.n*1000,2),summary(result),same,flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('name');p.add_argument('network')
 p.add_argument('--goal',type=int,default=2);p.add_argument('--exe',default='pathmatch')
 p.add_argument('--n',type=int,default=200);p.add_argument('--seed',type=int,default=6763682)
 p.add_argument('--variants',nargs='+',default=['0','old','reference','1','2','3','4','5','fit0','fit3'])
 main(p.parse_args())
