"""Full, replayable training episodes from the fixed opponent pool.
Every shard can be recovered from its fixture. Keep the shuffle log separate from
the action records and never hand anything from a future action to a policy."""
from lab import *
from train import load,summary
import array,argparse,shutil,collections
def allocate(name,seed,n,hero):
 root=folder/'corpora'/name
 root.mkdir(exist_ok=True,parents=True)
 plan=root/'plan.json'
 if plan.exists():
  saved=json.loads(plan.read_text())
  assert (saved['seed'],saved['n'],saved['hero'])==(seed,n,hero)
  return saved['matches']
 exclude=set()
 for path in folder.glob('training-seeds-*.bin'):
  vals=array.array('I');vals.frombytes(path.read_bytes());exclude.update(vals)
 for path in folder.glob('verification/*/schedule.json'):
  for block in json.loads(path.read_text()):exclude.update(x[0]for x in block)
 f=fixture(seed,n,8,None,exclude)
 if not hero:
  rand=random.Random(seed^61830562252)
  for row in f:row[3+row[1]]=rand.randrange(8)
 with (folder/f'training-seeds-{name}.bin').open('wb')as out:
  array.array('I',[r[0]for r in f]).tofile(out)
 plan.write_text(json.dumps(dict(n=n,seed=seed,hero=hero,matches=f),separators=(',',':')))
 return f
def run(args):
 model=None if not args.hero else json.loads(Path(args.hero).read_text())
 rows=allocate(args.name,args.seed,args.n,model)
 root=folder/'corpora'/args.name
 t=time.monotonic();played=hands=0
 # Write trajectories in memory, persist the specification, outcomes and
 # file hashes on the workspace. Move the completed shard as one unit.
 data=Path(args.store)/args.name
 data.mkdir(parents=True,exist_ok=True)
 with Arena(args.exe) as a:
  load(a)
  if model:a.add(8,model)
  for i in range(args.lane*args.size,args.n,args.lanes*args.size):
   p=data/f'{i:06d}'
   if (p/'done.json').exists():continue
   tmp=data/f'work-{i:06d}';src=tmp/'play.raw'
   if tmp.exists():shutil.rmtree(tmp)
   src.mkdir(parents=True)
   block=rows[i:i+args.size]
   result=a.play(block,tmp/'play')
   assert (src/'hands.bin').stat().st_size==result['hands']*151
   files={u.name:hashlib.sha256(u.read_bytes()).hexdigest()for u in src.glob('*.bin')}
   meta=json.dumps(dict(n=len(block),start=i,files=files,result=result))
   (tmp/'done.json').write_text(meta)
   (root/f'{i:06d}.json').write_text(meta)
   tmp.rename(p)
   played+=len(block);hands+=result['hands']
   print(args.name,i,played,hands,round(time.monotonic()-t,2),summary(result),flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('seed',type=int);p.add_argument('n',type=int)
 p.add_argument('--hero');p.add_argument('--store',default='/dev/shm/liangyi13')
 p.add_argument('--size',type=int,default=500);p.add_argument('--lane',type=int,default=0);p.add_argument('--lanes',type=int,default=1)
 p.add_argument('--exe',default='corpus')
 run(p.parse_args())
