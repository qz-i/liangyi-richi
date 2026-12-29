from export import modelPayload
from train import *
if __name__=='__main__':
 dst=BUILD/'v12'/'updated-prior';dst.mkdir(exist_ok=True,parents=True)
 subprocess.run(['python3','weave.py',str(dst)],check=True)
 code=(dst/'engine.hpp').read_text()
 code=code.replace('struct Game{','static int hist[5][19][9];\nstruct Game{')
 code=code.replace('   if(ron(s,tile,false))break;','   if(ron(s,tile,false))break;\n   if(!x.ri&&!dec)hist[x.nm][min(18,x.discards)][x.wait?0:shanten(x)]++;')
 code=code.replace('  int s=dealer,mode=0','  SEAT(j)hist[0][0][p[j].wait?0:shanten(p[j])]++;\n  int s=dealer,mode=0')
 (dst/'profile-game.hpp').write_text(code)
 subprocess.run(['g++','-std=c++17','-O3','-march=native','-fno-fast-math','-ffp-contract=off','-I..','-I../census','-I.','-I'+str(dst),'fit-prior.cpp','-o',str(dst/'profile')],check=True)
 data=modelPayload(37)
 weights=data['weights'][:15]
 assert len(data['pool'])==8
 for row in data['pool']:weights.extend([row['revision'],*row['v']])
 text=subprocess.check_output([str(dst/'profile')],input=' '.join(map(str,weights))+'\n',text=True)
 assert text.count('65535,')>=95
 (ROOT/'prior.hpp').write_text(text)
