"""Build extra-shanten comparisons in the training observer and the arena."""
from assemble16 import *
def expand17(out,cmd,competition=False):
 (play16 if competition else engine16)(out,cmd)
 p=out/'audit-game.hpp'
 p.write_text(edit(p.read_text(),'#include "pivot16.hpp"','#include "pivot16.hpp"\n#include "line17.hpp"'))
 f=(here/'collect16.hpp').read_text()
 f=edit(f,'  auto frame=g.frame(s);','''  auto frame=g.frame(s);
  if(st&&low>0){
   g.widen17(s,frame,list,count,low);
   LOOP(i,count)if(list[i].eval.merit>list[best].eval.merit)best=i;
  }''')
 f=edit(f,'   if((threat||list[origin].price.risk>=200.)','''   if(e0.st<=3&&g.info.left>=13&&e0.live<=(e0.st==1?14:e0.st==2?25:31)){
    int which=-1;double high=-1.e10;
    LOOP(i,count){
     auto&u=list[i].eval;
     if(u.st!=e0.st+1||u.merit<-1.e6||taken[i]||u.live<e0.live+7)continue;
     double val=u.merit+10.*u.live+100.*list[i].state.f[42];
     if(val>high){high=val;which=i;}
    }
    mark(which,9);
   }
   if((threat||list[origin].price.risk>=200.)''')
 f=edit(f,'  if(check){\n   // Perturb','''  if(e0.st)g.flow17(s,after,list[origin],g.improvements(after,tile/4,e0.st),cache,frame,src.f.x);
  if(check){
   // Perturb''')
 f=edit(f,'   if(memcmp(&src.f,','''   if(e0.st)mask.flow17(s,after,list[origin],mask.improvements(after,tile/4,e0.st),masked,mask.frame(s),redo.f.x);
   if(memcmp(&src.f,''')
 f=edit(f,'   Game alt=g;alt.kernel[s]=saved;', '''   if(e.st&&e0.st){
    Player after2=me;after2.drop(e.tile);
    g.flow17(s,after2,mv,g.improvements(after2,e.tile/4,e.st),cache,frame,dst.f.x);
   }
   Game alt=g;alt.kernel[s]=saved;''')
 (out/'collect16.hpp').write_text(f)
 if competition:
  f=(here/'turn16.hpp').read_text()
  f=edit(f,' if(old.merit<-1.e6){',''' if(!wait&&config[30]>0.){
  widen17(s,ctx,moves,count,low);
  LOOP(i,count)if(moves[i].eval.merit>moves[standard].eval.merit)standard=i;
 }
 if(old.merit<-1.e6){''')
  f=edit(f,' if(model)origin=compute16(s,ref,cache,ctx);',''' if(model){
  origin=compute16(s,ref,cache,ctx);
  if(!wait){
   Player a=h;a.drop(old.tile);
   flow17(s,a,ref,improvements(a,old.tile/4,old.st),cache,ctx,origin.f.x);
  }
 }''')
  f=edit(f,'    if(ranked[i]>=int(config[10])&&legacy<-config[9])active=false;', '''    bool flexible=old.st>=1&&e.st==old.st+1&&old.live<=(old.st==1?14:25)&&e.live>=old.live+10&&info.left>=13&&config[30]>0.;
    if(!flexible&&ranked[i]>=int(config[10])&&legacy<-config[9])active=false;''')
  f=edit(f,'   q=compare16(origin,u,wait);','''   if(!wait&&e.st){
    Player a=h;a.drop(e.tile);
    flow17(s,a,v,improvements(a,e.tile/4,e.st),cache,ctx,u.f.x);
   }
   q=compare16(origin,u,wait);''')
  (out/'turn16.hpp').write_text(f)
def competition(out,cmd):expand17(out,cmd,True)
if __name__=='__main__':
 stage='match' if 'match' in sys.argv else 'collect'
 make('pathroll','match17'if stage=='match'else 'label17',['-DTREE_LANES=1'],competition if stage=='match'else expand17)
