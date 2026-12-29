#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <fstream>
#include <stdexcept>
namespace trained14 {
inline float prob(float z){return 1.f/(1.f+std::exp(-std::clamp(z,-24.f,24.f)));}
struct Pred {float z[16]{};};
template<int F,int A,int B> struct MLP{
 alignas(32) float mean[F],scale[F],w1[F][A],b1[A],w2[A][B],b2[B],w3[B][16],b3[16];
 bool active=false;
 void read(const std::string&file){
  active=false;std::ifstream f(file,std::ios::binary);if(!f)return;
  char magic[8];uint32_t sizes[4];auto get=[&](auto&v){if(!f.read((char*)&v,sizeof v))throw std::runtime_error("truncated network "+file);};
  get(magic);get(sizes);
  if(memcmp(magic,"LYFORK14",8)||sizes[0]!=F||sizes[1]!=A||sizes[2]!=B||sizes[3]!=16)throw std::runtime_error("incompatible network "+file);
  get(mean);get(scale);get(w1);get(b1);get(w2);get(b2);get(w3);get(b3);
  if(f.peek()!=EOF)throw std::runtime_error("extra network data "+file);
  active=true;
 }
 template<int H,int W,bool nonlinear>
 static inline void map(const float* __restrict x,const float(&w)[H][W],const float(&bias)[W],float* __restrict out){
  memcpy(out,bias,sizeof bias);
  for(int i=0;i<H;++i){
   float v=x[i];
   #pragma omp simd
   for(int j=0;j<W;++j)out[j]+=v*w[i][j];
  }
  if constexpr(nonlinear){
   #pragma omp simd
   for(int j=0;j<W;++j)out[j]=std::max(out[j],out[j]*.0625f);
  }
 }
 inline Pred apply(const unsigned char* x)const {
  if(!active)throw std::runtime_error("required estimator not loaded");
  alignas(32) float a[F],b[A],c[B];Pred v;
  #pragma omp simd
  for(int i=0;i<F;i++)a[i]=std::clamp((float(x[i])-mean[i])*scale[i],-6.f,6.f);
  map<F,A,true>(a,w1,b1,b);map<A,B,true>(b,w2,b2,c);map<B,16,false>(c,w3,b3,v.z);return v;
 }
};
inline MLP<256,96,64> change;
inline MLP<112,48,32> danger;
inline void read(const std::string&root){
 change.read(root+"/fork.net");danger.read(root+"/shield.net");
}
}
