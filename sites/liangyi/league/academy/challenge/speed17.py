"""Faster online inference with identical floating point order. Each cached
output is restricted to the same model weights and identical public inputs."""
from play17 import *
def accelerate(out,cmd):
 q=out/'dense14.hpp';f=(here/q.name).read_text()
 left=f.index('  memcpy(out,bias');right=f.index('\n }',left)
 f=f[:left]+'  row17::apply<H,W,nonlinear>(x,w,bias,out);'+f[right:]
 f=edit(f,' bool active=false;', ''' bool active=false;
 struct Cache {unsigned char key[F];Pred p;bool exists=false;};
 static constexpr int keep=F<=256?256:1;
 mutable Cache cache[keep];''')
 f=edit(f,'  active=false;std::ifstream','  for(auto&v:cache)v.exists=false;\\n  active=false;std::ifstream'.replace('\\n','\n'))
 f=edit(f,'  alignas(32) float a[F]', '''  Cache* dest=nullptr;
  if constexpr(keep>1){
   uint64_t lo=0xb6384825u;
   for(int j=0;j<F;j+=16){
    uint64_t a,b;memcpy(&a,x+j,8);memcpy(&b,x+j+8,8);lo^=a;lo=lo*197ull+b;
   }
   lo*=0x9e3779b97f4a7c15ull;
   dest=&cache[lo>>56];
   if(dest->exists&&!memcmp(dest->key,x,F))return dest->p;
  }
  alignas(32) float a[F]''')
 f=edit(f,'map<B,16,false>(c,w3,b3,v.z);return v;', '''map<B,16,false>(c,w3,b3,v.z);
  if constexpr(keep>1){
   dest->exists=true;memcpy(dest->key,x,F);dest->p=v;
  }
  return v;''')
 q.write_text('#include "register17.hpp"\n'+f)
 q=out/'network.hpp';f=(here/q.name).read_text()
 left=f.index('  memcpy(out,b');right=f.index('\n }',left)
 f=f[:left]+'  row17::apply<length,width,relu>(features,w,b,out);'+f[right:]
 q.write_text('#include "register17.hpp"\n'+f)
def engine(out,cmd):
 play17(out,cmd);accelerate(out,cmd)
if __name__=='__main__':make('pathroll','fast17',['-DTREE_LANES=1'],engine)
