#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <stdexcept>
namespace decision {
struct Contrast {
 unsigned char x[248]{};
 int n=0;
 void add(double raw){if(n>=248)throw std::runtime_error("matched feature overflow");x[n++]=std::clamp(int(raw+.5),0,255);}
 void change(double u){add(128.+u);}
 void build(const unsigned char*a,const unsigned char*b){
  // The reference is the complete baseline action, including declaration.
  // Last fields are derived entirely from public costs, never labels.
  for(int j:{0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,19,22,24,25,34,39,40,42,45,50,54,64,65,66,67,71,
       76,88,103,104,105,106,107,108,109,111,112,121,126,132,139,140,141,142,180,190,192,194,205,213,228,
       231,232,233,234,236,237,242,244,248,249,251,252,255})add(a[j]);
  for(int j:{0,2,16,17,19,22,24,25,39,40,42,45,49,50,54,64,65,66,67,71,76,88,103,104,105,106,107,108,
       109,111,112,121,126,132,139,140,141,142,228,230,231,232,233,234,236,237,244,249,251,252,255})add(b[j]);
  for(int j:{0,2,14,15,16,17,19,20,22,23,24,25,26,28,29,32,34,35,36,37,38,42,43,44,45,46,48,49,50,51,52,53,
       54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,71,76,77,88,89,91,92,93,94,95,96,97,99,100,103,
       104,105,106,107,108,109,110,111,112,113,114,116,117,120,121,122,124,125,126,129,130,132,133,134,
       136,139,140,141,142,145,149,152,153,155,156,157,158,159,160,161,162,166,167,169,170,180,182,184})
    change(b[j]-a[j]);
  for(int j:{224,225,226,227,228,229,238,239,245,246,249,250,251,252,253,254,255})change(b[j]-a[j]);
  auto value=[](const unsigned char*q){
   double cost=q[228]<250?q[228]*12.5:q[229]*40.;
   double cont=q[249]&&q[249]<255?(q[249]-128)*42.:(q[250]-128)*100.;
   return cont*(1.-q[227]/800.)-cost;
  };
  change((value(b)-value(a))*.035);
 }
};
}
