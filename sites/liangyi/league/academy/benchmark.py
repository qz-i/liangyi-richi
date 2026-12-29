"""Common opening and fixed-opponent test. Every number is evaluated at the
same seats, one separate game at a time. No part enters the optimizer."""
from train import Arena,BUILD,D,assign,read
from pathlib import Path
import sys,os,json,argparse,csv,struct,shutil
N=200
HANDS=12
PREFIX=0x38de4102
ROOT=Path(__file__).resolve().parent
OUTPUT=BUILD/'common'
OUTPUT.mkdir(exist_ok=True)
def decode(directory,full=False):
 # These are the packed structures in league/records.hpp.
 header=struct.Struct('<IIIH4B13B')
 player=struct.Struct('<ii22B')
 hit=struct.Struct('<QIii16B')
 buf=(directory/'hands.bin').read_bytes()
 stream=(directory/'events.bin').read_bytes()
 wins=(directory/'wins.bin').read_bytes()
 stride=header.size+player.size*4
 assert len(buf)%stride==0 and len(wins)%hit.size==0
 ps=0;lst=[]
 for off in range(0,len(buf),stride):
  match,seed,offset,size,*bs=header.unpack_from(buf,off)
  ids=bs[:4];num,rd,dealer,h,pot,left,nw,frm,repeat,kan,stays,show,under=bs[4:]
  if full or num==1:
   i=match%4
   rows=[player.unpack_from(buf,off+header.size+k*player.size) for k in range(4)]
   awarded=[]
   for k in range(nw):
    flags,ref,pts,base,who,by,tile,turn,fu,raw,han,plus,yak,*rest=hit.unpack_from(wins,(ps+k)*hit.size)
    awarded.append([who,fu,han,plus,base,yak,tile])
   lst.append(dict(idx=len(lst),seat=i,seed=seed,d=dealer,rd=rd,h=h,pot=pot,ids=ids,
     before=[r[0] for r in rows],delta=[r[1] for r in rows],
     actions=list(stream[offset:offset+size]),awarded=awarded))
  ps+=nw
 assert ps*hit.size==len(wins) and (full or len(lst)==HANDS)
 return lst
def bench(begin,end):
 arena=Arena()
 for i in range(begin,end+1):
  if i>24 and not (D/f'{i}.json').exists():break
  path=OUTPUT/f'{i}.json'
  if path.exists():continue
  assign(arena,i)
  ids=[i,22,23,24]
  stats=arena.duel(ids,PREFIX,N,trace=OUTPUT/f'{i}.csv')
  raw=OUTPUT/'raw';raw.mkdir(exist_ok=True)
  arena.duel(ids,PREFIX,HANDS,records=raw)
  samples=decode(raw)
  with open(OUTPUT/f'{i}.csv') as f:
   for sample,row in zip(samples,csv.DictReader(f)):
    assert sample['seed']==int(row['seed']) and sample['ids'][sample['seat']]==i
  print(i,stats['first'],stats['pt'],len(samples),flush=True)
  path.write_text(json.dumps(dict(id=i,**stats,samples=samples),separators=(',',':')))
 arena.close()
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--start',type=int,default=1);p.add_argument('--end',type=int,default=37);a=p.parse_args()
 bench(a.start,a.end)
