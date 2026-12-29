from pathlib import Path
import sys
p=Path(sys.argv[1])/'records.probe.hpp'
s=p.read_text()
s=s.replace(' int choose(int s,int draw,U ban,bool& declare){',' int chooseReference(int s,int draw,U ban,bool& declare){',1)
s=s.replace(' bool runHand(u32 match,int num){','#include "hot.hpp"\n bool runHand(u32 match,int num){',1)
if '--check' in sys.argv:
 s=s.replace('bool dec=false;int tile=choose(s,draw,forbidden,dec);','''bool dec=false;int tile=choose(s,draw,forbidden,dec);
   bool refdec=false;int refpick=chooseReference(s,draw,forbidden,refdec);
   if(refdec!=dec||refpick!=tile) {cerr<<"decision differs "<<match<<" "<<int(h.num)<<" model "<<w[s].id<<" seed "<<h.seed<<endl;abort();}''',1)
p.write_text(s)
