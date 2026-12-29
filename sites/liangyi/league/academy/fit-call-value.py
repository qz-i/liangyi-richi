"""Fit the expected value of taking an eligible chi/pon versus passing.
Counterfactual results are training targets, never inference features.
"""
import os,sys,json,argparse,importlib
os.environ.update(OMP_NUM_THREADS='2',OPENBLAS_NUM_THREADS='1',MKL_NUM_THREADS='1')
import numpy as np,lightgbm as lgb
from runner import BUILD
export=importlib.import_module('fit-value').export
dtype=np.dtype([('x','u1',208),('y','<i4'),('lead','<i4'),('original','<i4')])
def gain(rows):return np.clip(.78*rows['y']+.15*rows['lead'],-23500,23500).astype('float32')
def fit(path):
 d=np.memmap(path,dtype=dtype,mode='r')
 i=int(len(d)*.87);a=d[:i];b=d[i+2048:]
 print('observations',len(d),'fit',len(a),'validation',len(b),'actual rate',round(d['original'].mean(),4),flush=True)
 params=dict(objective='regression',seed=219851,num_threads=2,deterministic=True,force_col_wise=True,
   num_leaves=27,max_depth=7,learning_rate=.093,min_data_in_leaf=1730,lambda_l2=1280,feature_fraction=.84,
   metric='rmse',max_bin=96,verbosity=-1,feature_pre_filter=False,bin_construct_sample_cnt=230000)
 x=np.ascontiguousarray(a['x']);val=np.ascontiguousarray(b['x'])
 training=lgb.Dataset(x,label=gain(a),params=params,free_raw_data=True)
 validation=lgb.Dataset(val,label=gain(b),reference=training)
 training.construct();del x
 m=lgb.train(params,training,num_boost_round=165,valid_sets=[validation],callbacks=[lgb.log_evaluation(12),lgb.early_stopping(18)])
 m.save_model(str(BUILD/'call_model.txt'));export(m,BUILD/'call-table.hpp','call')
 pred=m.predict(val)
 report=dict(n=len(a),validation=len(b),score=m.best_score['valid_0']['rmse'],trees=m.best_iteration,mean=float(gain(b).mean()),proposed=float(b['original'].mean()),groups=[])
 for cutoff in [-260,-150,-75,0,75,150,260]:
  take=pred>cutoff
  diff=b['y']*(take.astype('int32')-b['original'])
  g=dict(threshold=cutoff,changed=int((take!=b['original']).sum()),call=float(take.mean()),mean=float(diff.mean()),se=float(diff.std()/np.sqrt(len(b))))
  report['groups'].append(g);print(g,flush=True)
 (BUILD/'call-fit.json').write_text(json.dumps(report))
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--source',default=str(BUILD/'call-labels.bin'))
 fit(p.parse_args().source)
