"""Measure agreements and point changes at unique offers. A single decline
is counted once even if the same tile can be used in several sequences."""
import sys
from calibrate16 import fetch
from pivot_train import read,folder,digest,get,save,forward,delta,greedy,prediction
from comparison import interval
import numpy as np
def run(name,source):
 root=folder/'pivots'/name;info=get(root/'info.json')
 assert info['mapHash']==digest(__import__('pathlib').Path(__file__).with_name('claim17.hpp'))
 assert info['hash']==digest(root/'pivot.net') and 'final'in info
 net=folder/'bundles'/source/'open.net'
 def apply(batch,p,cols):
  u,s,w=fetch(p)
  return np.vstack([forward(np.ascontiguousarray(batch[i:i+8192]['x'].reshape(-1,768)[:,:cols]),w,u,s)[-1] for i in range(0,len(batch),8192)])
 def evaluate(split):
  ps=[folder/'raw'/p for p in info[split]]
  v=np.concatenate([read(p)for p in ps])
  idx=np.concatenate([read(p)['index']+int(p.stem)for p in ps])
  first=np.flatnonzero(np.r_[True,(np.diff(idx)!=0)|(np.diff(v['hand'])!=0)|(np.diff(v['seat'])!=0)|(np.diff(v['turn'])!=0)])
  lengths=np.diff(np.r_[first,len(v)])
  assert np.array_equal(lengths,v['count'][first])
  turn=idx[first];n=len(turn)
  ref=np.ascontiguousarray(v['move']).view('i').ravel()
  assert np.array_equal(np.repeat(ref[first],lengths),ref)
  passEv=v['end']['delta'][first,0,0]
  data=v['end']['delta'][:,1,0]
  pred=apply(v,root/'pivot.net',640);ori=apply(v,net,320)
  base=(.52*ori[:,14]+.48*ori[:,15])*8000.+v['prior'][:,1]*.48
  ev=prediction(v,pred);swing=np.maximum(0.,pred[:,1])*8000.
  y=delta(v['end']['delta'][:,:,0]);util=delta(v['end']['utility'])
  old=ref[first];usedOld=np.maximum.reduceat(v['chosen'],first)>0
  def choose(score):
   k=greedy(v,score,first)
   take=score[k]>0.
   actual=np.where(take,data[k],passEv)
   return actual,take,k
  base_ev,base_take,b=choose(base)
  def measure(price):
   choice,take,k=choose(price)
   nSwitch=take^base_take
   diff=choice-old
   gap=choice-base_ev
   moves=take&base_take&(k!=b)
   u=(util[k]*take[:,None]-util[b]*base_take[:,None]).sum(axis=0,dtype='d')/n
   return dict(take=int(take.sum()),rate=float(take.mean()),decisions=n,sameTileChoices=int(moves.sum()),
     different=int((moves|nSwitch).sum()),net=interval(diff,turn),relative=interval(gap,turn),
     advantage=interval(gap,turn,nSwitch|moves),calls=interval(gap,turn,take&~base_take),
     declines=interval(gap,turn,~take&base_take),utility=u.tolist())
  result={'old':dict(rate=float(usedOld.mean()),total=n,allPass=interval(passEv-old,turn)),
       'previous':measure(base),'matched':measure(ev),'combined':measure(.5*(ev+base))}
  for j in range(3):
   race=pred[:,11+j]/[3.2,4.,3.2][j]
   rd=v['x'][:,0,288]
   value=race*np.choose(np.minimum(3,np.maximum(0,rd.astype('i')-4)),[45000.,32600.,24300.,15500.])
   alpha=np.where(rd<4,.07,np.where(rd==7,.7,np.where(rd==6,.44,.2)))
   cost=ev+alpha*np.clip(value-ev,-2400.,2400.)
   result['role'+str(j+1)]=measure(.8*cost+.2*base)
  for key,val in result.items():
   if key!='old':print(split,key,round(val['rate'],4),val['net']['mean'],val['relative']['mean'],val['advantage'],flush=True)
  return result
 q=dict(source=digest(net),model=info['hash'],val=evaluate('valid'),test=evaluate('test'))
 save(root/'decisions.json',q)
if __name__=='__main__':run(sys.argv[1],sys.argv[2] if len(sys.argv)>2 else 'focus15-0024')
