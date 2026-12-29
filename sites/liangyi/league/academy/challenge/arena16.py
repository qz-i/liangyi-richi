"""Local-CPU runtime used by training screens and certification."""
from parallel14 import *
import parallel14,shutil,copy
from combo14 import choice
from errors import label
import numpy as np
default16='pathrollplay16b.exe'
class Seat(Arena):
 def add(self,i,m):
  super().add(i,m)
  if m['revision']>=600:
   z=m['extra'];assert len(z)<=256 and all(map(math.isfinite,z))
   self.send(11,i,len(z),*z)
 def seek(self,e,model=8,detail=False):
  d=e['position']['data']
  self.send(12 if detail else 13,model,len(d),*d)
  v=self.proc.stdout.readline().split()
  if not v:raise RuntimeError(('no reply',e['index'],self.proc.poll()))
  if not detail:return int(v[0])
  n,k=int(v[0]),int(v[1]);which=int(v[-1]);x=np.asarray(v[2:-1],dtype='d').reshape(n,9)
  return x,k,which
parallel14.Arena=Seat
class Squad(Team):
 def __init__(self,exe=default16,**kwargs):super().__init__(exe=exe,**kwargs)
def bundle(name,source='focus15-0024',wait='early16',advance=None,extras=None):
 src=folder/'bundles'/source;dst=folder/'bundles'/name
 dst.mkdir(parents=True,exist_ok=True)
 pieces={k:src/k for k in get(src/'lock.json')}
 if wait:pieces['wait.net']=folder/'pivots'/wait/'pivot.net'
 if advance:pieces['advance.net']=folder/'pivots'/advance/'pivot.net'
 if extras:pieces.update(extras)
 manifest={k:digest(v)for k,v in pieces.items()}
 for kind,target in pieces.items():
  path=dst/kind
  if not path.exists():shutil.copyfile(target,path)
  assert digest(path)==manifest[kind],kind
 if (dst/'lock.json').exists():assert get(dst/'lock.json')==manifest
 else:save(dst/'lock.json',manifest)
 return dst
def create(role,style=0):
 m=choice(role,0);m['revision']=600+role
 z=m['adjust']
 z[108:]=[.96,0.,-20.,35.,450.,1750.,550.,10.,.025,180.,180.,85.,90.,-40.,36.,-50.,28.,25.,21.,55.]
 # 0-4 matched coefficient by original shanten, threat multiplier
 # 5-8 survival, win, avoiding deal-in, draw. 9-13 breadth and priors.
 # 14-16 impact slope and caps, 17-22 intervention thresholds.
 # 23-29 riichi and backstep modifiers, 30-31 reserved.
 c=[.89,.75,.67,.6,1.,.03,0.,0.,0.,165.,3.,1.,.10,.00,.16,2450.,2950.,
    82.,46.,41.,33.,42.,.76,30.,90.,42.,105.,750.,175.,310.,0.,0.]
 # Early game, south, penultimate, last. Strict first/top2 pass handling.
 r=[.0,.13,.28,.46,.8,.85,.0,.0,.10,.20,0.,0.,1.]+[0.]*19
 if role==1: z[109]-=35;z[112]-=280;c[6]-=120.;r[1:4]=[.19,.39,.78]
 if role==2: z[109]+=4;c[7]+=170.
 if role==3: z[109]+=18;z[112]+=490;c[6]+=195.;r[1:4]=[.21,.42,.75]
 if style==1:
  c[:4]=[1.,1.,1.,1.];c[17:22]=[100.,105.,76.,45.,80.];c[12]=0.;c[23:26]=[0.,0.,0.]
 elif style==2:
  c[:5]=[.48,.47,.38,.24,1.1];c[12]=.56;c[17:22]=[25.,25.,20.,10.,35.]
 elif style==3:
  c[:4]=[.92,.88,.78,.70];c[21]=-45.;c[6]+=390.;c[7]-=260.;c[17:21]=[48.,55.,35.,28.];z[109]+=65.
 elif style==4:
  c[:5]=[1.,.98,.87,.79,.95];c[12]=.0;c[14]=.42;c[17:22]=[190.,120.,70.,75.,-100.]
  r[1:4]=[.07,.16,.22];r[8:10]=[0.,0.];m['v'][:3]=[1.09,.97,.9]
 elif style==5:
  c[0:4]=[0.]*4;c[12]=0.;c[13]=0.;r[12]=0.
 elif style==6:
  c[:4]=[.82,.82,.82,.82];r[:4]=[.1,.30,.58,.90];r[8:10]=[.24,.44];c[6]=220.;c[7]=200.
 elif style==7:
  c[:5]=[.94,1.,1.,1.,1.];c[9:11]=[360.,4.];c[12]=0.;c[14]=-.15;c[17:22]=[15.,45.,60.,60.,60.]
  c[6]=150.;c[7]=610.;z[109]-=30.;r[:4]=[0.,.08,.22,.4]
 assert len(c)==len(r)==32
 m['extra']=c+r;return m
