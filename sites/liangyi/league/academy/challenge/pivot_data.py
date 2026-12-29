"""Matched decision labels and diagnostics. Identifiers are for grouping and
reconstruction checks only. Inputs consist of the two public vectors."""
from parallel14 import folder,get,save,digest
from comparison import interval
import numpy as np,sys
terminal=np.dtype([('delta','<i4',4),('utility','<f4',3),('event','B'),('direct','B'),('repeat','B'),('ready','B')])
pair=np.dtype([('x','B',(2,384)),('end',terminal,2),('prior','<f4',2),('index','<u4'),
 ('hand','<u2'),('seat','B'),('turn','B'),('move','<u2',2),
 ('category','B'),('chosen','B'),('count','B'),('quality','B'),('cost','<f4',2)])
assert pair.itemsize==864
def read(p):return np.memmap(p,mode='r',dtype=pair)
def paths(data,count=64000,start=0):
 ps=[folder/'raw'/name/f'{pos:06}.bin'for name in data.split(',') for pos in range(start,count,500)]
 train=[p for p in ps if int(p.stem)//2000%8!=4]
 held=[p for p in ps if int(p.stem)//2000%8==4]
 return train,held
def change(v):
 return v['end']['delta'][:,1,0]-v['end']['delta'][:,0,0]
def audit(p):
 v=read(p);x=v['x'];f=v['end']
 assert v.nbytes==p.stat().st_size and np.isfinite(f['utility']).all()
 assert np.max(abs(f['utility']))<=1.
 assert (f['event']<=6).all() and (v['seat']<4).all() and (v['move']<272).all()
 assert (v['move'][:,0]!=v['move'][:,1]).all()
 assert np.array_equal(v['move']//136,x[:,:,2])
 assert not np.any((f['direct']>0)&(f['event']!=2))
 for j in [1,3,4,5,6,7,8,9,10,11,12,13,192,193,194,195,196,198,201,202,213,242,248]:
  if not np.array_equal(x[:,0,j],x[:,1,j]):raise ValueError(f'context field {j} disagrees')
 a=v['category']==1
 assert (v['move'][a,0]%136==v['move'][a,1]%136).all()
 assert np.all(v['x'][a,0,2]!=v['x'][a,1,2])
 label=get(folder/'paired'/p.parent.name/(p.stem+'.json'))
 assert len(v)==label['n'] and change(v).sum()==label['net']
 return v
def analyze(name):
 ps=sorted((folder/'raw'/name).glob('*.bin'));assert ps
 cols=[]
 for p in ps:
  v=audit(p)
  x=v['x'];e=v['end'];st=x[:,0,0]
  cols.append(np.column_stack([v['category'],v['chosen'],v['index']+int(p.stem),change(v),x[:,0,3],st,
      x[:,0,2],x[:,0,64],x[:,0,6],x[:,0,42],x[:,1,0],x[:,1,64],x[:,0,10],e[:,0]['event'],e[:,1]['event']]).astype('i'))
 cat,go,idx,y,left,st,ri,ok,th,dora,alt,ok1,op,ev,ev1=np.vstack(cols).T
 print('shards',len(ps),'rows',len(y),flush=True)
 z={}
 def put(k,flag):
  if not flag.any():return
  q=interval(y,idx,flag);a=abs(y[flag]).mean()
  q.update(abs=round(float(a),2),impact=round(float(100*a*a/(a*a+9e6)),2))
  z[k]=q
 put('all',np.ones(len(y),bool));put('take',go==1)
 for i in np.unique(cat):
  put(str(i),cat==i);put(f'{i}/go',(cat==i)&(go==1))
 for n,sel in [('dama',(cat==1)&(ri==1)),('riichi',(cat==1)&(ri==0)),('tenpai',(st==0)&(cat!=1)&(alt==0)),('one',st==1),('two',st==2),('rest',st>=3)]:
  put(n,sel)
  for low,high in [(0,3),(4,7),(8,11),(12,19),(20,35),(36,70)]:
   for lab,sub in [('yaku',np.where(ri,ok1,ok)>0),('noYaku',np.where(ri,ok1,ok)==0)] if n in ('dama','riichi') else [('press',th>0),('quiet',th==0)]:
    put(f'{n}/{lab}/{low:02d}-{high:02d}',sel&sub&(left>=low)&(left<=high))
 for k,v in z.items():
  if '/'not in k or v['mean']>=max(50,1.96*v['se']):print(k,*v.values())
 save(folder/'paired'/name/'audit16.json',dict(n=len(y),shards=len(ps),stats=z))
if __name__=='__main__':analyze(sys.argv[1])
