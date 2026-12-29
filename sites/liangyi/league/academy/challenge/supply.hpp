#pragma once
#include <algorithm>
#include <fstream>
#include <stdexcept>
// Fitted availability by class of tile. Input is the visible state only.
// Supply is the posterior mean of the actual number of copies still in the
// live wall, divided by the uniform-allocation expectation for that tile.
namespace shelf {
using std::min;
using std::string;
using std::ifstream;
using std::runtime_error;
constexpr int bins=8*2*9*4*4;
inline double mass[bins];
inline int slot(int left,int k,int dor,int wind,int round,int pub,int mine){
 int v=k<27?min(k%9,8-k%9):k>=31?5:k==round&&k==wind?6:k==round?7:8;
 int b=min(7,(70-left)/9);
 return ((((b*2+(k==dor))*9+v)*4+min(3,pub))*4+min(3,mine));
}
inline void load(string file){
 ifstream in(file);
 if(!in)throw runtime_error("missing supply training "+file);
 for(auto&v:mass){in>>v;if(!in||v<.1||v>2.5)throw runtime_error("invalid supply table");}
}
}
