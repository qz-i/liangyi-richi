"""One continuous local optimizer. Separate role objectives, new schedules
for each generation, confirmed high impact cases and frozen validation blocks."""
from parallel14 import *
from combo14 import package,choice
from train import curriculum,choices
from search import utility,joined
from errors import label
import copy,shutil,traceback,datetime,sys
import numpy as np
D=folder/'run15'
END=float(sys.argv[1])
exe='pathrolltrain15.exe'
def locked():
 fork='full14' if (folder/'fork/full14/info.json').exists() else 'pilot14'
 op='initial';risk='h14'
 def netpick(root,name,metric):
  best=-1.e20
  for p in (folder/root).glob('*/info.json'):
   if p.parent.name!=name and not p.parent.name.startswith('deep15'):continue
   try:
    q=get(p)
    if 'cpu' in q and (s:=metric(q))>best:best=s;name=p.parent.name
   except Exception:continue
  return name
 op=netpick('offers',op,lambda q:q['cpu']['reduction']+3000*q['cpu']['0']['relative']['mean'])
 risk=netpick('shields',risk,lambda q:q['cpu']['score'])
 fork=netpick('fork',fork,lambda q:q['cpu']['est']['reduction']+600*q['cpu']['est']['150']['gain'])
 return fork,risk,op
def snapshot(itr):
 f,r,op=locked()
 # Copy only finished networks. The initial first pass can use the pilot fork.
 if 'cpu' not in get(folder/'fork'/f/'info.json'):f='pilot14'
 name=f'focus15-{itr:04}'
 out=package(name,fit='full14/r2.linear',risk=r+'/shield.net',fork=f)
 src=folder/'offers'/op/'open.net'
 shutil.copyfile(src,out/'open.net');assert digest(src)==digest(out/'open.net')
 save(out/'lock.json',{t.name:digest(t)for t in out.iterdir() if t.is_file() and t.name!='lock.json'})
 print('generation',itr,'weights',name,f,r,op,flush=True);return out
def new(role,k):
 m=choice(role,k);m['revision']=500+role
 m['adjust'][108:]=[.96,0.,-20.,35.,450.,1750.,550.,10.,.025,180.,180.,85.,90.,-40.,36.,-50.,28.,25.,21.,55.]
 if k==4:m['adjust'][109]=45.
 if k==6:m['adjust'][109]=-100.
 if role==3:m['adjust'][112]+=580
 if role==1:m['adjust'][124]+=32
 return m
def mutate(m,r,step):
 m=copy.deepcopy(m);w=m['adjust'];v=m['v']
 def move(z,i,d,lo,hi):
  if r.random()<.48:z[i]=round(min(hi,max(lo,z[i]+r.gauss(0.,step*d))),5)
 for i,d in enumerate((.88,.8,.8)):
  move(v,i,.16,.48,1.6)
 for i,d in enumerate([.23,.24,.23,.25,.20,.15,450.,72.,160.,190.,.20,.2,.2,.2,290.,260.,.25,240.,235.,375.,225.,15.,40.,52.,85.,65.,88.,175.,145.,220.,.42,.41]):
  if i<=5 or 10<=i<=13 or i==16:move(w,64+i,d,0.,1.45)
  else:move(w,64+i,d,-2.*d,3000. if i==6 else 6.*d)
 for i,d in [(35,44),(36,.065),(37,.18),(38,.23),(39,.24),(40,.22),(43,.23),(44,.18),(107,.23)]:
  move(w,i,d,0.,240. if i==35 else 2. if i==40 else .32 if i==36 else 1.4)
 for j,d in enumerate([.20,70.,82.,60.,470.,540.,550.,22.,.035,200.,240.,210.,125.,60.,60.,70.,45.,60.,55.,80.]):
  move(w,108+j,d,.25 if not j else -3*d,1.28 if not j else 6*d)
 for i,d in [(8,.24),(9,.16),(23,.21)]:move(v,i,d,0.,1.25)
 return m
