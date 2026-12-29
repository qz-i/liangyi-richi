"""Train a shared continuation scorer using matched and absolute outcomes."""
from arc_train import *
from comparison import mapfile,interval
from parallel14 import get,save,digest
def grouped(name,end):
 ps=[folder/'raw'/name/f'{k:06}.bin'for k in range(0,end,500)]
 hold=[p for p in ps if (int(p.stem)//2000)%8==4]
 tr=[p for p in ps if p not in hold]
 assert hold and tr
 return tr,hold
def moments(ps):
 tot=0;u=np.zeros(256);v=np.zeros_like(u)
 for p in ps:
  a=mapfile(p)['x'][::3].reshape(-1,256).astype('f')
  tot+=len(a);u+=a.sum(axis=0,dtype='d');v+=(a*a).sum(axis=0,dtype='d')
 u/=tot;v=v/tot-u*u
 return u.astype('f'),(1./np.sqrt(np.maximum(v,.25))).astype('f')
class Fork(Card):
 extra=Path(__file__).with_name('fork.cl').read_text()
 kernels=Card.kernels+('pairprep','pairloss')
 def prepare(self,at):
  self.k['pairprep'](self.q,(256,self.bs),(32,1),self.data_buf,self.index,self.mu,self.sc,self.x[0],i32(at))
 def cost(self,at):
  self.k['pairloss'](self.q,(self.bs//2,),None,self.data_buf,self.index,self.x[-1],self.dy[-1],i32(at),f32(self.mix))
def check(g,rows,mean,scale,params):
 bs=g.bs
 g.mu=g.buf(mean);g.sc=g.buf(scale);g.index=g.buf(np.arange(bs//2,dtype='i'))
 g.data_buf=g.buf(rows)
 g.batch(0,0,True)
 act=forward(rows['x'].reshape(bs,256),params,mean,scale)
 z=act[-1]
 ev=rows['event'].ravel();hit=rows['immediate'].ravel().astype(bool)
 d=np.zeros_like(z)
 h=z[:,:7].copy();h=np.exp(h-h.max(axis=1,keepdims=True));h/=h.sum(axis=1,keepdims=True)
 h[np.arange(bs),ev]-=1;d[:,:7]=.22*h
 v=rows['net'].ravel()/8000.;u=(z[:,7]+rows['value'].ravel()/8000.-v)
 d[:,7]=.12*np.clip(u,-3,3)
 for j,b,a in [(8,ev<2,.17),(9,ev==2,.1),(10,ev==3,.15)]:d[:,j]=(z[:,j]-v)*b*a
 for j,b in [(11,ev<2),(12,ev==2),(13,hit)]:d[:,j]=(1/(1+np.exp(-z[:,j]))-b)*.07
 d[hit,:12]=0
 both=~np.any(hit.reshape(-1,2),axis=1)
 for j,value,a in [(7,u,g.mix),(14,z[:,14]-(ev<2),.32),(15,z[:,15]-(ev==2),.26)]:
  t=(value[1::2]-value[::2])*both
  if j==7:t=np.clip(t,-3,3)
  d[1::2,j]+=a*t;d[::2,j]-=a*t
 err=abs(g.read(g.dy[-1]).reshape(bs,16)-d).max()
 print('loss validation',float(err),flush=True)
 assert err<.00001
 grad=backward(params,act,d/bs)
 for j in range(3):
  db=g.read(g.g[j]).reshape(g.slices,-1,sizes[j+1]).sum(axis=0)/bs
  ref=np.vstack([grad[j*2],grad[j*2+1]])
  assert np.max(abs(db-ref))<.00001

def emit(p,w,u,s):
 with p.open('wb') as f:
  f.write(b'LYFORK14')
  f.write(struct.pack('<4I',*sizes))
  for v in (u,s,*w):np.asarray(v,dtype='<f4').tofile(f)

class Test:
 def __init__(self,hold,u,s):
  self.data=[mapfile(p)for p in hold];self.u=u;self.s=s
  self.index=np.concatenate([v['index']+int(p.stem) for v,p in zip(self.data,hold)])
  self.core=ov.Core()
 def evaluate(self,params,use_npu=True):
  if use_npu:
   x=op.parameter([1024,256],np.float32);v=x
   for j in (0,2,4):
    v=op.add(op.matmul(v,params[j],False,False),params[j+1])
    if j!=4:v=op.prelu(v,np.array([.0625],'f'))
   mdl=self.core.compile_model(ov.Model([v],[x]),'NPU')
   req=mdl.create_infer_request()
   z=np.zeros((1024,256),'f')
  stats=[];err=0
  for x in self.data:
   for at in range(0,len(x),16384):
    v=x[at:at+16384];a=v['x'].reshape(-1,256)
    if use_npu:
     u=(a.astype('f')-self.u)*self.s;np.clip(u,-6,6,out=u)
     log=np.empty((len(a),16),'f')
     for i in range(0,len(u),1024):
      n=min(1024,len(u)-i);z[:n]=u[i:i+n]
      log[i:i+n]=req.infer([z],share_inputs=True,share_outputs=True)[0][:n]
     ref=forward(a[:128],params,self.u,self.s)[-1]
     err=max(err,float(np.max(abs(ref[:,7]-log[:len(ref),7]))))
    else:log=forward(a,params,self.u,self.s)[-1]
    r=log.reshape(-1,2,16)
    price=v['danger'].astype('f');prob=v['x'][:,:,227]/800.
    value=v['value'].astype('f')
    pred=value+8000*r[:,:,7]
    cash=(1-prob)*pred-price
    delta=lambda a:a[:,1]-a[:,0]
    base=delta((1-prob)*value-price)
    stats.append(np.column_stack([delta(v['net']),delta(cash),base,delta(v['objective'].astype('f')),delta(pred),
            ~np.any(v['immediate'],axis=1),delta(r[:,:,14]),delta(r[:,:,15])]))
  y,pred,prior,raw,plain,surv,w,d=np.vstack(stats).T
  result={}
  for k,val in [('est',pred),('mix',pred*.7+prior*.3),('prior',prior),('orig',raw)]:
   q=dict(reduction=round(float(np.mean((2*y-val)*val)),2))
   for z in (0,50,150,400):
    flag=val>z
    q[str(z)]={**interval(y,self.index,flag),'gain':float(np.mean(y*flag))}
   result[k]=q
  result['survived']=round(float(np.mean(((2*y-plain)*plain)[surv>0])),2)
  result['precision']=err
  assert np.isfinite(pred).all() and err<.02
  return result
def run(a):
 sizes[:]=[256,a.hidden,a.tail,16]
 tr,va=grouped(a.data,a.count)
 u,s=moments(tr)
 rng=np.random.default_rng(a.seed)
 params=new(rng);params[-2][:,7]*=.02;params[-2][:,14:]*=.02
 bs=a.batch
 gpu=Fork(params,bs*2);gpu.mix=a.mix
 check(gpu,mapfile(tr[0])[:bs],u,s,params)
 if a.check:return
 out=folder/'fork'/a.name;out.mkdir(exist_ok=True,parents=True)
 n=sum(x.stat().st_size//544 for x in tr)
 gpu.data_buf=cl.Buffer(gpu.ctx,cl.mem_flags.READ_ONLY,size=n*544);gpu.index=gpu.empty(n)
 off=0
 for p in tr:
  x=mapfile(p)
  cl.enqueue_copy(gpu.q,gpu.data_buf,x,dst_offset=off);off+=x.nbytes
 state=dict(trainingRows=n,args=vars(a),shards=[x.name for x in tr],held=[x.name for x in va],size=sizes,history=[])
 print('train',n,'held shards',len(va),flush=True)
 pool=ThreadPoolExecutor(1)
 val=Test(va,u,s);best=-float('inf');prev=None
 def collect(job):
  nonlocal best
  ep,par,res=job
  info=res.result();q=info['est']
  score=q['reduction']
  state['history'].append(info)
  print(ep,round(time.monotonic()-t,2),score,info['survived'],q['0'],q['150'],flush=True)
  if score>best:
   emit(out/'fork.net',par,u,s);best=score
   state['epoch']=ep;state['digest']=digest(out/'fork.net')
   state['best']=info
   np.savez(out/'cpu.npz',*par)
  save(out/'info.json',state)
 t=time.monotonic()
 for ep in range(a.epochs):
  idx=rng.permutation(n).astype('i');cl.enqueue_copy(gpu.q,gpu.index,idx)
  rate=a.rate*(.08+.92*(1.-ep/a.epochs)**1.1)
  for i in range(0,n-bs+1,bs):
   gpu.batch(i,rate*min(1.,.2+.03*gpu.tick))
   if gpu.tick%128==0:gpu.q.finish()
  w=gpu.weights()
  if not all(np.isfinite(q).all()for q in w):raise ValueError('finite check')
  if prev:collect(prev)
  prev=(ep+1,w,pool.submit(val.evaluate,w))
 collect(prev);pool.shutdown()
 with np.load(out/'cpu.npz')as z:state['cpu']=val.evaluate([z[k]for k in z.files],False)
 save(out/'info.json',state)
 print('chosen',state['epoch'],'cpu',state['cpu']['est'],flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('--data',default='paired14');p.add_argument('--count',type=int,default=64000)
 p.add_argument('--seed',type=int,default=4418967);p.add_argument('--batch',type=int,default=2048)
 p.add_argument('--epochs',type=int,default=12);p.add_argument('--rate',type=float,default=.002)
 p.add_argument('--hidden',type=int,default=96);p.add_argument('--tail',type=int,default=64)
 p.add_argument('--mix',type=float,default=1.0);p.add_argument('--check',action='store_true')
 run(p.parse_args())
