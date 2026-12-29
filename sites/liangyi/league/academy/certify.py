"""Freeze the first successful fresh challenge. Never pick a different
audit stream after seeing a result. Retain every attempt and all of its
parameters as well as the earlier fixed-course and blind traces.
"""
from fresh_37 import *
from validate import digest,table
from export import modelPayload
from benchmark import OUTPUT,bench
from zipfile import ZipFile, ZIP_DEFLATED
import shutil
# One recorded replication and a larger, disjoint estimate. This larger
# check is independent of the stopping rule of the search.
BLIND=counter(81,120)
ESTIMATE=counter(113,320)
M=10000
METRICS='first rank pt net hands ties one two three four'.split()
def trials():
 out=[];seen=set()
 for path in sorted(FRESH.glob('s[0-9]*-*.json')):
  r=json.loads(path.read_text())
  assert r['digest']==encode(restore(r['model']))
  assert r['seed']==counter(r['stage'],r['no']) and r['seed'] not in seen
  seen.add(r['seed'])
  assert r['ids']==IDS and r['count']==1000 and r['first']==r['one']
  assert sum(r[q]for q in 'one two three four ties'.split())==1000
  out.append(r)
 return sorted(out,key=lambda r:(r['stage'],r['no']))
def attempt(r):
 return FRESH/f"s{r['stage']}-{r['no']:05d}.csv"
def summary(rows):
 groups=[]
 for k in sorted({r['stage']for r in rows}):
  block=[r for r in rows if r['stage']==k]
  groups.append(dict(stage=k,n=len(block),matches=1000*len(block),first=sum(r['first']for r in block),max=max(r['first']for r in block),pt=mean(r['pt']for r in block)))
 return groups
def streamSeeds(start,n):
 # Independent implementation of league/common.hpp::RNG.next for tracing
 # accidental collisions across disjoint counter ranges. No game outcomes.
 for _ in range(n):
  start=(start+0x6D2B79F5)&0xffffffff
  w=((start^(start>>15))*(start|1))&0xffffffff
  w^=(w+(w^(w>>7))*(w|61))&0xffffffff
  yield w^(w>>14)
def audit_history(rows):
 unseen=set(streamSeeds(ESTIMATE,M));audit=set(streamSeeds(BLIND,1000))
 overlap=set();short=set()
 head='stage no digest seed count first rank pt net hands ties one two three four revision'.split()
 with (FRESH/'attempts.csv').open('w') as out:
  w=csv.writer(out);w.writerow(head+K+['traceSHA256'])
  for r in rows:
   path=attempt(r)
   observed=table(path,37,IDS[1:],r,r['count'])
   assert observed==set(streamSeeds(r['seed'],r['count']))
   overlap.update(observed&unseen);short.update(observed&audit)
   w.writerow([r[k]for k in head[:-1]]+[r['model']['revision']]+r['model']['v']+[digest(path)])
 return dict(estimate=sorted(overlap),audit=sorted(short))
def checkFrozen(rows,selected,overlap):
 assert selected in rows
 assert selected['first']>=350 and selected['count']==1000
 # If two runs were already in progress at the time of selection, the
 # exact one recorded in qualified.json takes precedence, not the maximum.
 a=actor();m=restore(selected['model']);a.add(m)
 path=attempt(selected)
 score={k:selected[k]for k in METRICS}
 replay=FRESH/'qualification.csv'
 assert score==a.duel(IDS,selected['seed'],trace=replay)
 assert digest(path)==digest(replay)
 assert BLIND not in {r['seed'] for r in rows} and ESTIMATE not in {r['seed'] for r in rows}
 print('replayed',selected['digest'],score,flush=True)
 blind=a.duel(IDS,BLIND,trace=FRESH/'audit.csv')
 estimate=a.duel(IDS,ESTIMATE,M,trace=FRESH/'estimate.csv')
 previous=[]
 for label,record in [('original',get('original.json')),('second',get('new.json'))]:
  a.add(record['model'])
  ref=a.duel(IDS,ESTIMATE,M,trace=FRESH/(label+'-estimate.csv'))
  previous.append(ref)
  table(FRESH/(label+'-estimate.csv'),37,IDS[1:],ref,M)
 a.close()
 seeds=table(replay,37,IDS[1:],score,1000)
 blindSeeds=table(FRESH/'audit.csv',37,IDS[1:],blind,1000)
 extraSeeds=table(FRESH/'estimate.csv',37,IDS[1:],estimate,M)
 assert extraSeeds==set(streamSeeds(ESTIMATE,M)) and blindSeeds==set(streamSeeds(BLIND,1000))
 assert not seeds&blindSeeds and not (seeds|blindSeeds)&extraSeeds
 print('independent 1k',blind,'estimate 10k',estimate,flush=True)
 def winners(file):
  with open(FRESH/file) as op:return [int(float(r['rank'])==1.) for r in csv.DictReader(op)]
 current=winners('estimate.csv')
 for item,label in zip(previous,['original','second']):
  delta=[a-b for a,b in zip(current,winners(label+'-estimate.csv'))]
  item['pairedDifference']=mean(delta)
  item['pairedSE']=math.sqrt(sum((v-item['pairedDifference'])**2 for v in delta)/((M-1)*M))
 detail=dict(previous=previous,stage=selected['stage'],trial=selected['no'],digest=selected['digest'],count=len(rows),series=summary(rows),estimate=estimate,estimateSeed=ESTIMATE,estimateCount=M)
 detail['seedCollisions']=overlap
 if overlap['estimate']:
  with (FRESH/'estimate.csv').open() as f:
   unique=[r for r in csv.DictReader(f)if int(r['seed']) not in overlap['estimate']]
  detail['withoutCollisions']={'count':len(unique),'first':sum(float(r['rank'])==1 for r in unique)}
 print('accidental 32-bit seed overlaps',overlap,flush=True)
 item=dict(ids=IDS,seed=selected['seed'],blindSeed=BLIND,steps=len(rows),model=m,score=score,blind=blind,qualification=detail)
 (D/'37.json').write_text(json.dumps(item,indent=1))
 for typ,file in [('challenge','qualification'),('blind','audit'),('search','attempts')]:
  shutil.copyfile(FRESH/(file+'.csv'),D/('37-'+typ+'.csv'))
 (STUDY/'model.json').write_text(json.dumps(modelPayload(37),separators=(',',':')))
 (OUTPUT/'37.json').unlink(missing_ok=True);bench(37,37)
def promote():
 rows=trials();selected=json.loads((FRESH/'qualified.json').read_text())
 overlap=audit_history(rows)
 checkFrozen(rows,selected,overlap)
def pack_trials():
 rows=trials()
 with ZipFile(BUILD/'training-traces.zip','w',compression=ZIP_DEFLATED,compresslevel=5) as z:
  z.write(FRESH/'attempts.csv','attempts.csv')
  z.write(FRESH/'qualified.json','qualified.json')
  for r in rows:
   p=attempt(r)
   z.write(p,'fresh/'+p.name)
if __name__=='__main__':
 if '--pack' in sys.argv:pack_trials()
 else:promote()
