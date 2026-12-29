from focus_build import *
def deploy(out,cmd):
 focus(out,cmd)
 f=(out/'driver.cpp').read_text()
 f=edit(f,'#include "dense14.hpp"','#include "dense14.hpp"\ntrained14::MLP<320,96,64> open15;')
 f=edit(f,'trained14::read(name);','trained14::read(name);open15.read(name+"/open.net");')
 (out/'driver.cpp').write_text(f)
 en=(out/'audit-game.hpp').read_text()
 en=edit(en,'#include "student.hpp"','#include "student.hpp"\n#include "offer15.hpp"\n#include "select15.hpp"')
 (out/'audit-game.hpp').write_text(en)
 q=out/'policy.hpp'
 q.write_text(edit(q.read_text(),' if(kernel[s]->revision>=200)return pathCall',' if(kernel[s]->revision>=500)return select15(s,t,chi);\n if(kernel[s]->revision>=200)return pathCall'))
 q=out/'navigate.hpp'
 q.write_text(edit(q.read_text(),'  e.merit=enhanced14(s,ctx,v,best,e.merit);','''  e.merit=enhanced14(s,ctx,v,best,e.merit);
  if(kernel[s]->revision>=500)e.merit+=improve15(s,ctx,v,best);'''))
if __name__=='__main__':make('pathroll','train15',['-DTREE_LANES=1'],deploy)
