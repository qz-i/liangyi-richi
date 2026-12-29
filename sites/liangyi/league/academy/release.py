"""Assemble the reviewed experiment. No incomplete or synthetic row is
accepted. This command reruns trace validation, not optimization."""
from benchmark import *
from validate import audit,table,digest
from export import modelPayload
from zipfile import ZipFile,ZIP_DEFLATED
import subprocess,hashlib
from generalize import Q
from certify import FRESH,encode,restore,streamSeeds,BLIND,ESTIMATE,M
SITE=ROOT.parent.parent
STUDY=SITE/'dist/study'
def check_streams(search,final):
 # Inspect the three published runs against every other candidate. A
 # different stream can still emit the same 32-bit starting deck seed.
 files={'challenge':D/'37-challenge.csv','audit':D/'37-blind.csv','estimate':FRESH/'estimate.csv'}
 rows={}
 for key,path in files.items():
  with path.open() as f:rows[key]={int(r['seed']):float(r['rank']) for r in csv.DictReader(f)}
 assert [len(x) for x in rows.values()]==[1000,1000,M]
 target=set().union(*rows.values())
 assert len(target)==2000+M
 hits=set()
 q=final['qualification']
 for r in search:
  if r['digest']==q['digest']:continue
  hits.update(target.intersection(streamSeeds(int(r['seed']),int(r['count']))))
 result={}
 for key,ranks in rows.items():
  overlap=sorted(hits.intersection(ranks))
  if key!='challenge':assert overlap==q['seedCollisions'][key]
  clean=[rank for seed,rank in ranks.items() if seed not in hits]
  result[key]=dict(overlap=overlap,count=len(clean),first=clean.count(1.0))
 if 'withoutCollisions' in q:
  assert all(result['estimate'][k]==v for k,v in q['withoutCollisions'].items())
 return result
def produce():
 audit(range(25,38))
 model=modelPayload(37)
 assert json.loads((STUDY/'model.json').read_text())==model
 h=hashlib.sha256()
 h.update((STUDY/'engine.wasm').read_bytes())
 h.update(subprocess.check_output(['node','-e',"process.stdout.write(JSON.stringify(JSON.parse(require('fs').readFileSync(process.argv[1]))))",str(STUDY/'model.json')]))
 h.update((STUDY/'analysis.js').read_bytes())
 h.update((STUDY/'metrics.js').read_bytes())
 data=json.loads((STUDY/'results.json').read_text())
 assert data['sourceHash']==h.hexdigest()
 assert data['review']['version']==3 and data['review']['paired']==data['paired']==8192
 assert data['review']['pilot']==512
 review=data['review']
 partial=review['partial']
 assert 0<review['distinct']<=review['planned']
 assert partial==(review['distinct']<review['planned'])
 assert review['hands']==review['archive']+sum('pending' not in c for t in data['tests'] for c in t['cases'])
 assert (review['hands']<review['plannedHands']) if partial else (review['hands']==review['plannedHands'])
 assert data['matchCount']==N and data['deals']==HANDS
 assert len(data['tests'])==37
 assert data['review']['pool']==[{k:r[k] for k in ('no','first','pt','digest','revision')} for r in model['pool']]
 assert len(model['pool'])==8
 lines=[]
 for i in range(25,38):
  d=read(i)
  lines.append(dict(id=i,refs=d['ids'][1:],steps=d['steps'],first=d['score']['first'],pt=d['score']['pt'],
     blind=d['blind']['first'],blindPT=d['blind']['pt'],blindRank=d['blind']['rank'],seed=d['seed'],blindSeed=d['blindSeed']))
 assert data['line']==lines
 n=0
 for i in range(1,38):
  b=json.loads((OUTPUT/f'{i}.json').read_text())
  table(OUTPUT/f'{i}.csv',i,[22,23,24],b,N)
  t=data['tests'][i-1]
  assert t['id']==i and all(t[k]==b[k] for k in ('first','pt','rank'))
  assert len(t['cases'])==HANDS and [c['sample'] for c in t['cases']]==b['samples']
  for j,c in enumerate(t['cases']):
   sample=c['sample']
   assert sample['idx']==j and sample['ids'][sample['seat']]==i
   assert c['decisions']==len(c['ready'])
   if 'pending' in c:
    assert partial and c['pending']>0 and c['score'] is None
   else:
    assert (0<=c['score']<=100) if c['decisions'] else c['score'] is None
   for ref in c['ready'].values():
    assert isinstance(ref,int) and 0<=ref<len(data['precomputed'])
    row=data['precomputed'][ref]
    assert (row[3] if row[0]==-11 else row[5])==data['paired']
    n+=1
 for j in range(HANDS):
  assert len({t['cases'][j]['sample']['seed'] for t in data['tests']})==1
 assert n==data['decisions']
 assert data['engineTag']==data['review']['tag']==subprocess.check_output(['node','--input-type=module','-e',
  "import {assetTag} from './snapshot.js';import {readFileSync as read} from 'node:fs';process.stdout.write(assetTag(read('engine.wasm'),JSON.parse(read('model.json'))))"],cwd=STUDY,text=True)
 if (Q/'decision.json').exists() and (Q/'new.json').exists():
  get=lambda p:json.loads((Q/p).read_text())
  selection=get('decision.json');orig=get('original.json');extra=get('new.json')
  final=read(37);q=final['qualification']
  accepted=json.loads((FRESH/'qualified.json').read_text())
  assert q['count']==final['steps']==sum(r['n'] for r in q['series'])
  assert q['digest']==encode(final['model'])==accepted['digest']
  assert final['model']==restore(accepted['model']) and final['seed']==accepted['seed']
  assert final['score']['first']==accepted['first'] and final['blindSeed']==BLIND
  assert q['estimateSeed']==ESTIMATE and q['estimateCount']==M
  assert q['stage']==accepted['stage'] and q['trial']==accepted['no']
  with open(D/'37-search.csv') as f: search=list(csv.DictReader(f))
  assert len(search)==q['count'] and len(set(t['digest']for t in search))==len(search)
  assert next(t for t in search if int(t['first'])>=350)['digest']==q['digest']
  trace=table(FRESH/'estimate.csv',37,[34,35,36],q['estimate'],M)
  for name,metrics in zip(['original','second'],q['previous']):
   assert trace==table(FRESH/(name+'-estimate.csv'),37,[34,35,36],metrics,M)
  assert data['qualification']==q
  assert data['seedAudit']==check_streams(search,final)
  assert orig['blindSeed']!=extra['blindSeed']
  for prefix,entry in [('original',orig),('new',extra)]:
   for key,metrics in [('challenge','score'),('blind','blind')]:
    table(Q/f'{prefix}-{key}.csv',37,[34,35,36],entry[metrics],1000)
  assert data['development']=={**selection,'initial':orig['blind']['first'],'extra':extra['blind']['first']}
 bundle=BUILD/'v12'/(('interim-' if partial else 'release-')+data['engineTag'])
 assert (bundle/'results.json').read_bytes()==(STUDY/'results.json').read_bytes()
 ratings=(bundle/'ratings.csv').read_text().splitlines()
 rows=(bundle/'decisions.csv').read_text().splitlines()
 assert len(rows)==data['review']['graded']+1 and len(ratings)==37*HANDS+1
 common=[line for line in rows[1:] if line.startswith('common,')]
 assert len(common)==n
 for line in csv.DictReader(ratings):
  c=data['tests'][int(line['id'])-1]['cases'][int(line['deal'])-1]
  assert c['score']==(float(line['score']) if line['score'] else None)
  assert c['decisions']==int(line['decisions'])
 (BUILD/'hand-ratings.csv').write_text('\n'.join(ratings)+'\n')
 (BUILD/'choices.csv').write_text('\n'.join([rows[0],*common])+'\n')
 expected=data['review']['distinct']
 with (bundle/'stability.csv').open() as f:
  assert len(list(csv.DictReader(f)))==expected
 shutil.copyfile(bundle/'stability.csv',BUILD/'stability.csv')
 print(n,'common decisions verified',flush=True)
 return data
