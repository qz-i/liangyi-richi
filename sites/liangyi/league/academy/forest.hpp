// Exact vector traversal for the optional native batch driver. The browser
// and non-AVX512 hosts walk the same trees directly. Each lane advances
// to a child or remains on the reached leaf. Pad the final group with zero.
#include <immintrin.h>
#include <cassert>
template<int N,int M> struct Compact {
 static_assert(M==146||M==70||M==108);
 static constexpr int G=(M+15)/16;
 alignas(64) int packed[N+1]={},leaves[N+1]={},starts[G*16]={};
 template<class T>Compact(const T(&nodes)[N],const unsigned short(&roots)[M]){
  for(int i=0;i<N;i++){
   auto&p=nodes[i];
   if(p.k==255){leaves[i]=p.leaf;continue;}
   int l=p.l-i,r=p.r-i;assert(l>0&&l<256&&r>0&&r<256&&p.k<252);
   packed[i]=p.k|(p.b<<8)|(l<<16)|(r<<24);
  }
  for(int i=0;i<G*16;i++)starts[i]=i<M?roots[i]:N;
  int depth[N]={};
  for(int i=N-1;i>=0;--i)if(nodes[i].k!=255){
   auto&node=nodes[i];
   depth[i]=1+(depth[node.l]>depth[node.r]?depth[node.l]:depth[node.r]);
   assert(depth[i]<=(M==146?8:7)&&node.k<(M==108?240:88));
  }
 }
 inline int eval(const unsigned char* x) const{
  alignas(64) unsigned char features[256]={};
  __builtin_memcpy(features,x,M==108?240:88);
  auto mask=_mm512_set1_epi32(255);
  __m512i idx[G];
  for(int i=0;i<G;i++)idx[i]=_mm512_load_si512(starts+16*i);
  for(int d=0;d<(M==146?8:7);d++){
   #pragma GCC unroll 10
   for(int i=0;i<G;i++){
    const auto z=_mm512_i32gather_epi32(idx[i],packed,4);
    const auto k=_mm512_and_epi32(z,mask);
    const auto v=_mm512_and_epi32(_mm512_i32gather_epi32(k,features,1),mask);
    const auto b=_mm512_and_epi32(_mm512_srli_epi32(z,8),mask);
    const auto chooseRight=_mm512_cmpgt_epi32_mask(v,b);
    const auto off=_mm512_mask_blend_epi32(chooseRight,_mm512_srli_epi32(z,16),_mm512_srli_epi32(z,24));
    idx[i]=_mm512_add_epi32(idx[i],_mm512_and_epi32(off,mask));
   }
  }
  auto sum=_mm512_setzero_si512();
  for(int i=0;i<G;i++)sum=_mm512_add_epi32(sum,_mm512_i32gather_epi32(idx[i],leaves,4));
  return _mm512_reduce_add_epi32(sum);
 }
};
template<class T,int N,int M> Compact(const T(&)[N],const unsigned short(&)[M])->Compact<N,M>;
