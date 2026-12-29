"""Turn the unmodified hand loop into a continuation evaluator. The hosted
build is standalone WASM, without WASI, sockets or filesystem access."""
from weave import out,here,root,s
def part(text,a,b):return text[text.index(a):text.index(b,text.index(a)+len(a))]
headers=(root/'common.hpp').read_text()
headers=headers.replace('#include <bits/stdc++.h>\nusing namespace std;', '#include "freestanding.hpp"')
headers=headers.replace(part(headers,'using Form=array','int mergeTab'), '')
sc=(root/'scoring.hpp').read_text().replace('#include "common.hpp"','').replace('for(int t:{0,9,18})','for(int t=0;t<=18;t+=9)')
base=part(s,'#pragma pack(push','struct Writer{')+'struct Writer{unsigned index,offset;};\n'
game=part(s,'#include "params.hpp"',' bool runHand(')
step=part(s,'  while(true){\n   serial++;','  ++serial;h.kan=nkan;')
step=step.replace('if(mode!=1){','if(forcing){draw=preset;}else if(mode!=1){')
step=step.replace('int tile=kernel[s]?', 'int tile=forcing?forcedTile:kernel[s]?')
step=step.replace('   if(!dec&&mode!=1', '   if(forcing){dec=forcedRi;forcing=false;}else if(!dec&&mode!=1')
assert step.count('forcing')==4 and step.count('forcedTile')==1
# Resolve only the present offer under the viewer's imposed choice. Later
# offers use the normal policies. Simultaneous winners and claim priority
# are handled by the original table loop.
def replace_once(text,before,after):
 assert text.count(before)==1,before
 return text.replace(before,after)
game=replace_once(game,'bool ron(int from,int tile,bool rob){','bool ron(int from,int tile,bool rob,int decline=-1){')
game=replace_once(game,'if(!x.temp&&!x.perma&&!(x.river&x.wait)){','if(s!=decline&&!x.temp&&!x.perma&&!(x.river&x.wait)){')
game=replace_once(game,'int call(int f,int t,U&ban){','int call(int f,int t,U&ban,int viewer=-1,int choice=0,int left=-1,int right=-1){')
game=replace_once(game,'if(kernel[s]){\n      CallOption opt=considerCalls(s,t,chi);','''if(s==viewer){
      if(!choice||chi!=(choice==CHI))continue;
      type=choice;a=left;b=right;ban=bit(k);
      if(chi){
       r=min(k,min(a/4,b/4));
       if(k==r&&k%9<6)ban|=bit(k+3);
       if(k==r+2&&k%9>2)ban|=bit(k-3);
      }
    }else if(kernel[s]){
      CallOption opt=considerCalls(s,t,chi);''')
game+="""
 void finish(int s,int preset,int forcedTile,bool forcedRi,int resume=-1,U forbidden=0){
  int mode=resume<0?(preset<0?1:0):resume,nRi=0;
  bool forcing=resume<0;
  SEAT(j)nRi+=p[j].ri;
"""+step+" }\n};\n"
(out/'web.hpp').write_text(headers+'\n'+sc+'\n'+base+game)

# Headless CPU build of the identical review loop, used for long audits.
(out/'native-web.hpp').write_text('#include "scoring.hpp"\n'+base+game)
