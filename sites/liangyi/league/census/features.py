"""Select all primary targets from the census, reconstruct them and verify both engines."""
import subprocess,sys, json, argparse, tempfile, zipfile, csv,shutil
from pathlib import Path
from mass import HOME, HIT, indexed,save_tsv
LEAGUE=HOME.parent
def showcase(d):
 info=json.loads((d/'figures.json').read_text())
 p=info['p'];base=info['raw']
 hits=list(indexed(d/'targets.tsv',HIT,0,0))
 compare=[]
 for mask in [8193,9]:
  pool=[q for q in hits if q['type']=='near' and (q['mask']&mask)==mask]
  if len(pool)>16:pool=[pool[round(i*(len(pool)-1)/15)] for i in range(16)]
  compare.extend(pool)
 focus=[v for v in hits if v['type'] in ('six','four','double')]
 assert len(focus)==p['six']+p['four']+p['dbl']
 rows=sorted(focus+compare,key=lambda v:v['hand'])
 assert len({(r['hand'],r['seat']) for r in rows})==len(rows)
 dest=d/'selected';dest.mkdir(exist_ok=True)
 save_tsv(dest/'hits.tsv',HIT,rows)
 fields=(LEAGUE/'fixtures/run.log').read_text().splitlines()[0].split()
 stat={**p,'phase':'census','matches':info['matches'],'cpuSec':0}
 # Reuse the existing replay validator. No timing for the fixed-schedule
 # census is taken from the original stopping-time search.
 fields=[k for k in fields if k!='cpuSec']+['rounds']
 (dest/'run.log').write_text(' '.join(fields)+'\n')
 (dest/'state.txt').write_text(' '.join(str(stat[k]) for k in fields)+'\n')
 with tempfile.TemporaryDirectory() as tmp:
  tmp=Path(tmp)
  subprocess.run(['g++','-O3','-std=c++17','-march=native',LEAGUE/'capture.cpp','-o',tmp/'capture'],check=True)
  with (dest/'hands.json').open('w') as f:
   subprocess.run([tmp/'capture',LEAGUE/'fixtures/models.dat',dest/'hits.tsv',tmp],check=True,stdout=f)
  with (dest/'crosscheck.log').open('w') as f:
   subprocess.run(['node','package-chase.mjs',dest.resolve()],cwd=LEAGUE,check=True,stdout=f)
  print((dest/'crosscheck.log').read_text().splitlines()[-1])
 audit=json.loads((dest/'summary.json').read_text())['results']
 assert [v['hand'] for v in audit]==[v['hand'] for v in rows]
 for x,y in zip(audit,rows):
  assert x['points']==y['points'] and x['player']==y['id'+str(y['seat'])]
 assert sum(v['type']=='six' for v in audit)==p['six']
 assert sum(v['type']=='four' for v in audit)==p['four']
 shutil.copyfile(dest/'Replay.html',d/'replay.html')
 (d/'examples.json').write_text(json.dumps([{k:v[k] for k in ('type','hand','match','wind','round','turn','source','win','player','yaku','tiles','points','limit','yakuman','net','name','fu','han')} for v in audit],ensure_ascii=False,separators=(',',':')))
 with zipfile.ZipFile(d/'Selected.zip','w',compression=zipfile.ZIP_DEFLATED) as f:
  for filename in ('hands.json','hits.tsv','summary.json','hits.csv'):
   f.write(dest/filename,filename)
  f.write(d/'replay.html','replay.html')
  if (d/'league.html').exists():f.write(d/'league.html','league.html')
 return audit
if __name__=='__main__':
 showcase(Path(sys.argv[1]).resolve())
