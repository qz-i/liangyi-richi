"""Build a separate training executable. Rules, money and existing players
are deliberately left in the league source, shared with the live reviewer."""
import os,sys,subprocess
from pathlib import Path
here=Path(__file__).resolve().parent
academy=here.parent
out=Path(os.environ.get("T",str(academy/'../../../outputs/academy/v13'))).resolve()
out.mkdir(exist_ok=True,parents=True)
subprocess.run([sys.executable,str(academy/'weave.py'),str(out)],check=True)
def sub(t,a,b):
 assert t.count(a)==1,a
 return t.replace(a,b)
raw=(out/'engine.hpp').read_text()
raw=sub(raw,'#include "policy.hpp"','#include "policy.hpp"\n#include "student.hpp"')
source=sys.argv[1] if len(sys.argv)>1 else "contest"
if source=='calls':
 core=(out/'engine.hpp').read_text()
 step=core[core.index('  while(true){\n   serial++;'):core.index('  ++serial;h.kan=nkan;')]
 fn="""void afterOffer(int f,int t){
  int nRi=0;SEAT(j)nRi+=p[j].ri;
  U forbidden=0;int who=call(f,t,forbidden);
  int s=who<0?(f+1)%4:who;
  int mode=who<0?0:p[s].m[p[s].nm-1].type==MINKAN?2:1;
 """+step+' }\n'
 raw=sub(raw,'#include "student.hpp"',fn+'#include "student.hpp"')
 raw=sub(raw,'  if(bank!=100000)','  closeOpenings();\n  if(bank!=100000)')
 raw=sub(raw,'CallOption opt=considerCalls(s,t,chi);','CallOption opt=offerExperiment(f,s,t,chi);')
if source in ('pairs','pathroll'):
 # The forced alternative uses the ordinary simulation loop after the
 # first move. No changes to rules or to reference players are permitted.
 core=(out/'engine.hpp').read_text()
 step=core[core.index('  while(true){\n   serial++;'):core.index('  ++serial;h.kan=nkan;')]
 step=sub(step,'if(mode!=1){','if(forcing){draw=preset;}else if(mode!=1){')
 step=sub(step,'int tile=kernel[s]?', 'int tile=forcing?forcedTile:kernel[s]?')
 step=sub(step,'   if(!dec&&mode!=1', '   if(forcing){dec=forcedRi;forcing=false;}else if(!dec&&mode!=1')
 fn='''void finishCounterfactual(int s,int preset,int forcedTile,bool forcedRi){
 int mode=preset<0?1:0,nRi=0;U forbidden=0;bool forcing=true;
 SEAT(j)nRi+=p[j].ri;
 '''+step+' }\n'
 raw=sub(raw,'#include "student.hpp"',fn+'#include "student.hpp"')
 if source=='pairs':raw=sub(raw,'  if(bank!=100000)','  finishLabels();\n  if(bank!=100000)')
if source=='collect':
 raw=sub(raw,'   noteRiver(s,tile,dec);event(s,dec?7:6,tile);','   if(!x.ri)observeCut(s,tile,dec);\n   noteRiver(s,tile,dec);event(s,dec?7:6,tile);')
 raw=sub(raw,'  if(bank!=100000)','  flushCuts();\n  if(bank!=100000)')
if source=='risk':
 raw=sub(raw,'   bool dec=false;U lastBan','   if(!x.ri)recordRisks(s);\n   bool dec=false;U lastBan')
raw=sub(raw,'  if(bank!=100000)', '  trialHand();\n  if(bank!=100000)')
# A legal pass can be useful when an inexpensive win would lock fourth.
# The default for every original player is still to accept a legal win.
raw=sub(raw,' bool ron(int from,int tile,bool rob){',' bool ron(int from,int tile,bool rob){\n   int before[4],pool=pot;SEAT(j)before[j]=score0[j];')
raw=raw.replace('if(sc.base){settle(s,from,tile,sc);','if(sc.base&&acceptWin(s,from,tile,rob?3:1,before,pool)){settle(s,from,tile,sc);')
raw=raw.replace('h.s[s].noYaku++;','if(sc.base)h.s[s].miss++;else h.s[s].noYaku++;')
raw=raw.replace('    r.noYaku++;','    if(sc.base)r.miss++;else r.noYaku++;')
raw=raw.replace('if(sc.base){settle(s,255,draw,sc);','if(sc.base&&acceptWin(s,255,draw,mode)){settle(s,255,draw,sc);')
(out/'audit-game.hpp').write_text(raw)
policy=(academy/'policy.hpp').read_text()
policy=sub(policy,' if(p[s].ri)return draw;',' if(p[s].ri)return draw;\n if(kernel[s]->revision>=100)return studentPick(s,draw,ban,declare);')
policy=sub(policy,' if(kernel[s]->revision>=20){',' if(kernel[s]->revision>=100)return studentCall(s,t,chi);\n if(kernel[s]->revision>=20){')
policy=sub(policy,'bool tryKan(int s){','bool tryKan(int s){\n if(kernel[s]->revision>=100)return studentKan(s);')
policy=sub(policy,' if(kernel[s]->revision>=100)return studentPick', '#ifdef ROAD_POLICY\n if(kernel[s]->revision>=200)return pathPick(s,draw,ban,declare);\n#endif\n if(kernel[s]->revision>=100)return studentPick')
policy=sub(policy,' if(kernel[s]->revision>=100)return studentCall', '#ifdef ROAD_POLICY\n if(kernel[s]->revision>=200)return pathCall(s,t,chi);\n#endif\n if(kernel[s]->revision>=100)return studentCall')
(out/'policy.hpp').write_text(policy)
# Reuse the reviewer's public-only wire decoder for hard-example replay.
reader=(academy/'review.cpp').read_text()
reader=reader[reader.index('static void readVisible(){'):reader.index('static int bestFor(')]
(out/'visible.hpp').write_text(reader)
cmd=['g++','-O3','-std=c++17','-march=native','-fno-fast-math','-ffp-contract=off','-fno-strict-aliasing',*[f'-I{x}' for x in [out,here,academy,academy.parent,academy.parent/'census']],*(['-DREAD_RISK'] if source=='risk' else ['-DREAD_AFTER'] if source=='collect' else ['-DPAIR_SAMPLES'] if source=='pairs' else ['-DCALL_SAMPLES'] if source=='calls' else []),str(here/'contest.cpp'),'-o',str(out/(source+'.new'))]
if source in ('corpus','pathlog'):cmd.insert(1,'-DLOG_TRAJECTORIES')
if source in ('pathmatch','pathlog','pathroll'):cmd[1:1]=['-DROAD_PRED','-DROAD_POLICY','-fopenmp-simd','-mprefer-vector-width=512']
if source=='pathroll':cmd.insert(1,'-DROAD_ROLL')
subprocess.run(cmd,check=True)
(out/(source+'.new')).replace(out/source)
