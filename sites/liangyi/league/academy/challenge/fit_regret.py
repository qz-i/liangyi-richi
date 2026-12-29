from learn import *
def pairs(which,name='paired'):
 raw=np.dtype([('x','u1',252),('delta','<i4'),('relative','<i4')])
 paths=[tmp/(a+'.bin') for a in which.split(',')]
 z=[np.memmap(p,dtype=raw,mode='r')for p in paths]
 z=z[0] if len(z)==1 else np.concatenate(z)
 n=len(z);test=int(n*.9);train=np.arange(test-1024,dtype='int32');valid=np.arange(test,n,dtype='int32')
 # Absolute terminal gain is the label. No selection score is added, nor
 # is the apparent winner of a single noisy comparison a classification.
 y=np.clip(z['delta'],-28000,28000).astype('float32')*.001
 x=z['x']
 prediction=fit(name,x,y,train,valid,'regression',174,35,.102,1250,extra=dict(lambda_l2=900))
 report=[]
 # Direction is random in the dataset. To measure the benefit of replacing
 # a move, recover the old ordering from the two pre-adjustment merits.
 # The diagnostic intentionally excludes ties caused by quantisation.
 tv=[0,1,2,3,4,6,7,8,10,11,12,14,16,17,19,22,24,25,34,40,42,45,49,50,54,55,57,60,61,62,64,65,66,67,68,69,71,76,77,81,109,113,125,126,127,130,132,134,135,137,138,143,145,148,149,153,164,182,188,194,204,205,206,207,209,210,212,215,216,223,224,232,233,234]
 k=tv.index(210)*2;v=x[valid]
 sign=np.sign(v[:,k].astype('int16')-v[:,k+1]);adv=sign*prediction;actual=z['delta'][valid]*sign.astype('int32')
 for points in [0,25,50,100,200,400]:
  take=adv>points/1000
  if not take.any(): continue
  real=actual[take];r=dict(threshold=points,n=int(len(real)),mean=float(real.mean()),se=float(real.std()/len(real)**.5),pred=float(adv[take].mean()*1000))
  report.append(r);print(r,flush=True)
 (folder/(name+'-check.json')).write_text(json.dumps(dict(train=len(train),test=len(valid),moves=report),indent=1))
if __name__=='__main__':pairs(*sys.argv[1:])
