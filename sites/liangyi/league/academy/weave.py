"""Make a training or browser core from the frozen league engine. The
generator deliberately refuses to apply its patches to a different version."""
from pathlib import Path
import json,sys
here=Path(__file__).resolve().parent
root=here.parent
out=Path(sys.argv[1])
out.mkdir(exist_ok=True,parents=True)
keys="noise pair near gap center honor dora defense call riichi kan mirror advance outs smart".split()
models=sum([json.loads((root/f'g{n}.json').read_text()) for n in range(1,9)],[])
assert [m['id'] for m in models]==list(range(1,25))
(out/'ancestors.dat').write_text(''.join(' '.join(map(str,[m['id']]+[m.get(k,0) for k in keys]))+'\n' for m in models))
s=(root/'records.hpp').read_text()
def sub(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
sub('struct Game{','#include "params.hpp"\nstruct Game{')
sub(' int choose(int s,int draw,U ban,bool& declare){', ' int chooseReference(int s,int draw,U ban,bool& declare){')
sub(' bool runHand(u32 match,int num){','''#include "hot.hpp"
#include "policy.hpp"
 bool runHand(u32 match,int num){''')
s=s.replace('   bool dec=false;int tile=choose(s,draw,forbidden,dec);', '''   bool dec=false;
   int tile=kernel[s]?pickTile(s,draw,forbidden,dec):choose(s,draw,forbidden,dec);''')
sub('    if(x.ri||(!chi&&x.cnt(k)<2)||(chi&&k>=27)||randAt(s,117)>=z.call||!canCall(s,k))continue;','''    if(x.ri||(!chi&&x.cnt(k)<2)||(chi&&k>=27))continue;
    if(!kernel[s]&&(randAt(s,117)>=z.call||!canCall(s,k)))continue;''')
sub('    if(!chi){','''    if(kernel[s]){
      CallOption opt=considerCalls(s,t,chi);
      if(!opt.type)continue;
      a=opt.a;b=opt.b;r=opt.start;type=opt.type;ban=opt.ban;
    }else if(!chi){''')
sub('    if(z.smart>.5&&!x.value(k,info.round)&&type!=MINKAN){','    if(!kernel[s]&&z.smart>.5&&!x.value(k,info.round)&&type!=MINKAN){')
sub('  h={};h.match=match;', '  fill(safe,safe+4,0); h={};h.match=match;')
sub('   if(ron(s,tile,false))break;', '''   if(ron(s,tile,false))break;
   SEAT(v)if(p[v].ri)safe[v]|=bit(tile/4);''')
sub('randAt(s,307)<w[s].kan', '(kernel[s]?tryKan(s):randAt(s,307)<w[s].kan)')
sub('  ++serial;h.kan=nkan;', '  ++serial;h.kan=nkan;')
sub('  fill(safe,safe+4,0); h={};', '  memset(riverAt,0,sizeof riverAt);memset(declaredAt,0,sizeof declaredAt);fill(safe,safe+4,0); h={};')
sub('   event(s,dec?7:6,tile);','   noteRiver(s,tile,dec);event(s,dec?7:6,tile);')
sub('   bool dec=false;\n   int tile=kernel[s]?', '''#ifdef FIT_GUARD
   if(!x.ri)observeDecision(s);
#endif
   bool dec=false;
   int tile=kernel[s]?''')
sub('   noteRiver(s,tile,dec);event(s,dec?7:6,tile);','''#ifdef FIT_SHAPE
   if(!x.ri)recordChoice(s,tile,dec);
#endif
   noteRiver(s,tile,dec);event(s,dec?7:6,tile);''')
sub('  if(bank!=100000)', '''#ifdef FIT_SHAPE
  recordResults();
#endif
  if(bank!=100000)''')
browser_source=s
sub('struct Game{','#include "cache.hpp"\nstruct Game{\n#include "cache-game.hpp"')
sub('      if(!opt.type)continue;', '      if(tracking==s)snapshot(s,-1,0,t,opt.type,true,chi,opt.a,opt.b);\n      if(!opt.type)continue;')
sub('   if(!dec&&mode!=1&&nkan<4', '   if(tracking==s&&!x.ri)snapshot(s,draw,lastBan,tile,dec);\n   if(!dec&&mode!=1&&nkan<4')
sub('   bool dec=false;\n   int tile=kernel[s]?', '   bool dec=false;U lastBan=forbidden;\n   int tile=kernel[s]?')
(out/'engine.hpp').write_text(s)
s=browser_source
