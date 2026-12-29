"""Rollouts on complete hidden deals. Schedule, policies and game RNG are separate."""
from pathlib import Path
import csv,json,subprocess,os,sys,time,random,math,secrets,hashlib
here=Path(__file__).resolve().parent
web=here.parents[2]/'dist/study'
folder=Path(os.environ.get('T',str(here/'../../../outputs/academy/v13'))).resolve()
roster=json.loads((folder/'pool.json' if (folder/'pool.json').exists() else web/'model.json').read_text())
assert len(roster['pool'])==8 and len(set(r['no'] for r in roster['pool']))==8
labels='first top2 rank pt net ties r1 r15 r2 r25 r3 r35 r4 hands won dealt opened riichi turns winPoints paid draw drawReady tsumo riichiTurn declared melds furiten empty faces remaining live openWin openDealt riichiWin riichiDealt winTurn balance kanWin'.split()
def fixture(seed,n,hero=8,opp=None,exclude=None):
 # Fixed 4x4 wind blocks; a fresh permutation for every block. The lineup
 # sampler is independent of shuffle seeds. Explicitly allow duplicates.
 rng=random.Random(seed);mix=random.Random(seed^0x6bf139dbe);wind=random.Random(seed^0x2bc117c67)
 used=set() if exclude is None else exclude
 blocks=[(s,(s+d)%4)for s in range(4)for d in range(4)]
 result=[]
 for i in range(n):
  if i%16==0:wind.shuffle(blocks)
  s,d=blocks[i%16];k=rng.getrandbits(32)
  while k in used:k=rng.getrandbits(32)
  used.add(k)
  if opp is None:other=[mix.randrange(8) for _ in range(3)]
  else:other=list(opp);mix.shuffle(other)
  row=[None]*4;row[s]=hero
  for j,u in enumerate(other):row[(s+j+1)%4]=u
  result.append([k,s,d,*row])
 return result
def fingerprint(z):
 return hashlib.sha256(json.dumps(z,sort_keys=True,separators=(',',':')).encode()).hexdigest()
class Arena:
 def __init__(self,exe='contest',args=()):
  self.proc=subprocess.Popen([str(folder/exe),*map(str,args)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,bufsize=1,text=True)
  self.send(*roster['weights'][:15])
  for i,m in enumerate(roster['pool']):self.add(i,m)
 def send(self,*args):print(*args,file=self.proc.stdin)
 def add(self,id,m):
  z=list(m.get('adjust',[]));v=m['v'];rev=m['revision']
  assert len(z)<=128 and len(v)==32 and all(map(math.isfinite,z+v))
  self.send(1,id,rev,*v,*(z+[0.]*(128-len(z)) if rev>=100 else []))
 def play(self,schedule,record='-'):
  n=len(schedule)
  self.send(2,n,record)
  self.proc.stdin.write(''.join(' '.join(map(str,row))+'\n' for row in schedule));self.proc.stdin.flush()
  result=self.proc.stdout.readline().split()
  if len(result)!=len(labels):raise RuntimeError(('engine error',self.proc.poll(),result,len(labels)))
  return {k:float(v) if k in ('rank','pt','net') else int(v) for k,v in zip(labels,result)}
 def close(self):
  self.proc.stdin.close();assert self.proc.wait()==0
 def __enter__(self):return self
 def __exit__(self,*args):self.close()
if __name__=='__main__':
 start=time.monotonic();count=int(sys.argv[1]) if len(sys.argv)>1 else 1000
 with Arena() as a:
  x=a.play(fixture(801769391,count,0),folder/'baseline.csv')
  print(x,time.monotonic()-start,flush=True)
  (folder/'baseline.json').write_text(json.dumps(x))
