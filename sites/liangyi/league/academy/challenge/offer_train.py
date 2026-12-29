"""Fit an opening and pass model on original counterfactuals, not screen wins."""
from arc_train import *
from comparison import interval
from parallel14 import get,save,digest
from fork_train import emit,grouped
outcome=np.dtype([('delta','<i4',(4,)),('event','B'),('again','B'),('ri','B'),('open','B')])
record=np.dtype([('x','B',(320,)),('end',outcome,(2,)),('hand','<u2'),('seat','B'),('old','B'),('game','<u4')])
assert record.itemsize==368
def read(p):return np.memmap(p,mode='r',dtype=record)
def values(v):
 y=v['end']['delta'][:,:,0].astype('f')
 return y[:,1]-y[:,0]
def guess(v):return (v['x'][:,319].astype('f')-128)*18.
def mix(v,log,b=.52):
 return (log[:,14]*b+log[:,15]*(1.-b))*8000+(1.-b)*guess(v)
def report(pred,tgt,old,index):
 r=dict(mean=float(pred.mean()),actual=float(tgt.mean()),reduction=float(np.mean((2.*tgt-pred)*pred)),
     correlation=float(np.corrcoef(tgt,pred)[0,1]))
 for cut in (-180,-80,0,60,140,250):
  go=pred>cut
  gain=tgt*(go.astype('f')-old)
  r[str(cut)]={'take':interval(tgt,index,go),'skip':interval(tgt,index,~go),'relative':interval(gain,index)}
 return r
def validate(v,x,z,w,u,s):
 layers=forward(v['x'],w,u,s)
 log=layers[-1]
 g=log.copy()
 for j in range(2):
  k=j*7
  p=g[:,k:k+7];p-=p.max(1,keepdims=True);p[:]=np.exp(p);p/=p.sum(1,keepdims=True)
  p[np.arange(len(v)),v['end']['event'][:,j]]-=1.;p*=.26
 target=values(v)/8000.
 g[:,14]=np.clip(log[:,14]-target,-3.5,3.5)*z
 g[:,15]=np.clip(log[:,15]+guess(v)/8000.-target,-2.,2.)*.52
 err=abs(g-x.read(x.dy[-1]).reshape(-1,16)).max()
 assert err<1.e-5
 grads=backward(w,layers,g/len(v))
 errs=[]
 for j in range(3):
  db=x.read(x.g[j]).reshape(x.slices,-1,sizes[j+1]).sum(axis=0)/len(v)
  ref=np.vstack([grads[j*2],grads[j*2+1]])
  errs.append(float(abs(db-ref).max()))
 assert max(errs)<1e-4
 print('gradient',float(err),errs,flush=True)
class GPU(Card):
 extra=Path(__file__).with_name('offer.cl').read_text()
 kernels=Card.kernels+('offerprep','offerloss')
 def prepare(self,at):
  self.k['offerprep'](self.q,(320,self.bs),(32,1),self.data_buf,self.index,self.mu,self.sc,self.x[0],i32(at))
 def cost(self,at):
  self.k['offerloss'](self.q,(self.bs,),None,self.data_buf,self.index,self.x[-1],self.dy[-1],i32(at),f32(self.mix))
class Eval:
 def __init__(self,hold,u,s):
  self.data=np.concatenate([read(p)for p in hold]);self.u=u;self.s=s
  self.index=np.concatenate([read(p)['game']+int(p.stem) for p in hold])
  self.core=ov.Core()
 def evaluate(self,params,use_npu=True):
  if use_npu:
   x=op.parameter([1024,320],np.float32);v=x
   for j in (0,2,4):
    v=op.add(op.matmul(v,params[j],False,False),params[j+1])
    if j!=4:v=op.prelu(v,np.array([.0625],'f'))
   mdl=self.core.compile_model(ov.Model([v],[x]),'NPU')
   req=mdl.create_infer_request()
   z=np.zeros((1024,320),'f')
  logs=[];err=0.
  for i in range(0,len(self.data),32768):
   a=self.data['x'][i:i+32768]
   if use_npu:
    u=np.clip((a.astype('f')-self.u)*self.s,-6,6)
    log=np.empty((len(a),16),'f')
    for j in range(0,len(a),1024):
     n=min(1024,len(a)-j)
     z[:n]=u[j:j+n];log[j:j+n]=req.infer([z],share_inputs=True,share_outputs=True)[0][:n]
    ref=forward(a[:128],params,self.u,self.s)[-1]
    err=max(err,float(np.max(abs(ref[:,14:]-log[:len(ref),14:]))))
   else:log=forward(a,params,self.u,self.s)[-1]
   logs.append(log)
  log=np.vstack(logs)
  v=self.data;pred=mix(v,log);t=values(v)
  assert np.isfinite(log).all() and err<.05
  return {**report(pred,t,v['old'],self.index),'precision':err}
