// Label offsets 112: amount, 114: established predictor, followed by
// counts for current holdings, waits, tenpai and future public events.
__kernel void shieldprep(__global const uchar* raw,__global const int* idx,
   __global const float* mean,__global const float* scale,__global float* x,int at){
 int i=get_global_id(1),j=get_global_id(0);
 int id=idx[at+i];
 x[i*112+j]=clamp(((float)raw[(size_t)id*128+j]-mean[j])*scale[j],-6.f,6.f);
}
__kernel void shieldloss(__global const uchar* raw,__global const int* idx,__global const float* y,
                   __global float* dy,int at,float tilt){
 int i=get_global_id(0);
 __global const uchar* v=raw+(size_t)idx[at+i]*128;
 __global const float* z=y+i*16;
 __global float* g=dy+i*16;
 int paid=*(__global const ushort*)(v+112);
 int hold=v[116],wait=v[117],ready=v[118],dist=v[119],len=v[120],one=v[121],next=v[122],live=v[123],remain=v[124],terminal=v[127];
 int use=v[12]&&!v[92]&&!(v[9]&&v[11]>=4);
 float amount=fmin(paid*.000125f,3.f);
 float s[16];for(int j=0;j<16;j++)s[j]=1.f/(1.f+exp(-clamp(z[j],-22.f,22.f)));
 g[0]=use?(s[0]-(float)(paid>0))*2.4f*tilt:0.f;
 g[1]=use?(exp(clamp(z[1],-16.f,1.f))-amount)*1.25f*tilt:0.f;
 g[2]=paid>0?(s[2]*3.f-amount)*.62f:0.f;
 g[3]=(s[3]-wait)*.6f;
 g[4]=(s[4]-ready)*.3f;
 g[5]=(s[5]-(float)(dist<=1))*.11f;
 g[6]=(s[6]*remain-hold)*.32f;
 g[7]=(s[7]*remain-live)*.12f;
 g[8]=len?(s[8]-one)*.68f:0.f;
 g[9]=len?(s[9]*len-next)*.32f:0.f;
 g[10]=(s[10]-(float)(terminal==1))*.11f;
 g[11]=(s[11]-(float)(terminal==2))*.05f;
 g[12]=(s[12]-(float)(terminal==3))*.04f;
 g[13]=(s[13]-(float)(hold>=2))*.11f;
 g[14]=(s[14]-(float)(hold>=1))*.085f;
 g[15]=(s[15]-(float)(dist<=2))*.07f;
}
