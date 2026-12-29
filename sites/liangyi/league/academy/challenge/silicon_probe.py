"""Measure real inference on the previous outcome network against CPU fp32."""
import os,time
from future import *
import openvino as ov
from openvino import opset13 as op
import pyopencl as cl
import psutil
r=Path(os.environ['PREV'])/'networks/pilot/policy.net'
with r.open('rb') as fd:
 assert fd.read(8)==b'LYROAD01'
 assert struct.unpack('<4I',fd.read(16))==tuple(sizes)
 def get(*size):return np.fromfile(fd,'f',count=int(np.prod(size))).reshape(size)
 mean=get(224); scale=get(224); params=[]
 for i,j in zip(sizes,sizes[1:]):params.extend([get(i,j),get(j)])
 for p in params:assert np.isfinite(p).all()
ctx=cl.Context([cl.get_platforms()[0].get_devices()[0]])
q=cl.CommandQueue(ctx,properties=cl.command_queue_properties.PROFILING_ENABLE)
print('cl',ctx.devices[0].name,ctx.devices[0].driver_version)
core=ov.Core()
print('ov',ov.__version__,core.available_devices)
for dev in ['NPU','GPU','CPU']:
 try:
  batch=1024
  x=op.parameter([batch,224],np.float32)
  a=x
  for i in (0,2,4):
   a=op.add(op.matmul(a,params[i],False,False),params[i+1])
   if i!=4:a=op.prelu(a,np.array([.0625],'f'))
  model=ov.Model([a],[x])
  t=time.perf_counter()
  compiled=core.compile_model(model,dev,{'INFERENCE_NUM_THREADS':3} if dev=='CPU' else {})
  req=compiled.create_infer_request()
  inp=np.random.default_rng(433).normal(size=(batch,224)).astype('f')
  res=req.infer([inp])[0].copy()
  dt=time.perf_counter()-t;t=time.perf_counter()
  for _ in range(100):req.infer([inp],share_inputs=True,share_outputs=True)
  speed=batch*100/(time.perf_counter()-t)
  ref=forward(inp,params,np.zeros(224,'f'),np.ones(224,'f'))[-1]
  print(dev,'seconds',round(dt,2),'rows/sec',round(speed),'abs',float(abs(ref-res).mean()),'max',float(abs(ref-res).max()))
 except Exception as e:print(dev,repr(e))
