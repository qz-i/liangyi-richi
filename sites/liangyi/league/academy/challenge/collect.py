from lab import *
tmp=Path(os.environ.get('TRAIN_SPACE','/dev/shm/liangyi13'))
path=tmp/'states.bin'
with Arena('collect',[path])as a:
 for b in range(50):
  start=time.time()
  v=a.play(fixture(820022751+b*21,500,b%8))
  print('batch',b+1,v['hands'],round(time.time()-start,1),flush=True)
  if path.stat().st_size>1140000000:break
