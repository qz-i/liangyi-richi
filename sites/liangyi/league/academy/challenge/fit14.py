"""Fit a shrinkage series to matched game deltas. Hold out same games as value net."""
from fit_basis import *
from parallel14 import save
import concurrent.futures as cf
def paths(name,end):
 p=[folder/'raw'/name/f'{i:06d}.bin' for i in range(0,end,500)]
 held=[x for x in p if int(x.stem)//2000%8==4]
 train=[x for x in p if x not in held]
 return train,held
def run14(name,data,n):
 t=time.perf_counter()
 train,va=paths(data,n)
 with cf.ThreadPoolExecutor(3)as pool:parts=list(pool.map(fit,[train[i::3]for i in range(3)]))
 xx,xy,rows=map(sum,zip(*parts))
 print('n',rows,'valid',len(va),flush=True)
 out=folder/'fitted'/name;out.mkdir(exist_ok=True,parents=True)
 weights=[];names=[]
 for label,reg,blend in [('r1',3,.0),('r2',1.,.0),('r3',.28,0.),('r4',.08,0.),('r5',.025,.0),('r6',.008,0.),('r7',.08,.4),('r8',.08,.18)]:
  v=np.linalg.solve(xx+(4200**2*reg)*np.identity(dim),xy[:,:3])
  c=(v[:,0]*.83+v[:,1]*.17)*(1-blend)+v[:,2]*blend
  weights.append(np.r_[c,1.]);names.append(label)
  np.savetxt(out/(label+'.linear'),c,fmt='%.12g')
 names.extend(['prior','pilot']);weights.append(np.r_[np.zeros(dim),1.])
 metrics=evaluate(va,np.stack(weights,axis=1).astype('f'))
 report=dict(training=rows,train=[p.name for p in train],holdout=[p.name for p in va],
    dataset=data,metrics=dict(zip(names,metrics)),basis=hashlib.sha256((folder/'basis.so').read_bytes()).hexdigest())
 save(out/'check.json',report)
 for k,r in report['metrics'].items():
  print(k,round(r['reducedMSE']),*[r[str(a)]['perOpportunity'] for a in [0,50,125,250]],flush=True)
 print('s',round(time.perf_counter()-t,2),flush=True)
if __name__=='__main__':run14(sys.argv[1],sys.argv[2],int(sys.argv[3]))
