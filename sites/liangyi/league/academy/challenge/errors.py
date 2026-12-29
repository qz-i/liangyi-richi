"""Extract only 37's played hands from the 8192-pair audit.
Impact on the score is the exact increase after removing one regret."""
from lab import *
def label(t):
 if t is None:return ''
 i=t//4
 return ('0' if t in (16,52,88) else str(i%9+1))+'mps'[i//9] if i<27 else '東南西北白發中'[i-27]
def main():
 source=Path(os.environ['B'])
 pack=source/('interim-'+json.loads((web/'results.json').read_text())['engineTag'])
 items=json.loads((source/'cases.json').read_text())['unique']
 moves=[r for r in csv.DictReader((pack/'decisions.csv').open()) if r['hand'].startswith('t37-')]
 assert len(moves)>100 and len({r['hand'] for r in moves})==12 and all(int(r['samples'])==8192 for r in moves)
 examples=[];lookup={}
 for row in csv.DictReader((pack/'options.csv').open()):
  lookup.setdefault((row['hand'],row['frame']),[]).append(row)
 for deal in sorted(set(x['hand'] for x in moves)):
  hand=[r for r in moves if r['hand']==deal]
  weight=lambda r:1+float(r['impactScore'])/100.
  total=sum(weight(r) for r in hand)
  loss=sum(float(r['adjustedLoss'])*weight(r) for r in hand)/total
  grade=lambda loss:100./(1+loss/300.)
  for r in hand:
   shift=float(r['adjustedLoss'])*weight(r)/total
   i=int(r['sampleId']);pos=items[i]
   options=lookup[(r['hand'],r['frame'])]
   best=max(options,key=lambda a:float(a['meanEV']))
   shiftGrade=grade(loss-shift)-grade(loss)
   examples.append(dict(index=i,deal=deal,frame=int(r['frame']),turn=int(r['turn']),position=pos,actual=r['actual'],best=best['action'],options=[dict(action=z['action'],mean=float(z['meanEV']))for z in options],gap=float(r['actualGap']),uncertainty=float(r['firstVsSecondSE']),loss=float(r['adjustedLoss']),weight=weight(r),contribution=shift,scoreLoss=shiftGrade,originalScore=grade(loss),path=r['replayPath']))
 examples.sort(key=lambda x:-x['scoreLoss'])
 (folder/'examples.json').write_text(json.dumps(examples,separators=(',',':')))
 with (folder/'errors.csv').open('w') as out:
  w=csv.DictWriter(out,[k for k in examples[0] if k not in ['position','options']],extrasaction='ignore');w.writeheader();w.writerows(examples)
 for e in examples[:16]:
  data=e['position']['data']
  def name(k):return ('R' if k.startswith('riichi')else '')+label(int(k.split('-')[1]))if k.startswith(('riichi','discard'))else k
  print(e['index'],e['deal'],e['turn'],' '.join(label(t) for t in data[10:10+data[9]]),name(e['actual']),'=>',name(e['best']),round(e['loss']),round(e['scoreLoss'],2))
 print(len(examples),'examples',sum(x['loss']>0 for x in examples),'nonzero')
if __name__=='__main__':main()
