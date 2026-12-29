#include "utility.hpp"
extern "C" int basis(int count,const unsigned char*input,float*output){
 if(count<=0)return paired::dim;
 for(int i=0;i<count;i++){
  paired::Features a;
  try{a.fill(input+256*i);}catch(...){return -1;}
  auto at=output+i*(paired::dim+1);
  memcpy(at,a.x,sizeof a.x);at[paired::dim]=a.prior;
 }
 return paired::dim;
}
#include "joint.hpp"
extern "C" int contrast(int count,const unsigned char*input,unsigned char*output){
 for(int i=0;i<count;i++){
  decision::Contrast row;
  try{row.build(input+i*512,input+i*512+256);}catch(...){return -1;}
  memcpy(output+248*i,row.x,sizeof row.x);
 }
 return 248;
}
