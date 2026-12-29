"""Learn the distribution of *remaining score changes*, by dealer-relative
wind and hand number. It is used after pricing a possible settlement. No
knowledge of future opponents or future random events at decision time."""
from comparison import space,folder,np,Path,json
import argparse,hashlib,struct,time
seat=np.dtype([('before','<i4'),('delta','<i4'),('status','u1',22)])
hand=np.dtype([('match','<u4'),('seed','<u4'),('offset','<u4'),('bytes','<u2'),('ids','u1',4),
               *[(k,'u1') for k in 'num rd dealer honba pot left wins from again kan streak indicator under'.split()],('seats',seat,4)])
match=np.dtype([('match','<u4'),('seed','<u4'),('ids','u1',4),('hands','u1'),('first','u1'),
               ('end','<f8',4),('pt','<f8',4),('rank','<f8',4)])
assert hand.itemsize==151 and match.itemsize==110
t=np.array([500,1000,1500,2000,2500,3000,4000,5000,6000,7000,8000,9000,10000,12000,14000,16000,18500,21000,24000,28000,33000,40000,54000,90000],dtype='i')
grid=np.r_[-t[::-1],np.array([0],dtype='i'),t]
def collect(path):
 hands=np.fromfile(path/'hands.bin',hand)
 matches=np.fromfile(path/'matches.bin',match)
 assert len(matches)==500
 h=hands[hands['streak']==0]
 assert len(h)==8*len(matches) and np.all(h['rd']==np.arange(len(h))%8)
 # Rotate so that the current dealer is always at index zero.
 at=(h['dealer'][:,None]+np.arange(4)[None,:])%4
 x=np.take_along_axis(h['seats']['before'],at,axis=1)
 y=np.take_along_axis(matches[h['match']]['end'].astype('i'),at,axis=1)
 rank=np.take_along_axis(matches[h['match']]['rank'],at,axis=1)
 assert np.all(np.sum(y,axis=1)==100000)
 return x.reshape(-1,8,4),y.reshape(-1,8,4),rank.reshape(-1,8,4)
def table(delta):
 # A strict first requires beating all three. At least two opponents
 # behind = sum of the three pairwise joint CDFs minus twice the triple.
 n=len(grid);a=grid.searchsorted(delta,side='right')
 ids=(a[:,0]*(n+1)+a[:,1])*(n+1)+a[:,2]
 raw=np.bincount(ids,minlength=(n+1)**3).reshape((n+1,)*3)
 cdf=raw.cumsum(0).cumsum(1).cumsum(2)/len(delta)
 win=cdf[:-1,:-1,:-1]
 top=cdf[:-1,:-1,-1:]+cdf[:-1,-1:,:-1]+cdf[-1:,:-1,:-1]-2*win
 rank=(cdf[:-1,-1:,-1:]+cdf[-1:,:-1,-1:]+cdf[-1:,-1:,:-1])/3
 out=np.stack((win,top,rank),axis=-1);assert out.min()>-1e-8 and out.max()<1+1e-8
 return np.rint(out*65535).astype('<u2')
def estimate(gaps,m):
 ix=np.clip(grid.searchsorted(gaps),1,len(grid)-1)
 weight=np.clip((gaps-grid[ix-1])/(grid[ix]-grid[ix-1]),0,1)
 y=np.zeros_like(gaps,dtype=float)
 for code in range(8):
  hi=(code>>np.arange(3))&1
  a,b,c=(ix-1+hi).T
  mass=np.prod(np.where(hi,weight,1.-weight),axis=1)
  y+=m[a,b,c].astype('d')*(mass/65535)[:,None]
 return y
def plackett(gaps,rd):
 noise=[9200.,8900.,8700.,8400.,7700.,6700.,5400.,3800.][rd]
 odds=np.exp(np.clip(-gaps/noise,-25.,25.));total=1+odds.sum(axis=1)
 win=1/total
 top=win+(odds/(total[:,None]-odds)).sum(axis=1)*win
 rank=(1./(1.+odds)).mean(axis=1)
 return np.column_stack([win,top,rank])
def learn(source,end,name):
 start=time.monotonic()
 paths=[(i,space/source/f'{i:06d}'/'play.raw')for i in range(0,end,500)]
 parts=[collect(p)for i,p in paths]
 valid=np.repeat(np.array([(i//500)%8==7 for i,p in paths]),500)
 x,y,r=(np.concatenate(t)for t in zip(*parts))
 assert valid.sum() and valid.sum()<len(x)
 root=folder/'equity';root.mkdir(exist_ok=True)
 out=root/(name+'.eq')
 metrics={}
 with out.open('wb')as stream:
  stream.write(b'LYEQU001');stream.write(struct.pack('<I',len(grid)));grid.astype('<i4').tofile(stream)
  for rd in range(8):
   labels=[];learned=[];baseline=[]
   for s in range(4):
    opp=(s+np.arange(1,4))%4
    gaps=x[:,rd,s,None]-x[:,rd,opp]
    changes=y[:,rd,opp]-y[:,rd,s,None]+gaps
    f=table(changes[~valid]);f.tofile(stream)
    result=r[valid,rd,s]
    labels.append(np.column_stack((result==1,result<=2,(4-result)/3.)))
    learned.append(estimate(gaps[valid],f))
    baseline.append(plackett(gaps[valid],rd))
   label=np.vstack(labels);j=np.vstack(learned);o=np.vstack(baseline)
   check=lambda a:np.round(np.mean((a-label)**2,axis=0),6).tolist()
   metrics[rd]=dict(n=len(label),empirical=check(j),logistic=check(o))
   print(rd,check(j),check(o),flush=True)
 stats=dict(dataset=source,count=end,training=int((~valid).sum()),validation=int(valid.sum()),
       grid=grid.tolist(),scores=metrics,checksum=hashlib.sha256(out.read_bytes()).hexdigest())
 (root/(name+'.json')).write_text(json.dumps(stats,indent=1))
 print('elapsed',round(time.monotonic()-start,1))
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('source');p.add_argument('end',type=int);p.add_argument('name')
 learn(**vars(p.parse_args()))
