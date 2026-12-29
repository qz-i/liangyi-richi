"""Scan saved trajectories to fit discard danger and future tile supply."""
from parallel14 import *
from native14 import here,academy
import argparse
def compile_scan():
 out=folder/'include/exposure14';out.mkdir(exist_ok=True,parents=True)
 def edit(src,a,b):
  assert src.count(a)==1,a
  return src.replace(a,b)
 engine=edit((folder/'audit-game.hpp').read_text(),'#include "student.hpp"','#include "student.hpp"\n#include "safety14.hpp"')
 (out/'audit-game.hpp').write_text(engine)
 spec=edit((here/'walk.hpp').read_text(),' int index=0,',' int after=0;int index=0,')
 spec=edit(spec,'if(!x.ri){cuts++;task','{after=at;cuts++;task')
 (out/'walk14.hpp').write_text(spec)
 subprocess.run(['g++','-O3','-march=native','-fno-strict-aliasing','-std=c++17','-static','-ffp-contract=off',
   *[f'-I{p}'for p in (out,folder,here,academy,academy.parent,academy.parent/'census')],
   str(here/'exposure14.cpp'),'-o',str(folder/'exposure14.exe')],check=True)

def run(a):
 if a.build:compile_scan()
 dest=folder/'raw'/a.name;dest.mkdir(exist_ok=True,parents=True)
 path=folder/'labels'/a.name
 exe=folder/'exposure14.exe'
 lock=dict(program=digest(exe),data=digest(folder/'corpora/golden/plan.json'),seed=a.seed)
 if (path/'spec.json').exists():assert lock==get(path/'spec.json')
 else:save(path/'spec.json',lock)
 start=time.perf_counter()
 def lane(j):
  p=subprocess.Popen([exe],stdin=subprocess.PIPE,stdout=subprocess.PIPE,bufsize=1,text=True)
  psutil.Process(p.pid).nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)
  try:
   for k in range(j*500,a.n,500*a.workers):
    dst=dest/f'{k:06d}.bin';meta=path/f'{k:06d}.json'
    if dst.exists() and meta.exists():
     assert dst.stat().st_size==get(meta)['n']*128
     continue
    tmp=dst.with_suffix('.work')
    src=folder/'raw/golden'/f'{k:06d}'/'play.raw'
    print(src,tmp,a.seed+k,file=p.stdin,flush=True)
    line=p.stdout.readline().split();assert len(line)==12,(k,p.poll(),line)
    q=list(map(int,line));assert tmp.stat().st_size==128*q[0]
    rec=dict(n=q[0],positive=q[1],hands=q[2],stats=[q[3:6],q[6:9],q[9:12]],digest=digest(tmp),
        valid=(k//2000)%8==4)
    tmp.replace(dst);save(meta,rec)
    print(k,q[:3],round(time.perf_counter()-start,2),flush=True)
  finally:
   p.stdin.close();p.wait()
 with cf.ThreadPoolExecutor(a.workers)as pool:list(pool.map(lane,range(a.workers)))
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('--build',action='store_true');p.add_argument('--name',default='safety14')
 p.add_argument('--n',type=int,default=64000);p.add_argument('--seed',type=int,default=1447737);p.add_argument('--workers',type=int,default=4)
 run(p.parse_args())
