#pragma once
#include <array>
#include <algorithm>
#include <cmath>
#include <cstring>
#include <fstream>
#include <stdexcept>
namespace align16{
constexpr int width=72;
struct Design{
 float x[width]{};
 int n=0;
 double prior[4]{};
 void add(double a){if(n==width)throw std::runtime_error("calibration overflow");x[n++]=float(a);}
 void fill(const unsigned char*a,const unsigned char*b,const float*z,double estimate,double cost){
  using namespace std;
  double raw=8.*z[0],risk=.001*cost,res=8.*z[2]+.001*estimate;
  double split=8.*(z[8]+z[9]),safe=8.*z[14]-risk;
  double direct=.34*raw+.30*res+.17*split+.19*safe;
  double priorEV=.001*estimate;
  auto val=[](const unsigned char*u){return u[249]>0&&u[249]<255?(u[249]-128)*.042:(u[250]-128)*.10;};
  double v=val(b)-val(a)-risk;
  double sw=max(0.,8.*z[1]),imp=sw*sw/(9.+sw*sw);
  double confidence=1./(1.+exp(-clamp(double(z[10]),-20.,20.)));
  double slope=1./(1.+exp(-clamp(double(z[3]),-20.,20.)));
  double lead=(a[242]-128)*.025,late=clamp((23.-a[3])/22.,0.,1.),weight=0.;
  double opp=a[6]>0,open=a[10]>0,decl=int(b[2])-int(a[2]);
  double shift=clamp(int(b[0])-int(a[0]),-1,1),advance=shift<0,back=shift>0;
  double ready=!a[0]&&!b[0],dora=int(b[42])-int(a[42]),cut=double(b[54])-double(a[54]);
  double low=clamp(direct,-1.,1.);
  double pace=(b[346]-a[346])/250.;
  double hand=(b[108]-a[108])/60.,fair=(b[109]-a[109])*.025;
  double front=(b[361]-a[361])*.05,move=(b[363]-a[363])*.05;
  double level=(a[198]?1.:0.),rush=(a[4]>0);
  double crowded=(a[8]>1);
  add(1.);add(direct);add(low);add((imp-.45)*1.5);add((confidence-.5)*1.8);add((slope-.25)*2.3);
  add((imp-.45)*direct);add((confidence-.5)*direct);add(priorEV);add(v);add(front);add(move);
  add(8.*z[4]);add(7.*z[5]);add(4.*z[6]);add(6.*z[7]);add(risk);add(4.*z[15]);
  add(8.*z[8]);add(8.*z[9]);add(res);add(safe);add(raw);add(split);
  add(opp);add(open);add(lead);add(late);add(a[1]);add(shift);add(advance);add(back);
  add(ready);add(decl);add(decl*late);add(decl*opp);add(decl*a[1]);add(decl*bool(b[64]&&a[64]));
  add(shift*late);add(shift*opp);add(shift*open);add(shift*a[1]);add((a[0]==2));add((a[0]>=3));
  add(late*direct);add(decl*direct);add(opp*direct);add(open*direct);add(shift*direct);add(ready*direct);
  add(dora);add(cut*.045);add(hand);add(fair);add(pace);add(a[71]-b[71]);
  add(a[2]&&b[2]);add(a[2]&&back);add(back&&opp);add(crowded);add(level);add(rush);
  add((b[251]-a[251])*.025);add((b[252]-a[252])*.03);
  int rd=a[213];double end=rd==7?1.:rd==6?.44:rd>=4?.15:.0;
  add(end);add(end*direct);add(end*lead);add(end*shift);
  add(7.*z[11]);add(7.*z[12]);add(7.*z[13]);add(end*decl);
  if(n!=width)throw std::runtime_error("bad calibration width");
  prior[0]=direct;prior[1]=z[11]*9.375;prior[2]=z[12]*7.5;prior[3]=z[13]*9.375;
 }
};
struct Correction{
 bool loaded=false;
 float w[4][width]{};
 void read(const std::string&path){
  std::ifstream f(path,std::ios::binary);loaded=false;
  if(!f)return;
  if(!f.read((char*)w,sizeof w)||f.peek()!=EOF)throw std::runtime_error("bad calibrated comparison "+path);
  loaded=true;
 }
 std::array<double,4> predict(const Design&d)const{
  std::array<double,4> out{};
  for(int j=0;j<4;j++){
   double v=d.prior[j];
   for(int i=0;i<width;i++)v+=d.x[i]*w[j][i];
   out[j]=v*(j?1./30.:1000.);
  }
  return out;
 }
};
inline Correction wait,advance;
}