def package():
 files={}
 def include(path,arc=None):
  path=Path(path);files[arc or str(path.relative_to(SITE))]=path
 for pattern in ['*.py','*.hpp','*.cpp','*.sh','*.mjs','README.md']:
  for path in ROOT.glob(pattern):include(path)
 for file in ['records.hpp','common.hpp','scoring.hpp','census/hot.hpp',*[f'g{i}.json' for i in range(1,9)]]:include(ROOT.parent/file)
 for file in ['model.json','results.json','archive.js','archive.json','analysis.js','metrics.js','snapshot.js','engine.wasm']:include(STUDY/file)
 for file in ['game.js','tiles.js','settlement.js','shapes.js','score.js']:include(SITE/'dist/core'/file)
 for i in range(25,38):
  for suf in ['.json','-blind.csv','-challenge.csv','-search.csv']:
   include(D/(str(i)+suf),f'outputs/academy/run/{i}{suf}')
 for i in range(1,38):
  for suf in ['.json','.csv']:include(OUTPUT/f'{i}{suf}',f'outputs/academy/common/{i}{suf}')
 for file in ['qualified.json','estimate.csv','original-estimate.csv','second-estimate.csv']:
  include(FRESH/file,'outputs/academy/fresh/'+file)
 for file in ['value-fit.json','attack-fit.json','delta-fit.json','pair-development.json','call-fit.json','call-development.json','guard-stats.txt','parity.json']:
  if (BUILD/file).exists():include(BUILD/file,'outputs/academy/'+file)
 if Q.exists():
  for file in Q.iterdir():
   if file.suffix in ['.json','.csv']:include(file,'outputs/academy/development/'+file.name)
 for file in ['choices.csv','hand-ratings.csv','stability.csv']:include(BUILD/file,'outputs/academy/'+file)
 include(ROOT/'README.md','README.md')
 with ZipFile(STUDY/'evidence.zip','w',compression=ZIP_DEFLATED,compresslevel=9) as archive:
  metadata=b'{"private":true,"type":"module"}\n'
  archive.writestr('package.json',metadata)
  archive.writestr('SHA256SUMS',hashlib.sha256(metadata).hexdigest()+'  package.json\n'+''.join(digest(f)+'  '+key+'\n' for key,f in sorted(files.items())))
  for key,f in sorted(files.items()):archive.write(f,key)
 print((STUDY/'evidence.zip').stat().st_size,'bytes in evidence')
if __name__=='__main__':produce();package()
