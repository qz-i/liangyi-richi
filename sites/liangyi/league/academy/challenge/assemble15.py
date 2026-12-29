"""Regenerate training games with a paired call collector, sharing public features."""
from assemble14 import *
def callpatch(out,cmd):
 hook(out,cmd)
 en=(out/'audit-game.hpp').read_text()
 orig=(out/'engine.hpp').read_text()
 loop=orig[orig.index('  while(true){\n   serial++;'):orig.index('  ++serial;h.kan=nkan;')]
 step='''void postOffer15(int f,int t){
  U forbidden=0;int who=call(f,t,forbidden);chosen15=-1;
  int s=who<0?(f+1)%4:who;
  int mode=who<0?0:p[s].m[p[s].nm-1].type==MINKAN?2:1,nRi=0;
  SEAT(j)nRi+=p[j].ri;
 '''+loop+' }\n'
 en=edit(en,'#include "student.hpp"',step+'#include "student.hpp"\n#include "offer15.hpp"')
 en=edit(en,' int call(int f,int t,U&ban){',' int chosen15=-1;CallOption forced15{};\n int call(int f,int t,U&ban){')
 en=edit(en,'CallOption opt=considerCalls(s,t,chi);','CallOption opt=chosen15==s?(chi==(forced15.type==CHI)?forced15:CallOption{}):considerCalls(s,t,chi);')
 (out/'audit-game.hpp').write_text(en)
 walk=(here/'walk.hpp').read_text()
 walk=edit(walk,'    continue;\n   }\n   if(kind==KAKAN','    if(g.info.left)task.offer(*this,s,t,at);\n    continue;\n   }\n   if(kind==KAKAN')
 (out/'walk15.hpp').write_text(walk)
 d=(out/'driver.cpp').read_text().replace('#include "alternative.hpp"','#include "scan_calls15.hpp"')
 (out/'driver.cpp').write_text(d)
if __name__=='__main__':make('pathroll','c15',['-DTREE_LANES=1'],callpatch)
