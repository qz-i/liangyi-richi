from train import *
import array
tmp=Path(os.environ.get('TRAIN_SPACE','/dev/shm/liangyi13'))
def collect(name,steps):
 path=tmp/(name+'.bin')
 if path.exists(): raise FileExistsError(path)
 start=time.time()
 with Arena('calls',[path,5718263])as a:
  load(a)
  a.add(12,json.loads((folder/'pilot-1.json').read_text()))
  for i in range(steps):
   sch=fixture(37727161+i*13,250,i%8)
   with (folder/('training-seeds-'+name+'.bin')).open('ab')as f:array.array('I',(row[0]for row in sch)).tofile(f)
   q=a.play(sch)
   print('opening',i+1,'sec',round(time.time()-start,1),summary(q),flush=True)
 print('samples',path.stat().st_size//256)
def learn(name):
 from learn import fit
 z=np.memmap(tmp/(name+'.bin'),dtype=np.dtype([('x','u1',248),('gain','<i4'),('lead','<i4')]),mode='r')
 n=len(z);split=int(n*.9);tr=np.arange(split-1024);va=np.arange(split,n)
 x=z['x'];y=np.clip(z['gain']*.001,-24.,28.).astype('float32')
 yh=fit('opening',x,y,tr,va,'regression',170,33,.095,900,extra=dict(lambda_l2=520))
 metric=[]
 for cutoff in [0,50,100,150,250]:
  take=yh>cutoff*.001
  if not take.any():continue
  r=dict(threshold=cutoff,n=int(take.sum()),mean=float(z['gain'][va[take]].mean()),pred=float(yh[take].mean()*1000),se=float(z['gain'][va[take]].std()/take.sum()**.5))
  print(r,flush=True);metric.append(r)
 (folder/'opening-check.json').write_text(json.dumps(dict(train=len(tr),test=len(va),bucket=metric),indent=1))
if __name__=='__main__':
 if len(sys.argv)>2:collect(sys.argv[1],int(sys.argv[2]))
 else:learn(sys.argv[1])
