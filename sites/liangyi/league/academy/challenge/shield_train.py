"""Public-only threat and next discard prediction on all legal tile types."""
from arc_train import *
from parallel14 import save,get,digest
from fork_train import emit
labels=np.dtype([('x','u1',112),('pay','<u2'),('base','<u2')]+[(k,'u1')for k in 'hold wait ready dist seen first next live count alert kind event'.split()])
assert labels.itemsize==128
def rows(p):return np.memmap(p,mode='r',dtype=labels)
def shards2(name,n):
 tr=[];va=[]
 for i in range(0,n,500):
  p=folder/'raw'/name/f'{i:06d}.bin'
  rec=get(folder/'labels'/name/f'{i:06d}.json')
  assert rec['n']*128==p.stat().st_size
  (va if rec['valid'] else tr).append(p)
 return tr,va
class Shield(Card):
 extra=Path(__file__).with_name('shield.cl').read_text()
 kernels=Card.kernels+('shieldprep','shieldloss')
 def prepare(self,at):
  self.k['shieldprep'](self.q,(112,self.bs),(16,2),self.data_buf,self.index,self.mu,self.sc,self.x[0],i32(at))
 def cost(self,at):
  self.k['shieldloss'](self.q,(self.bs,),None,self.data_buf,self.index,self.x[-1],self.dy[-1],i32(at),f32(self.mix))

def test(g,v,u,s,params):
 bs=g.bs;g.data_buf=g.buf(v)
 g.mu=g.buf(u);g.sc=g.buf(s);g.index=g.buf(np.arange(bs,dtype='i'));g.batch(0,0,True)
 hs=forward(v['x'],params,u,s)
 z=hs[-1];q=1/(1+np.exp(-np.clip(z,-22,22)));x=v['x']
 act=((x[:,12]>0)&(x[:,92]==0)&~((x[:,9]>0)&(x[:,11]>=4)))
 y=v['pay'];a=np.minimum(y/8000.,3);d=q.copy()
 d[:,0]=(q[:,0]-(y>0))*act*2.4*g.mix
 d[:,1]=(np.exp(np.clip(z[:,1],-16,1))-a)*act*1.25*g.mix
 d[:,2]=(q[:,2]*3-a)*(y>0)*.62
 d[:,3]=(q[:,3]-v['wait'])*.6;d[:,4]=(q[:,4]-v['ready'])*.3;d[:,5]=(q[:,5]-(v['dist']<=1))*.11
 d[:,6]=(q[:,6]*v['count']-v['hold'])*.32
 d[:,7]=(q[:,7]*v['count']-v['live'])*.12
 d[:,8]=(q[:,8]-v['first'])*(v['seen']>0)*.68
 d[:,9]=(q[:,9]*v['seen']-v['next'])*.32
 d[:,10]=(q[:,10]-(v['event']==1))*.11
 d[:,11]=(q[:,11]-(v['event']==2))*.05;d[:,12]=(q[:,12]-(v['event']==3))*.04
 d[:,13]=(q[:,13]-(v['hold']>=2))*.11;d[:,14]=(q[:,14]-(v['hold']>=1))*.085
 d[:,15]=(q[:,15]-(v['dist']<=2))*.07
 err=np.abs(d-g.read(g.dy[-1]).reshape(bs,16)).max()
 print('gradient check',err,flush=True);assert err<1e-5
 grad=backward(params,hs,d/bs)
 for j in range(3):
  ref=np.vstack([grad[j*2],grad[j*2+1]])
  gpu=g.read(g.g[j]).reshape(g.slices,-1,sizes[j+1]).sum(axis=0)/bs
  assert abs(gpu-ref).max()<.0001
