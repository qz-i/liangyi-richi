__kernel void offerprep(__global const uchar* raw,__global const int* idx,
   __global const float* mean,__global const float* scale,__global float* x,int at){
 int i=get_global_id(1),j=get_global_id(0);
 int id=idx[at+i];
 x[i*320+j]=clamp(((float)raw[(size_t)id*368+j]-mean[j])*scale[j],-6.f,6.f);
}
__kernel void offerloss(__global const uchar* raw,__global const int* idx,__global const float* y,
                   __global float* dy,int at,float mix){
 int i=get_global_id(0);
 __global const uchar* v=raw+(size_t)idx[at+i]*368;
 __global const float* z=y+i*16;
 __global float* g=dy+i*16;
 for(int k=0;k<2;k++){
  int e=v[336+k*20],offset=k*7;
  float peak=z[offset],h[7],sum=0;
  for(int j=1;j<7;j++)peak=fmax(peak,z[offset+j]);
  for(int j=0;j<7;j++){h[j]=exp(z[offset+j]-peak);sum+=h[j];}
  for(int j=0;j<7;j++)g[offset+j]=(h[j]/sum-(float)(e==j))*.26f;
 }
 int a=*(__global const int*)(v+320),b=*(__global const int*)(v+340);
 float diff=(b-a)*.000125f;
 float prior=((float)v[319]-128.f)*.00225f;
 g[14]=clamp(z[14]-diff,-3.5f,3.5f)*mix;
 g[15]=clamp(z[15]+prior-diff,-2.0f,2.0f)*.52f;
}
