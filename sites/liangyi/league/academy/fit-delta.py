"""Learn paired point differences, without the luck of the shared deal."""
from pathlib import Path
import os,sys,json,argparse,importlib
os.environ.update(OMP_NUM_THREADS='2',OPENBLAS_NUM_THREADS='1',MKL_NUM_THREADS='1')
import numpy as np
import lightgbm as lgb
from runner import BUILD
export=importlib.import_module('fit-value').export
# Keep absolute levels of the two alternatives only for the strongest
# contextual features. All 128 differences are available in either direction.
observed=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,16,17,19,22,23,24,25,34,36,37,40,42,45,49,50,54,55,61,64,65,66,67,68,71,76,77,78,88,89,90,91,94,95,97,112,117,118,119,120,121,122]
pair=np.dtype([('a','u1',128),('b','u1',128),('y','<i4'),('lead','<i4')])
def features(rows,orientation):
 x=np.empty((len(rows),128+2*len(observed)),dtype='u1')
 for i in range(0,len(rows),32768):
  sel=slice(i,i+32768)
  d=rows[sel];m=orientation[sel,None]
  a=np.where(m,d['a'],d['b']);b=np.where(m,d['b'],d['a'])
  x[sel,:128]=np.clip(b.astype('int16')-a+128,0,255)
  x[sel,128:128+len(observed)]=a[:,observed];x[sel,128+len(observed):]=b[:,observed]
 return x
def fit(path):
 allrows=np.memmap(path,dtype=pair,mode='r')
 boundary=int(len(allrows)*.9)
 rows=allrows[:boundary];val=allrows[boundary+4096:]
 print('paired rows',len(allrows),'train',len(rows),'held',len(val),flush=True)
 # Randomizing the orientation prevents the learner from assigning a
 # bonus to the side which happened to have been picked by the teacher.
 forward=np.random.default_rng(7342108).integers(0,2,len(rows),dtype='u1').astype(bool)
 values=lambda r:np.clip(.79*r['y']+.15*r['lead'],-20000,20000).astype('float32')
 y=values(rows);y[~forward]*=-1
 params=dict(objective='regression',seed=892971,num_threads=2,deterministic=True,force_col_wise=True,
  num_leaves=30,max_depth=7,learning_rate=.092,min_data_in_leaf=2350,lambda_l2=1650,feature_fraction=.87,
  metric='rmse',max_bin=88,verbosity=-1,feature_pre_filter=False,bin_construct_sample_cnt=340000)
 if len(rows)<200000:params.update(min_data_in_leaf=600,lambda_l2=380)
 x=features(rows,forward)
 vx=features(val,np.ones(len(val),dtype=bool));vr=features(val,np.zeros(len(val),dtype=bool))
 vy=values(val)
 train=lgb.Dataset(x,label=y,params=params,free_raw_data=True)
 valid=lgb.Dataset(np.r_[vx,vr],label=np.r_[vy,-vy],reference=train)
 train.construct();del x
 m=lgb.train(params,train,num_boost_round=145,valid_sets=[valid],callbacks=[lgb.log_evaluation(10),lgb.early_stopping(16)])
 m.save_model(str(BUILD/'delta_model.txt'))
 out=BUILD/'delta-table.hpp'
 export(m,out,'delta')
 with out.open('a') as f:
  f.write('inline static constexpr B deltaVisible[]={'+','.join(map(str,observed))+'};\n')
 pred=(m.predict(vx)-m.predict(vr))*.5
 report=dict(n=len(rows),validation=len(val),trees=m.best_iteration,score=m.best_score['valid_0']['rmse'],groups=[])
 for scale in [0,40,90,150,220,360]:
  mask=pred>scale
  if not np.any(mask):continue
  diff=val['y'][mask]
  g=dict(minGain=scale,n=int(mask.sum()),fraction=float(mask.mean()),mean=float(diff.mean()),se=float(diff.std()/np.sqrt(len(diff))),overall=float(diff.sum()/len(val)))
  print(g,flush=True);report['groups'].append(g)
 print('sd',float(vy.std()),'pred std',pred.std(),flush=True)
 (BUILD/'delta-fit.json').write_text(json.dumps(report))
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--source',default=str(BUILD/'pairs.bin'))
 fit(p.parse_args().source)
