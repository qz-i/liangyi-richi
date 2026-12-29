#pragma once
#include <immintrin.h>
// Preserve the summation order of scalar code. W is the output width.
// The compiler is asked to keep each of the <=12 sums in registers for
// the full matrix-vector product, without fusing multiply and add.
namespace row17 {
template<int N,int W,bool relu>
inline void apply(const float* __restrict x,const float(&weights)[N][W],const float(&offset)[W],float* __restrict out){
 static_assert(W%8==0&&W<=96);
 constexpr int num=W/8;
 __m256 sum[num];
 #pragma GCC unroll 12
 for(int j=0;j<num;j++)sum[j]=_mm256_loadu_ps(offset+8*j);
 for(int i=0;i<N;i++){
  auto a=_mm256_set1_ps(x[i]);
  #pragma GCC unroll 12
  for(int j=0;j<num;j++)sum[j]=_mm256_add_ps(sum[j],_mm256_mul_ps(a,_mm256_loadu_ps(weights[i]+j*8)));
 }
 #pragma GCC unroll 12
 for(int j=0;j<num;j++){
  if constexpr(relu)sum[j]=_mm256_max_ps(_mm256_mul_ps(sum[j],_mm256_set1_ps(.0625f)),sum[j]);
  _mm256_storeu_ps(out+8*j,sum[j]);
 }
}
}
