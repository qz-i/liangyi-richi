#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <string>
#include <stdexcept>
#include <cstring>
namespace horizon {
constexpr int F=224,H1=96,H2=64,O=48;
constexpr double buckets[]={1000,2000,3900,5200,8000,12000,16000,27000};
struct Distribution {
 float p[O]{};
 inline double win() const {return p[0]+p[1];}
 inline double value(int i) const {
  double v=0.;for(int j=0;j<8;j++)v+=p[7+8*i+j]*buckets[j];
  return v;
 }
};
struct Network {
 alignas(64) float mean[F],scale[F],w1[F][H1],b1[H1],w2[H1][H2],b2[H2],w3[H2][O],b3[O];
 bool loaded=false;
 void read(const std::string&path){
  std::ifstream f(path,std::ios::binary);
  if(!f)throw std::runtime_error("no outcome model "+path);
  auto in=[&](auto&arr){if(!f.read((char*)&arr,sizeof arr))throw std::runtime_error("truncated outcome model");};
  char head[8];uint32_t sizes[4];in(head);in(sizes);
  if(memcmp(head,"LYROAD01",8)||sizes[0]!=F||sizes[1]!=H1||sizes[2]!=H2||sizes[3]!=O)throw std::runtime_error("wrong outcome model");
  in(mean);in(scale);in(w1);in(b1);in(w2);in(b2);in(w3);in(b3);
  if(f.peek()!=EOF)throw std::runtime_error("excess network bytes");
  loaded=true;
 }
 template<int length,int width,bool relu>
 static inline void linear(float* __restrict out,const float* __restrict features,const float (&w)[length][width],const float (&b)[width]){
  memcpy(out,b,sizeof b);
  for(int i=0;i<length;i++){
   float x=features[i];
   #pragma omp simd
   for(int j=0;j<width;j++)out[j]+=x*w[i][j];
  }
  if constexpr(relu){
   #pragma omp simd
   for(int j=0;j<width;j++)out[j]=std::max(out[j],out[j]*.0625f);
  }
 }
 static inline void softmax(float* v,int n){
  float mx=v[0],s=0;
  for(int i=1;i<n;i++)mx=std::max(mx,v[i]);
  for(int i=0;i<n;i++){v[i]=std::exp(v[i]-mx);s+=v[i];}
  for(int i=0;i<n;i++)v[i]/=s;
 }
 inline Distribution predict(const unsigned char* x)const{
  if(!loaded)throw std::runtime_error("outcome network unavailable");
  alignas(64) float u[F],a[H1],b[H2];Distribution z;
  #pragma omp simd
  for(int i=0;i<F;i++)u[i]=std::clamp((float(x[i])-mean[i])*scale[i],-6.f,6.f);
  linear<F,H1,true>(a,u,w1,b1);
  linear<H1,H2,true>(b,a,w2,b2);
  linear<H2,O,false>(z.p,b,w3,b3);
  softmax(z.p,7);
  for(int i=0;i<4;i++)softmax(z.p+7+8*i,8);
  for(int i=39;i<O;i++)if(i!=43)z.p[i]=1.f/(1.f+std::exp(-std::clamp(z.p[i],-30.f,30.f)));
  return z;
 }
};
inline Network net;
}

