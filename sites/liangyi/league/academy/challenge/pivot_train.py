"""Train signed and absolute counterfactual effects and three placement heads.
NPU validation during training, then CPU recheck and a separate test split."""
from arc_train import *
from parallel14 import get,save,digest
from comparison import interval
from fork_train import emit
import map16
from pivot_data import paths,read,change
import math
from pathlib import Path
def delta(x):return x[:,1]-x[:,0]
class Accelerator(Card):
 kernels=Card.kernels+('pivotprep','pivotloss')
 extra=Path(__file__).with_name('pivot.cl').read_text()
 def prepare(self,at):
  self.k['pivotprep'](self.q,(640,self.bs),(32,1),self.data_buf,self.index,self.mu,self.sc,self.x[0],i32(at),self.columns)
 def cost(self,at):
  self.k['pivotloss'](self.q,(self.bs,),None,self.data_buf,self.index,self.x[-1],self.dy[-1],i32(at),f32(self.tune),f32(self.race),f32(self.focus))
def check(v,g,u,s,w):
 ids=np.arange(len(v),dtype='i')
 g.data_buf=g.buf(v)
 if g.reverse:
  ids[::2]=~ids[::2]
  v=v.copy()
  for key in ('x','end','prior','cost'):v[key][::2]=v[key][::2,::-1].copy()
 g.index=g.buf(ids)
 mat=map16.matrix(v)
 g.batch(0,.0,True)
 a=forward(mat,w,u,s);z=a[-1];d=z.copy()
 e=v['end'];ev=e['event'];h=e['direct'].astype('i')
 net=e['delta'][:,:,0].astype('f')/8000
 y=delta(net);p=delta(v['prior'])/8000;c=delta(v['cost'])/8000
 sigmoid=lambda x:1/(1+np.exp(-np.clip(x,-24,24)))
 d[:,0]=np.clip(z[:,0]-y,-4.5,4.5)*g.tune
 d[:,1]=.55*(z[:,1]-abs(y));d[:,2]=.70*np.clip(z[:,2]+p-y,-3.8,3.8)
 d[:,3]=.21*(sigmoid(z[:,3])-(y>0))
 d[:,4]=.32*(z[:,4]-delta((ev<2).astype('i')))
 d[:,5]=.39*(z[:,5]-delta((ev==2).astype('i')))
 d[:,6]=.20*(z[:,6]-2*delta(net*(ev>=5)))
 d[:,7]=.25*(z[:,7]-delta(h))
 d[:,8]=.25*(z[:,8]-delta(np.maximum(0.,net)))
 d[:,9]=.25*(z[:,9]-delta(np.minimum(0.,net)))
 d[:,10]=.25*(sigmoid(z[:,10])-(y!=0))
 d[:,11:14]=g.race*(z[:,11:14]-delta(e['utility'])*[3.2,4,3.2])
 d[:,14]=.35*np.clip(z[:,14]-y,-4,4)*~np.any(h,axis=1)
 d[:,15]=.18*(z[:,15]+c+delta(h*net))
 if g.focus>0:d*=np.clip(1.+g.focus*(v['quality'].astype('f')/88.-1.),.13,3.6)[:,None]
 err=float(abs(g.read(g.dy[-1]).reshape(-1,16)-d).max())
 errx=float(abs(g.read(g.x[0]).reshape(-1,640)-a[0]).max());assert errx<1.e-5 and err<1.e-5,(err,errx)
 grad=backward(w,a,d/len(v));errs=[]
 for j in range(3):
  db=g.read(g.g[j]).reshape(g.slices,-1,sizes[j+1]).sum(axis=0)/len(v)
  ref=np.vstack([grad[j*2],grad[j*2+1]])
  errs.append(float(abs(db-ref).max()))
 print('gradient',err,errx,errs,flush=True);assert max(errs)<1e-4

def prediction(v,z):
 prior=delta(v['prior'])
 price=delta(v['cost'])
 raw=z[:,0]*8000.
 residual=z[:,2]*8000.+prior
 split=(z[:,8]+z[:,9])*8000.
 safe=z[:,14]*8000.-price
 return .34*raw+.30*residual+.17*split+.19*safe
def greedy(data,advantage,first):
 top=np.maximum.reduceat(advantage,first)
 lens=np.diff(np.append(first,len(advantage)))
 idx=np.where(advantage==np.repeat(top,lens),np.arange(len(advantage)),len(advantage))
 return np.minimum.reduceat(idx,first)
def measures(e,idx,scores,first,top):
 y=change(e);a=abs(y);u=delta(e['end']['utility'])
 out={}
 for margin in (0,90,210,400):
  use=scores[top]>margin;sel=top[use]
  out[str(margin)]={**interval(y,idx,sel),
   'gain':round(float(y[sel].sum()/len(top)),2),
   'points':round(float(scores[sel].sum()/max(1,len(sel))),2),
   'swing':round(float(a[sel].sum()/max(1,len(sel))),2),
   'utility':(u[sel].sum(axis=0,dtype='d')/len(top)).tolist()}
 return out
