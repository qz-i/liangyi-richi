from deploy15 import *
def engine16(out,cmd):
 deploy(out,cmd)
 q=out/'audit-game.hpp';f=q.read_text()
 f=edit(f,'#include "select15.hpp"','#include "select15.hpp"\n#include "pivot16.hpp"')
 f=edit(f,' Weight w[4];Player p[4];',' int visibleRed16=0;\n void red16(int t){if(red(t))visibleRed16|=1<<(t/36);}\n Weight w[4];Player p[4];')
 f=edit(f,' void expose(int s,int t){',' void expose(int s,int t){red16(t);')
 f=edit(f,'  h.indicator=deck[126];','  visibleRed16=0;red16(deck[126]);h.indicator=deck[126];')
 f=f.replace('   noteRiver(s,tile,dec);','   red16(tile);noteRiver(s,tile,dec);')
 q.write_text(f)
 q=out/'visible.hpp';q.write_text(edit(q.read_text(),'if(!visible[t]){visible[t]=true;','if(!visible[t]){g.red16(t);visible[t]=true;'))
 q=out/'driver.cpp';f=edit(q.read_text(),'#include "alternative.hpp"','#include "collect16.hpp"')
 q.write_text(f)
if __name__=='__main__':make('pathroll','p16',['-DTREE_LANES=1'],engine16)
