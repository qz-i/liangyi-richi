"""Paired development matches, on distinct wall streams.
Every evaluation here is marked as development, never an independent audit.
"""
from generalize import *
from concurrent.futures import ProcessPoolExecutor
from hashlib import sha256
U=BUILD/'coach';U.mkdir(exist_ok=True)
def model(base=None,revision=5,**values):
 m=deepcopy(base if base is not None else get('practice.json'))
 m['id']=37;m['parent']=34;m['revision']=revision
 if base is None:m['tweak']=[[0.]*len(K) for _ in range(48)]
 for k,v in values.items():m['v'][K.index(k)]=v
 return m
def encode(m):return sha256(json.dumps(m,sort_keys=True).encode()).hexdigest()[:12]
def actor():
 a=Arena()
 for who in IDS[1:]:assign(a,who)
 return a
def fight(vars):
 a=actor();r=[]
 for key,m,seed,n in vars:
  a.add(m);score=a.duel(IDS,seed,n)
  print(key,encode(m),n,score['first'],round(100*score['first']/n,2),'%',round(score['pt'],2),'pt',int(score['net']),'net',flush=True)
  r.append(dict(key=key,seed=seed,count=n,model=m,**score))
 a.close();return r
def evaluate(name,items,seed,n,threads=2):
 out=U/(name+'.json')
 if out.exists():
  history=json.loads(out.read_text())
  if all(i['seed']==seed and i['count']==n and i['model']==items[i['key']] for i in history) and len(history)==len(items):
   return history
 groups=[(key,m,seed,n) for key,m in items.items()]
 if threads==1:res=fight(groups)
 else:
  with ProcessPoolExecutor(threads) as pool:
   res=sum(pool.map(fight,[groups[j::threads]for j in range(threads)]),[])
 out.write_text(json.dumps(res,separators=(',',':')))
 return res
if __name__=='__main__':
 variants={'raw':get('practice.json'),'calibrated':model()}
 for i,(r,f,v) in enumerate([(9,12,.8),(14,9,1.2),(12,7,1.65),(17,14,1.4),(7,17,.42),(12,19,.75),(7,9,.85),(4.5,6,.8),(10,7,2),(21,14,.85)]):
  variants['guard'+str(i)]=model(risk=r,fold=f,visible=v)
 evaluate('guard',variants,2800458164,4500)
