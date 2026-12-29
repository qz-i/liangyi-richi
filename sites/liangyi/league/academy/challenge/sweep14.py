from parallel14 import *
from route_trial import build,errors
from roll14 import lock
import argparse,shutil
def score(team,m,rs,path,key,review=False):
 path=path/key
 spec=dict(models=m,rows=fingerprint(rs),engine=digest(folder/team.exe),weights=str(team.weights))
 if (path/'stats.json').exists():
  data=get(path/'stats.json')
  assert spec==data['spec']
  return data['stats']
 t=time.perf_counter()
 q=team.evaluate(m,rs,path)
 r=None
 if review:
  with Arena(team.exe)as a:
   a.send(5,team.weights)
   r=errors(a,m if type(m)==dict else m[0])
 save(path/'stats.json',dict(stats=q,spec=spec,regret=r))
 print(key,*summary(q),'sec',round(time.perf_counter()-t,2),r,flush=True)
 return q
def run(a):
 path=folder/'metrics'/a.name
 rows=group(a.name,a.n)
 weight=lock(a.net,a.name,a.epoch)
 with Team(exe=a.exe,weights=weight,workers=a.workers)as team:
  for i in [0,3,2,4,5,1]:
   model=build(a.goal,i)
   score(team,model,rows,path,str(i),True)
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('--net',default='horizon14');p.add_argument('--epoch',type=int)
 p.add_argument('--workers',type=int,default=5);p.add_argument('--n',type=int,default=1800)
 p.add_argument('--goal',type=int,default=2);p.add_argument('--exe',default='pathroll.exe')
 run(p.parse_args())
