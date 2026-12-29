from pathlib import Path
import subprocess,sys,random,json,os,time,math,struct
ROOT=Path(__file__).resolve().parent
BUILD=Path(os.environ.get('BUILD',ROOT/'../../outputs/academy')).resolve()
K='progress accept wait value dora link duo yaku simple isolate honor back risk fold visible declare furiten opening claim advantage endgame danger flush badwait shape pairs sacrifice wall limit side push last'.split()
baseline=[11., .18,.9,.58,1.35,.71,.85,.85,.5,.2,.45,.4,3.9,5.4,1.04,1.2,5.,1.77,1.22,.75,1.2,.8,.38,7.,.54,1.75,1.6,.95,2.4,2.,2.,4.]
assert len(K)==len(baseline)
def rootModel(no):
 return {'id':no,'parent':no-3 if no<=36 else 34,'v':baseline.copy(),'tweak':[[0.]*len(K) for _ in range(12)]}
def expanded(item):
 groups=item['tweak']
 assert len(groups) in (12,48)
 return groups*(48//len(groups))
class Arena:
 def __init__(self):
  self.p=subprocess.Popen([str(BUILD/'arena'),str(BUILD/'ancestors.dat')],text=True,stdin=subprocess.PIPE,stdout=subprocess.PIPE,bufsize=1)
 def submit(self,*args):
  print(*args,file=self.p.stdin,flush=True)
 def add(self,item):
  self.submit(5 if 'revision' in item else 1,item['id'],item['parent'],*([item['revision']] if 'revision' in item else []),*item['v'],*sum(expanded(item),[]))
 def duel(self,ids,seed,count=1000,records=None,trace=None,incremental=False):
  if records: self.submit(2,seed,count,*ids,records)
  else:self.submit(3 if trace else 4 if incremental else 0,seed,count,*ids)
  if trace:
   with open(trace,'w') as file:
    file.write('index,seed,seat,dealer,hands,id0,id1,id2,id3,p0,p1,p2,p3,rank,pt\n')
    for _ in range(count):file.write(self.p.stdout.readline())
  line=self.p.stdout.readline()
  if not line:raise RuntimeError('engine stopped '+str(self.p.poll()))
  vals=[int(q) if i==0 or i>=4 else float(q) for i,q in enumerate(line.split())]
  return dict(zip(['first','rank','pt','net','hands','ties','one','two','three','four'],vals))
 def close(self):
  self.p.stdin.close();self.p.wait()
if __name__=='__main__':
 a=Arena()
 for i in [25,26,27]:a.add(rootModel(i))
 for i in [25,26,27,23]:
  t=time.time();print(i,a.duel([i,22,23,24],114477),round(time.time()-t,2),flush=True)
 a.close()