def evaluate(rows,idx,first,z):
 y=change(rows).astype('f');pred=prediction(rows,z)
 swing=8000*z[:,1]
 if not np.isfinite(z).all():raise RuntimeError('bad logits')
 top=greedy(rows,pred,first)
 out=measures(rows,idx,pred,first,top)
 out.update(rows=len(y),decisions=len(first),ev=float(pred.mean()),actual=float(y.mean()),
  swing=float(swing.mean()),absolute=float(abs(y).mean()),reduction=float(np.mean((2*y-pred)*pred)),
  raw=float(np.mean((2*y-8000*z[:,0])*8000*z[:,0])),
  swingQuality=float(np.mean((2*abs(y)-swing)*swing)),utility=[])
 for j,k in enumerate((3.2,4.,3.2)):
  a=z[:,11+j]/k
  actual=delta(rows['end']['utility'][:,:,j])
  mix=a*.68+pred/46000*.32
  winner=greedy(rows,mix,first);use=winner[mix[winner]>.001]
  out['utility'].append(dict(reduction=float(np.mean((2*actual-a)*a)),
      advantage=float(actual[use].sum()/len(first)),baseline=float(a[use].sum()/len(first))))
 # Evaluate predicted impact in disjoint, pre-defined bins.
 buckets=[]
 for left,right in [(0,1000),(1000,2000),(2000,3000),(3000,4000),(4000,6000),(6000,1e6)]:
  m=(swing>=left)&(swing<right)
  if not m.any():continue
  buckets.append(dict(lo=left,n=int(m.sum()),predicted=float(swing[m].mean()),observed=float(abs(y[m]).mean()),
     score=float(pred[m].mean()),actual=float(y[m].mean())))
 out['bins']=buckets;return out
class Marker:
 def __init__(self,ps,u,s):
  self.core=ov.Core()
  self.mu=u;self.sc=s
  self.data=np.concatenate([read(p)for p in ps])
  self.index=np.concatenate([read(p)['index']+int(p.stem)for p in ps]).astype('i')
  e=self.data
  self.first=np.flatnonzero(np.r_[True,(np.diff(self.index)!=0)|(np.diff(e['hand'])!=0)|(np.diff(e['seat'])!=0)|(np.diff(e['turn'])!=0)])
  assert np.array_equal(np.diff(np.append(self.first,len(e))),e['count'][self.first])
  self.x=np.empty((len(e),640),'B')
  for i in range(0,len(e),16384):self.x[i:i+16384]=map16.matrix(e[i:i+16384])
 def judge(self,w,npu=True):
  if npu:
   t=op.parameter([1024,640],np.float32);v=t
   for j in (0,2,4):
    v=op.add(op.matmul(v,w[j],False,False),w[j+1])
    if j!=4:v=op.prelu(v,np.array([.0625],'f'))
   model=self.core.compile_model(ov.Model([v],[t]),'NPU')
   req=model.create_infer_request()
  logs=[];diff=0.
  for i in range(0,len(self.x),16384):
   raw=self.x[i:i+16384]
   if npu:
    h=(raw.astype('f')-self.mu)*self.sc;np.clip(h,-6.,6.,out=h)
    buf=np.zeros((1024,640),'f')
    log=np.empty((len(h),16),'f')
    for j in range(0,len(h),1024):
     n=min(1024,len(h)-j);buf[:n]=h[j:j+n]
     log[j:j+n]=req.infer([buf],share_inputs=True,share_outputs=True)[0][:n]
    ref=forward(raw[:128],w,self.mu,self.sc)[-1]
    diff=max(diff,float(abs(log[:len(ref),:3]-ref[:,:3]).max()))
   else:log=forward(raw,w,self.mu,self.sc)[-1]
   logs.append(log)
  z=np.vstack(logs)
  result=evaluate(self.data,self.index,self.first,z)
  result['precision']=diff
  assert diff<.10,(diff,'NPU accuracy')
  return result

