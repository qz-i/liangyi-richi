"""On-policy hard-example mining for the next update.
Generate two terminal returns per selected public decision. During each
hanchan only our seat is trained. The three reference seats are sampled
independently from the locked pool or taken from a fixed challenger trio."""
from train import *
import argparse,array
def main(args):
 tmp=Path(os.environ.get('TRAIN_SPACE','/dev/shm/liangyi13'))
 out=tmp/(args.name+'.bin')
 if out.exists():raise FileExistsError(out)
 settings=[json.loads(Path(p).read_text())for p in args.models]
 opp=[json.loads(Path(p).read_text())for p in args.opp]
 (folder/(args.name+'-mining.json')).write_text(json.dumps(dict(settings=settings,opponents=opp,seed=args.seed,count=args.batches,weights=args.weights),indent=1))
 start=time.time()
 with Arena('pairs',[out,args.seed^0x29cb516]) as a:
  load(a,args.weights)
  for j,m in enumerate(opp):a.add(9+j,m)
  for b in range(args.batches):
   m=settings[b%len(settings)];a.add(8,m)
   schedule=fixture(args.seed+313*b,args.size,8,[9,10,11] if opp else None)
   with (folder/('training-seeds-'+args.name+'.bin')).open('ab')as f:array.array('I',(row[0]for row in schedule)).tofile(f)
   q=a.play(schedule)
   print('mined',b+1,'elapsed',round(time.time()-start,1),summary(q),flush=True)
 print(out,out.stat().st_size//260,'end',flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('name');p.add_argument('seed',type=int);p.add_argument('batches',type=int);p.add_argument('models',nargs='+');p.add_argument('--size',type=int,default=250);p.add_argument('--opp',nargs='*',default=[]);p.add_argument('--weights',default=str(folder))
 main(p.parse_args())
