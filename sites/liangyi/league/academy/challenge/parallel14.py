"""Immutable training fixtures, shared by competing candidates. Windows workers."""
from lab import *
from train import summary
import threading,psutil,concurrent.futures as cf
import array
prev=Path(os.environ['PREV'])
def digest(p):
 return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def save(p,obj):
 p.parent.mkdir(exist_ok=True,parents=True)
 t=p.with_suffix('.part')
 t.write_text(json.dumps(obj,indent=1,ensure_ascii=False))
 os.replace(t,p)
def get(p):return json.loads(Path(p).read_text())
def group(name,n,opp=None):
 p=folder/'metrics'/name/'schedule.json'
 if p.exists():
  rows=get(p)
  assert len(rows)==n
  return rows
 used=set()
 for path in folder.glob('training-seeds-*.bin'):
  ar=array.array('I');ar.frombytes(path.read_bytes());used.update(ar)
 for path in folder.glob('verification/*/schedule.json'):
  for group in get(path):used.update(row[0]for row in group)
 rows=fixture(secrets.randbits(64),n,8,opp,used)
 save(p,rows)
 (folder/f'training-seeds-{name}.bin').write_bytes(array.array('I',[r[0]for r in rows]).tobytes())
 return rows
def merge(out):
 res={};n=sum(size for size,q in out)
 for k in labels:
  if k in ('pt','rank','net'):res[k]=round(sum(q[k]*size for size,q in out)/n,9)
  else:res[k]=sum(q[k]for size,q in out)
 res['n']=n
 return res
class Team:
 def __init__(self,exe='contest.exe',args=(),weights=folder,workers=20):
  self.exe=exe;self.args=args;self.weights=weights;self.workers=workers
  self.local=threading.local();self.procs=[]
  self.pool=cf.ThreadPoolExecutor(workers)
 def arena(self):
  if not hasattr(self.local,'arena'):
   a=Arena(self.exe,self.args);self.procs.append(a)
   if os.name=='nt':psutil.Process(a.proc.pid).nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)
   if self.weights:a.send(5,str(self.weights))
   self.local.arena=a
  return self.local.arena
 def handle(self,args):
  (ms,rows,out)=args
  a=self.arena()
  for i,m in enumerate(ms):a.add(i+8,m)
  q=a.play(rows,out)
  return (len(rows),q)
 def evaluate(self,models,rows,files=None,size=None):
  if type(models)==dict:models=[models]
  size=size or min(80,max(5,math.ceil(len(rows)/(2.5*self.workers))))
  if files:files.mkdir(exist_ok=True,parents=True)
  chunks=[(models,rows[i:i+size],files/f'{i:06d}.csv' if files else '-')for i in range(0,len(rows),size)]
  return merge(list(self.pool.map(self.handle,chunks)))
 def close(self):
  self.pool.shutdown()
  for a in self.procs:a.close()
 def __enter__(self):return self
 def __exit__(self,*args):self.close()
def initial(role):
 return get(prev/'search'/f'iter5_{role}'/'screen.json')['finalists'][0]['model']
if __name__=='__main__':
 root=folder/'metrics'/'check14'
 rows=group('check14',5000)
 with Team() as team:
  for i in [0,3,2,1]:
   m=initial(i) if i else roster['pool'][0]
   t=time.perf_counter();q=team.evaluate(m,rows,root/f'{i}')
   print(i,summary(q),round(time.perf_counter()-t,2),flush=True)
   save(root/f'{i}.json',dict(model=m,q=q,digest=fingerprint(m)))
