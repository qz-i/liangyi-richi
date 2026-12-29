"""Validate the full played records; optionally re-simulate every match.
Usage: BUILD=... python validate.py --replay
"""
import argparse,csv,hashlib
from train import *
def digest(f):return hashlib.sha256(Path(f).read_bytes()).hexdigest()
def table(f,id,refs,expected,count):
 rows=list(csv.DictReader(open(f)))
 assert len(rows)==count
 wins=0;total=net=rank=hands=0;places=[0]*4;ties=0
 for j,r in enumerate(rows):
  s=int(r['seat']);ids=[int(r['id'+str(k)]) for k in range(4)]
  assert int(r['index'])==j and s==j%4 and ids[s]==id
  assert sorted(ids)==sorted([id]+refs)
  assert int(r['dealer'])==(s+(j//4+j)%4)%4
  assert [ids[(s+k+1)%4] for k in range(3)]==[refs[(k+j//16)%3] for k in range(3)]
  points=[float(r['p'+str(k)]) for k in range(4)]
  assert abs(sum(points)-100000)<.001
  h=sum(p>points[s] for p in points);t=sum(p==points[s] for p in points)
  place=1+h+.5*(t-1)
  assert place==float(r['rank'])
  pt=(points[s]-30000)/1000+((20 if h==0 else 0)+sum([20,10,-10,-20][h:h+t]))/t
  assert abs(pt-float(r['pt']))<.0001
  if t==1:places[h]+=1
  else:ties+=1
  wins+=place==1;total+=pt;net+=math.floor(points[s]-25000+.5);rank+=place;hands+=int(r['hands'])
 assert wins==expected['first'] and abs(total/count-expected['pt'])<.0001
 assert abs(rank/count-expected['rank'])<.0001 and hands==expected['hands']
 assert abs(net/count-expected['net'])<.0001
 assert places==[expected[k] for k in ('one','two','three','four')] and ties==expected['ties']
 return {int(r['seed']) for r in rows}
def audit(ids,replay=False):
 a=Arena() if replay else None
 for i in ids:
  row=read(i)
  assert row['ids']==challenge(i) and row['score']['first']>=350
  if a:
   for ai in row['ids']:assign(a,ai)
  seeds=[]
  for branch,out,key in [('challenge','score','seed'),('blind','blind','blindSeed')]:
   trace=D/f'{i}-{branch}.csv'
   seeds.append(table(trace,i,row['ids'][1:],row[out],1000))
   if a:
    check=BUILD/f'recheck-{i}-{branch}.csv'
    repeat=a.duel(row['ids'],row[key],trace=check)
    assert repeat==row[out] and digest(trace)==digest(check)
  assert len(seeds[0])==1000 and len(seeds[1])==1000 and not seeds[0]&seeds[1]
  print(i,row['score']['first'],row['blind']['first'],'full replay' if a else 'record OK',flush=True)
 if a:a.close()
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--replay',action='store_true');p.add_argument('--start',type=int,default=25);p.add_argument('--end',type=int,default=37)
 opts=p.parse_args();audit(range(opts.start,opts.end+1),opts.replay)
