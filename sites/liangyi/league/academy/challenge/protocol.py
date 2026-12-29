"""Fixed-model verification on fresh 1,000-hanchan blocks.
Never use these files in search. Failed attempts are retained and disclosed."""
from lab import *
import gzip,shutil
def targets(goal,r):
 if goal==1:return r['first']>=350
 if goal==2:return r['rank']<=2.1
 if goal==3:return r['top2']>=750
 if goal==0:return r['first']>=300 and r['top2']>=650 and r['rank']<=2.25
 raise ValueError(goal)
def totals(rows):
 n=len(rows);assert 0<n<=1000
 def station(r):
  k=int(r['seat']);score=[float(r['points'+str(i)])for i in range(4)]
  above=sum(v>score[k] for v in score)
  tied=sum(v==score[k]for v in score)
  rank=above+1+(tied-1)/2
  assert rank==float(r['rank']) and abs(sum(score)-100000)<1e-5
  return rank
 pos=[station(r) for r in rows]
 return dict(first=pos.count(1),top2=sum(x<=2 for x in pos),rank=sum(pos)/n,pt=sum(float(x['pt']) for x in rows)/n)
def verify_csv(path,schedule):
 csvrows=list(csv.DictReader(path.open()))
 assert len(csvrows)==len(schedule)==1000
 for i,(r,expected) in enumerate(zip(csvrows,schedule)):
  assert int(r['n'])==i
  assert [int(r[k]) for k in ('seed','seat','dealer','a','b','c','d')]==expected
 return totals(csvrows)
def verify(name,models,goal,weights=None,official=True,blocks=None):
 # The first three are always evaluated in five complete sets. The final
 # challenger has a single precommitted 1,000-match test against 1/2/3.
 path=folder/('verification' if official else 'estimates')/name
 if path.exists():raise FileExistsError(path)
 if goal==0:assert len(models)==4
 else:assert len(models)==1
 count=blocks or (5 if goal else 1)
 weights=Path(weights or folder)
 path.mkdir(parents=True)
 def checksum(p):return hashlib.sha256(p.read_bytes()).hexdigest()
 lock=dict(role=goal,official=official,models=models,modelDigest=fingerprint(models),
  reference=fingerprint(roster['pool']),assets={x.name:checksum(x)for x in sorted(weights.glob('*.tree'))},
  executable=checksum(folder/'contest'),blocks=count,created=int(time.time()))
 (path/'model.json').write_text(json.dumps(lock,indent=1))
 # Generate independent fixtures with no repeated initial shuffle seed.
 used=set();previous=folder/'verification'
 if previous.exists():
  for p in previous.glob('*/schedule.json'):
   for a in json.loads(p.read_text()):used.update(r[0]for r in a)
 for file in folder.glob('training-seeds-*.bin'):
  import array
  raw=array.array('I');raw.frombytes(file.read_bytes());used.update(raw)
 schedules=[fixture(secrets.randbits(64),1000,8,[9,10,11] if goal==0 else None,used)for i in range(count)]
 (path/'schedule.json').write_text(json.dumps(schedules,separators=(',',':')))
 state=dict(role=goal,official=official,blocks=[],passed=0,needed=4 if goal else 1,qualified=False)
 with Arena() as a:
  a.send(5,str(weights))
  for i,model in enumerate(models):a.add(8+i,model)
  for j,schedule in enumerate(schedules):
   trace=path/f'block-{j+1}.csv'
   q=a.play(schedule,trace);checked=verify_csv(trace,schedule)
   for k,v in checked.items():assert abs(q[k]-v)<1.e-6
   ok=targets(goal,q);state['passed']+=int(ok)
   state['blocks'].append(dict(index=j+1,passBlock=ok,**q))
   if j+1==count:state['qualified']=bool(official and count==(5 if goal else 1) and state['passed']>=state['needed'])
   (path/'result.json').write_text(json.dumps(state,indent=1))
   print(name,j+1,checked,'pass',ok,flush=True)
 return state
if __name__=='__main__':
 name,goal,*m=sys.argv[1:]
 verify(name,[json.loads(Path(q).read_text())for q in m],int(goal))
