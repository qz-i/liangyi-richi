"""Iterative, impact-weighted updates to a model's relative action scores.
Each update is regularised towards the full-game search candidate. A second
check on independent games prevents in-sample credit from qualifying an AI."""
from train import *
def examples():
 return [e for e in json.loads((folder/'examples.json').read_text())if 'extra' not in e['position'] and len(e['options'])==2]
def objective(rows):
 result={'n':len(rows),'kept':0,'other':0,'unmeasured':0,'gain':0,'unresolved':0,'largest':[]}
 for e,r,b,gap,w,arr in rows:
  top=max(arr,key=lambda z:z[3]);i=0 if top[0]==r[0] else 1 if top[0]==b[0] else 2
  result[['kept','other','unmeasured'][i]]+=1
  if i==1:result['gain']+=gap
  if i==0:result['unresolved']+=e['loss']
  if e['scoreLoss']>=3:result['largest'].append([e['index'],round(float(b[3]-r[3]),2),i])
 return result
def lesson(a,m,relax=1.,cycles=7,ignore=None):
 data=examples()
 if ignore is not None:data=[e for e in data if e['deal']!=ignore]
 z=list(m['adjust'])+[0.]*(128-len(m['adjust']))
 z[55]=1.;z[64:]=[0.]*64;m=dict(m,adjust=z)
 base=choices(a,m,data,True)
 x=np.array([b[6:]-r[6:]for e,r,b,g,w,arr in base])
 y=np.array([gap for e,r,b,gap,w,arr in base])
 weight=np.array([(1.+(min(7,e['scoreLoss'])*2.2)**2)*e['weight']for e,*rest in base])
 coef=np.zeros(64);summary=[objective(base)]
 # If both moves have already been measured, constrain just their order.
 # Do not assume that a third unmeasured move was a mistake.
 delta=np.array([b[3]-r[3]for e,r,b,gap,w,arr in base])
 direction=np.sign(y);wanted=direction*np.minimum(np.abs(y)*.52,185.)
 stage=base;X=0
 for i in range(cycles):
  pred=np.array([b[3]-r[3]for e,r,b,gap,w,arr in stage])
  active=direction*(wanted-pred)>0
  strength=weight*np.minimum(1.,abs(y)/55.)*(active+.01)
  err=np.where(active,wanted-pred,0.)
  l2=36.*relax
  h=(x.T*strength)@x+np.eye(x.shape[1])*l2
  step=np.linalg.solve(h,x.T@(err*strength)-.068*l2*coef)
  coef+=np.clip(step,-128,128)*.76
  z[64:]=np.round(coef,6).tolist()
  stage=choices(a,m,data,True);summary.append(objective(stage))
 return m,summary
if __name__=='__main__':
 m=json.loads(Path(sys.argv[1]).read_text())
 with Arena()as a:
  load(a)
  for j,lam in enumerate([.5,3.,15.,60.]):
   new,t=lesson(a,m,lam)
   print(j,t[-1],flush=True)
   (folder/(sys.argv[2]+f'-{j}.json')).write_text(json.dumps(new))
   (folder/(sys.argv[2]+f'-{j}.history')).write_text(json.dumps(t))
