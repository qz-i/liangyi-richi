from learn import *
def post(file='states.bin',name='value'):
 dtype=np.dtype([('x','u1',204),('y','<i4'),('won','u1'),('deal','u1'),('draw','u1'),('ready','u1')])
 assert dtype.itemsize==212
 z=np.memmap(tmp/file,dtype=dtype,mode='r')
 # Select disjoint games by contiguous regions, with a guard band between.
 n=len(z);v=int(n*.94);train=np.arange(v-4096,dtype='int32');valid=np.arange(v,n,dtype='int32')
 y=np.clip(z['y'],-28000,36000).astype('float32')*.001
 pred=fit(name,z['x'],y,train,valid,'regression',211,43,.101,1050,extra=dict(lambda_l2=460))
 summary=[]
 for i in range(6):
  mask=z['x'][valid,0]==i
  if not mask.any():continue
  sel=valid[mask]
  row=dict(st=i,n=len(sel),mean=float(y[sel].mean()*1000),pred=float(pred[mask].mean()*1000),rmse=float(np.sqrt(np.mean(np.square(pred[mask]-y[sel])))*1000))
  summary.append(row);print(row,flush=True)
 (folder/(name+'-check.json')).write_text(json.dumps(summary))
if __name__=='__main__':post(*sys.argv[1:])
