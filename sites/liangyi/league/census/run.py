"""Independent, restartable round jobs. The only mutable state per worker is its assigned round."""
import argparse,gzip,os,subprocess,sys,time,shutil
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
HERE=Path(__file__).resolve().parent
def build(path,fast=False,check=False):
 path.mkdir(parents=True,exist_ok=True)
 subprocess.run([sys.executable,HERE/'instrument.py',path],check=True)
 if fast or check:
  subprocess.run([sys.executable,HERE/'optimize.py',path,*(['--check'] if check else [])],check=True)
 for src,out,lib in [('deal','deal-split',[]),('fold','fold',['-lz'])]:
  subprocess.run(['g++','-O3','-march=native','-std=c++17','-I',HERE.parent,'-I',path,'-I',HERE,HERE/(src+'.cpp'),*lib,'-o',path/out],check=True)
def fold(dest,exe,i):
 s=f'{i:04}';base=dest/'cycles'/s;raw=dest/'work'/(s+'.bin')
 v=(base.with_suffix('.cnt')).read_text().split()
 local=base.with_suffix('.local').exists();n=w=0
 if not local:
  for t in range(1,i):
   c=(dest/'cycles'/f'{t:04}.cnt').read_text().split()
   n+=int(c[1]);w+=int(c[2])
 result=subprocess.check_output([exe/'fold',raw,base,str(n),str(w),str(i)],text=True).split()
 if result[:5]!=['106260',v[1],v[2],v[12],v[6]]:raise RuntimeError((i,v,result))
 for suffix in ['.agg.gz','.rare.gz']:
  with gzip.open(str(base)+suffix,'rb') as f:
   decoded=f.read()
  assert decoded
  if suffix=='.rare.gz':assert len(decoded)==43*int(result[5])
 raw.unlink()
 return result[5]
def lane(args,first,interval):
 d=args.output.resolve();b=args.build.resolve();start=time.monotonic()
 logfile=d/f'lane-{first:04}.log'
 for i in range(first,args.end+1,interval):
  base=d/'cycles'/f'{i:04}';raw=d/'work'/f'{i:04}.bin'
  if base.with_suffix('.agg.gz').exists() and base.with_suffix('.rare.gz').exists():continue
  if not raw.exists():
   # A system shutdown between writing the temporary files and publishing a round
   # is repaired by deterministically regenerating only that round.
   if base.with_suffix('.cnt').exists():base.with_suffix('.cnt').replace(base.with_suffix('.incomplete'))
   with logfile.open('a') as f:subprocess.run([b/'deal-split',args.models,d,str(i),str(i),'local'],check=True,stderr=f)
  count=fold(d,b,i)
  with logfile.open('a') as f: print('fold',i,'records',count,'elapsed',round(time.monotonic()-start,3),file=f)
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('output',type=Path);p.add_argument('--build',type=Path,default=HERE/'build')
 p.add_argument('--models',type=Path,default=HERE.parent/'fixtures/models.dat')
 p.add_argument('--start',type=int,default=1);p.add_argument('--end',type=int,default=1200)
 p.add_argument('--jobs',type=int,default=2);p.add_argument('--step',type=int)
 p.add_argument('--fast',action='store_true',help='use the validated lookup implementation')
 p.add_argument('--check',action='store_true',help='compare every cached decision with the reference decision')
 p.add_argument('--no-build',action='store_true');args=p.parse_args()
 assert args.jobs>=1 and 0<args.start<=args.end<=2500 and (not args.step or args.step>=args.jobs)
 for s in ['cycles','work']:(args.output/s).mkdir(parents=True,exist_ok=True)
 if not args.no_build:build(args.build.resolve(),args.fast,args.check)
 with ThreadPoolExecutor(max_workers=args.jobs) as pool:
  work=[pool.submit(lane,args,args.start+j,args.step or args.jobs) for j in range(args.jobs)]
  for v in work:v.result()
