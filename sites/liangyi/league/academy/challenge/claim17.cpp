#include "claim17.hpp"
#include <cstdint>
extern "C" int setup17(const char*f){
 try{tables::scores.read(f);}catch(...){return 0;}
 return !tables::scores.cells.empty();
}
extern "C" int make17(int count,const unsigned char*input,const int*ctx,unsigned char*rows){
 for(int i=0;i<count;i++){
  auto b=ctx+5*i;
  int button=b[4];auto q=input+368*i;auto y=rows+864*i;
  int rd=q[288];if(rd<0||rd>7||button<0||button>3)return -2;
  calls17::Packet v;
  try{v.fill(q,b,button,rd);}catch(...){return -3;}
  std::memcpy(y,v.x,640);
  for(int l=0;l<2;l++){
   int score[4],delta[4];auto z=q+320+20*l;
   std::memcpy(delta,z,16);
   for(int k=0;k<4;k++)score[k]=b[k]+delta[k];
   auto t=y+768+l*32;std::memcpy(t,delta,16);
   int again=z[17],next=rd+!again,who=(button+!again)&3;
   for(int k=1;k<=3;k++){
    float u=calls17::utility(score,next,who,k)-calls17::utility(b,rd,button,k);
    std::memcpy(t+12+4*k,&u,4);
   }
   t[28]=z[16];t[30]=again;t[31]=z[16]==5;
  }
  float prior=(q[319]-128)*18.f;
  std::memcpy(y+836,&prior,4);
 }
 return count;
}
