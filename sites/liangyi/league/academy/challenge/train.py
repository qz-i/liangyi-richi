"""A high-regret curriculum, followed by selection on complete hanchans.
Only feature coefficients and policy parameters enter a contest."""
from lab import *
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
# risk ri/open/closed, acceptance, riichi, wait, speed, dora,
# hold, chase, late tempo, yaku, pair, reach potential, reach width,
# late penalty, dead, late declaration, under riichi, backstep, safe stock,
# danger mix, no-ten penalty, hard-example correction,
# open, already open, first yakuhai, tenpai, bonus, lead, target value, early.
default=[1.,1.,.8,3.,50.,32.,46.,52.,.72,.54,350.,60.,25.,4.,1.5,370.,380.,280.,110.,95.,24.,.85,220.,.70, -115.,110.,75.,75.,48.,300.,285.,100.]
def policy(goal,level=0):
 w=default[:]
 if level==1:
  w[:21]=[1.,1.,1.,0.,0.,0.,0.,0.,.45,.38,225.,0.,0.,0.,0.,140.,50.,0.,0.,0.,0.]
  w[22]=80.;w[24:]=[-60.,60.,0.,0.,0.,230.,260.,50.]
 if level==2:
  w[:8]=[.91,.78,.60,7.,225.,55.,90.,75.]
  w[24:]=[30.,125.,80.,115.,60.,350.,270.,100.]
 if level==3:
  w[:8]=[1.28,1.13,.9,3.,155.,55.,36.,100.]
  w[24:]=[-220.,105.,115.,115.,120.,370.,210.,90.]
 if goal==1:
  w[9]*=1.25;w[4]+=55;w[7]+=15;w[30]+=60
 if goal==3:
  w[8]*=1.16;w[29]+=125;w[24]+=10;w[20]+=10
 return dict(revision=100+goal,v=w,adjust=[0.]*32)
def load(a,path=None):
 a.send(5,str(path or folder))
def choices(a,model,examples,detail=False):
 a.add(8,model);out=[]
 for e in examples:
  code=e['position']['data']
  a.send(6 if detail else 3,8,len(code),*code)
  values=a.proc.stdout.readline().split()
  if not values:raise RuntimeError('feature decoder failed')
  arr=np.array(values[1:],float).reshape(int(values[0]),70 if detail else 38)
  def kind(t):
   t=int(t);return (t%136//4,t%136 in (16,52,88),t>=136)
  def find(action):
   prefix,t=action.split('-');q=int(t)+136*(prefix=='riichi')
   return next((row for row in arr if kind(row[0])==kind(q)),None)
  o=e['options'];ref=find(e['actual']);other=next(x for x in o if x['action']!=e['actual'])
  alt=find(other['action'])
  if ref is None or alt is None:continue
  val=next(x['mean']for x in o if x['action']==e['actual'])
  raw=other['mean']-val
  se=e['uncertainty']
  # Shrink an uncertain comparison continuously. Use the exact contribution
  # of this mistake to that hand's score as an additional sample weight.
  gap=raw/(1.+(1.96*se/max(.001,abs(raw)))**2)
  importance=e['weight']*(1.+min(10.,e['scoreLoss']*1.2))
  out.append((e,ref,alt,gap,importance,arr))
 return out
def curriculum(a,model,output=None):
 examples=json.loads((folder/'examples.json').read_text())
 examples=[e for e in examples if 'extra' not in e['position'] and len(e['options'])==2]
 rows=choices(a,model,examples)
 assert len(rows)>100
 x=np.vstack([r[2][6:]-r[1][6:] for r in rows]);t=np.array([r[3]for r in rows])
 w=np.array([r[4]for r in rows]);pred=np.array([r[2][3]-r[1][3]for r in rows])
 # Refit residuals only. Keep anchors against reversing previously sound
 # moves. No hand index, tile code, seed or action lookup is a feature.
 l=np.array(model['adjust'][:32],float)
 reg0=np.eye(32)*14
 history=[]
 for i in range(5):
  before=pred.copy()
  residual=np.where(t*(pred-t)>0,0,t-pred)
  residual=np.where(abs(t)<20,0,residual)
  weight=w*(.4+.6*np.minimum(1.,np.abs(t)/125.))
  g=x.T@(residual*weight)
  h=(x.T*weight)@x+reg0
  dl=np.clip(np.linalg.solve(h,g),-110,110)
  l+=.45*dl
  pred+=.45*model['v'][23]*(x@dl)
  history.append(dict(step=i+1,lambdaNorm=float(np.linalg.norm(l)),before=float(np.sum(w*np.maximum(t,0)*(before<=0))),after=float(np.sum(w*np.maximum(t,0)*(pred<=0)))))
 out=dict(model,adjust=np.round(l,5).tolist()+model['adjust'][32:])
 if output:
  rowsAfter=choices(a,out,examples)
  details=[]
  for e,r,b,gap,impact,arr in rowsAfter:
   best=max(arr,key=lambda x:x[3])
   details.append(dict(id=e['index'],scoreLoss=e['scoreLoss'],weightedGap=gap*impact,meanDifference=gap,reestimated=float(b[3]-r[3]),original=e['actual'],top=int(best[0]),before=int(r[0]),alternative=int(b[0])))
  output.write_text(json.dumps(dict(model=out,usable=len(rows),history=history,moves=details),indent=1))
 return out
def summary(q):
 n=q['hands'];w=max(1,q['won']);d=max(1,q['dealt'])
 return [q['first'],q['top2'],round(q['rank'],4),round(q['pt'],2),round(q['net']),*[round(100.*q[k]/n,2)for k in ['won','dealt','opened','riichi']],round(q['winPoints']/w),round(-q['paid']/d)]
if __name__=='__main__':
 with Arena() as a:
  load(a)
  for level in range(4):
   m=curriculum(a,policy(2,level),folder/f'fit-{level}.json')
   a.add(8,m);start=time.time();q=a.play(fixture(51687221,400));print(level,summary(q),time.time()-start,flush=True)
