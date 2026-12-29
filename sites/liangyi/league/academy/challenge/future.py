"""Conditional outcome and payment model on independently replayed trajectories.
Each record corresponds to a discard which survived the ron check. The chance
of losing on *that discard* is a separate public-state model.
"""
from lab import folder,Path,time,json,hashlib
import os,argparse,struct
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
rec=np.dtype([('x','B',224),('ev','B'),('declared','B'),('ready','B'),('dealer','B'),('end','B'),
              ('open','B'),('seat','B'),('bonus','B'),('net','<i4'),('paid','<i4')])
assert rec.itemsize==240
pays=np.array([1000,2000,3900,5200,8000,12000,16000,27000],np.float32)
sizes=[224,96,64,48]
def files(name,n):
 base=Path('/dev/shm/liangyi13')/name
 paths=[[],[]]
 for i in range(0,n,2000):
  cfg=json.loads((folder/'labels'/name/f'{i:06d}.json').read_text())
  path=base/f'{i:06d}.bin'
  assert cfg['records']*240==path.stat().st_size
  paths[cfg['phase']=='valid'].append(path)
 return paths
def openfile(path):return np.memmap(path,dtype=rec,mode='r')
def data_stats(paths):
 # Deterministic and training-only, every eighth observation.
 acc=np.zeros(224);squares=np.zeros(224);n=0
 for path in paths:
  subs=openfile(path)['x'][::8].astype('f')
  n+=len(subs);acc+=subs.sum(axis=0,dtype='d');squares+=np.square(subs).sum(axis=0,dtype='d')
 mean=acc/n
 std=np.sqrt(np.maximum(.16,squares/n-mean**2))
 return mean.astype('f'),(1./std).astype('f')
