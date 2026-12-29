"""Streaming reduction with cycle-level audit and exact (scaled-integer) distributions."""
from pathlib import Path
from collections import defaultdict
import csv,gzip,os,json,math
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
HOME=Path(__file__).resolve().parent
FIELDS='cycle hands wins all4 single4 three four shape shapePin shapeR shapeT shapeRT six dbl pin ryan openPin draws offers conditional state cpu'.split()
HIT='type hand winners match num seed first id0 id1 id2 id3 handSeed seat mask fu han yak points tile'.split()
OFFER='hand match num handSeed seat actor seatWind roundWind pair key turn wall remaining live hit fourSame ip declared furiten'.split()
ROLE=(1<<0)|(1<<3)|(1<<11)|(1<<13)|(1<<27)|(1<<15)
def read_table(path):
 with gzip.open(path,'rb') as f:
  while line:=f.readline():
   key,n,cols=line.decode().split()
   n=int(n);names=cols.split(',');size=n*len(names)
   mat=np.frombuffer(f.read(size*8),dtype='<i8').reshape(n,len(names))
   yield key,names,mat
def countfile(path):
 vals=path.read_text().split()
 assert len(vals)==len(FIELDS)
 return {k:float(v) if k in ('conditional','cpu') else int(v) for k,v in zip(FIELDS,vals)}
def indexed(path,cols,off,wins):
 for line in path.read_text().splitlines():
  raw=line.split()
  if raw==cols: continue
  assert len(raw)==len(cols)
  x={k:int(v) if k!='type' else v for k,v in zip(cols,raw)}
  x['hand']+=off
  if 'handSeed' in x:x['handSeed'] &= 0xffffffff
  if 'winners' in x:x['winners']+=wins
  yield x
def available(d):
 for i in range(1,2501):
  base=d/'cycles'/f'{i:04}'
  if not all(base.with_suffix(s).is_file() for s in ('.cnt','.rare.gz','.agg.gz','.hits','.offers')):return i-1
 return 2500
def interval(d):
 out=[];cur=0
 for i in sorted(int(x.stem.split('.')[0]) for x in (d/'cycles').glob('*.agg.gz')):
  if not cur or cur!=i-1:out.append([i,i])
  else:out[-1][1]=i
  cur=i
 return out
def save_tsv(path,head,rows):
 with path.open('w',encoding='utf8') as f:
  print(' '.join(head),file=f)
  for r in rows: print(' '.join(str(r[k]) for k in head),file=f)
