"""Regularised value differences. Estimate residuals on actual matched
counterfactuals, keeping every validation hanchan wholly out of fitting."""
from comparison import *
import ctypes,hashlib,argparse,time
from numpy.ctypeslib import ndpointer
api=ctypes.CDLL(str(folder/'basis.so'))
api.basis.argtypes=[ctypes.c_int,ndpointer(dtype=np.uint8,flags='C_CONTIGUOUS'),ndpointer(dtype=np.float32,flags='C_CONTIGUOUS')]
api.basis.restype=ctypes.c_int
dim=288
def design(x):
 n=len(x)
 out=np.empty((n,2,dim+1),np.float32)
 if api.basis(n*2,np.ascontiguousarray(x),out)!=dim:raise ValueError('basis dimension')
 return out[:,1,:]-out[:,0,:]
def feature_batches(paths):
 for p in paths:
  rows=mapfile(p)
  for where in range(0,len(rows),8192):
   v=rows[where:where+8192]
   design1=design(v['x'])
   reward=(v['net'][:,1]-v['net'][:,0]).astype('f')
   yield design1[:,:dim],design1[:,-1],reward,v
def fit(paths):
 xx=np.zeros((dim,dim));xy=np.zeros((dim,4));n=0
 for x,prior,y,v in feature_batches(paths):
  # Fit the observed points, plus a bounded diagnostic target and
  # auxiliary win/deal-in terms to compare conservative rank policies.
  win=v['event']<2;deal=v['event']==2
  w=win[:,1]*1.-win[:,0];d=deal[:,1]*1.-deal[:,0]
  z=np.column_stack([y-prior,np.clip(y,-15000,15000)-prior,6500.*w-6200.*d-prior,y])
  xx+=x.T@x;xy+=x.T@z.astype('f');n+=len(x)
 return xx,xy,n
def evaluate(paths,weights):
 y,index=samples(paths)
 predictions=[];pred0=[]
 for x,prior,target,v in feature_batches(paths):
  res=x@weights[:dim]+prior[:,None]*weights[dim]
  predictions.append(res);pred0.append(v['objective'][:,1].astype('f')-v['objective'][:,0])
 pred=np.vstack(predictions);baseline=np.concatenate(pred0)
 pred=np.column_stack((pred,baseline))
 report=[]
 for r in pred.T:
  context=dict(average=float(r.mean()),rmse=float(np.sqrt(np.mean((y-r)**2))),
   reducedMSE=float(np.mean((2.*y-r)*r)),correlation=float(np.corrcoef(y,r)[0,1]))
  for k in [0,50,125,250,500]:
   take=r>k
   context[str(k)]=dict(**interval(y,index,take),predicted=round(float(r[take].mean()),2) if take.any()else 0.)
   context[str(k)]['perOpportunity']=round(float(np.mean(y*take)),2)
  report.append(context)
 return report
def run(args):
 paths=datasets(args.dataset,args.end)
 assert len(paths)>=5
 start=time.monotonic();hold=[p for p in paths if (int(p.stem)//500)%5==4]
 tr=[p for p in paths if p not in hold]
 out=folder/'fitted'/args.name;out.mkdir(exist_ok=True,parents=True)
 xx,xy,n=fit(tr)
 weights=[];names=[]
 for label,regular,blend in [('rigid',3.,.2),('balanced',1.,.15),('free',.2,.1),('weak',.045,.07),('points',.5,0.),('race',.7,.85)]:
  v=np.linalg.solve(xx+(4200**2*regular)*np.identity(dim),xy[:,:3])
  c=v[:,0]*(1-blend)+v[:,2]*blend
  weights.append(np.r_[c,1.]);names.append(label)
  np.savetxt(out/(label+'.linear'),c,fmt='%.12g')
 names.append('prior');weights.append(np.r_[np.zeros(dim),1.]);names.append('pilot')
 metrics=evaluate(hold,np.stack(weights,axis=1).astype('f'))
 report=dict(training=n,train=[p.name for p in tr],holdout=[p.name for p in hold],
    dataset=args.dataset,metrics=dict(zip(names,metrics)),basis=hashlib.sha256((folder/'basis.so').read_bytes()).hexdigest())
 (out/'check.json').write_text(json.dumps(report,indent=1))
 print(n,'training',len(hold),'validation shards',round(time.monotonic()-start,2),'s')
 for k,r in report['metrics'].items():
  print(k,round(r['reducedMSE']),round(r['correlation'],3),*[list(r[str(a)].values())[:3]+[r[str(a)]['perOpportunity']]for a in [0,125,500]],flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('name');p.add_argument('dataset');p.add_argument('end',type=int)
 run(p.parse_args())
