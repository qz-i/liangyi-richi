"""Ablations for the current fixed reference, ready, call and advance models.
All runs here are training fixtures. Holdout qualification uses protocol.py."""
from lessons17 import *
from comparison import interval
from pathlib import Path
playexe='pathrollplay17b.exe'
def assemble(name,advance=None,second=None,wait='full16',cal='full16/w12000',claim='claim17'):
 return pack17(name,wait,advance,cal,second,{'claim.net':folder/'pivots'/claim/'pivot.net'} if claim else {})
def old(role,ref=2,version=26,at=0):
 m=get(folder/f'run15/{version:04}/complete.json')['leaders'][str(ref)][at]
 m['revision']=500+role;return m
def attach17(m,role,style=0,amount=.77):
 q=student(role,style);q['revision']=700+role
 if m is not None:
  for k in ('v','adjust'):q[k]=copy.deepcopy(m[k])
 # Score the offer and pass on one scale, then adapt to placement.
 gain=[amount,.04,.20,.38,.69,125.,150.,10.,180.,-16.,-16.,12.,-12.,22.,-16.,20.,.12]+[0.]*15
 if role==1:
  gain[1:5]=[.07,.24,.46,.83];gain[5]=-205.;gain[10]-=30
 if role==3:gain[1:5]=[.08,.25,.46,.83];gain[5]=340.;gain[10]+=18
 if role==0:gain[1:5]=[.06,.19,.41,.68]
 q['extra'].extend(gain)
 assert len(q['extra'])==160
 return q
def variants(role):
 common=old(role);leader=old(role,role)
 result={'prior':common,'role':leader}
 if role==2:del result['role']
 for which,prior,kind,amount in [('open',common,5,.85),('wait',common,0,0.),('mix',common,0,.83),
     ('arithmetic',None,0,.8),('precise',common,1,1.),('fast',None,3,.9),('mild',common,2,.49),('rank',leader,6,.65),
     ('careful',leader,4,.82),('dare',common,7,.73),('strict',None,1,.95),('plain',None,5,0.)]:
  m=attach17(prior,role,kind,amount)
  if which=='open':
   # Only replace calls. Discard play is inherited from the older generation.
   m['extra'][30]=0.;m['extra'][44:49]=[0.]*5;m['extra'][159]=1.
  if which=='precise':m['extra'][45:47]=[1.,1.]
  if which=='rank':m['extra'][129:133]=[.16,.41,.76,.95]
  result[which]=m
 return result
def read_matches(path,rows):
 out=[]
 for file in sorted(path.glob('*.csv')):
  assert int(file.stem)==len(out)
  with file.open()as f:
   for j,z in enumerate(csv.DictReader(f)):
    assert int(z['n'])==j
    assert [int(z[k])for k in ('seed','seat','dealer','a','b','c','d')]==rows[len(out)]
    r=float(z['rank']);v=float(z['points'+z['seat']])
    out.append((r==1.,r<=2.,r,v-25000.,float(z['pt'])))
 assert len(out)==len(rows)
 return np.array(out,'d')
def report(q,a,b):
 n=len(a)
 q.update(stats=dict(zip(('first','top2','rank','net','pt'),a.mean(axis=0).tolist())),
   diff=(a-b).mean(axis=0).tolist(),se=((a-b).std(axis=0)/n**.5).tolist())
 return q
def run(o):
 pack=assemble(o.name,o.advance,o.second,o.wait,o.cal,o.claim)
 dst=folder/'metrics'/o.name
 rows=group(o.name,o.n)
 variants_by_role=variants(o.role)
 tags=o.tags.split(',')
 stats={}
 with Squad(exe=o.exe,weights=pack,workers=o.workers)as team:
  for j,name in enumerate(tags):
   m=variants_by_role[name]
   if o.inspect and m['revision']>=600:
    z=check_examples(team.arena(),m)
    u=response(team.arena(),m)
    save(dst/(name+'.json'),dict(model=m,discard=z,response=u))
    print(name,'old 37 trials',z['corrected'],z['unchanged'],z['measured'],round(z['net']),round(sum(x['gain']or 0. for x in u)),flush=True)
   q=compare(team,m,rows,dst,name,True)
   a=read_matches(dst/name,rows)
   if j==0:base=a
   stats[name]=report(dict(result=q),a,base)
   save(dst/'results.json',stats)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('name')
 p.add_argument('--advance');p.add_argument('--second')
 p.add_argument('--wait',default='full16');p.add_argument('--cal',default='full16/w12000')
 p.add_argument('--claim',default='claim17');p.add_argument('--exe',default=playexe)
 p.add_argument('--role',type=int,default=2);p.add_argument('--workers',type=int,default=6)
 p.add_argument('--tags',default='prior,open,wait,mix,arithmetic,precise,fast,mild,rank,careful,dare,strict')
 p.add_argument('--n',type=int,default=1200);p.add_argument('--inspect',action='store_true')
 run(p.parse_args())
