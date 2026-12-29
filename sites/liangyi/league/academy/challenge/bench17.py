from match17 import *
import time,psutil
def bench(name,before,after,models,pack,n):
 root=folder/'bench'/name;root.mkdir(parents=True,exist_ok=True)
 q=group('bench-'+name,n,None if len(models)==1 else [9,10,11])
 times={};outputs={};uniform=None
 for k,exe in enumerate((before,after,after,before)):
  p=root/f'{k}.csv'
  with Seat(exe)as a:
   psutil.Process(a.proc.pid).nice(psutil.BELOW_NORMAL_PRIORITY_CLASS)
   a.send(5,pack)
   for j,m in enumerate(models):a.add(8+j,m)
   a.play(q[:min(4,len(q))])
   cpu=psutil.Process(a.proc.pid)
   def stamp():
    v=cpu.cpu_times();return v.user+v.system
   start=time.monotonic();t=stamp()
   record=a.play(q,p)
   tm=stamp()-t;wall=time.monotonic()-start
   times.setdefault(exe,[]).append([tm,wall])
   outputs[str(k)]=dict(stats=record,digest=digest(p))
   print(name,k,exe,'sec',round(wall,2),'cpu',round(tm,2),'matches/cpu',round(n/tm,2),'digest',digest(p)[:14],flush=True)
   save(root/'run.json',dict(times=times,outputs=outputs))
   if uniform is None:uniform=outputs[str(k)]
   else:assert uniform==outputs[str(k)],name
if __name__=='__main__':
 after='pathrollfast17.exe';pack=folder/'bundles/ablate17'
 bench('cache17',playexe,after,[variants(2)['mix']],pack,110)
 bench('cache17all',playexe,after,[variants(i)['mix']for i in range(4)],pack,34)