def generate(paths,rng,batch=2048,shuffle=True):
 blocks=[]
 for path in paths:
  for i in range(0,path.stat().st_size//240,65536):blocks.append((path,i))
 if shuffle:rng.shuffle(blocks)
 for path,i in blocks:
  v=openfile(path)[i:i+65536]
  if shuffle:v=v[rng.permutation(len(v))]
  for pos in range(0,len(v),batch):
   yield v[pos:pos+batch]
def new(rng):
 w=[]
 for i,(a,b)in enumerate(zip(sizes,sizes[1:])):
  scale=(2./a if i<2 else .25/a)**.5
  w.extend([rng.normal(0,scale,(a,b)).astype('f'),np.zeros(b,'f')])
 return w
def forward(x,params,mean,scale):
 u=(x.astype('f')-mean)*scale
 np.clip(u,-6.,6.,out=u)
 layers=[u]
 for j in range(0,len(params),2):
  u=u@params[j]+params[j+1]
  if j!=len(params)-2:np.maximum(u,.0625*u,out=u)
  layers.append(u)
 return layers
def probability(z):
 p=z.copy()
 for v in (p[:,:7],p[:,7:39].reshape(len(p),4,8)):
  v-=np.max(v,axis=-1,keepdims=True)
  np.exp(v,out=v);v/=v.sum(axis=-1,keepdims=True)
 zsig=p[:,39:]
 np.clip(zsig,-30,30,out=zsig)
 zsig[:]=1/(1+np.exp(-zsig))
 p[:,43]=z[:,43]
 return p
def normalized(v):
 ev=v['ev'];dealer=v['dealer'].astype('f')
 return np.where(ev==3,3-dealer,np.where(ev<2,1./(1.+.5*dealer),1.))
def losses(v,p):
 ev=v['ev'];n=len(v);mask=ev<4
 idx,=np.where(mask)
 paid=np.maximum(0.,v['paid'].astype('f')*normalized(v))
 cash=paid[idx];col=ev[idx].astype(int)
 right=np.clip(pays.searchsorted(cash),1,7)
 ratio=np.clip((cash-pays[right-1])/(pays[right]-pays[right-1]),0,1)
 delta=p.copy();delta[np.arange(n),ev]-=1.
 q=delta[:,7:39].reshape(n,4,8);actual=q[idx,col]
 q[:]=0
 actual[np.arange(len(idx)),right]-=ratio
 actual[np.arange(len(idx)),right-1]-=1-ratio
 q[idx,col]=.74*actual
 # Conditional on not winning: chance of creating a 1,000-point stick.
 # Draw payments are 0, 1000, 1500 or 3000. Model the signed effects
 # separately. Output 42 predicts extra opposing deposits when we win.
 transfer=np.clip(np.abs(v['paid'])/3000.,0,1)
 delta[:,39]=(p[:,39]-v['declared'])*(ev>=2)*.38
 delta[:,40]=(p[:,40]-transfer)*(ev==5)*.45
 delta[:,41]=(p[:,41]-transfer)*(ev==6)*.45
 delta[:,42]=(p[:,42]-np.clip((v['bonus'].astype('f')-16)/3,0,1))*(ev<2)*.24
 delta[:,43]=np.clip(p[:,43]-v['net']*.000125,-4,4)*.12
 delta[:,44]=(p[:,44]-v['open'])*.08
 delta[:,45]=(p[:,45]-v['ready'])*.14
 delta[:,46]=(p[:,46]-(ev<2))*.16
 delta[:,47]=(p[:,47]-(v['end']>15))*.06
 return delta/n
def backward(params,layers,d):
 grad=[None]*len(params)
 for j in range(len(params)-2,-1,-2):
  x=layers[j//2]
  grad[j+1]=d.sum(axis=0)
  grad[j]=x.T@d
  if j:
   d=d@params[j].T
   d*=np.where(x>0,np.float32(1.),np.float32(.0625))
 return grad
class Adam:
 def __init__(self,params):
  self.m=[np.zeros_like(w)for w in params]
  self.v=[np.zeros_like(w)for w in params]
  self.i=0
 def step(self,params,grad,rate):
  self.i+=1
  alpha=rate*(1-.995**self.i)**.5/(1-.9**self.i)
  for g,w,m,v in zip(grad,params,self.m,self.v):
   m*=.9;m+=g*.1;v*=.995;v+=g*g*.005
   w*=1.-.0015*rate
   w-=alpha*m/(np.sqrt(v)+1e-7)
def expectation(v,p):
 z=v['x'];dealer=v['dealer'].astype('f');win=p[:,0]+p[:,1]
 b=p[:,7:39].reshape(len(p),4,8)@pays
 gain=(p[:,0]*b[:,0]+p[:,1]*b[:,1])*(1+.5*dealer)
 debt=p[:,2]*b[:,2]+p[:,3]*b[:,3]/(3-dealer)
 bonus=win*(z[:,4]*1000.+z[:,5]*300.+p[:,42]*3000.)
 lose=(1-win)*1000.*np.where(z[:,2],1.,p[:,39])
 return gain+bonus-debt-lose+3000.*(p[:,5]*p[:,40]-p[:,6]*p[:,41])
def metrics(paths,params,mean,scale):
 summary=np.zeros((6,13));n=0
 for v in generate(paths,None,8192,False):
  p=probability(forward(v['x'],params,mean,scale)[-1]);ev=v['ev'];win=p[:,0]+p[:,1]
  score=expectation(v,p)
  z=v['x'];out=v['net'].astype('d');loss=-np.log(p[np.arange(len(v)),ev]+1.e-20)
  rows=np.column_stack([np.ones(len(v)),loss,ev<2,win,ev==2,p[:,2],out,score,np.square(out-score),out*out,
                        np.square((ev<2)-win),np.square(out-p[:,43]*8000),p[:,43]*8000])
  summary[0]+=rows.sum(axis=0)
  ix=np.where(z[:,0],np.minimum(5,z[:,0]+2),1+z[:,2])
  for i in range(1,6):summary[i]+=rows[ix==i].sum(axis=0)
  n+=len(v)
 results={}
 for k,row in zip(('all','dama_or_open_ready','riichi','one','two','three_plus'),summary):
  n=int(row[0]);a=row/max(n,1)
  results[k]=dict(n=n,logLoss=round(a[1],6),winObserved=round(a[2],5),winPredicted=round(a[3],5),
    dealtObserved=round(a[4],5),dealtPredicted=round(a[5],5),balance=round(a[6],2),predicted=round(a[7],2),
    rmse=round(a[8]**.5,3),r2=round(1.-a[8]/max(1,a[9]-a[6]**2),6),brier=round(a[10],6),
    directRmse=round(a[11]**.5,3),directNet=round(a[12],2))
 return results
def export(path,params,mean,scale):
 tmp=path.with_suffix('.building')
 with tmp.open('wb')as out:
  out.write(b'LYROAD01')
  out.write(struct.pack('<4I',*sizes))
  for v in (mean,scale,*params):v.astype('<f4').tofile(out)
 tmp.replace(path)
def train(args):
 tr,va=files(args.dataset,args.count);assert len(tr)>=2 and va
 out=folder/'networks'/args.name;out.mkdir(exist_ok=True,parents=True)
 rng=np.random.default_rng(args.seed)
 mean,scale=data_stats(tr)
 weights=new(rng);opt=Adam(weights)
 t0=time.monotonic()
 info=dict(args=vars(args),training=[p.name for p in tr],validation=[p.name for p in va],
           samples=sum(p.stat().st_size//240 for p in tr),epochs=[])
 best=10.
 print(info['samples'],'train',len(va),'test blocks',flush=True)
 for epoch in range(args.epochs):
  rate=args.rate*(.12+.88*(1.-epoch/args.epochs)**1.15)
  for v in generate(tr,rng,args.batch):
   if len(v)<64:continue
   layers=forward(v['x'],weights,mean,scale);p=probability(layers[-1])
   grad=backward(weights,layers,losses(v,p))
   opt.step(weights,grad,rate*min(1,.04*opt.i+.16))
  checks=metrics(va,weights,mean,scale);q=checks['all']
  objective=q['logLoss']+.00013*q['rmse']+.42*q['brier']
  assert np.isfinite(objective)
  if objective<best:
   best=objective;export(out/'policy.net',weights,mean,scale)
   info['epoch']=epoch+1;info['digest']=hashlib.sha256((out/'policy.net').read_bytes()).hexdigest()
  info['epochs'].append(dict(metrics=checks,lr=rate,objective=round(objective,7),seconds=round(time.monotonic()-t0,3)))
  (out/'run.json').write_text(json.dumps(info,indent=1))
  print(epoch+1,round(time.monotonic()-t0,1),round(objective,6),q,flush=True)
 print('best',info['epoch'],info['digest'])
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('dataset');p.add_argument('count',type=int)
 p.add_argument('--epochs',type=int,default=7);p.add_argument('--seed',type=int,default=3180777)
 p.add_argument('--rate',type=float,default=.0036);p.add_argument('--batch',type=int,default=2048)
 train(p.parse_args())
