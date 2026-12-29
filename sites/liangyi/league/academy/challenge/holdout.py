"""Compare the frozen reviewer's top two on hands outside the homework.
An action absent from the recorded rollouts is always left ungraded."""
from lessons import *
from collections import Counter
def unseen():
 source=Path(os.environ['B']);shots=source/('samples-'+json.loads((web/'results.json').read_text())['engineTag'])
 homework={tuple(e['position']['data'])for e in json.loads((folder/'examples.json').read_text())}
 unique={}
 for p in sorted(shots.glob('*.json'),key=lambda p:int(p.stem)):
  a=json.loads(p.read_text());obs=json.loads(a['signature']);row=a['row']
  if 'extra' in obs:continue
  key=tuple(obs['data'])
  if key in homework or key in unique:continue
  n=row[5];assert n==8192
  order=lambda k:('riichi-' if k>=136 else 'discard-')+str(k%136)
  opts=[dict(action=order(t),mean=y/n)for t,y in zip(row[1:3],row[6:8])]
  gap=a['audit'][4][0];se=a['audit'][4][1]
  assert abs(gap-opts[0]['mean']+opts[1]['mean'])<1.e-6
  if row[3]>=2:opts.append(dict(action=order(row[4]),mean=row[8]/n))
  swing=row[10]/n
  unique[key]=dict(position=obs,index=int(p.stem),actual=opts[0]['action'],options=opts,uncertainty=se,weight=1+swing*swing/(swing*swing+9000000),scoreLoss=0.,loss=-min(0.,gap))
 return list(unique.values())
def judge(a,m,rows):
 data=choices(a,m,rows,True);recorded=0;out=[];states=Counter()
 for e,r,b,gap,w,arr in data:
  top=max(arr,key=lambda x:x[3]);act=('riichi-' if top[0]>=136 else 'discard-')+str(int(top[0]%136))
  hit=next((q for q in e['options'] if q['action']==act),None)
  if hit is None:states['unknown']+=1;continue
  d=hit['mean']-e['options'][0]['mean'];out.append(d)
  states['same' if not d else 'better' if d>0 else 'worse']+=1
  recorded+=1
 return dict(available=len(data),**states,total=sum(out),count=recorded,mean=float(np.mean(out)),se=float(np.std(out)/len(out)**.5))
if __name__=='__main__':
 val=unseen()
 rows={}
 with Arena()as a:
  load(a)
  for label in sys.argv[1:]:
   path=Path(label);m=json.loads(path.read_text())
   q=judge(a,m,val);rows[label]=q
   print(path.stem,len(val),q['count'],round(q['mean'],2),round(q['se'],2),q.get('better'),q.get('worse'),flush=True)
 (folder/'latest-public-check.json').write_text(json.dumps(rows,indent=1))
