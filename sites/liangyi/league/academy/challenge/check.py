"""Use the original training engine as an oracle for the frozen opponents.
This also guards against accidental changes from accelerated evaluation."""
from lab import *
import tempfile
sys.path.insert(0,str(here.parent))
import runner
def run(n):
 original=runner.Arena()
 for i,p in enumerate(roster['pool']):
  original.add(dict(runner.rootModel(37+i),parent=22,v=p['v'],revision=p['revision']))
 with tempfile.TemporaryDirectory() as tmp,Arena()as student:
  for off in (0,4):
   prev=Path(tmp)/'reference.csv';new=Path(tmp)/'new.csv'
   stats=original.duel([37+off+j for j in range(4)],1992473153+off,n,trace=prev)
   rows=list(csv.DictReader(prev.open()))
   schedule=[[int(row[x])for x in ['seed','seat','dealer']]+[int(row['id'+str(j)])-37 for j in range(4)] for row in rows]
   q=student.play(schedule,new)
   for a,b in zip(rows,csv.DictReader(new.open()),strict=True):
    assert all(float(a[k])==float(b[k])for k in ['rank','pt','hands','seed','dealer','seat'])
    assert all(float(a['p'+str(i)])==float(b['points'+str(i)])for i in range(4))
   assert all(abs(q[k]-stats[k])<=1.e-7 for k in ['rank','pt','net','first','hands'])
   print(len(rows),'matches,',q['hands'],'hands, exact',flush=True)
 original.close()
if __name__=='__main__':run(int(sys.argv[1]) if len(sys.argv)>1 else 30)
