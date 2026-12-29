"""Construct call vs pass training examples using only the scoreboard
at the start of the hand and the information known at the decision."""
import ctypes as ct
import numpy as np
from pathlib import Path
import equity,offer_train,pivot_data
from parallel14 import folder,get,save,digest
import argparse
def run(end):
 src=folder/'raw/offers15';out=folder/'raw/offers17';meta=folder/'paired/offers17'
 out.mkdir(exist_ok=True,parents=True)
 lib=folder/'claim17.dll'
 net=folder/'bundles/focus15-0024/south.eq'
 spec=dict(program=digest(lib),base=digest(folder/'paired/offers15/spec.json'),table=digest(net))
 if (meta/'spec.json').exists():assert spec==get(meta/'spec.json')
 else:save(meta/'spec.json',spec)
 dll=ct.CDLL(str(lib))
 dll.setup17.argtypes=[ct.c_char_p];dll.setup17.restype=ct.c_int
 dll.make17.argtypes=[ct.c_int,ct.c_void_p,ct.c_void_p,ct.c_void_p];dll.make17.restype=ct.c_int
 assert dll.setup17(net.as_posix().encode())==1
 total=groups=changes=0
 for i in range(0,end,500):
  p=src/f'{i:06}.bin';q=out/p.name;file=meta/(q.stem+'.json')
  if q.exists()and file.exists():
   info=get(file);assert digest(q)==info['checksum']
  else:
   log=get(folder/'paired/offers15'/(p.stem+'.json'))
   assert digest(p)==log['checksum']
   v=offer_train.read(p);n=len(v);assert n==log['n']
   h=np.fromfile(folder/'raw/golden'/p.stem/'play.raw/hands.bin',dtype=equity.hand)
   hh=h[v['hand']]
   assert np.array_equal(hh['match'],v['game']) and np.array_equal(hh['rd'],v['x'][:,288])
   s=v['seat'].astype(int)
   order=(s[:,None]+np.arange(4))%4
   board=np.take_along_axis(hh['seats']['before'],order,1)
   ctx=np.ascontiguousarray(np.column_stack([board,(hh['dealer'].astype('i')-s)%4]),dtype='<i4')
   dst=np.zeros(n,pivot_data.pair)
   res=dll.make17(n,v.ctypes.data,ctx.ctypes.data,dst.ctypes.data)
   assert res==n,(res,n)
   dst['index']=v['game'];dst['hand']=v['hand'];dst['seat']=v['seat'];dst['chosen']=v['old']
   dst['category']=v['x'][:,289]
   reference=hh['seats']['delta'][np.arange(n),s]
   dst['move']=np.ascontiguousarray(reference).view('<u2').reshape(-1,2)
   ids=(np.diff(v['game'])!=0)|(np.diff(v['hand'])!=0)|(np.diff(s)!=0)
   ids|=(v['x'][1:,:144]!=v['x'][:-1,:144]).any(1)
   ids|=(v['end'][1:,0]!=v['end'][:-1,0])
   start=np.r_[True,ids]
   first=np.flatnonzero(start);length=np.diff(np.r_[first,n])
   assert length.max()<=4
   dst['turn']=np.cumsum(start).astype('B');dst['count']=np.repeat(length,length)
   assert np.array_equal(v['end']['delta'],dst['end']['delta']) and np.isfinite(dst['end']['utility']).all()
   assert np.array_equal(v['x'],dst['x'][:,0,:320])
   assert np.max(abs(dst['end']['utility']))<=1.
   diff=pivot_data.change(dst)
   assert diff.sum()==log['net'] and np.count_nonzero(diff)==log['changed']
   tmp=q.with_suffix('.work');dst.tofile(tmp);tmp.replace(q)
   info=dict(n=n,net=int(diff.sum()),groups=len(first),checks=log['checks'],changed=log['changed'],checksum=digest(q))
   save(file,info)
  total+=info['n'];groups+=info['groups'];changes+=info['changed']
  if i%4000==0:print(i,total,groups,changes,flush=True)
 save(meta/'summary.json',dict(rows=total,games=end,offers=groups,effects=changes))
 print(end,total,groups,changes,flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--end',type=int,default=64000);run(p.parse_args().end)
