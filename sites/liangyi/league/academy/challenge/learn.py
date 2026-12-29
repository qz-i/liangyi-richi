"""Train on synthetic examples only, with a blocked validation split.
Separate splits are held out for full matches and never read here."""
from lab import *
os.environ.update(OMP_NUM_THREADS=os.environ.get('THREADS','1'),OPENBLAS_NUM_THREADS='1',MKL_NUM_THREADS='1')
sys.path.insert(0,str(folder.parent/'ml'))
import lightgbm as lgb
import numpy as np
tmp=Path(os.environ.get('TRAIN_SPACE','/dev/shm/liangyi13'))
def saveModel(model,name):
 # Runtime uses a compact integer lookup table, leaves quantised to 1e-5.
 roots=[];nodes=[]
 def tree(t):
  n=len(nodes);nodes.append(None)
  if 'leaf_value' in t:
   nodes[n]=(255,0,0,0,round(t['leaf_value']*100000))
  else:
   assert t['decision_type']=='<='
   k=t['split_feature'];b=math.floor(t['threshold'])
   assert 0<=k<255 and 0<=b<255
   l=tree(t['left_child']);r=tree(t['right_child'])
   assert n<l<r<n+256
   nodes[n]=(k,b,l-n,r-n,0)
  return n
 for t in model.dump_model()['tree_info']:roots.append(tree(t['tree_structure']))
 with open(folder/(name+'.tree'),'w')as f:
  print(len(roots),len(nodes),file=f);print(*roots,file=f)
  for r in nodes:print(*r,file=f)
 model.save_model(str(folder/(name+'.txt')))
def fit(name,x,y,rows,valid,goal='regression',iterations=155,width=37,rate=.1,minleaf=1350,weights=None,extra=None):
 print(name,x.shape,'n',len(rows),len(valid),flush=True)
 nt=int(os.environ.get('THREADS','1'))
 opts=dict(objective=goal,seed=691101,num_threads=nt,deterministic=True,force_col_wise=True,
  num_leaves=width,max_depth=8,learning_rate=rate,min_data_in_leaf=minleaf,lambda_l2=320 if goal=='regression' else 2,
  feature_fraction=.9,metric='rmse' if goal=='regression' else goal,max_bin=63,verbosity=-1,feature_pre_filter=False,bin_construct_sample_cnt=260000)
 if extra:opts.update(extra)
 a=lgb.Dataset(np.ascontiguousarray(x[rows]),label=y[rows],params=opts,weight=None if weights is None else weights[rows])
 v=lgb.Dataset(np.ascontiguousarray(x[valid]),label=y[valid],reference=a)
 a.construct();v.construct()
 m=lgb.train(opts,a,num_boost_round=iterations,valid_sets=[v],callbacks=[lgb.log_evaluation(20),lgb.early_stopping(16)])
 saveModel(m,name)
 yh=m.predict(x[valid],num_threads=nt)
 print('validation',name,m.best_iteration,m.best_score['valid_0'],'means',float(np.mean(y[valid])),float(yh.mean()),'std',float(yh.std()),flush=True)
 return yh
def risk():
 z=np.memmap(tmp/'risk.bin',dtype=np.dtype([('x','u1',80),('pay','<i4')]),mode='r')
 n=len(z);x=z['x'];y=np.minimum(z['pay'],32000).astype('float32')/6000
 # A held-out tail with an intervening gap > one typical hanchan.
 v=int(n*.93);train=np.arange(v-16384,dtype=np.int32);valid=np.arange(v,n,dtype=np.int32)
 pred=fit('risk',x,y,train,valid,'poisson',142,38,.133,1750)
 lines=[]
 for mode in range(3):
  mask=(x[valid,0]==mode);a=pred[mask];b=y[valid][mask]
  r=dict(mode=mode,n=int(mask.sum()),expected=round(6000*float(a.mean()),3),paid=round(6000*float(b.mean()),3),hit=round(float((b>0).mean()),6))
  lines.append(r);print(r,flush=True)
 (folder/'risk-check.json').write_text(json.dumps(lines))
if __name__=='__main__':risk()
