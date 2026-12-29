#pragma once
#include <bits/stdc++.h>
namespace research {
struct Trees {
 // No game state is passed to the estimator, only a bounded byte vector.
 alignas(64) int start[512]{};
 alignas(64) int node[65536]{},leaf[65536]{};
 int roots=0,n=0,levels=0,last=0;
 void read(const std::string&name,int width){
  std::ifstream in(name);
  if(!in)throw std::runtime_error("missing forest: "+name);
  in>>roots>>n;assert(roots>0&&roots<=512&&n>0&&n<65535);
  for(int i=0;i<roots;i++){in>>start[i];assert(start[i]>=0&&start[i]<n);}
  for(int i=roots;i<512;i++)start[i]=n;
  for(int i=0;i<n;i++){
   int k,threshold,left,right,value;in>>k>>threshold>>left>>right>>value;assert(in);
   if(k==255){node[i]=0;leaf[i]=value;continue;}
   assert(k>=0&&k<width&&threshold>=0&&threshold<255&&left>0&&left<right&&right<256&&i+right<n);
   node[i]=k|(threshold<<8)|(left<<16)|(unsigned(right)<<24);leaf[i]=0;
   last=std::max(last,k);
  }
  node[n]=leaf[n]=0;
  std::vector<int> depths(n,0);
  for(int i=n-1;i>=0;i--)if(node[i]){
   int j=(node[i]>>16)&255,b=unsigned(node[i])>>24;
   depths[i]=1+std::max(depths[i+j],depths[i+b]);levels=std::max(levels,depths[i]);
  }
  assert(levels<=12);
 }
 int scalar(const unsigned char*x)const{
  int sum=0;
  for(int i=0;i<roots;++i){
   int j=start[i];
   while(node[j]){unsigned r=node[j];j+=x[r&255]>((r>>8)&255)?(r>>24):((r>>16)&255);}
   sum+=leaf[j];
  }
  return sum;
 }
 template<int width>
 double operator()(const unsigned char (&input)[width])const{
  assert(roots&&width>last);
#ifdef REVIEW_VECTOR
  alignas(64) unsigned char features[256]{};
  memcpy(features,input,width);
  constexpr int MAX=32;
  int g=(roots+15)/16;
  __m512i k[MAX];for(int i=0;i<g;i++)k[i]=_mm512_load_si512(start+16*i);
  auto mask=_mm512_set1_epi32(255);
  for(int d=0;d<levels;d++){
   for(int i=0;i<g;i++){
    auto z=_mm512_i32gather_epi32(k[i],node,4);
    auto feat=_mm512_and_epi32(z,mask);
    auto value=_mm512_and_epi32(_mm512_i32gather_epi32(feat,features,1),mask);
    auto threshold=_mm512_and_epi32(_mm512_srli_epi32(z,8),mask);
    auto pick=_mm512_cmpgt_epi32_mask(value,threshold);
    auto delta=_mm512_mask_blend_epi32(pick,_mm512_srli_epi32(z,16),_mm512_srli_epi32(z,24));
    k[i]=_mm512_add_epi32(k[i],_mm512_and_epi32(delta,mask));
   }
  }
  auto sum=_mm512_setzero_si512();
  for(int i=0;i<g;i++)sum=_mm512_add_epi32(sum,_mm512_i32gather_epi32(k[i],leaf,4));
  int v=_mm512_reduce_add_epi32(sum);
#ifdef CHECK_TREES
  assert(v==scalar(input));
#endif
#else
  int v=scalar(input);
#endif
  return v*.00001;
 }
};
inline Trees risk,value,win,paired,opening,residual;
}
