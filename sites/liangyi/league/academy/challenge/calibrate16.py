"""Shrink intervention forecasts on one whole-game cohort, measure on another."""
import ctypes
from numpy.ctypeslib import ndpointer
from pivot_train import *
from parallel14 import digest
from pivot_data import pair
import hashlib
code=ctypes.CDLL(str(folder/'cal16.dll'))
code.measure16.argtypes=[ctypes.c_int,ctypes.c_void_p,ndpointer(dtype=np.float32,flags='C_CONTIGUOUS'),ndpointer(dtype=np.float32,flags='C_CONTIGUOUS')]
code.measure16.restype=ctypes.c_int
def design(raw,z):
 v=np.ascontiguousarray(raw)
 x=np.empty((len(raw),76),'f')
 if code.measure16(len(v),v.ctypes.data,np.ascontiguousarray(z),x)!=72:raise RuntimeError('misaligned design')
 return x
def fetch(src):
 with src.open('rb') as f:
  assert f.read(8)==b'LYFORK14'
  sizes=struct.unpack('<4I',f.read(16))
  u,s=np.fromfile(f,'<f4',2*sizes[0]).reshape(2,-1);w=[]
  for a,b in zip(sizes,sizes[1:]):
   w.extend([np.fromfile(f,'<f4',a*b).reshape(a,b),np.fromfile(f,'<f4',b)])
  assert not f.read()
 return u,s,w
def evaluate16(sources,ps,record=False):
 nets=[fetch(root/'pivot.net')for root in sources]
 out=np.empty((sum(p.stat().st_size//864 for p in ps),76),'f')
 raw=np.empty(len(out),pair);idx=np.empty(len(out),'i');at=0
 for p in ps:
  v=read(p);n=len(v);raw[at:at+n]=v;idx[at:at+n]=v['index']+int(p.stem)
  for j in range(0,n,8192):
   batch=v[j:j+8192];x=map16.matrix(batch)
   z=sum(forward(x,w,u,s)[-1]for u,s,w in nets)/len(nets)
   profile=design(batch,z)
   assert np.max(abs(profile[:,-4]*1000.-prediction(batch,z)))<.02
   out[at+j:at+j+len(batch)]=profile
  at+=n
 first=np.flatnonzero(np.r_[True,(np.diff(idx)!=0)|(np.diff(raw['hand'])!=0)|(np.diff(raw['seat'])!=0)|(np.diff(raw['turn'])!=0)])
 assert np.array_equal(np.diff(np.r_[first,len(idx)]),raw['count'][first])
 target=np.column_stack([change(raw)/1000.,delta(raw['end']['utility'])*30.]).astype('f')
 return raw,idx,first,out[:,:72],out[:,72:],target
def fit(v):
 raw,idx,first,x,p,y=v
 # Fit standardized, weakly regularized residuals with a floor on scale
 # for rare situations. Prior weights stay at one absent strong evidence.
 near=.34+.66/(1.+(p[:,0]*.58)**2)
 imp=np.clip(x[:,3]/1.5+.45,0.,1.)
 wt=(near*(1.+imp)/np.maximum(1.,raw['count'])**.55).astype('f')
 rms=np.maximum(.34,np.sqrt(np.average(x**2,weights=wt,axis=0)))
 reg=np.eye(x.shape[1])*rms**2
 h=(x.T*wt)@x;g=(x.T*wt)@(y-p)
 z=[]
 for k in (12000.,4800.,1800.,700.,230.):
  w=np.linalg.solve(h+reg*k,g)
  z.append((int(k),w.astype('f')))
 return z
def predict(v,w):
 raw,idx,first,x,p,y=v
 z=x@w+p
 loss=np.mean((y-p)**2-(y-z)**2,axis=0)
 scores=z[:,0]*1000.;best=greedy(raw,scores,first)
 out=measures(raw,idx,scores,first,best)
 out['reduction']=float(np.mean((2.*y[:,0]-z[:,0])*z[:,0])*1.e6)
 out['relative']=loss.tolist()
 for k in range(1,4):
  ch=z[:,k]*.70+.30*z[:,0]
  b=greedy(raw,ch,first)
  used=b[ch[b]>.075]
  out[f'role{k}']=float(y[used,k].sum()/30./len(first))
 return out
def train(name,sources):
 root=folder/'correction'/name;root.mkdir(exist_ok=True,parents=True)
 sources=[folder/'pivots'/nm for nm in sources]
 info=get(sources[0]/'info.json')
 assert 'cpu'in info and info['test']
 va=[folder/'raw'/p for p in info['valid']]
 test=[folder/'raw'/p for p in info['test']]
 for src in sources:
  assert get(src/'info.json')['valid']==info['valid'] and get(src/'info.json')['test']==info['test']
 tr=evaluate16(sources,va);ws=fit(tr)
 state=dict(sources={q.name:digest(q/'pivot.net')for q in sources},
    training=info['valid'],validation=info['test'],design=digest(folder/'cal16.dll'),models={})
 del tr
 held=evaluate16(sources,test)
 for k,w in [(0,np.zeros((72,4),'f')),*ws]:
  res=predict(held,w)
  dst=root/f'w{k}.bin';np.asarray(w.T,dtype='<f4').tofile(dst)
  state['models'][str(k)]=dict(stats=res,digest=digest(dst))
  print(k,'quality',round(res['reduction']),'per',*[res[str(a)]['gain'] for a in (0,90,210,400)],
    '90',res['90']['points'],res['90']['mean'],'role',*[round(res[f'role{g}']*10000.,3)for g in (1,2,3)],flush=True)
 save(root/'check.json',state)
if __name__=='__main__':
 import sys
 train(sys.argv[1],sys.argv[2:])
