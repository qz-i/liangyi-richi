"""Write the complete, unrounded model consumed by the browser."""
from train import *
def modelPayload(id):
 model=read(id)['model']
 parent=model['parent']
 while parent>24:parent=read(parent)['model']['parent']
 original=list(map(float,(BUILD/'ancestors.dat').read_text().splitlines()[parent-1].split()[1:]))
 row=dict(id=id,ancestor=parent,revision=model.get("revision",(id-25)//3),weights=original+model['v']+sum(expanded(model),[]))
 if id==37 and row['revision']>=5:
  # Stage 7 shares the same ancestor and zero context tweaks. Store
  # only the varying global knobs and revision for each challenger.
  with open(D/'37-search.csv') as f:
   candidates=[x for x in csv.DictReader(f) if int(x['stage'])==7]
  candidates.sort(key=lambda x:(-int(x['first']),-float(x['pt']),int(x['no'])))
  assert len(candidates)>=8 and not any(row['weights'][47:])
  row['pool']=[dict(no=int(x['no']),digest=x['digest'],revision=int(x['revision']),first=int(x['first']),pt=float(x['pt']),v=[json.loads(x[k]) for k in K]) for x in candidates[:8]]
  assert row['pool'][0]['v']==model['v']
 return row
if __name__=='__main__':
 print(json.dumps(modelPayload(int(sys.argv[1])),separators=(',',':')))
