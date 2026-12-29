// One matched pair per row. Do not read the grouping fields as predictors.
__kernel void pivotprep(__global const uchar* raw,__global const int* idx,
   __global const float* mean,__global const float* scale,__global float* x,int at,
   __constant const int* columns){
 int i=get_global_id(1),j=get_global_id(0);
 int key=idx[at+i],swap_order=key<0;
 __global const uchar* v=raw+(size_t)(swap_order?~key:key)*864;
 int p=columns[j];
 int off=swap_order?384:0;
 int f=p<768?(int)v[swap_order?(p<384?p+384:p-384):p]:clamp(128+(int)v[p-384-off]-(int)v[p-768+off],0,255);
 x[i*640+j]=clamp(((float)f-mean[j])*scale[j],-6.f,6.f);
}
float p16(float z){return 1.f/(1.f+exp(-clamp(z,-24.f,24.f)));}
__kernel void pivotloss(__global const uchar* raw,__global const int* idx,__global const float* y,
                  __global float* dy,int at,float tune,float scale,float focus){
 int i=get_global_id(0);
 int key=idx[at+i],swap_order=key<0;
 __global const uchar* v=raw+(size_t)(swap_order?~key:key)*864;
 __global const float* z=y+i*16;
 __global float* g=dy+i*16;
 __global const uchar* a=v+(swap_order?800:768);
 __global const uchar* b=v+(swap_order?768:800);
 int ev=a[28],alt=b[28],h=a[29],hit=b[29];
 float first=(*(__global const int*)a)*.000125f,second=(*(__global const int*)b)*.000125f;
 float gain=second-first,mag=fabs(gain);
 float da=(*(__global const float*)(v+836)-*(__global const float*)(v+832))*.000125f;
 float cost=(*(__global const float*)(v+860)-*(__global const float*)(v+856))*.000125f;
 if(swap_order){da=-da;cost=-cost;}
 float win=(float)(alt<2)-(float)(ev<2),paid=(float)(alt==2)-(float)(ev==2);
 float draw=((alt>=5?second:0.f)-(ev>=5?first:0.f))*2.0f;
 float pos=fmax(0.f,second)-fmax(0.f,first);
 float neg=fmin(0.f,second)-fmin(0.f,first);
 // Signed and absolute effects are estimated in parallel. A large absolute
 // label is not a weight on its own signed label. This avoids tail selection.
 g[0]=clamp(z[0]-gain,-4.5f,4.5f)*tune;
 g[1]=.55f*(z[1]-mag);
 g[2]=.70f*clamp(z[2]+da-gain,-3.8f,3.8f);
 g[3]=.21f*(p16(z[3])-(float)(gain>0.f));
 g[4]=.32f*(z[4]-win);
 g[5]=.39f*(z[5]-paid);
 g[6]=.20f*(z[6]-draw);
 g[7]=.25f*(z[7]-(float)(hit-h));
 g[8]=.25f*(z[8]-pos);
 g[9]=.25f*(z[9]-neg);
 g[10]=.25f*(p16(z[10])-(float)(gain!=0.f));
 for(int r=0;r<3;r++){
  float a0=*(__global const float*)(a+16+4*r);
  float a1=*(__global const float*)(b+16+4*r);
  float ratio=(r==1?4.f:3.2f);
  g[11+r]=scale*(z[11+r]-ratio*(a1-a0));
 }
 g[14]=h||hit?0.f:.35f*clamp(z[14]-gain,-4.f,4.f);
 g[15]=.18f*(z[15]+cost-(first*h-second*hit));
 if(focus>0.f){
  float scalar=clamp(1.f+focus*((float)v[855]/88.f-1.f),.13f,3.6f);
  for(int j=0;j<16;j++)g[j]*=scalar;
 }
}
