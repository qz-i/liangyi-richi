"""OpenCL network training. NPU validation at each epoch and a CPU recheck."""
from future import *
import pyopencl as cl,openvino as ov,shutil
from openvino import opset13 as op
from concurrent.futures import ThreadPoolExecutor
i32=np.int32;f32=np.float32
def shards(name,count):
 tr,va=[],[]
 for start in range(0,count,2000):
  m=json.loads((folder/'labels'/name/f'{start:06d}.json').read_text())
  p=folder/'raw'/name/f'{start:06d}.bin'
  assert p.stat().st_size==m['records']*rec.itemsize
  (va if m['phase']=='valid' else tr).append(p)
 return tr,va

class Card:
 kernels=('prepare','fwd','cost','gradient','back','adam')
 extra=''
 def __init__(self,params,bs):
  self.bs=bs
  dev=next(d for p in cl.get_platforms() for d in p.get_devices() if 'Arc' in d.name)
  self.dev=dev
  self.ctx=c=cl.Context([dev])
  self.q=q=cl.CommandQueue(c)
  self.pr=pr=cl.Program(c,Path(__file__).with_name('arc.cl').read_text()+'\n'+self.extra).build()
  self.k={v:cl.Kernel(pr,v) for v in self.kernels}
  self.w=[self.buf(a)for a in params]
  self.x=[self.empty(bs*m)for m in sizes]
  self.dy=[self.empty(bs*m)for m in sizes]
  self.dim=[(m+1)*n for m,n in zip(sizes,sizes[1:])]
  self.m=[self.buf(np.zeros(k,'f'))for k in self.dim]
  self.v=[self.buf(np.zeros(k,'f'))for k in self.dim]
  self.slices=max(1,bs//128)
  self.g=[self.empty(k*self.slices)for k in self.dim]
  self.tick=0
  print(dev.name,dev.driver_version,'batch',bs,'slices',self.slices,flush=True)
 def buf(self,u):return cl.Buffer(self.ctx,cl.mem_flags.READ_WRITE | cl.mem_flags.COPY_HOST_PTR,hostbuf=np.ascontiguousarray(u))
 def empty(self,m):return cl.Buffer(self.ctx,cl.mem_flags.READ_WRITE,size=int(4*m))
 def read(self,b):
  a=np.empty(b.size//4,dtype='f')
  cl.enqueue_copy(self.q,a,b)
  return a
 def weights(self):
  out=[]
  for i,(m,n)in enumerate(zip(sizes,sizes[1:])):
   out.extend([self.read(self.w[i*2]).reshape(m,n),self.read(self.w[i*2+1])])
  return out
 def prepare(self,at):
  self.k['prepare'](self.q,(224,self.bs),(32,1),self.data_buf,self.index,self.mu,self.sc,self.x[0],i32(at))
 def cost(self,at):
  self.k['cost'](self.q,(self.bs,),None,self.data_buf,self.index,self.x[-1],self.dy[-1],i32(at))
 def batch(self,at,lr,onlygrad=False):
  q=self.q;k=self.k;bs=self.bs
  self.prepare(at)
  for j in range(3):
   m,n=sizes[j:j+2]
   k['fwd'](q,(n//2,bs//4),(8,4),self.x[j],self.w[j*2],self.w[j*2+1],self.x[j+1],i32(m),i32(n),i32(j==2))
  self.cost(at)
  if not onlygrad:self.tick+=1
  alpha=lr*(1-.995**self.tick)**.5/max(1e-12,1-.9**self.tick)
  for j in (2,1,0):
   m,n=sizes[j:j+2]
   if j:k['back'](q,(m//2,bs//4),(8,4),self.dy[j+1],self.w[j*2],self.x[j],self.dy[j],i32(m),i32(n))
   k['gradient'](q,(n//2,m//4,self.slices),(8,4,1),self.x[j],self.dy[j+1],self.g[j],i32(m),i32(n),i32(bs//self.slices))
   if onlygrad:continue
   size=self.dim[j]
   k['adam'](q,((size+63)//64*64,),(64,),self.w[j*2],self.w[j*2+1],self.m[j],self.v[j],self.g[j],
                i32(size),i32(n),i32(self.slices),f32(1/bs),f32(1.-lr*.0015),f32(alpha))
 def compare(self,v,mean,scale,params):
  bs=self.bs
  self.data_buf=self.buf(v);self.mu=self.buf(mean);self.sc=self.buf(scale)
  self.index=self.buf(np.arange(bs,dtype='i'));self.batch(0,0,True)
  layers=forward(v['x'],params,mean,scale);p=probability(layers[-1])
  grad=backward(params,layers,losses(v,p))
  errs=[]
  for j in range(3):
   a=self.read(self.x[j+1]).reshape(bs,-1)
   diff=np.max(abs(a-layers[j+1]))
   db=self.read(self.g[j]).reshape(self.slices,-1,sizes[j+1]).sum(axis=0)/bs
   ref=np.vstack([grad[j*2],grad[j*2+1]])
   err=np.max(abs(db-ref))
   print('layer',j,'act err',diff,'gradient err',err,flush=True)
   assert diff<.00025 and err<.00005
   errs.append((float(diff),float(err)))
  return errs

class Validator:
 def __init__(self,paths,mean,scale):
  self.core=ov.Core();self.paths=paths;self.mean=mean;self.scale=scale
 def run(self,params):
  x=op.parameter([1024,224],np.float32);v=x
  for j in (0,2,4):
   v=op.add(op.matmul(v,params[j],False,False),params[j+1])
   if j!=4:v=op.prelu(v,np.array([.0625],'f'))
  mdl=self.core.compile_model(ov.Model([v],[x]),'NPU')
  req=mdl.create_infer_request()
  z=np.zeros((1024,224),'f');maxerr=0
  summary=np.zeros(10)
  for a in generate(self.paths,None,32768,False):
   u=(a['x'].astype('f')-self.mean)*self.scale;np.clip(u,-6,6,out=u)
   log=np.empty((len(a),48),'f')
   for i in range(0,len(u),1024):
    n=min(1024,len(u)-i)
    z[:n]=u[i:i+n]
    log[i:i+n]=req.infer([z],share_inputs=True,share_outputs=True)[0][:n]
   p=probability(log)
   ref=probability(forward(a['x'][:256],params,self.mean,self.scale)[-1])
   maxerr=max(maxerr,np.max(abs(p[:len(ref),:7]-ref[:,:7])))
   ev=a['ev'];win=p[:,0]+p[:,1];out=a['net'].astype('d');score=expectation(a,p)
   ll=-np.log(p[np.arange(len(a)),ev]+1.e-20)
   summary+=[len(a),ll.sum(),(ev<2).sum(),win.sum(),(ev==2).sum(),p[:,2].sum(),out.sum(),score.sum(),np.square(out-score).sum(),np.square((ev<2)-win).sum()]
  n=int(summary[0]);arr=summary/n;arr[8]=arr[8]**.5
  r=dict(zip('n logloss winObserved winPredicted dealtObserved dealtPredicted netObserved netPredicted rmse brier'.split(),arr.tolist()))
  r['n']=n;r['fpDelta']=float(maxerr)
  if not np.isfinite(arr).all() or maxerr>.05:raise ValueError(r)
  obj=arr[1]+.00013*arr[8]+.42*arr[9]
  return float(obj),r

def read_net(p):
 a=np.fromfile(p,dtype='<f4',offset=24);off=448;weights=[]
 for m,j in zip(sizes,sizes[1:]):
  weights.extend([a[off:off+m*j].reshape(m,j),a[off+m*j:off+(m+1)*j]])
  off+=(m+1)*j
 return weights,a[:224],a[224:448]

def run(args):
 rng=np.random.default_rng(args.seed)
 tr,va=shards(args.data,args.count)
 mean,scale=data_stats(tr);params=new(rng);bs=args.batch
 g=Card(params,bs)
 errors=g.compare(openfile(tr[0])[:bs],mean,scale,params)
 if args.check:return
 out=folder/'networks'/args.name;out.mkdir(exist_ok=True,parents=True)
 for name in ('opening.tree','risk.tree','value.tree','paired.tree','supply-v1.supply'):shutil.copyfile(folder/name,out/name)
 n=sum(p.stat().st_size//240 for p in tr)
 g.data_buf=cl.Buffer(g.ctx,cl.mem_flags.READ_ONLY,size=n*240)
 off=0
 for p in tr:
  z=openfile(p)
  cl.enqueue_copy(g.q,g.data_buf,z,dst_offset=off)
  off+=z.nbytes
 g.index=g.empty(n)
 print('loaded',n,'train',len(va),'validation shards',flush=True)
 state=dict(args=vars(args),training=[p.name for p in tr],validation=[p.name for p in va],
     rows=n,device=g.dev.name,validationDevice='NPU',gradientCheck=errors,history=[])
 best=float('inf')
 validate=Validator(va,mean,scale)
 pool=ThreadPoolExecutor(1)
 def collect(item):
  nonlocal best
  epoch,weights,res=item
  obj,checks=res.result()
  state['history'].append(dict(epoch=epoch,objective=obj,**checks))
  if obj<best:
   best=obj
   export(out/'policy.net',weights,mean,scale)
   state['epoch']=epoch;state['digest']=hashlib.sha256((out/'policy.net').read_bytes()).hexdigest()
  (out/'run.json').write_text(json.dumps(state,indent=1))
  print('valid',epoch,round(obj,7),{k:round(v,6)for k,v in checks.items()},flush=True)
 pending=None;t=time.perf_counter()
 for epoch in range(args.epochs):
  idx=rng.permutation(n).astype('i');cl.enqueue_copy(g.q,g.index,idx)
  rate=args.rate*(.12+.88*(1.-epoch/args.epochs)**1.15)
  t0=time.perf_counter()
  for i in range(0,n-bs+1,bs):
   g.batch(i,rate*min(1.,.2+.04*g.tick))
   if g.tick%64==0:
    g.q.finish()
    if g.tick%512==0 or g.tick==64:print('step',g.tick,'speed',round((i+bs)/(time.perf_counter()-t0)),flush=True)
  weights=g.weights()
  if not all(np.isfinite(v).all()for v in weights):raise RuntimeError('divergent gradient')
  print('epoch',epoch+1,'s',round(time.perf_counter()-t,1),'rows/s',round(n/(time.perf_counter()-t0)),flush=True)
  export(out/f'epoch-{epoch+1:02}.net',weights,mean,scale)
  if pending:collect(pending)
  pending=(epoch+1,weights,pool.submit(validate.run,weights))
 collect(pending);pool.shutdown()
 state['cpu']=metrics(va,*read_net(out/'policy.net'))
 (out/'run.json').write_text(json.dumps(state,indent=1))
 print('cpu',state['cpu']['all'],state['epoch'],flush=True)
if __name__=='__main__':
 parser=argparse.ArgumentParser()
 parser.add_argument('name');parser.add_argument('--data',default='post1');parser.add_argument('--count',type=int,default=64000)
 parser.add_argument('--seed',type=int,default=3181777);parser.add_argument('--batch',type=int,default=4096)
 parser.add_argument('--rate',type=float,default=.0036);parser.add_argument('--epochs',type=int,default=14)
 parser.add_argument('--check',action='store_true')
 run(parser.parse_args())
