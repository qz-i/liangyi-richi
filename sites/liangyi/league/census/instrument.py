"""Insert two read-only observers in a temporary build header. No changes to original engines."""
from pathlib import Path
import sys
root=Path(__file__).resolve().parents[1]
dst=Path(sys.argv[1]);dst.mkdir(exist_ok=True,parents=True)
s=(root/'records.hpp').read_text()
for key,value in [('struct Game{','struct Game;\nvoid observeDraw(const Game&,int);\nvoid observeHand(const Game&);\nstruct Game{'),
 ('    draw=mode==2?deck[126-nkan]:deck[--tail];','    if(mode==0&&x.ri&&!x.dr&&!x.nm&&(x.wait&0x4050301ULL)&&__builtin_popcountll(x.odd)==1)observeDraw(*this,s);\n    draw=mode==2?deck[126-nkan]:deck[--tail];'),
 ('  return rd<8;', '  observeHand(*this);\n  return rd<8;')]:
 assert s.count(key)==1
 s=s.replace(key,value)
s=s.replace('0x4050301ULL','(bit(0)|bit(8)|bit(9)|bit(17)|bit(18)|bit(26))')
(dst/'records.probe.hpp').write_text(s)
