"""Out-of-fold priority computed only from different training hanchans.
The three nested partitions shrink rare groups and estimate the error in
a signed gain separately from the absolute swing. Never select by the
realized difference of a given row. Validation and test never enter."""
import numpy as np
from pivot_data import read,change,paths,folder,save,get,digest
from pathlib import Path
def index17(v,offer):
 x=v['x'][:,0];p=v['prior'][:,1]-v['prior'][:,0]
 if offer:
  a=x[:,:144];b=x[:,144:288]
  base=np.minimum(3,b[:,0]).astype('i')
  parts=[(a[:,0]!=b[:,0],2),(a[:,6]>0,2),(a[:,10]>0,2),(x[:,294]!=0,2),(x[:,289]==1,2)]
  more=[(x[:,295]!=0,2),(b[:,42]>1,2),(b[:,54]>7,2),(x[:,288]>=6,2)]
 else:
  a=x;b=v['x'][:,1];base=np.minimum(3,a[:,0]).astype('i')
  parts=[(np.sign(b[:,0].astype('i')-a[:,0])+1,3),(a[:,2]*2+b[:,2],4),(a[:,6]>0,2),(a[:,10]>0,2)]
  more=[(a[:,42]>1,2),(a[:,64]>0,2),(b[:,64]>0,2),(np.sign(b[:,54].astype('i')-a[:,54])+1,3)]
 for value,n in parts:base=base*n+value
 base=base*6+np.searchsorted([4,8,16,30,45],a[:,3])
 mid=base*9+np.searchsorted([-1600.,-700.,-280.,-85.,50.,195.,470.,1020.],p)
 high=mid.copy()
 for value,n in more:high=high*n+value
 return base,mid,high
def per_path(paths,offer=False):
 for p in paths:
  v=read(p);fold=((v['index']+int(p.stem))%4).astype('i')
  yield p,v,fold,index17(v,offer)
def build(paths,offer):
 # Accumulate the same sufficient statistics on four complementary folds.
 # The largest table fits in under 170 MB. Exclude each game as a unit.
 size=[1200,10800,259200]
 tables=[np.zeros((4,k,4),'d')for k in size]
 for p,v,f,group in per_path(paths,offer):
  y=change(v).astype('d')
  for a,k,g in zip(tables,size,group):
   assert min(g)>=0 and max(g)<k
   idx=g*4+f
   for i,z in enumerate((None,y,np.abs(y),y*y)):
    t=np.bincount(idx,weights=z)
    flat=a[i].ravel();flat[:len(t)]+=t
 for j,a in enumerate(tables):tables[j]=a.sum(axis=2,keepdims=True)-a
 factors={}
 for p,v,f,gs in per_path(paths,offer):
  signed=0.;mag=1800.;variance=22.e6
  for a,g,tau in zip(tables,gs,(70.,135.,240.)):
   n,s,absolute,sq=a[:,g,f]
   signed=(s+tau*signed)/(n+tau)
   mag=(absolute+tau*mag)/(n+tau)
   variance=(sq+tau*variance)/(n+tau)
   noise=np.sqrt(np.maximum(0.,variance-signed**2)/(n+tau))
  impact=mag*mag/(mag*mag+9.e6)
  d=signed/(1.+(1.96*noise/np.maximum(1.,abs(signed)))**2)
  # Upweight actionable gain, retain costly negative controls, and avoid
  # letting numerous very bad alternatives crowd out close comparisons.
  opportunity=np.clip(np.where(d>0,d,-.37*d)/385.,0.,2.0)
  priority=(.79+1.75*impact)*(1.+.92*opportunity)
  factors[p]=(priority/np.maximum(v['count'],1)**.24).astype('f')
 return factors
def weights(paths,offer):
 key=__import__('hashlib').sha256((' '.join(p.parent.name+'/'+p.stem+':'+str(p.stat().st_size)for p in paths)+digest(Path(__file__))).encode()).hexdigest()[:15]
 root=folder/'priority17'/key;manifest=root/'info.json'
 if not manifest.exists():
  root.mkdir(parents=True,exist_ok=True)
  w=build(paths,offer)
  n=sum(len(y) for y in w.values());avg=sum(y.sum(dtype='d')for y in w.values())/n
  stats=[]
  for i,p in enumerate(paths):
   w[p]=np.clip(np.rint(w[p]*(88./avg)),20,255).astype('B')
   w[p].tofile(root/f'{i:04}.bin')
   stats.append(w[p][::97])
  q=np.percentile(np.concatenate(stats),[0,5,50,95,99,100])
  save(manifest,dict(n=n,paths=[p.parent.name+'/'+p.name for p in paths],mean=avg,quantiles=q.tolist()))
 else:w={p:np.fromfile(root/f'{i:04}.bin',dtype='B')for i,p in enumerate(paths)}
 assert all(len(v)*864==p.stat().st_size for p,v in w.items())
 print('priority',key,get(manifest)['quantiles'],flush=True)
 return key,w
if __name__=='__main__':
 import sys
 for k in sys.argv[1:]:
  tr,held=paths(k);weights(tr,k=='offers17')
