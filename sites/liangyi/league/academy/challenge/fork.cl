// Matched-counterfactual network. Both alternatives are treated symmetrically.
// Labels use only the final change and type of settlement for the same seat.
// Data layout follows Matched, including its two independent public keys.
__kernel void pairprep(__global const uchar* raw,__global const int* idx,
   __global const float* mean,__global const float* scale,__global float* x,int at){
 int i=get_global_id(1),j=get_global_id(0);
 int id=idx[at+(i>>1)];
 x[i*256+j]=clamp(((float)raw[(size_t)id*544+(i&1)*256+j]-mean[j])*scale[j],-6.f,6.f);
}
float safe_sigmoid(float z){return 1.f/(1.f+exp(-clamp(z,-25.f,25.f)));}
__kernel void pairloss(__global const uchar* raw,__global const int* idx,__global const float* y,
                   __global float* dy,int at,float mix){
 int i=get_global_id(0);
 __global const uchar* v=raw+(size_t)idx[at+i]*544;
 float pred[2],vals[2],diffs[2];int instant[2],event[2];
 for(int k=0;k<2;k++){
  __global const float* z=y+(i*2+k)*16;
  __global float* g=dy+(i*2+k)*16;
  int outcome=event[k]=v[540+k], hit=instant[k]=v[542+k];
  int net=*(__global const int*)(v+512+4*k);
  int forecast=*(__global const short*)(v+532+2*k);
  int loss=*(__global const short*)(v+528+2*k);
  float h[7],mx=z[0],sum=0.f;
  for(int j=1;j<7;j++)mx=fmax(mx,z[j]);
  for(int j=0;j<7;j++){h[j]=exp(z[j]-mx);sum+=h[j];}
  for(int j=0;j<7;j++)g[j]=hit?0.f:.22f*(h[j]/sum-(float)(j==outcome));
  vals[k]=net*.000125f;
  diffs[k]=pred[k]=z[7]+forecast*.000125f;
  diffs[k]-=vals[k];
  g[7]=hit?0.f:.12f*clamp(diffs[k],-3.f,3.f);
  g[8]=hit||outcome>1?0.f:.17f*(z[8]-vals[k]);
  g[9]=hit||outcome!=2?0.f:.1f*(z[9]-vals[k]);
  g[10]=hit||outcome!=3?0.f:.15f*(z[10]-vals[k]);
  g[11]=hit?0.f:.07f*(safe_sigmoid(z[11])-(float)(outcome<2));
  g[12]=.07f*(safe_sigmoid(z[12])-(float)(outcome==2));
  g[13]=.07f*(safe_sigmoid(z[13])-(float)hit);
  g[14]=0.f;
  g[15]=0.f;
 }
 if(!instant[0]&&!instant[1]){
  // Both actions survived, controlling for the immediate ron term.
  float d=clamp(diffs[1]-diffs[0],-3.f,3.f)*mix;
  float w=(float)(event[1]<2)-(float)(event[0]<2);
  float r=(float)(event[1]==2)-(float)(event[0]==2);
  float n=(y[i*32+30]-y[i*32+14])-w;
  float c=(y[i*32+31]-y[i*32+15])-r;
  dy[i*32+7]-=d;dy[i*32+23]+=d;
  dy[i*32+14]=-.32f*n;dy[i*32+30]=.32f*n;
  dy[i*32+15]=-.26f*c;dy[i*32+31]=.26f*c;
 }
}