def cycles(d,end):
 hands=wins=0
 for i in range(1,end+1):
  stem=d/'cycles'/f'{i:04d}'
  c=countfile(stem.with_suffix('.cnt'))
  assert c['cycle']==i and c['state']==(24012026+i*10626*14*0x6D2B79F5)%2**32
  local=stem.with_suffix('.local').exists()
  start=hands if local else 0;wstart=wins if local else 0
  hits=list(indexed(stem.with_suffix('.hits'),HIT,start,wstart))
  offs=list(indexed(stem.with_suffix('.offers'),OFFER,start,wstart))
  for item in hits+offs:
   assert hands<item['hand']<=hands+c['hands']
   assert (i-1)*106260<item['match']<=i*106260
   item['cycle']=i
  assert all(wins<k['winners']<=wins+c['wins'] for k in hits)
  assert len(hits)==c['shape']+c['four']
  assert c['six']==sum(h['type']=='six' for h in hits)
  assert c['four']==sum(h['type']=='four' for h in hits)
  assert c['offers']==len(offs)
  assert abs(c['conditional']-sum(z['remaining']/(z['wall']+13) for z in offs))<1e-9
  assert [(z['hand'],z['seat'],z['handSeed'],z['key']) for z in offs if z['hit']]==[(h['hand'],h['seat'],h['handSeed'],h['tile']//4) for h in hits if h['type']=='six']
  for z in offs:assert 0<=z['hit']<=z['live']<=z['remaining']<=3 and z['pair'] not in (z['roundWind'],z['seatWind'])
  c['lastHand']=hands+c['hands'];c['lastWin']=wins+c['wins'];c['candidateHands']=len(set(z['hand'] for z in offs))
  c['liveExpectation']=sum(z['live']/z['wall'] for z in offs)
  yield c,hits,offs
  hands=c['lastHand'];wins=c['lastWin']
def verify_prefix(counts,hits):
 original=HOME.parent/'fixtures'
 pilot=original/'run.log'
 lines=[s.split() for s in pilot.read_text().splitlines() if s.startswith(('initial ','cycle '))]
 assert len(lines)==35
 acc=[0]*16
 for i,c in enumerate(counts[:35]):
  acc=[x+c[k] for x,k in zip(acc,FIELDS[1:17])]
  assert list(map(int,lines[i][2:18]))==acc,(i,acc,lines[i])
 if not counts:return {}
 N=counts[-1]['lastHand'];limit=min(43809502,N)
 ref=[x for x in indexed(original/'hits.tsv',HIT,0,0) if x['hand']<=limit]
 keyed={(r['hand'],r['seat']):r for r in hits}
 for z in ref:
  a=keyed[(z['hand'],z['seat'])]
  assert all(a[k]==z[k] for k in HIT if k!='type'),(a,z)
 if N>=43809502:
  assert any(x['type']=='six' and x['hand']==43809502 and x['match']==3814602 and x['num']==3 and x['winners']==33893969 and x['handSeed']==280217351 for x in hits)
  assert len(ref)==43
  assert sum(x['type']=='six' and x['hand']<=43809502 for x in hits)==1
  assert sum(x['type']=='four' and x['hand']<=43809502 for x in hits)==6
  assert sum(x['type']!='four' and x['hand']<=43809502 for x in hits)==139
 return {'rounds':min(len(counts),35),'records':len(ref),'through':limit,'verified':N>=43809502}
class Mass:
 def __init__(self,d,end):
  self.root=d;self.end=end;self.a={};self.header={};self.rounds=[];self.hits=[];self.offers=[];self.per=[];self.byPlayer=[];self.rows=[]
  self.hist=np.zeros((48,300001),np.int64)
  self.prefix=None
  for c,hits,offers in cycles(d,end):
   self.rounds.append(c);self.hits.extend(hits);self.offers.extend(offers)
   i=c['cycle'];base=d/'cycles'/f'{i:04d}.agg.gz'
   for name,columns,values in read_table(base):
    if name=='hist':
     j=values[:,0]+24*values[:,1]
     div=np.where(values[:,1]==0,1,1000)
     assert not np.any(values[:,2]%div)
     k=values[:,2]//div+150000
     assert k.min()>=0 and k.max()<self.hist.shape[1]
     self.hist[j,k]+=values[:,3]
     continue
    if name not in self.a:
     self.a[name]=np.zeros_like(values);self.header[name]=columns
    if name=='streak':np.maximum(self.a[name],values,out=self.a[name])
    else:self.a[name]+=values
    if name=='roles':
     entry=values[:,0]
     assert [int(entry[k]) for k in (39,40,13,15,49)]==[c[k] for k in ('three','four','pin','ryan','openPin')]
     self.per.append(entry.copy())
    elif name=='total':
     row=dict(zip(columns,map(int,values[0])));self.rows.append(row)
     assert [row[k] for k in ('hands','wins','exhaustive','own4','table4','seenSix','seenFour','seenThree','seenThreePin')]==[c[k] for k in ('hands','wins','draws','single4','all4','six','four','shape','shapePin')]
     assert row['hands']==row['exhaustive']+row['single']+row['duo']+row['triple']
     assert row['wins']==row['single']+2*row['duo']+3*row['triple']
    elif name=='results':self.byPlayer.append(values[:,1].copy())
  self.prefix=verify_prefix(self.rounds,self.hits)
  self.per=np.stack(self.per);self.byPlayer=np.stack(self.byPlayer)
  self.total=self.row('total',0)
  self.audit()
 def row(self,k,i):
  return dict(zip(self.header[k],map(int,self.a[k][i])))
 def all(self,k):
  return [dict(zip(self.header[k],map(int,row))) for row in self.a[k]]
 def series(self,k,col):
  return self.a[k][:,self.header[k].index(col)]
 def audit(self):
  o=self.total;N=o['hands'];K=o['wins'];M=self.end*106260
  assert (N,K)==(self.rounds[-1]['lastHand'],self.rounds[-1]['lastWin'])
  assert o['starts']==8*M and o['starts']+o['repeat']==N
  for k,n in [('player',4*N),('results',4*M),('limits',K),('fu',K-o['natural']),('han',K-o['natural']),('payment',K),('style',K),('offered',K),('rivals',K),('riWhole',N),('kans',K),('waitType',K),('turns',K),('riTurn',o['ri'])]:
   assert self.a[k][:,0].sum()==n,(k,n,self.a[k][:,0].sum())
  for field in ['pt120','end120']:assert self.series('results',field).sum()==0
  assert (self.series('results','matches')==17710*self.end).all()
  assert (self.hist.sum(axis=1)==17710*self.end).all()
  assert self.series('results','champ12').sum()==10626*self.end*12
  assert self.series('player','points').sum()==o['points']
  assert self.series('player','won').sum()==K
  assert self.series('player','starts').sum()==M*8
  assert self.series('player','dealer').sum()==N
  assert self.series('player','six').sum()==o['seenSix']
  assert self.series('player','four').sum()==o['seenFour']
  assert np.array_equal(self.a['specific'].reshape((55,24,-1)).sum(axis=1),self.a['roles'])
  assert np.array_equal(self.a['opponents'].reshape((55,4,-1)).sum(axis=1),self.a['roles'])
  assert np.array_equal(np.diag(self.a['pairings'][:,0].reshape(55,55)),self.a['roles'][:,0])
  assert self.a['groups'][:,:4].sum()==0 and self.a['groups'][:,4:8].sum()==0
  assert int(self.a['groups'][:,8:].sum())==10626*12*self.end
 def dist_summary(self,idx):
  arr=self.hist[idx];sel=np.flatnonzero(arr)
  hist=arr[sel];values=(sel-150000)/(120 if idx<24 else .12)
  count=int(hist.sum());mean=np.average(values,weights=hist)
  dev=math.sqrt(np.average((values-mean)**2,weights=hist));cum=np.cumsum(hist)
  def v(p):
   k=(count-1)*p;l=math.floor(k);r=math.ceil(k)
   a=values[np.searchsorted(cum,l+1)];b=values[np.searchsorted(cum,r+1)]
   return float(a+(k-l)*(b-a))
  return [round(float(q),4) for q in [mean,dev,*[v(p) for p in (0,.1,.25,.5,.75,.9,1)]]]
if __name__=='__main__':
 import sys
 d=Path(sys.argv[1]);end=int(sys.argv[2]) if len(sys.argv)>2 else available(d)
 z=Mass(d,end)
 print('audited',end,z.prefix)
 print(z.total)
 print('P01 PT',z.dist_summary(0))