def tile(t):
 return ('立直'if t>=136 else '')+label(int(t%136))
def check_examples(a,m,source='detail15'):
 es=[e for e in get(folder/'examples.json') if 'extra'not in e['position']and len(e['options'])==2]
 a.add(8,m)
 delta=[];score=0.;obs=0;mist=0;fixed=0;agree=0
 for e in es:
  answer=tile(a.seek(e));z=get(folder/'focus'/source/f"{e['index']}.json")
  b=z['confirmation'];options=[u['action'] for u in b['options']]
  current=options[0];pair=z['selectedComparison']
  t=0
  if pair and pair['d']>1.96*pair['se']:mist+=1;fixed+=answer==z['selected']
  if answer in options:
   j=options.index(answer);obs+=1
   if j:
    q=next(x for x in b['pairs']if x['a']==j and x['b']==0)
    t=q['d'];score+=q['adjusted']*(1+q['impact']/100)
    delta.append(t)
  else:t=None
  agree+=current==answer
 return dict(positions=len(es),misses=mist,corrected=fixed,unchanged=agree,measured=obs,net=sum(delta),weighted=score)
def compare(team,m,rs,at,ident,collect=False):
 dst=at/str(ident);path=dst/'record.json'
 modifiers=m if isinstance(m,list) else [m]
 spec=dict(models=modifiers,schedule=fingerprint(rs),exe=digest(folder/team.exe),weights=get(team.weights/'lock.json'))
 if path.exists():
  z=get(path);assert z['spec']==spec
  return z['q']
 t=time.monotonic()
 result=team.evaluate(modifiers,rs,dst if collect else None)
 save(path,dict(spec=spec,q=result))
 q=result
 print(ident,q['n'],q['first'],q['top2'],round(q['rank'],4),round(q['net']),round(q['balance']/q['hands'],1),
     round(q['won']/q['hands']*100,2),round(q['dealt']/q['hands']*100,2),round(time.monotonic()-t,1),flush=True)
 return result
if __name__=='__main__':
 import argparse
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('--wait',default='early16');p.add_argument('--advance')
 p.add_argument('--exe',default=default16);p.add_argument('--role',type=int,default=2)
 p.add_argument('--styles',default='0,5,1,3,4,2,7,6');p.add_argument('--workers',type=int,default=4)
 p.add_argument('--n',type=int,default=500);p.add_argument('--inspect',action='store_true')
 ar=p.parse_args()
 pack=bundle(ar.name,wait=ar.wait,advance=ar.advance)
 out=folder/'metrics'/ar.name
 rows=group(ar.name,ar.n)
 with Squad(exe=ar.exe,weights=pack,workers=ar.workers)as team:
  for k in map(int,ar.styles.split(',')):
   m=create(ar.role,k)
   if ar.inspect:
    review=check_examples(team.arena(),m)
    print('review',k,review,flush=True);save(out/f'elders-{k}.json',review)
   compare(team,m,rows,out,k,True)