def run(a):
 sizes[:]=[320,96,64,16]
 tr,va=grouped(a.data,a.count)
 folderOut=folder/'offers'/a.name;folderOut.mkdir(exist_ok=True,parents=True)
 stat=np.concatenate([read(p)['x'][::6]for p in tr]).astype('f')
 u=stat.mean(axis=0,dtype='d').astype('f');s=(1./np.maximum(.5,stat.std(axis=0,dtype='d'))).astype('f')
 del stat
 rng=np.random.default_rng(a.seed);params=new(rng);params[-2][:,14:]*=.05
 bs=a.batch;g=GPU(params,bs);g.mix=a.mix
 v=read(tr[0])[:bs];assert len(v)==bs
 g.data_buf=g.buf(v);g.mu=g.buf(u);g.sc=g.buf(s);g.index=g.buf(np.arange(bs,dtype='i'))
 g.batch(0,0,True);validate(v,g,a.mix,params,u,s)
 if a.check:return
 n=sum(p.stat().st_size//368 for p in tr)
 g.data_buf=cl.Buffer(g.ctx,cl.mem_flags.READ_ONLY,size=n*368);off=0
 for p in tr:
  v=read(p);cl.enqueue_copy(g.q,g.data_buf,v,dst_offset=off);off+=v.nbytes
 g.index=g.empty(n);print('n',n,'hold',len(va),flush=True)
 val=Eval(va,u,s)
 p=val.data
 info=dict(args=vars(a),rows=n,train=[p.name for p in tr],holdout=[p.name for p in va],
   prior=report(guess(p),values(p),p['old'],val.index),history=[])
 pool=ThreadPoolExecutor(1);pending=None;best=-1.e40
 def collect(job):
  nonlocal best
  epoch,w,res=job;q=res.result()
  info['history'].append(q)
  if q['reduction']>best:
   best=q['reduction'];info['epoch']=epoch
   emit(folderOut/'open.net',w,u,s)
   np.savez(folderOut/'cpu.npz',*w)
   info['digest']=digest(folderOut/'open.net')
  save(folderOut/'info.json',info)
  print('epoch',epoch,'secs',round(time.perf_counter()-t,1),'score',round(q['reduction']),'switch',q['0']['relative'],flush=True)
 t=time.perf_counter()
 for ep in range(a.epochs):
  cl.enqueue_copy(g.q,g.index,rng.permutation(n).astype('i'))
  rate=a.rate*(.11+.89*(1.-ep/a.epochs)**1.2)
  for i in range(0,n-bs+1,bs):
   g.batch(i,rate*min(1.,.08+.025*g.tick))
   if g.tick%64==0:g.q.finish()
  w=g.weights()
  if not all(np.isfinite(x).all()for x in w):raise ValueError('finite check')
  if pending:collect(pending)
  pending=ep+1,w,pool.submit(val.evaluate,w)
 collect(pending);pool.shutdown()
 with np.load(folderOut/'cpu.npz') as z:info['cpu']=val.evaluate([z[k]for k in z.files],False)
 save(folderOut/'info.json',info)
 print('best',info['epoch'],info['cpu']['0'],flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('--data',default='offers15');p.add_argument('--count',type=int,default=64000)
 p.add_argument('--seed',type=int,default=247221);p.add_argument('--batch',type=int,default=4096)
 p.add_argument('--epochs',type=int,default=12);p.add_argument('--rate',type=float,default=.0025)
 p.add_argument('--mix',type=float,default=.64);p.add_argument('--check',action='store_true')
 run(p.parse_args())
