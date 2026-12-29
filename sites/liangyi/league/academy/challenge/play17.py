"""Deployment build for public information, matched claims and discards."""
from strategy17 import *
def play17(out,cmd):
 final17(out,cmd)
 q=out/'driver.cpp';f=q.read_text()
 f=edit(f,'#include "cal16.hpp"','''#include "cal16.hpp"
#include "claim17.hpp"
trained14::MLP<640,96,64> opening17;''')
 f=edit(f,'open15.read(name+"/open.net");','open15.read(name+"/open.net");opening17.read(name+"/claim.net");')
 f=edit(f,'   cout<<best.type<<" "<<best.a', '''   start.info.ura=(start.info.ura+17)%34;start.rng.v=4142123;fill(begin(start.deck),end(start.deck),-1);
   SEAT(j)if(j!=seat){auto&z=start.p[j];z.temp=z.perma=true;z.kinds=z.odd=z.four=z.wait=bit(31);z.n=2;z.hand[31]=3;z.codes[3]=2*pow5[4];}
   CallOption second{};
   for(int k=0;k<=1;k++){
    if(k&&seat!=(player+1)%4)continue;
    auto q=start.considerCalls(seat,tile,k);
    if(q.type){second=q;break;}
   }
   if(best.type!=second.type||best.a!=second.a||best.b!=second.b||best.gain!=second.gain)throw runtime_error("call reads a private field");
   cout<<best.type<<" "<<best.a''')
 q.write_text(f)
 q=out/'policy.hpp'
 q.write_text(edit(q.read_text(),'if(kernel[s]->revision>=600)return decision16','if(kernel[s]->revision>=600&&kernel[s]->tweak[8][31]==0.)return decision16'))
 q=out/'navigate.hpp'
 q.write_text(edit(q.read_text(),'if(kernel[s]->revision>=500&&kernel[s]->revision<600)e.merit+=improve15','if(kernel[s]->revision>=500&&(kernel[s]->revision<600||kernel[s]->tweak[8][31]>0.))e.merit+=improve15'))
 q=out/'select15.hpp';f=(here/'select15.hpp').read_text()
 f=edit(f,'  if(value>high){','''  if(kernel[s]->revision>=700&&opening17.active&&kernel[s]->tweak[8][0]>0.){
   auto weights=kernel[s]->tweak[8];
   int before[4];SEAT(k){int idx=(s+k)&3;before[k]=score0[idx]+1000*int(p[idx].ri);}
   calls17::Packet v;v.fill(f,before,(dealer+4-s)%4,rd);
   auto net=opening17.apply(v.x);auto z=net.z;
   double price=8000.*(.34*z[0]+.30*z[2]+.17*(z[8]+z[9])+.19*z[14])+.30*prior;
   double swing=max(0.,z[1]*8000.);
   double impact=swing*swing/(9000000.+swing*swing);
   double utility[4]={0.,z[11]/3.2,z[12]/4.,z[13]/3.2};utility[0]=.27*utility[1]+.41*utility[3]+.32*utility[2];
   int role=kernel[s]->revision%4;
   double unit=rd<4?45000.:rd==7?15500.:rd==6?24300.:32600.;
   double blend=weights[rd<4?1:rd<6?2:rd==6?3:4];
   double score=price+blend*clamp(unit*utility[role]-price,-2400.,2400.);
   score+=weights[5]*z[4]-weights[6]*z[5]+weights[7]*(impact-.52)+weights[8]*z[6];
   score+=weights[9]+weights[10]*(!x.open)+weights[11]*(m.st==0)+weights[12]*(m.op.type==CHI);
   score+=weights[13]*(f[294]!=0)+weights[14]*ctx.rivals+weights[15]*(info.left<12);
   double scale=clamp(weights[0]+weights[16]*(impact-.52),0.,1.25);
   value+=scale*(score-value);
  }
  if(value>high){''')
 q.write_text(f)
if __name__=='__main__':
 tag=sys.argv[1] if len(sys.argv)>1 else 'play17'
 make('pathroll',tag,['-DTREE_LANES=1'],play17)
