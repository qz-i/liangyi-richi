from sweep14 import *
from train import curriculum
def package(name,net='horizon14',fit='l30/r2.linear',fork='pilot14',risk='h14/01.net',epoch=6):
 out=lock(net,name,epoch)
 for f,target in [(folder/'fitted'/fit,'judge.linear'),(folder/'fork'/fork/'fork.net','fork.net'),(folder/'equity/south14.eq','south.eq'),
                  (folder/'shields'/risk,'shield.net')]:
  p=out/target
  if not p.exists():shutil.copyfile(f,p)
  assert digest(f)==digest(p)
 save(out/'lock.json',{f.name:digest(f)for f in out.iterdir() if f.is_file() and f.name!='lock.json'})
 return out

def choice(role,kind,shield=.78):
 m=build(role,0);m['revision']=400+role
 v=m['v'];a=m['adjust'][:32];b=m['adjust'][32:]
 w=[.75,.85,.83,.9,1.,.18,2500.,65.,460.,610., .18,.15,.12,.07,0.,0.,1.,210.,330.,850.,140.,
    12.,27.,25.,45.,18.,-65.,230.,140.,750.,.22,.15]
 c=[1.,3.,0.,0.,0.,.12,.26,.49,.79,1.,.15,shield]+[0.]*20
 b[3:9]=[50.,.095,.50,.96,1.45,.60];b[11]=.54;b[12]=.74
 v[23]=0.
 if kind==1:
  w[0:6]=[.97,1.,1.,1.,1.,.075]
  w[10:16]=[0.]*6;w[17:19]=[0.,0.]
  b[3:9]=[0.,0.,1.,1.,1.,1.];b[11]=1.
 if kind==2:
  w[:6]=[.12,.20,.26,.27,.88,.32]
  w[10:16]=[.75,.73,.65,.4,450.,530.]
  b[3:9]=[46.,.12,.52,1.,1.36,.65];b[11]=1.
 if kind==3:
  v[:3]=[1.16,1.,.95];w[17:19]=[120.,400.]
  b[3:9]=[145.,.17,.39,.89,1.15,.45];b[11]=1.
  b[12]=.91
 if kind==4:
  v[:3]=[.90,.79,.68]
  b[3:9]=[68.,.125,.48,1.,1.16,.75]
  b[11]=.16;w[17:19]=[720.,40.]
  v[24:29]=[15.,175.,160.,160.,73.]
  w[21:27]=[4.,68.,40.,115.,75.,-60.]
 if kind==5:
  c[11]=0.;w[10:16]=[0.]*6;w[5]=.31
  b[3:9]=[95.,.14,.33,.87,1.2,.64];b[11]=.62
 if kind==6:
  v[:3]=[1.18,1.05,1.];v[24:28]=[-190.,45.,80.,160.]
  b[3:9]=[26.,.08,.55,.90,1.1,.49];b[11]=.23
  w[:6]=[.72,.67,.78,.76,.85,.41]
  w[17:19]=[280.,560.];w[21:26]=[60.,50.,25.,5.,120.]
 if kind==7:
  v[:3]=[1.,1.,1.];w[5]=.05;w[10:16]=[.21,.22,.20,.18,200.,310.]
  b[3:9]=[25.,.025,.3,1.,1.,.54];b[11]=1.;b[12]=.95
 m['adjust']=a+b+w+c;assert len(m['adjust'])==128
 return m
def test(args):
 root=folder/'metrics'/args.name
 pack=package(args.name,fit=args.fit,fork=args.fork,risk=args.risk,epoch=args.epoch)
 rows=group(args.name,args.n)
 with Team(args.exe,workers=args.workers,weights=pack)as team:
  for k in map(int,args.kinds.split(',')):
   m=choice(args.role,k)
   if args.teach:
    m['v'][23]=.32
    with Arena(args.exe)as classroom:
     classroom.send(5,pack);m=curriculum(classroom,m)
   score(team,m,rows,root,str(k),True)
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('--n',type=int,default=2000);p.add_argument('--role',type=int,default=2)
 p.add_argument('--workers',type=int,default=6);p.add_argument('--kinds',default='0,3,1,4,7,2,5,6')
 p.add_argument('--exe',default='pathmatchx14.exe');p.add_argument('--fit',default='l30/r2.linear')
 p.add_argument('--risk',default='h14/01.net');p.add_argument('--fork',default='pilot14')
 p.add_argument('--epoch',type=int,default=6)
 p.add_argument('--teach',action='store_true')
 test(p.parse_args())
