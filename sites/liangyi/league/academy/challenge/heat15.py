"""Fit the matched learner with impact and signed regret estimated on other
whole games. No decision is weighted according to its own realized outcome."""
import fork_train as ft,inspect
from fork_train import mapfile,grouped,np,folder
from parallel14 import save
def priority(paths):
 tables=[];fold=[];targets=[]
 for p in paths:
  v=mapfile(p);x=v['x'];a=x[:,0,:];b=x[:,1,:]
  st=a[:,0].astype('i');alt=b[:,0].astype('i')
  group=np.minimum(st,3)
  for q,k in [(np.sign(alt-st)+1,3),(a[:,2]*2+b[:,2],4),(a[:,6]>0,2),(a[:,10]>0,2),
    (np.searchsorted([4,9,16,29,45],a[:,3]),6),(a[:,42]>=2,2),(np.sign(b[:,54].astype('i')-a[:,54])+1,3),
    (a[:,64]>0,2),(b[:,234]==2,2),(a[:,232]>0,2),(b[:,232]>0,2),(np.sign((b[:,228].astype('i')-a[:,228])//10)+1,3)]:
   group=group*k+q
  fold.append((v['index']+int(p.stem))%4)
  targets.append(v['net'][:,1]-v['net'][:,0]);tables.append(group)
 y=np.concatenate(targets);g=np.concatenate(tables);s=np.concatenate(fold)
 wt=np.ones(len(y),'f')
 for j in range(4):
  valid=s==j;tr=~valid
  def compute(h,scale,base0,base1):
   l=h.max()+1
   n=np.bincount(h[tr],minlength=l)[h[valid]]
   def sumval(v):return np.bincount(h[tr],weights=v[tr],minlength=l)[h[valid]]
   avg=(sumval(y)+base0*scale)/(n+scale)
   mag=(sumval(abs(y))+base1*scale)/(n+scale)
   se=np.sqrt((sumval(y.astype('d')**2)+scale*18000000)/(n+scale)**2)
   return avg,mag,se
  d,A,se=compute(g//144,120.,0.,1500.)
  d,A,se=compute(g,330.,d,A)
  imp=A*A/(A*A+9000000.)
  loss=abs(d)/(1.+(1.96*se/np.maximum(1.,abs(d)))**2)
  wt[valid]=1.+1.6*imp+np.minimum(2.8,loss/245.)*(.55+imp)
 print('cross-fit impact weight',np.percentile(wt,[0,50,90,99,100]),flush=True)
 return wt
def main():
 import argparse
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('--seed',type=int,default=724132);p.add_argument('--mix',type=float,default=1.)
 p.add_argument('--rate',type=float,default=.002);p.add_argument('--epochs',type=int,default=10)
 p.add_argument('--strength',type=float,default=1.)
 a=p.parse_args();a.count=64000;a.data='paired14';a.batch=2048;a.hidden=96;a.tail=64;a.check=False
 ft.priority=priority
 src=inspect.getsource(ft.run)
 src=src.replace('for ep in range(a.epochs):','weights=priority(tr)**a.strength;weights/=weights.sum(dtype="d");weights=weights.astype("d");weights/=weights.sum()\n for ep in range(a.epochs):')
 src=src.replace("idx=rng.permutation(n).astype('i')","idx=rng.choice(n,size=n,p=weights).astype('i')")
 exec(src,ft.__dict__)
 ft.run(a)
if __name__=='__main__':main()
