"""Create training blocks disjoint by hanchan. Raw files can be rebuilt from
the frozen shuffles. Block manifests prevent accidentally mixing versions."""
import argparse,hashlib,json,subprocess,time,shutil
from pathlib import Path
from lab import folder
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def create(name,n,sample,group,source='golden',store='/dev/shm/liangyi13',lane=0,lanes=1):
 origin=Path(store)/source
 dest=Path(store)/name;dest.mkdir(exist_ok=True)
 archive=folder/'labels'/name;archive.mkdir(exist_ok=True,parents=True)
 t=time.monotonic()
 spec={'program':digest(folder/'outcomes'),'supply':digest(folder/'supply-v1.supply'),
       'source':source,'block':group,'sample':sample,'fixture':digest(folder/'corpora'/source/'plan.json')}
 specfile=archive/'spec.json'
 if specfile.exists():assert json.loads(specfile.read_text())==spec
 else:specfile.write_text(json.dumps(spec,indent=1))
 for k in range(group*lane,n,group*lanes):
  dst=dest/f'{k:06d}.bin';tmp=dst.with_suffix('.work');log=archive/f'{k:06d}.json'
  if dst.exists() and log.exists():
   assert dst.stat().st_size==json.loads(log.read_text())['records']*240
   continue
  paths=[origin/f'{i:06d}' for i in range(k,k+group,500)]
  if not all((p/'done.json').exists()for p in paths):
   print('next',k,'incomplete');break
  assert shutil.disk_usage(dest).free>180*2**20
  seed=442683+k*3
  cmd=[str(folder/'outcomes'),str(folder/'supply-v1.supply'),str(tmp),str(seed),str(sample),*[str(p/'play.raw')for p in paths]]
  proc=subprocess.run(cmd,capture_output=True,text=True)
  if proc.returncode:raise RuntimeError(proc.stderr)
  assert tmp.stat().st_size%240==0
  manifest=dict(seed=seed,sample=sample,records=tmp.stat().st_size//240,checksum=digest(tmp),detail=proc.stdout.strip(),
                phase=('valid' if k>=8000 and (k-8000)%(group*8)==0 else 'train'))
  if log.exists():assert json.loads(log.read_text())==manifest
  tmp.replace(dst)
  log.write_text(json.dumps(manifest))
  print(k,manifest['phase'],round(time.monotonic()-t,2),manifest['detail'],flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('name');p.add_argument('n',type=int)
 p.add_argument('--source',default='golden');p.add_argument('--sample',type=int,default=100)
 p.add_argument('--group',type=int,default=2000);p.add_argument('--lane',type=int,default=0);p.add_argument('--lanes',type=int,default=1)
 create(**vars(p.parse_args()))
