"""Diagnostics on full continuations. All uncertainty is clustered by hanchan,
because decisions in the same hand and match are correlated."""
from lab import folder,json,Path
import os,sys
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
space=Path('/dev/shm/liangyi13')
pair=np.dtype([('x','u1',(2,256)),('net','<i4',2),('index','<u4'),('hand','<u2'),('seat','B'),('turn','B'),
               ('danger','<i2',2),('value','<i2',2),('objective','<i2',2),('event','B',2),('immediate','B',2)])
assert pair.itemsize==544
def mapfile(p):return np.memmap(p,mode='r',dtype=pair)
def datasets(name,end=64000,begin=0):
 return sorted(p for p in (space/name).glob('*.bin') if begin<=int(p.stem)<end)
def samples(paths):
 n=sum(p.stat().st_size//544 for p in paths)
 indexes=np.empty(n,'i');target=np.empty(n,'f')
 at=0
 for path in paths:
  r=mapfile(path);sl=slice(at,at+len(r))
  target[sl]=r['net'][:,1]-r['net'][:,0]
  indexes[sl]=r['index']+int(path.stem);at+=len(r)
 return target,indexes
def interval(res,index,mask=None):
 if mask is not None:res=res[mask];index=index[mask]
 n=len(res)
 if not n:return dict(n=0,mean=0.,se=0.,changed=0.)
 avg=float(res.mean(dtype='d'))
 by=np.bincount(index,weights=res-avg)
 e=float(np.sqrt(np.dot(by,by))/n)
 return dict(n=n,mean=round(avg,2),se=round(e,2),changed=round(float(np.mean(res!=0)),4))
def select(paths,cols):
 n=sum(p.stat().st_size//544 for p in paths)
 x=np.empty((n,2,len(cols)),'B')
 d=np.empty((n,2),'i');v=np.empty_like(d);o=np.empty_like(d);h=np.empty_like(d)
 at=0
 for p in paths:
  r=mapfile(p);sl=slice(at,at+len(r))
  x[sl]=r['x'][:,:,cols]
  for dst,src in zip((d,v,o,h),('danger','value','objective','immediate')):dst[sl]=r[src]
  at+=len(r)
 return x,d,v,o,h
def analysis(paths):
 target,idx=samples(paths)
 x,d,v,o,h=select(paths,[0,2,3,6,10,54,42,64,71,104,105,106,107,120,141])
 alt=o[:,1]-o[:,0];st=x[:,:,0].astype('i');ri=x[:,:,1];rest=x[:,0,2];war=x[:,0,3]
 gain=(v[:,1]-v[:,0])-(d[:,1]-d[:,0]);go=alt>0
 allGroups={}
 def put(name,mask):
  if not mask.any():return
  val=interval(target,idx,mask);val.update(pred=round(float(gain[mask].mean()),1),
    objective=round(float(alt[mask].mean()),1),deltaRon=round(float(h[mask,1].mean()-h[mask,0].mean()),4))
  allGroups[name]=val
 put('all',np.ones(len(go),bool));put('take',go);put('decline',~go)
 put('new_threshold_150',alt>150);put('new_threshold_400',alt>400);put('new_threshold_1000',alt>1000)
 same=st[:,0]==st[:,1];different=ri[:,0]!=ri[:,1]
 for key,mask in [('giveup',st[:,0]<st[:,1]),('speedup',st[:,0]>st[:,1]),('ready',same&(st[:,0]==0)&~different),('one',same&(st[:,0]==1)),
                  ('two',same&(st[:,0]==2)),('far',same&(st[:,0]>=3)),('riichi',different&(ri[:,1]>0)),('dama',different&(ri[:,0]>0)),
                  ('danger',war>0),('open',x[:,0,4]>0),('early',rest>43),('late',rest<16)]:
  put(key,mask&go);put(key+'_decline',mask&~go)
 return allGroups
if __name__=='__main__':
 paths=datasets(sys.argv[1],int(sys.argv[2])if len(sys.argv)>2 else 64000)
 groups=analysis(paths);print('shards',len(paths),'pairs',groups['all']['n'])
 (folder/'paired'/sys.argv[1]/'summary.json').write_text(json.dumps(groups,indent=1))
 for k,v in groups.items():
  if not k.endswith('_decline'):print(k,*v.values())
