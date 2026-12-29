"""One precommitted draw of all 16 blocks for the frozen four models.

The zero candidate must play the other three frozen policies. A zero result
can qualify only after they qualify; its raw metrics are still reported.
Every block, including a failure, stays on disk. No candidates are searched
by the module. A resume verifies hashes and reuses the exact same draw.
"""
from arena16 import *
import protocol,datetime,shutil,os
from pathlib import Path
import argparse
roles=(3,2,1,0)
def prior_seeds(ignore=()):
 seeds=set()
 for root in {folder,prev}:
  for file in root.glob('training-seeds-*.bin'):
   a=array.array('I');a.frombytes(file.read_bytes());seeds.update(a)
  for p in root.glob('corpora/*/plan.json'):
   obj=get(p)
   seeds.update(row[0] for row in obj['matches'])
  for area in ('estimates','verification','checks'):
   for p in (root/area).glob('*/schedule.json'):
    if p.resolve() not in ignore:
     for block in get(p):seeds.update(r[0]for r in block)
  for p in (root/'metrics').glob('*/schedule.json'):
   if not (root/f'training-seeds-{p.parent.name}.bin').exists():seeds.update(r[0]for r in get(p))
 return seeds
def manifest(path):
 return {p.relative_to(path).as_posix():digest(p)for p in sorted(path.rglob('*')) if p.is_file()and p!=path/'freeze.json'}
def freeze(name,models,exe,assets,source,official):
 dest=folder/('candidates' if official else 'trials')/name
 assert len(models)==4 and len(set(fingerprint(m)for m in models))==4
 assert [p['no'] for p in roster['pool']]==[381,115,352,312,48,230,141,272]
 for i,m in enumerate(models):
  assert m['revision']>=100 and m['revision']%4==i
 digest_models=fingerprint(models)
 metadata=dict(name=name,roles=[0,1,2,3],models=digest_models,reference=fingerprint(roster),executable=digest(folder/exe),
               weights=get(assets/'lock.json'),official=bool(official),source=source)
 if not (dest/'freeze.json').is_file():
  dest.mkdir(exist_ok=False,parents=True)
  for i,m in enumerate(models):save(dest/'models'/f'{i}.json',m)
  shutil.copyfile(folder/'pool.json',dest/'pool.json')
  shutil.copyfile(folder/exe,dest/'play.exe')
  (dest/'weights').mkdir()
  for f,sha in metadata['weights'].items():
   assert digest(assets/f)==sha
   shutil.copyfile(assets/f,dest/'weights'/f)
  shutil.copyfile(assets/'lock.json',dest/'weights/lock.json')
  save(dest/'freeze.json',dict(config=metadata,artifacts=manifest(dest),at=datetime.datetime.now(datetime.timezone.utc).isoformat()))
 verify_freeze(dest)
 assert get(dest/'freeze.json')['config']==metadata
 return dest
def verify_freeze(path):
 frozen=get(path/'freeze.json');cfg=frozen['config']
 assert manifest(path)==frozen['artifacts']
 assert fingerprint(get(path/'pool.json'))==cfg['reference']==fingerprint(roster)
 models=[get(path/f'models/{j}.json')for j in range(4)]
 assert cfg['models']==fingerprint(models)
 assert digest(path/'play.exe')==cfg['executable']
 for f,h in cfg['weights'].items():assert digest(path/'weights'/f)==h
 return frozen,models
def locations(name,official):
 key='verification'if official else 'checks'
 return {i:folder/key/(name+'-'+str(i))for i in roles}
def draw(dest):
 frozen,models=verify_freeze(dest);cfg=frozen['config']
 name=cfg['name'];official=cfg['official'];loc=locations(name,official)
 ignore={(v/'schedule.json').resolve()for v in loc.values()}
 used=prior_seeds(ignore)
 initial=len(used)
 directory=folder/('certificates'if official else 'control')/name
 plan=directory/'draw.json'
 spec=dict(exhibit=digest(dest/'freeze.json'),program=digest(Path(__file__)),reference=digest(Path(protocol.__file__)),official=official)
 if not plan.exists():
  assert not any(v.exists()for v in loc.values())
  master={str(i):[secrets.randbits(96)for b in range(5 if i and official else 1)]for i in roles}
  save(plan,dict(spec=spec,seeds=master,excluded=initial,created=datetime.datetime.now(datetime.timezone.utc).isoformat()))
 lock=get(plan);assert lock['spec']==spec
 count=0
 for i,v in loc.items():
  seed=lock['seeds'][str(i)];assert len(seed)==(5 if i and official else 1)
  picks=[models[i]] if i else models
  pool=[9,10,11] if not i else None
  m=dict(role=i,models=picks,freeze=spec,blocks=len(seed),official=official)
  if (v/'model.json').exists():assert m==get(v/'model.json')
  else:save(v/'model.json',m)
  path=v/'schedule.json'
  if path.exists():
   rows=get(path);assert len(rows)==len(seed)
   for block in rows:
    assert len(block)==1000
    for f in block:
     assert f[0]not in used
     used.add(f[0])
  else:
   rows=[fixture(s,1000,8,pool,used)for s in seed];save(path,rows)
  for block in rows:
   count+=len(block)
   for r in block:
    assert len(r)==7 and 0<=r[1]<4 and 0<=r[2]<4 and r[3+r[1]]==8
    others=[r[3+j] for j in range(4)if j!=r[1]]
    if i:assert all(k in range(8)for k in others)
    else:assert sorted(others)==[9,10,11]
 assert len(used)==initial+count
 assert count==(16000 if official else 4000)
 schedules={str(i):digest(v/'schedule.json')for i,v in loc.items()}
 sign=directory/'committed.json';val=dict(schedules=schedules,draw=digest(plan),count=count)
 if sign.exists():assert get(sign)==val
 else:save(sign,val)
 return loc,directory,official,models
