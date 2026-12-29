from defs import *
from subprocess import run
import random,time
random.seed(20261227)
binary=os.environ.get('LEAGUE_BIN','/tmp/league24')
previous=sum([readg(i) for i in range(1,7)],[])
def batch(cand,refs,seed,blocks):
 rows=[dict(c,id=100+j) for j,c in enumerate(cand)]
 weights(refs+rows,OUT/'candidates.dat')
 order=[(seed+21137*j,10,c['id'],*[r['id'] for r in refs]) for c in rows for j in range(blocks)]
 inp=''.join(' '.join(map(str,x))+'\n' for x in order)
 raw=run([binary,str(OUT/'candidates.dat'),'0'],input=inp,text=True,capture_output=True,check=True)
 nums=np.array([list(map(float,line.split())) for line in raw.stdout.splitlines()]).reshape(len(cand),blocks,5)
 res=[]
 for j,c in enumerate(cand):
  rs=nums[j]
  res.append(dict(weights=c,blocks=blocks,seed=seed,pointsByTen=list(rs[:,0]),finalNetPoints=float(rs[:,0].sum()),perTen=float(rs[:,0].mean()),meanRank=round(float(rs[:,2].mean()),4),pt=round(float(rs[:,1].sum()),4)))
 return res
def base(r):return {k:r[k] for k in keys if k in r}
def update(ws,**kw):return {**base(ws),**kw}
def train7():
 result=[]
 for j in range(3):
  r=previous[15+j]
  cand=[update(r,noise=.35+.1*j,advance=a,outs=b,smart=.3,riichi=.97,defense=d,dora=1.25,call=.48+j*.065) for a,b,d in [(1.6,.21,2.25),(2.6,.35,2.6),(3.7,.47,3.0),(4.5,.60,3.45)]]
  scores=batch(cand,previous[-3:],34700000+j*12340,2)
  best=max(scores,key=lambda q:q['perTen'])
  result.append(dict(id=19+j,name=['澄江','听竹','流光'][j],**best['weights'],results=dict(candidates=scores,selected=scores.index(best),selectedWeights=best['weights'])))
  print('tier7',j+19,best['perTen'],best['meanRank'],flush=True)
 (ROOT/'g7.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
 return result
def train8(refs):
 ans=[]
 for j in range(3):
  def proposal(q):
   f=random.uniform
   return update(q,noise=round(f(.03,.28),3),pair=round(f(1.45,2.7),3),near=round(f(.9,1.55),3),gap=round(f(.35,.85),3),center=round(f(.15,.52),3),dora=round(f(1,2.5),3),defense=round(f(2.6,5.2)+.55*j,3),call=round(f(.4,.91),3),riichi=round(f(.945,1),3),kan=round(f(.56,1),3),mirror=round(f(.01,.22),3),advance=round(f(4,7.7),3),outs=round(f(.54,1.05),3),smart=round(f(1,1.96),3))
  c=[proposal(refs[j]) for _ in range(16)]
  trials=batch(c,refs,730000000+j*5000000,6)
  top=sorted(trials,key=lambda q:-q['perTen'])[:4]
  champs=[]
  for row in top:
   x=row['weights'];champs+=[x,update(x,defense=round(x['defense']*.82,3),call=round(x['call']*.88,3),smart=round(x['smart']*1.12,3),riichi=1)]
  play=batch(champs,refs,1870000000+j*5000000,12)
  finalists=sorted(play,key=lambda q:-q['perTen'])[:3]
  results=batch([z['weights'] for z in finalists],refs,2840000000+j*5000000,24)
  best=max(results,key=lambda q:q['perTen'])
  ans.append(dict(id=22+j,name=['凝霜','观潮','长风'][j],**best['weights'],results=dict(screen=trials,refine=play,candidates=results,selected=results.index(best),selectedWeights=best['weights'])))
  print('tier8',j+22,best['perTen'],best['meanRank'],flush=True)
 (ROOT/'g8.json').write_text(json.dumps(ans,ensure_ascii=False,indent=2))
 return ans
if __name__=='__main__':
 r7=train7();r8=train8(r7);weights(previous+r7+r8,OUT/'models.dat')
