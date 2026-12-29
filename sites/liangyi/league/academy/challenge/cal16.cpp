#include "cal16.hpp"
extern "C" int measure16(int n,const unsigned char*x,const float*y,float*res){
 for(int i=0;i<n;i++){
  auto p=x+i*864;
  float prior[2],cost[2];
  std::memcpy(prior,p+832,8);std::memcpy(cost,p+856,8);
  align16::Design row;
  try{row.fill(p,p+384,y+16*i,prior[1]-prior[0],cost[1]-cost[0]);}catch(...){return -1;}
  std::memcpy(res,row.x,sizeof row.x);
  res+=align16::width;
  for(auto z:row.prior)*res++=float(z);
 }
 return align16::width;
}