def check_case(r):
 s=int(r['seat']);pt=float(r['pt'])
 p=[float(r['points'+str(i)])for i in range(4)]
 above=sum(j>p[s] for j in p);tied=p.count(p[s]);assert 8<=int(r['hands'])<=181
 bonus=(sum([20,10,-10,-20][above:above+tied])+(20 if above==0 else 0))/tied
 assert abs(pt-bonus-(p[s]-30000)/1000.)<1.e-6
 return p[s]-25000
def combine(files,dest,rows,q):
 partial=dest.with_suffix('.part');count=0;net=0.;hands=0
 with partial.open('w',newline='')as stream:
  for piece in sorted(files.glob('*.csv')):
   assert int(piece.stem)==count
   with piece.open()as f:
    reader=csv.DictReader(f)
    if count==0:
     out=csv.DictWriter(stream,reader.fieldnames,lineterminator='\n');out.writeheader()
    for j,r in enumerate(reader):
     assert int(r['n'])==j
     net+=check_case(r);hands+=int(r['hands'])
     r['n']=count;out.writerow(r);count+=1
 assert count==q['n']==1000
 assert abs(q['net']-net/count)<1.e-5 and hands==q['hands'],(q['net'],net/count,q['hands'],hands)
 z=protocol.verify_csv(partial,rows)
 for k,v in z.items():assert abs(q[k]-v)<1.e-6,(k,v,q[k])
 partial.replace(dest);return z
def test(dest,workers=19):
 loc,root,official,models=draw(dest)
 result={'name':dest.name,'official':official,'allPassed':False,'freeze':digest(dest/'freeze.json'),'results':{}}
 with Squad(exe=dest/'play.exe',weights=dest/'weights',workers=workers)as team:
  for i in roles:
   v=loc[i];schedule=get(v/'schedule.json');p=v/'result.json'
   picks=[models[i]] if i else models
   state=dict(official=official,role=i,passed=0,needed=4 if i else 1,qualified=False,blocks=[])
   for j,rs in enumerate(schedule,1):
    rec=v/f'block-{j}.csv';meta=v/f'block-{j}.json'
    if not meta.exists():
     segments=v/f'parts-{j}'
     q=team.evaluate(picks,rs,segments,size=25)
     combine(segments,rec,rs,q)
     save(meta,dict(q=q,checksum=digest(rec)))
    saved=get(meta);assert digest(rec)==saved['checksum']
    z=protocol.verify_csv(rec,rs);q=saved['q']
    for k,w in z.items():assert abs(q[k]-w)<1.e-6
    passed=protocol.targets(i,z)
    state['blocks'].append(dict(index=j,passBlock=passed,**q));state['passed']+=int(passed)
    save(p,state)
    print(dest.name,i,j,z,'pass',passed,flush=True)
   count=len(schedule)
   state['mean']={k:sum(b[k] for b in state['blocks'])/count for k in ('first','top2','rank','net','pt')}
   state['rawPass']=state['passed']>=state['needed']
   state['eligible']=bool(official and (i!=0 or all(r['qualified']for r in result['results'].values())))
   state['qualified']=state['rawPass']and state['eligible']
   result['results'][str(i)]=state
   save(p,state);save(root/'result.json',result)
 verify_freeze(dest)
 result['allPassed']=all(z['qualified']for z in result['results'].values());save(root/'result.json',result)
 return result
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('spec',type=Path);p.add_argument('--official',action='store_true')
 p.add_argument('--workers',type=int,default=19)
 args=p.parse_args()
 cfg=get(args.spec)
 dest=freeze(args.name,cfg['models'],cfg['exe'],folder/'bundles'/cfg['bundle'],cfg['source'],args.official)
 test(dest,args.workers)
