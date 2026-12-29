from native14 import *
from speed14 import patch as vectorize
def edit(x,a,b):
 assert x.count(a)==1,a
 return x.replace(a,b)
def hook(out,cmd):
 vectorize(out,cmd)
 # Inject in the training harness only. The frozen engine is never changed.
 f=(out/'driver.cpp').read_text()
 f=edit(f,'#include "network.hpp"','#include "network.hpp"\n#include "dense14.hpp"')
 f=edit(f,'tables::scores.read(name+"/south.eq");','tables::scores.read(name+"/south.eq");trained14::read(name);')
 (out/'driver.cpp').write_text(f)
 (out/'student.hpp').write_text((here/'student.hpp').read_text())
 p=(here/'navigate.hpp').read_text()
 p=edit(p,'void scoreRoute(','#include "agenda14.hpp"\nvoid scoreRoute(')
 p=edit(p,' if(kernel[s]->revision>=300&&e.tile>=0){',' if(kernel[s]->revision>=400&&e.tile>=0){\n  e.merit=enhanced14(s,ctx,v,best,e.merit);\n }else if(kernel[s]->revision>=300&&e.tile>=0){')
 (out/'navigate.hpp').write_text(p)
def main():
 if len(sys.argv)>1:tag=sys.argv[1]
 else:tag='x14'
 make('pathmatch',tag,['-DTREE_LANES=1'],hook)
if __name__=='__main__':main()
