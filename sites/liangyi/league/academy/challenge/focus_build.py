from assemble14 import *
def focus(out,cmd):
 hook(out,cmd)
 ref=(academy/'review.cpp').read_text()
 (out/'sampler15.hpp').write_text(ref[ref.index('struct Pool{'):ref.index('static unsigned tailSeed;')])
 f=(out/'driver.cpp').read_text()
 f=edit(f,'#include "visible.hpp"','#include "visible.hpp"\n#include "focus15.hpp"')
 f=edit(f,'  if(op==3||op==6)','  if(op==9){study15();continue;}\n  if(op==3||op==6)')
 (out/'driver.cpp').write_text(f)
if __name__=='__main__':make('pathroll','focus15',['-DTREE_LANES=1'],focus)
