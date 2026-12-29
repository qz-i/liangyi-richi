from lab import *
with Arena('risk',['/dev/shm/liangyi13/risk.bin']) as a:
 for b in range(36):
  start=time.time()
  v=a.play(fixture(74503013+b,500,b%8))
  print('deals',b+1,v['hands'],round(time.time()-start,1),flush=True)
  if Path('/dev/shm/liangyi13/risk.bin').stat().st_size>950000000:break
