"""Paired continuation on the natural hidden deals of the frozen 37 pool.
Only the new scoring policy proposes alternatives. Both terminal paths use
the original four policies and exact public rules. Store stable shard hashes."""
from route_trial import *
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
store=Path('/dev/shm/liangyi13')
def run(args):
 data=store/args.source;dest=store/args.name;dest.mkdir(exist_ok=True)
 root=folder/'paired'/args.name;root.mkdir(parents=True,exist_ok=True)
 network=prepare(args.network);source=folder/'corpora'/args.source/'plan.json'
 spec=json.loads(source.read_text());assert not spec['hero']
 policy=build(2,args.variant)
 config=dict(name=args.name,prob=args.prob,seed=args.seed,reference=sha(source),
  program=sha(folder/'pathroll'),model=sha(network/'policy.net'),hero=policy)
 plan=root/'spec.json'
 if plan.exists():assert config==json.loads(plan.read_text())
 else:plan.write_text(json.dumps(config,indent=1))
 start=time.monotonic();n=0
 with Arena('pathroll')as a:
  load(a,network);a.add(8,policy)
  for pos in range(args.start+args.lane*500,args.end,500*args.lanes):
   chunk=data/f'{pos:06d}';label=dest/f'{pos:06d}.bin'
   log=root/f'{pos:06d}.json';temp=label.with_suffix('.work')
   if label.exists()and log.exists():
    assert label.stat().st_size==json.loads(log.read_text())['n']*544
    continue
   if not (chunk/'done.json').exists():break
   if shutil.disk_usage(dest).free<120*2**20:raise RuntimeError('need additional training space')
   fixtures=spec['matches'][pos:pos+500]
   a.send(7,temp,chunk/'play.raw',args.seed+pos,args.prob)
   a.proc.stdin.write(''.join(' '.join(map(str,f[3:]))+'\n'for f in fixtures));a.proc.stdin.flush()
   result=a.proc.stdout.readline().split()
   assert len(result)==9,result
   labels='hands cuts sampled checks n net changed proposed missing'.split()
   stats=dict(zip(labels,map(int,result)))
   assert stats['n']*544==temp.stat().st_size
   stats['checksum']=sha(temp);stats['start']=pos
   if log.exists():assert stats==json.loads(log.read_text())
   temp.replace(label);log.write_text(json.dumps(stats))
   n+=stats['n']
   print(pos,round(time.monotonic()-start,2),n,*(stats[k]for k in labels),flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('end',type=int);p.add_argument('--source',default='golden')
 p.add_argument('--seed',type=int,default=7741282);p.add_argument('--variant',type=int,default=0)
 p.add_argument('--prob',type=int,default=80);p.add_argument('--network',default='pilot')
 p.add_argument('--start',type=int,default=0);p.add_argument('--lane',type=int,default=0);p.add_argument('--lanes',type=int,default=1)
 run(p.parse_args())