class Assess:
 def __init__(self,ps,u,s):
  self.ps=ps;self.u=u;self.s=s;self.core=ov.Core()
 def run(self,params,cpu=False):
  if not cpu:
   x=op.parameter([2048,112],np.float32);v=x
   for i in (0,2,4):
    v=op.add(op.matmul(v,params[i],False,False),params[i+1])
    if i!=4:v=op.prelu(v,np.array([.0625],'f'))
   mdl=self.core.compile_model(ov.Model([v],[x]),'NPU');req=mdl.create_infer_request()
   buf=np.zeros((2048,112),'f')
  stat=np.zeros((3,11));count=0;diff=0;cal=np.zeros((16,5))
  for p in self.ps:
   part=rows(p)
   for offset in range(0,len(part),65536):
    a=part[offset:offset+65536]
    f=a['x']
    if cpu:z=forward(f,params,self.u,self.s)[-1]
    else:
     u=np.clip((f.astype('f')-self.u)*self.s,-6,6)
     z=np.empty((len(f),16),'f')
     for pos in range(0,len(f),len(buf)):
      n=min(len(f)-pos,len(buf));buf[:n]=u[pos:pos+n]
      z[pos:pos+n]=req.infer([buf],share_inputs=True,share_outputs=True)[0][:n]
     c=forward(f[:64],params,self.u,self.s)[-1]
     diff=max(diff,float(abs(c[:,:2]-z[:len(c),:2]).max()))
    q=1/(1+np.exp(-np.clip(z,-22,22)))
    use=(f[:,12]>0)&(f[:,92]==0)&~((f[:,9]>0)&(f[:,11]>=4))
    target=a['pay'].astype('d');b=a['base'].astype('d');hit=target>0
    prob=q[:,0]
    price=np.exp(np.clip(z[:,1],-16,1))*8000.
    alt=q[:,0]*q[:,2]*24000.
    pred=price*.5+alt*.5
    ll=-np.log(np.where(hit,prob,1.-prob)+1.e-13)
    vals=np.column_stack([np.ones(len(f)),target,b,price,alt,(2*target-pred-b)*(pred-b),hit,prob,ll,(prob-hit)**2,(q[:,4]-a['ready'])**2])
    for j in range(3):stat[j]+=vals[use&(f[:,0]==j)].sum(axis=0)
    # Calibrate prices and probabilities by visible danger class.
    hist=np.minimum(15,(pred//120).astype(int))
    for j,r in enumerate((np.ones(len(f)),target,pred,hit,prob)):
     cal[:,j]+=np.bincount(hist[use],weights=r[use].astype('d'),minlength=16)
    count+=len(f)
  q=stat/stat[:,0:1]
  obj=stat[:,5].sum()/stat[:,0].sum()
  assert np.isfinite(stat).all() and diff<.18
  return dict(score=float(obj),rows=count,quantization=diff,classes=stat[:,0].tolist(),metrics=q[:,1:].tolist(),bins=cal.tolist())
def run(a):
 sizes[:]=[112,a.hidden,a.tail,16]
 tr,va=shards2(a.data,a.count)
 out=folder/'shields'/a.name;out.mkdir(exist_ok=True,parents=True)
 rng=np.random.default_rng(a.seed)
 moments=np.concatenate([rows(p)['x'][::173] for p in tr]).astype('f')
 u=moments.mean(axis=0,dtype='d').astype('f')
 s=(1/np.maximum(.5,moments.std(axis=0,dtype='d'))).astype('f')
 params=new(rng);params[-1][:]=np.array([-3,-3,-1,-3,-.7,0,-1,0,-3,-3,-1,-1.5,-2,-2,-.6,1],'f')
 params[-2]*=.3
 bs=a.batch
 g=Shield(params,bs);g.mix=a.tilt;test(g,rows(tr[0])[:bs],u,s,params)
 if a.check:return
 per=a.files
 limit=max(p.stat().st_size for p in tr)*per
 g.data_buf=cl.Buffer(g.ctx,cl.mem_flags.READ_ONLY,size=limit)
 g.index=g.empty(limit//128)
 n=sum(p.stat().st_size//128 for p in tr)
 info=dict(args=vars(a),train=n,training=[p.name for p in tr],valid=[p.name for p in va],history=[])
 best=-float('inf')
 pool=ThreadPoolExecutor(1);val=Assess(va,u,s);pending=None
 def collect(j):
  nonlocal best
  ep,par,res=j;report=res.result()
  info['history'].append(report)
  print('validated',ep,round(report['score']),[np.round(v[:5],2).tolist()for v in report['metrics']],flush=True)
  if report['score']>best:
   best=report['score']
   p=out/'shield.net';emit(p,par,u,s)
   info['epoch']=ep;info['digest']=digest(p)
   np.savez(out/'cpu.npz',*par)
  save(out/'info.json',info)
 t=time.monotonic()
 for epoch in range(a.epochs):
  wave=time.monotonic();rng.shuffle(tr);used=0
  for i in range(0,len(tr),per):
   off=0
   for p in tr[i:i+per]:
    x=rows(p);cl.enqueue_copy(g.q,g.data_buf,x,dst_offset=off);off+=x.nbytes
   num=off//128;idx=rng.permutation(num).astype('i')
   cl.enqueue_copy(g.q,g.index,idx)
   rate=a.rate*(.09+.91*(1.-(epoch+used/n)/a.epochs)**1.1)
   for pos in range(0,num-bs+1,bs):
    g.batch(pos,rate*min(1.,.12+.015*g.tick))
    if g.tick%128==0:g.q.finish()
   used+=num;g.q.finish()
   print('fit',epoch+1,used,'rows/s',round(used/(time.monotonic()-wave)),'total s',round(time.monotonic()-t),flush=True)
  par=g.weights()
  if not all(np.isfinite(v).all()for v in par):raise ValueError('bad weights')
  emit(out/f'{epoch+1:02}.net',par,u,s)
  if pending:collect(pending)
  pending=(epoch+1,par,pool.submit(val.run,par))
 collect(pending);pool.shutdown()
 with np.load(out/'cpu.npz')as z:info['cpu']=val.run([z[k]for k in z.files],True)
 save(out/'info.json',info)
 print('best',info['epoch'],'score',info['cpu']['score'],flush=True)
if __name__=='__main__':
 parser=argparse.ArgumentParser()
 parser.add_argument('name');parser.add_argument('--data',default='safety14');parser.add_argument('--count',type=int,default=64000)
 parser.add_argument('--seed',type=int,default=352196);parser.add_argument('--batch',type=int,default=8192)
 parser.add_argument('--epochs',type=int,default=6);parser.add_argument('--rate',type=float,default=.003)
 parser.add_argument('--hidden',type=int,default=48);parser.add_argument('--tail',type=int,default=32)
 parser.add_argument('--files',type=int,default=8);parser.add_argument('--tilt',type=float,default=1.);parser.add_argument('--check',action='store_true')
 run(parser.parse_args())
