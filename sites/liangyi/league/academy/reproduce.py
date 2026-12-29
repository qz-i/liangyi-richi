"""Replay any recorded challenger by fingerprint from the exported CSV.
Run with no options for the promoted model, --digest ID for any trial,
--all for all candidates, or --estimates to repeat the three 10k tests.
"""
from certify import *
import tempfile

def candidate(row):
 # Preserve numbers written as ints as well as original float precision.
 m=restore(dict(id=37,parent=34,revision=int(row['revision']),v=[json.loads(row[k])for k in K]))
 assert encode(m)==row['digest'],row['digest']
 assert int(row['seed'])==counter(int(row['stage']),int(row['no']))
 return m

def run(digest_id=None,all_rows=False,estimates=False,verify_only=False):
 final=read(37)
 with open(D/'37-search.csv') as f: rows=list(csv.DictReader(f))
 assert len(rows)==len({r['digest']for r in rows})==final['steps']
 assert len({r['seed'] for r in rows})==len(rows)
 if not digest_id: digest_id=final['qualification']['digest']
 selected=[r for r in rows if r['digest']==digest_id]
 if len(selected)!=1:raise ValueError('No such trial: '+digest_id)
 if verify_only:
  for r in rows:candidate(r)
  print('verified parameters and counters for',len(rows),'trials');return
 a=actor()
 def check(m,start,expected,count,reference):
  a.add(m)
  data=a.duel(IDS,start,count,trace=dest)
  assert reference==digest(dest),('trace mismatch',encode(m))
  for k in METRICS:assert abs(data[k]-float(expected[k]))<1e-8,(k,data[k],expected[k])
  table(dest,37,IDS[1:],data,count)
  print(encode(m),count,'hanchan',data['first'],'unique firsts',reference,flush=True)
 try:
  with tempfile.TemporaryDirectory(dir=BUILD) as temp:
   dest=Path(temp)/'check.csv'
   if estimates:
    q=final['qualification']
    for entry,file,stats in zip([final,get('original.json'),get('new.json')],
        ['estimate','original-estimate','second-estimate'],[q['estimate'],*q['previous']]):
     check(entry['model'],q['estimateSeed'],stats,q['estimateCount'],digest(FRESH/(file+'.csv')))
   else:
    for r in rows if all_rows else selected:
     check(candidate(r),int(r['seed']),r,int(r['count']),r['traceSHA256'])
 finally:a.close()

if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__)
 modes=p.add_mutually_exclusive_group()
 modes.add_argument('--digest',help='12-character fingerprint from 37-search.csv')
 modes.add_argument('--all',action='store_true',help='Replay every trial, including unsuccessful ones')
 modes.add_argument('--estimates',action='store_true',help='Replay all three independent matched long estimates')
 modes.add_argument('--verify-only',action='store_true',help='Check all policy fingerprints and seed assignments')
 opt=p.parse_args()
 run(opt.digest,opt.all,opt.estimates,opt.verify_only)
