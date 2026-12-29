from native14 import *
def patch(out,cmd):
 f=(here/'contest.cpp').read_text().replace('#include "audit-game.hpp"','#define REVIEW_VECTOR\n#include "lanes14.hpp"\n#include "audit-game.hpp"')
 (out/'driver.cpp').write_text(f);cmd[-3]=str(out/'driver.cpp')
def bench():
 from parallel14 import Arena,get,folder
 import csv,time,random
 rows=get(folder/'metrics/check14/schedule.json')[:300]
 ms=get(folder/'metrics/check14/0.json')['model']
 traces=set()
 for tag in ('','v1','v2','v2','v1',''):
  with Arena('contest'+tag+'.exe') as a:
   a.add(8,ms);a.play(rows[:3]);t=time.perf_counter()
   p=folder/f'trace-{tag}.csv'
   q=a.play(rows,p);dur=time.perf_counter()-t
   traces.add(digest(p))
   print('bench',tag,round(dur,4),round(len(rows)/dur,1),q['rank'],len(traces),flush=True)
   assert len(traces)==1
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
if __name__=='__main__':
 if len(sys.argv)>1:
  i=sys.argv[1];make('contest','v'+i,['-DTREE_LANES='+i],patch)
 else:bench()