def curriculum15(a,m):
 m=copy.deepcopy(m);m['v'][23]=.54
 m=curriculum(a,m)
 es=[e for e in get(folder/'examples.json') if 'extra' not in e['position'] and len(e['options'])==2]
 obs=choices(a,m,es)
 X=[];w=[];y=[]
 for e,b,c,g,old,_ in obs:
  p=folder/'focus/origin37'/f"{e['index']}.json"
  if p.exists():
   z=get(p)['pair'];g=.65*z['adjusted']+.35*g
  # Regularize with correct high-swing decisions as well as costly errors.
  s=e['weight']-1.
  w.append((1.+s*1.65)*(1.+min(6.,abs(g)/120.))*(1.+min(4.,e['scoreLoss']*.7)))
  X.append(c[6:]-b[6:]);y.append(g-(c[3]-b[3]) if abs(g)>20 and g*(g-(c[3]-b[3]))>0 else 0.)
 X=np.array(X);w=np.array(w)
 adj=np.linalg.solve((X.T*w)@X+np.eye(32)*18.,(X.T*w)@np.array(y))
 m['adjust'][:32]=[float(x+max(-130.,min(130.,u)))for x,u in zip(m['adjust'][:32],adj)]
 return m
def fitness(role,q):
 n=q['n'];value=utility(role,q,n)
 h=max(1,q['hands']);money=(q['balance']/h)/3800.
 return .47*value+.20*(2.5-q['rank'])*.30+.15*q['net']/45000+.18*money
def play(train,role,itr,root,past,ff,rng):
 old=past.get(str(role),[])
 seed=old[0] if old else new(role,0)
 ms=[seed]+old[1:3]
 if not old:ms.extend(new(role,k)for k in (4,6,2))
 ms.append(curriculum15(train.arena(),seed))
 ms.append(new(role,[0,4,6,7,1][itr%5]))
 while len(ms)<12:ms.append(mutate(rng.choice(ms[:4]),rng,rng.choice([.55,.92,1.38])))
 if role==0:opps=[ff[str(k)][0]for k in (1,2,3)]
 else:opps=[]
 def screen(stage,models,n):
  rows=group(f'd15_{itr}_{role}_{stage}',n,[9,10,11] if not role else None)
  qs=[]
  for j,m in enumerate(models):
   p=root/f'{stage}_{j:02}.json'
   q=train.evaluate([m,*opps],rows)
   qs.append((fitness(role,q),j,m,q));save(p,dict(role=role,stage=stage,model=m,stats=q,fitness=qs[-1][0]))
  return sorted(qs,key=lambda z:-z[0])
 a=screen('s',ms,360 if itr<3 else 520)
 b=[seed]+[u[2]for u in a if u[1]!=0][:3]
 v=screen('v',b,1250 if itr<4 else 1700)
 q=v[0][3]
 print(datetime.datetime.now().isoformat(timespec='minutes'),'role',role,'winner',v[0][1],'first',q['first'],'top2',q['top2'],'n',q['n'],'rank',round(q['rank'],4),'net',round(q['net']),flush=True)
 save(root/'leaders.json',dict(trials=v,versus=opps))
 return [u[2]for u in v[:3]]
def run():
 D.mkdir(exist_ok=True,parents=True)
 p=D/'progress.json'
 while time.time()<END:
  state=get(p) if p.exists() else dict(iteration=0,leaders={})
  itr=state['iteration'];past=state['leaders'];ff={}
  dst=D/f'{itr:04}'
  pack=snapshot(itr);rng=random.Random(28809317+itr)
  with Team(exe,weights=pack,workers=21)as team:
   for role in (3,2,1,0):
    ff[str(role)]=play(team,role,itr,dst/str(role),past,ff,rng)
    save(dst/'working.json',dict(iteration=itr,leaders=ff,bundle=pack.name,trial=True))
  state=dict(iteration=itr+1,leaders=ff,bundle=pack.name,trial=True)
  save(dst/'complete.json',state);save(p,state)
if __name__=='__main__':run()
