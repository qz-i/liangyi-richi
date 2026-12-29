"""Extract public vectors for independently confirmed review mistakes.
Only the same transforms used in natural training are exported. Compare
decision directions before ever looking at subsequent settlements."""
from match17 import *
from pivot_data import pair
from calibrate16 import fetch,design
from pivot_train import prediction,forward,map16
from focus15 import name,code
engine='pathrollstudy18.exe'
def options(a,e):
 data=e['position']['data'];a.send(16,8,len(data),1,*data)
 r=a.proc.stdout.readline().split()
 if not r:raise RuntimeError(e['index'])
 n=int(r[0]);z=np.asarray(r[1:],'d').reshape(n,388)
 return {tile(v[0]):v for v in z}
def extract():
 survey=get(folder/'focus/detail15/summary.json')
 es={e['index']:e for e in get(folder/'examples.json')}
 samples=[];rows=[]
 with Seat(engine)as a:
  a.send(5,folder/'bundles/focus15-0024');a.add(8,choice(2,0))
  for z in survey:
   if not z['selectedComparison']:continue
   i=z['index'];e=es[i];moves=options(a,e)
   assert z['actual']==name(code(e['actual']))
   first=moves[z['actual']];second=moves[z['selected']]
   r=np.zeros(1,pair)
   for k,u in enumerate([first,second]):
    r['x'][0,k]=u[4:];r['move'][0,k]=u[0];r['prior'][0,k]=u[1];r['cost'][0,k]=u[2]
   info=dict(index=i,hand=z['deal'],turn=z['turn'],before=z['actual'],after=z['selected'],
     silver=float(second[3]-first[3]),**z['selectedComparison'])
   info['statisticallyClear']=info['d']>1.96*info['se']
   info['leverage']=info['adjusted']*(1.+info['impact']/100)
   if not r['x'][0,0,0]and r['x'][0,1,0]:
    # For ready-then-rebuild pairs the collector uses no advance-only fields.
    r['x'][0,1,312:352]=0
   if i in [171,265,114,113,212,215,216,255,229,134,253,197]:
    info['priority']=True
    print(i,z['actual'],z['selected'],'delta',round(info['d']),'swing',round(info['abs']),'st',r['x'][0,:,0].tolist(),'left',r['x'][0,0,3],'live',r['x'][0,:,54].tolist(),'dora',r['x'][0,:,42].tolist(),'alarm',r['x'][0,0,6],'policy',round(info['silver']),flush=True)
   samples.append(info);rows.append(r)
 data=np.concatenate(rows);return samples,data
def save_original():
 info,data=extract();dest=folder/'teaching/explain18'
 dest.mkdir(exist_ok=True,parents=True)
 data.tofile(dest/'matched.bin');save(dest/'index.json',info)
 save(dest/'trace.json',dict(source=digest(folder/'focus/detail15/summary.json'),exe=digest(folder/engine),file=digest(dest/'matched.bin'),n=len(data)))
def original():
 dest=folder/'teaching/explain18';trace=get(dest/'trace.json')
 assert trace['file']==digest(dest/'matched.bin')
 return get(dest/'index.json'),np.fromfile(dest/'matched.bin',pair)
def evaluate(wait,advance,policy):
 samples,data=original()
 for ready,nets in [(True,wait),(False,advance)]:
  if not nets:continue
  ids=np.flatnonzero((data['x'][:,0,0]==0)==ready)
  v=data[ids];x=map16.matrix(v);preds=[];scores={}
  for net in nets.split(','):
   u,s,w=fetch(folder/'pivots'/net/'pivot.net')
   z=forward(x,w,u,s)[-1];preds.append(z)
   scores[net]=prediction(v,z)
  z=np.mean(preds,axis=0)
  scores['average']=prediction(v,z)
  scores['swing']=8000.*z[:,1]
  if policy:
   path=folder/'correction'/(policy+'.bin')
   if path.exists():
    weights=np.fromfile(path,'f').reshape(4,72).T
    feat=design(v,z);scores['calibrated']=(feat[:,-4]+(feat[:,:72]@weights)[:,0])*1000.
  for j,i in enumerate(ids):
   e=samples[i]
   if not e.get('priority'):continue
   print(e['index'],round(e['d']),round(e['abs']),{k:round(float(w[j]))for k,w in scores.items()})
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('--extract',action='store_true');p.add_argument('--wait',default='full16,focus17wait,reverse17')
 p.add_argument('--advance');p.add_argument('--policy')
 a=p.parse_args()
 if a.extract:save_original()
 evaluate(a.wait,a.advance,a.policy)
