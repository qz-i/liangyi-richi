// Branchless execution of the frozen decision trees. Scalar implementation
// remains authoritative. Both paths use exactly the same signed leaf sums.
#pragma once
#include <immintrin.h>
#include <cassert>
#include <cstring>
template<int N,int M> struct Compact {
 static_assert(M==146||M==70||M==108);
 static constexpr int G=(M+7)/8;
 alignas(64) int packed[N+1]={},leaves[N+1]={},starts[G*8]={};
 template<class T>Compact(const T(&nodes)[N],const unsigned short(&roots)[M]){
  for(int i=0;i<N;i++){
   auto&p=nodes[i];
   if(p.k==255){leaves[i]=p.leaf;continue;}
   int l=p.l-i,r=p.r-i;assert(l>0&&l<256&&r>0&&r<256&&p.k<252);
   packed[i]=p.k|(p.b<<8)|(l<<16)|(unsigned(r)<<24);
  }
  for(int i=0;i<G*8;i++)starts[i]=i<M?roots[i]:N;
  int depth[N]={};
  for(int i=N-1;i>=0;--i)if(nodes[i].k!=255){
   auto&node=nodes[i];
   depth[i]=1+(depth[node.l]>depth[node.r]?depth[node.l]:depth[node.r]);
   assert(depth[i]<=(M==146?8:7)&&node.k<(M==108?240:88));
  }
 }
 inline int eval(const unsigned char* x) const{
#if TREE_LANES == 1
  alignas(32) unsigned char features[256]={};
  __builtin_memcpy(features,x,M==108?240:88);
  auto mask=_mm256_set1_epi32(255);
  __m256i idx[G];
  for(int i=0;i<G;i++)idx[i]=_mm256_load_si256((const __m256i*)(starts+8*i));
  for(int d=0;d<(M==146?8:7);d++){
   #pragma GCC unroll 20
   for(int i=0;i<G;i++){
    const auto z=_mm256_i32gather_epi32(packed,idx[i],4);
    const auto k=_mm256_and_si256(z,mask);
    const auto v=_mm256_and_si256(_mm256_i32gather_epi32((const int*)features,k,1),mask);
    const auto b=_mm256_and_si256(_mm256_srli_epi32(z,8),mask);
    const auto chooseRight=_mm256_cmpgt_epi32(v,b);
    const auto off=_mm256_blendv_epi8(_mm256_srli_epi32(z,16),_mm256_srli_epi32(z,24),chooseRight);
    idx[i]=_mm256_add_epi32(idx[i],_mm256_and_si256(off,mask));
   }
  }
  auto sum=_mm256_setzero_si256();
  for(int i=0;i<G;i++)sum=_mm256_add_epi32(sum,_mm256_i32gather_epi32(leaves,idx[i],4));
  int a[8];_mm256_storeu_si256((__m256i*)a,sum);
  int res=0;for(int i:a)res+=i;
  return res;
#else
  int res=0;
  for(int i=0;i<G*8;i+=8){
   int idx[8];__builtin_memcpy(idx,starts+i,sizeof idx);
   for(int d=0;d<(M==146?8:7);d++){
    #pragma GCC unroll 8
    for(int j=0;j<8;j++){
     auto z=unsigned(packed[idx[j]]);
     unsigned a=x[z&255],b=(z>>8)&255;
     idx[j]+=a>b?z>>24:(z>>16)&255;
    }
   }
   for(int k:idx)res+=leaves[k];
  }
  return res;
#endif
 }
};
template<class T,int N,int M> Compact(const T(&)[N],const unsigned short(&)[M])->Compact<N,M>;
