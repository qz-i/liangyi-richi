"""Identify recurring score leaks on matched continuations before retraining.
Weights in the original review depend on the expectation of |difference|.
Do not upweight a row by its own realised swing, which biases signed EV.
"""
from comparison import mapfile,interval,np
from parallel14 import folder,save,get
from fork_train import grouped
import sys
def summarize(ps):
 # Pre-extract compact public indicators. Each row compares the move played
 # by one of the stage-seven seats to one legal, independently proposed move.
 cols=[0,1,2,3,6,8,10,17,19,22,24,25,42,45,54,64,65,104,105,108,109,111,126,140,152,153,159,161,166,168,176,213,227,228,230,231,232,233,234,237,238,239,243,245,249,251]
 n=sum(p.stat().st_size//544 for p in ps)
 mat=np.empty((len(cols),2,n),'B');idx=np.empty(n,'i')
 tgt=np.empty(n,'i');out=np.empty((2,n),'B');at=0
 for path in ps:
  v=mapfile(path);sl=slice(at,at+len(v));at+=len(v)
  idx[sl]=int(path.stem)+v['index']
  mat[:,:,sl]=v['x'][:,:,cols].transpose(2,1,0)
  out[:,sl]=v['event'].T
  tgt[sl]=v['net'][:,1]-v['net'][:,0]
 d=dict(zip(cols,mat));z={}
 def put(k,mask):
  a=tgt[mask];b=idx[mask];m=len(a)
  if m<50:return
  q=interval(a,b);A=float(np.mean(abs(a)));impact=A*A/(9e6+A*A)
  avg=q['mean'];shrunk=max(0.,avg)/(1.+(1.96*q['se']/max(.01,avg))**2)
  diff=lambda flag:round(100*(float(np.mean(flag[1,mask]))-float(np.mean(flag[0,mask]))),3)
  z[k]=dict(**q,abs=round(A,2),impact=round(100*impact,2),score=round(shrunk*(1.+impact),2),
            total=round(m/n*shrunk*(1.+impact),3),win=diff(out<2),deal=diff(out==2),ready=diff(out==5))
 st=d[0];ri=d[2];left=d[3][0];war=d[6][0]>0;op=d[10][0]>0;lake=d[8][0]>0
 same=st[0]==st[1];keep=ri[0]==ri[1]
 up=st[0]>st[1];down=st[0]<st[1]
 put('all',slice(None));put('defend',down);put('speed',up)
 for m,pred in [('safe',~war&~lake),('open',~war&lake),('threat',war)]:
  put('back/'+m,pred&down);put('faster/'+m,pred&up)
  put('quiet/'+m,pred&same&keep)
 for j,kind in enumerate(('ready','one','two','far')):
  ok=same&keep&((st[0]==j)if j!=3 else (st[0]>=3))
  put(kind,ok)
  for k,m in [('war',war),('calm',~war),('meld',op),('closed',~op),('bonus2',d[42][0]>=2),
        ('splitPair',d[234][1]==2),('split3',(d[234][1]==2)&(d[25][1]>=2)),('discardDora',d[232][1]>0),
        ('saveDora',d[232][0]>0),('discardHonor',d[233][1]>0),('early',left>=44),('late',left<=16),
        ('lowerRisk',(d[228][1].astype('i')+14<d[228][0])),('moreRisk',(d[228][0].astype('i')+14<d[228][1])),
        ('moreOuts',d[54][1]>d[54][0]),('lessOuts',d[54][1]<d[54][0])]:
   put(kind+'/'+k,ok&m)
 for k,m in [('dama',same&(ri[0]>ri[1])),('riichi',same&(ri[1]>ri[0]))]:
  put(k,m)
  dama=1 if k=='dama'else 0
  live=d[104][dama]>0
  for w,b in [('war',war),('alone',~war),('noYaku',~live),('yaku',live),
        ('valuable',live&(d[109][dama]>=80)),('furiten',d[243][0]>0)]:
   put(k+'/'+w,m&b)
  for lo,hi in [(0,3),(4,7),(8,11),(12,19),(20,35),(36,70)]:
   for label,has in [('valid',live),('tsumoOnly',~live)]:
    put(f'{k}/{label}/{lo}-{hi}',m&(left>=lo)&(left<=hi)&has)
 return z
def main():
 data=sys.argv[1];count=int(sys.argv[2]);tr,hold=grouped(data,count)
 path=folder/'paired'/data/'groups15.json'
 a=summarize(tr);b=summarize(hold)
 save(path,dict(train=a,held=b,count=count))
 for k in sorted(a,key=lambda k:-a[k]['total'])[:22]:
  v=a[k];u=b.get(k,{})
  print(k,v['n'],v['mean'],v['se'],v['abs'],v['total'],'->',u.get('n'),u.get('mean'),u.get('se'),flush=True)
if __name__=='__main__':main()
