// This index has no tile ID, deck, event, opponent ID, hand ID or random seed.
// It only measures the distance between two public prospective choices.
#include <cmath>
#include <algorithm>
#include <cstdint>
using V=const unsigned char*;
inline float distance18(V a,V x){
 V b=a+384,y=x+384;
 if(a[0]!=x[0]||b[0]!=y[0]||a[2]!=x[2]||b[2]!=y[2])return 1e5f;
 float d=0;
 auto add=[&](int p,float scale,float limit=3.f){
  float v=(int(a[p])-x[p])/scale;
  d+=std::min(limit,v*v);
 };
 auto change=[&](int p,float scale,float limit=4.f){
  float v=((int(b[p])-a[p])-(int(y[p])-x[p]))/scale;
  d+=std::min(limit,v*v);
 };
 auto both=[&](int p,float scale){add(p,scale);add(p+384,scale);};
 auto flag=[&](int p,float cost){if(bool(a[p])!=bool(x[p]))d+=cost;};
 add(3,a[3]<13?3.f:13.f,8.f);flag(6,4.f);flag(10,3.f);
 add(1,1.4f);add(8,3.f);add(4,1.8f);
 add(259,72.f);add(292,67.f);
 add(42,1.26f);change(42,.52f,8.f);add(45,1.35f);change(45,.85f);change(46,.9f);
 change(256,24.f,8.f);both(256,56.f);
 if(!a[0]){
  both(64,3.f);both(65,4.f);change(64,2.f);change(65,3.f);
  both(109,50.f);change(109,40.f);
  both(336,52.f);change(336,27.f);change(337,30.f);
  flag(64,3.f);flag(384+64,3.f);
  flag(243,3.f);flag(384+243,3.f);
  add(3,13.f);change(320,39.f);change(321,54.f);change(332,48.f);
 }else{
  add(54,a[0]==1?4.5f:10.5f);add(384+54,b[0]==1?5.5f:10.5f);
  change(54,a[0]==1?5.f:10.f,8.f);
  add(23,1.02f);add(24,1.9f);add(22,1.7f);change(23,1.f);
  add(25,1.45f);add(160,1.4f);change(160,.8f);
  change(44,1.1f);change(24,1.26f);change(25,1.3f);
  change(126,83.f);change(140,48.f);change(143,59.f);
  change(312,40.f);change(329,47.f);change(340,76.f);change(347,49.f);change(350,56.f);
  if(b[0]>a[0]){
   add(23,.9f);add(42,.8f);add(160,1.2f);add(3,14.f);add(44,.85f);
   flag(24,3.f);change(54,7.5f);change(343,73.f);
  }
 }
 return d;
}
extern "C" void compare18(int m,V protos,int n,V rows,float*score){
 for(int j=0;j<m;j++)for(int i=0;i<n;i++)score[j*n+i]=distance18(protos+864*j,rows+864*i);
}