def training(a):
 sizes[:]=[640,a.width,a.hidden,16]
 header='positions16.hpp'
 if a.data=='offers17':
  header='claim17.hpp'
  map16.cols=np.arange(640,dtype='i')
  map16.matrix=lambda v:np.ascontiguousarray(v['x'].reshape(len(v),768)[:,:640])
 tr,held=paths(a.data,a.count);assert tr and held
 va=[p for p in held if int(p.stem)//16000%2==0]
 test=[p for p in held if int(p.stem)//16000%2==1]
 n=sum(p.stat().st_size//864 for p in tr)
 assert all(p.stat().st_size//864==get(folder/'paired'/p.parent.name/(p.stem+'.json'))['n']for p in tr+held)
 def sample17(p):
  r=read(p)[::41]
  if a.reverse>0:
   assert a.data!='offers17'
   r=r.copy()
   r['x'][::2]=r['x'][::2,::-1].copy()
  return map16.matrix(r)
 v=np.concatenate([sample17(p)for p in tr])
 u=v.mean(axis=0,dtype='d').astype('f');s=(1./np.maximum(v.std(axis=0,dtype='d'),.45)).astype('f')
 del v
 rng=np.random.default_rng(a.seed)
 w=new(rng);w[-2]*=.13
 g=Accelerator(w,a.batch);g.tune=a.mix;g.race=a.race;g.focus=a.focus;g.reverse=a.reverse
 weight_key=None
 if a.focus:
  from weight17 import weights
  weight_key,heat=weights(tr,a.data=='offers17')
 def examples(p,limit=None):
  v=read(p)[:limit]
  if a.focus:
   assert v.dtype.fields['quality'][1]==855
   v=v.copy();v['quality']=heat[p][:len(v)]
  return v
 g.mu=g.buf(u);g.sc=g.buf(s);g.columns=g.buf(map16.cols)
 sample=np.concatenate([examples(p,a.batch)for p in tr[:3]])[:a.batch]
 assert len(sample)==a.batch;check(sample,g,u,s,w)
 if a.check:return
 root=folder/'pivots'/a.name;root.mkdir(exist_ok=True,parents=True)
 maxsize=min(2800000,n)
 g.data_buf=cl.Buffer(g.ctx,cl.mem_flags.READ_ONLY,size=maxsize*864);g.index=g.empty(maxsize)
 def upload(ps):
  off=0
  for p in ps:
   v=examples(p);cl.enqueue_copy(g.q,g.data_buf,v,dst_offset=off);off+=v.nbytes
  return off//864
 if n<=maxsize:upload(tr)
 print('train',n,'valid',len(va),'test',len(test),flush=True)
 state=dict(args=vars(a),rows=n,weightKey=weight_key,train=[p.parent.name+'/'+p.name for p in tr],valid=[p.parent.name+'/'+p.name for p in va],
            test=[p.parent.name+'/'+p.name for p in test],history=[],mapHash=digest(Path(__file__).with_name(header)),size=sizes)
 mark=Marker(va,u,s);pool=ThreadPoolExecutor(1);best=-1.e25;pending=None;ts=time.monotonic()
 def collect(job):
  nonlocal best
  epoch,w,task=job
  q=task.result();state['history'].append(q)
  rating=q['reduction']+.15*q['swingQuality']+q['90']['gain']*380+sum(r['reduction']for r in q['utility'])*2.e6
  if rating>best:
   best=rating;state['epoch']=epoch
   emit(root/'pivot.net',w,u,s);np.savez(root/'cpu.npz',*w)
   state['hash']=digest(root/'pivot.net')
  save(root/'info.json',state)
  print(epoch,'sec',round(time.monotonic()-ts,1),'reduction',round(q['reduction']),'delta',round(q['ev']),round(q['actual']),
       'abs',round(q['swing']),round(q['absolute']),'gain',*[q[str(i)]['gain'] for i in (0,90,210,400)],'maxdiff',round(q['precision'],4),flush=True)
 for ep in range(a.epochs):
  order=rng.permutation(len(tr))
  blocks=[[]];used=0
  for j in order:
   p=tr[j];m=p.stat().st_size//864
   if used+m>maxsize:blocks.append([]);used=0
   blocks[-1].append(p);used+=m
  rate=a.rate*(.08+.92*(1.-ep/a.epochs)**1.26)
  for files in blocks:
   m=upload(files)if n>maxsize else n
   sequence=rng.permutation(m).astype('i')
   if a.reverse:sequence[rng.random(m)<a.reverse]^=-1
   cl.enqueue_copy(g.q,g.index,sequence)
   for j in range(0,m-a.batch+1,a.batch):
    g.batch(j,rate*min(1.,.15+.018*g.tick))
    if g.tick%64==0:g.q.finish()
  par=g.weights()
  if not all(np.isfinite(q).all()for q in par):raise ArithmeticError('bad weights')
  if pending:collect(pending)
  pending=ep+1,par,pool.submit(mark.judge,par)
 collect(pending);pool.shutdown()
 with np.load(root/'cpu.npz')as p:w=[p[k]for k in p.files]
 state['cpu']=mark.judge(w,False)
 if test:
  del mark
  other=Marker(test,u,s)
  state['final']=other.judge(w,False)
 save(root/'info.json',state)
 print('chosen',state['epoch'],'validation',state['cpu']['90'],'test',state.get('final',{}).get('90'),flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('--data',default='zero16');p.add_argument('--count',type=int,default=64000)
 p.add_argument('--seed',type=int,default=168951);p.add_argument('--epochs',type=int,default=12)
 p.add_argument('--width',type=int,default=96);p.add_argument('--hidden',type=int,default=64)
 p.add_argument('--batch',type=int,default=2048);p.add_argument('--rate',type=float,default=.0018)
 p.add_argument('--mix',type=float,default=1.);p.add_argument('--race',type=float,default=.38)
 p.add_argument('--focus',type=float,default=0.)
 p.add_argument('--reverse',type=float,default=0.)
 p.add_argument('--check',action='store_true')
 training(p.parse_args())
