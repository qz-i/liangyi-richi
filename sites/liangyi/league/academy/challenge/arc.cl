// Training kernels. Matrices are row-major, dimensions multiples of 16.
// A thread updates four rows by two consecutive columns.
__kernel void fwd(__global const float* restrict x,__global const float* restrict w,
    __global const float* restrict b,__global float* restrict y,int k,int n,int final){
 int j=get_global_id(0)*2,i=get_global_id(1)*4;
 float2 u=vload2(0,b+j),a=u,c=u,d=u;
 for(int q=0;q<k;q++){
  float2 z=vload2(0,w+q*n+j);
  u=fma(z,x[i*k+q],u); a=fma(z,x[(i+1)*k+q],a);
  c=fma(z,x[(i+2)*k+q],c); d=fma(z,x[(i+3)*k+q],d);
 }
 if(!final){u=fmax(u,u*.0625f);a=fmax(a,a*.0625f);c=fmax(c,c*.0625f);d=fmax(d,d*.0625f);}
 vstore2(u,0,y+i*n+j);vstore2(a,0,y+(i+1)*n+j);
 vstore2(c,0,y+(i+2)*n+j);vstore2(d,0,y+(i+3)*n+j);
}
__kernel void back(__global const float* restrict dy,__global const float* restrict w,
    __global const float* restrict x,__global float* restrict dx,int k,int n){
 int j=get_global_id(0)*2,i=get_global_id(1)*4;
 float2 u=0,a=0,c=0,d=0;
 for(int q=0;q<n;q++){
  float2 z=(float2)(w[j*n+q],w[(j+1)*n+q]);
  u=fma(z,dy[i*n+q],u); a=fma(z,dy[(i+1)*n+q],a);
  c=fma(z,dy[(i+2)*n+q],c); d=fma(z,dy[(i+3)*n+q],d);
 }
 #define SAVE(t,z) {float2 h=vload2(0,x+(i+t)*k+j);vstore2(select((z)*.0625f,(z),h>0.f),0,dx+(i+t)*k+j);}
 SAVE(0,u);SAVE(1,a);SAVE(2,c);SAVE(3,d);
 #undef SAVE
}
// Accumulate independent slices. The bias is appended to the gradient.
__kernel void gradient(__global const float* restrict x,__global const float* restrict dy,
    __global float* restrict dw,int k,int n,int r){
 int j=get_global_id(0)*2,i=get_global_id(1)*4,slice=get_global_id(2);
 float2 u=0,a=0,c=0,d=0,e=0;
 int begin=r*slice;
 for(int q=begin;q<begin+r;q++){
  float2 z=vload2(0,dy+q*n+j);
  float4 h=vload4(0,x+q*k+i);
  u=fma(z,h.x,u);a=fma(z,h.y,a);
  c=fma(z,h.z,c);d=fma(z,h.w,d);e+=z;
 }
 int start=slice*(k+1)*n+j;
 vstore2(u,0,dw+start+i*n);vstore2(a,0,dw+start+(i+1)*n);
 vstore2(c,0,dw+start+(i+2)*n);vstore2(d,0,dw+start+(i+3)*n);
 if(i==0)vstore2(e,0,dw+start+k*n);
}
__kernel void adam(__global float* w,__global float* b,
    __global float* m,__global float* v,__global const float* g,
    int size,int n,int slices,float inv,float decay,float step){
 int j=get_global_id(0);
 if(j>=size)return;
 float a=0;
 for(int i=0;i<slices;i++)a+=g[i*size+j];
 a*=inv;
 float m0=m[j]=.9f*m[j]+.1f*a;
 float v0=v[j]=.995f*v[j]+.005f*a*a;
 float u=step*m0/(sqrt(v0)+1.e-7f);
 if(j<size-n)w[j]=w[j]*decay-u;
 else b[j-size+n]=b[j-size+n]*decay-u;
}
__kernel void prepare(__global const uchar* d,__global const int* idx,
   __global const float* mean,__global const float* scale,__global float* x,int at){
 int i=get_global_id(1),j=get_global_id(0);
 int id=idx[at+i];
 x[i*224+j]=clamp(((float)d[(size_t)id*240+j]-mean[j])*scale[j],-6.f,6.f);
}
__constant float pays[8]={1000.f,2000.f,3900.f,5200.f,8000.f,12000.f,16000.f,27000.f};
__kernel void cost(__global const uchar* d,__global const int* idx,__global const float* y,
                   __global float* dy,int at){
 int i=get_global_id(0);
 __global const uchar* v=d+(size_t)idx[at+i]*240;
 __global const float* z=y+i*48;
 __global float* g=dy+i*48;
 int event=v[224],de=v[225],ready=v[226],dealer=v[227],end=v[228],op=v[229],bonus=v[231];
 int net=*(__global const int*)(v+232),paid=*(__global const int*)(v+236);
 float mult=event==3?3.f-dealer:event<2?1.f/(1.f+.5f*dealer):1.f;
 float cash=fmax(0.f,paid*mult);
 int right=1;
 for(int r=1;r<7;r++)if(cash>pays[r])right++;
 float t=clamp((cash-pays[right-1])/(pays[right]-pays[right-1]),0.f,1.f);
 for(int a=0;a<5;a++){
  int off=a==0?0:a*8-1,n=a==0?7:8;
  if(a>0&&a!=event+1){for(int j=0;j<n;j++)g[off+j]=0.f;continue;}
  float mx=z[off];
  for(int j=1;j<n;j++)mx=fmax(mx,z[off+j]);
  float h[8],sum=0;
  for(int j=0;j<n;j++){h[j]=exp(z[off+j]-mx);sum+=h[j];}
  for(int j=0;j<n;j++){
   float label=a==0?(float)(event==j):(j==right?t:j==right-1?1.f-t:0.f);
   g[off+j]=(h[j]/sum-label)*(a?.74f:1.f);
  }
 }
 float tr=clamp(fabs((float)paid)/3000.f,0.f,1.f);
 #define LOGIT(j,t,w) g[j]=(1.f/(1.f+exp(-clamp(z[j],-30.f,30.f)))-(t))*(w)
 LOGIT(39,de,event>=2?.38f:0.f);
 LOGIT(40,tr,event==5?.45f:0.f);
 LOGIT(41,tr,event==6?.45f:0.f);
 LOGIT(42,clamp((bonus-16)/3.f,0.f,1.f),event<2?.24f:0.f);
 g[43]=clamp(z[43]-net*.000125f,-4.f,4.f)*.12f;
 LOGIT(44,op,.08f);LOGIT(45,ready,.14f);LOGIT(46,event<2,.16f);LOGIT(47,end>15,.06f);
 #undef LOGIT
}
