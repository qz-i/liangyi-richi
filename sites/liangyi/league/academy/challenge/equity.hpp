#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>
#include <fstream>
#include <string>
#include <stdexcept>
#include <vector>
#include <cstdint>
namespace tables {
constexpr int N=49,B=N*N*N;
struct Prob {uint16_t first,top,rank;};
static_assert(sizeof(Prob)==6);
struct Gap {int base;float w;};
struct Equity {
 std::vector<Prob> cells;
 Gap cost[3601];
 void read(std::string path){
  std::ifstream in(path,std::ios::binary);
  if(!in){cells.clear();return;}
  char magic[8];uint32_t n;int grid[N];in.read(magic,8);in.read((char*)&n,sizeof n);in.read((char*)&grid,sizeof grid);
  if(!in||memcmp(magic,"LYEQU001",8)||n!=N||!std::is_sorted(grid,grid+N))throw std::runtime_error("bad equity grid");
  cells.resize(32*B);in.read((char*)cells.data(),sizeof(Prob)*cells.size());
  if(!in||in.peek()!=EOF)throw std::runtime_error("wrong equity table length");
  for(int k=0;k<=3600;k++){
   int v=(k-1800)*50;
   int high=std::clamp(int(std::lower_bound(grid,grid+N,v)-grid),1,N-1);
   cost[k]={high-1,float(v-grid[high-1])/(grid[high]-grid[high-1])};
  }
 }
 inline double estimate(int rd,int dealer,int seat,const int*points,int goal)const{
  auto coord=[&](int i){
   int delta=points[seat]-points[(seat+i)%4];
   return cost[std::clamp(1800+delta/50,0,3600)];
  };
  auto a=coord(1),b=coord(2),c=coord(3);
  auto t=cells.data()+B*(4*rd+((seat+4-dealer)&3))+N*N*a.base+N*b.base+c.base;
  auto u=[&](const Prob&z){
   return goal==1?.97*z.first+.03*z.rank:goal==3?.97*z.top+.03*z.rank:goal==2?double(z.rank):
     .26*z.first+.41*z.top+.33*z.rank;
  };
  auto r=[&](int shift){return (1.-c.w)*u(t[shift])+c.w*u(t[shift+1]);};
  auto q=[&](int shift){return (1.-b.w)*r(shift)+b.w*r(shift+N);};
  return ((1.-a.w)*q(0)+a.w*q(N*N))/65535.;
 }
};
inline Equity scores;
}
