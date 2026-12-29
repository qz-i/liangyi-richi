"""Recreate original trajectory files from the existing training fixture."""
import os,sys,hashlib,time,json,concurrent.futures as cf,shutil
from lab import Arena,folder,Path
prev=Path(os.environ['PREV'])
def lane(part):
 data=folder/'raw'/name
 with Arena('corpus.exe') as a:
  for i in range(part*size,len(rows),lanes*size):
   p=data/f'{i:06d}'
   if (p/'done.json').exists():continue
   tmp=data/f'work-{i:06d}';src=tmp/'play.raw'
   src.mkdir(parents=True,exist_ok=True)
   block=rows[i:i+size]
   result=a.play(block,tmp/'play')
   assert (src/'hands.bin').stat().st_size==result['hands']*151
   files={u.name:hashlib.sha256(u.read_bytes()).hexdigest()for u in src.glob('*.bin')}
   meta=dict(n=len(block),start=i,files=files,result=result)
   old=prev/'corpora'/name/f'{i:06d}.json'
   if old.exists():
    before=json.loads(old.read_text())
    if meta!=before:
     print('parity failure',i,before,meta,flush=True)
     raise ValueError(i)
   (tmp/'done.json').write_text(json.dumps(meta))
   (root/f'{i:06d}.json').write_text(json.dumps(meta))
   tmp.rename(p)
   print(i,result['hands'],round(time.monotonic()-start,2),old.exists(),flush=True)
if __name__=='__main__':
 start=time.monotonic();name='golden';size=500;lanes=int(sys.argv[1])
 root=folder/'corpora'/name
 rows=json.loads((root/'plan.json').read_text())['matches']
 with cf.ThreadPoolExecutor(lanes) as ex:list(ex.map(lane,range(lanes)))
