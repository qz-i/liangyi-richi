#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <stdexcept>
#include <string>
#include <cstring>
namespace paired {
using std::min;
using std::max;
using std::clamp;
using std::exp;
using std::sqrt;
constexpr int dim=288;
using byte=unsigned char;
inline double bounded(double x,double k){return x/(x+k);}
struct Features {
 float x[dim]{};
 int n=0;
 void put(double a){x[n++]=float(a);}
 double prior=0;
 // Shared nonlinear basis for differences between actions. No action ids,
 // initial seat ids, opponent model numbers, shuffle information or labels.
 void fill(const byte*f){
  int st=f[0],left=f[3];bool ready=!st,one=st==1,two=st==2;
  double turn=left*.25,dealer=f[1],ri=f[2],open=f[10]>0,threat=f[6]>0;
  double early=clamp((left-30.)/35.,0.,1.),last=clamp((18.-left)/16.,0.,1.);
  double late=clamp((36.-left)/32.,0.,1.);
  double power=f[42]-.74*f[45]+.54*f[22]+.085*f[24]+.24*!f[19];
  double big=clamp((power-1.)*.46,-.6,1.5);
  double fear=std::min(1.,.8*f[6]+.19*f[9]+.035*f[8]);
  double pace=.075+.12*min(2,int(f[6]))+.036*f[9]+.015*f[8]+.064*late;
  double turns=(1.-exp(-turn*pace))/pace;
  double leftN=max(25.,double(f[215]));
  double active=f[88]/3.,attack=f[104]*.1,draw=f[105]*.1;
  double time=min(1.,.043*left),width=bounded(active,18.);
  double hurry=clamp((19.-left)/16.,0.,1.);
  double liveValue=active/leftN;
  double benefit=1000.*f[4]+300.*f[5];
  double risk=f[228]<252?f[228]*12.5:f[229]*40.;
  double prob=f[227]/800.;
  double mu=f[249]>0&&f[249]<255?(f[249]-128)*42.:(f[250]-128)*100.;
  double winGuess=f[251]/255.,dangerGuess=f[252]/255.;
  double future=(f[254]-128)*8000./130.;
  double raw=mu*(1.-prob)-risk;
  double winning=0.,income=0.,placed=0.,safe=0.,quality=0.,theory=0.,opp=0.;
  if(ready){
   double r=attack*(1.72+.21*min(2,int(f[6]))),t=draw;
   double expect=(r*f[106]+t*f[107])*100./max(.01,r+t);
   double rate=(r+t)/leftN;
   // Competing hazards: either we win first or another player ends play.
   double rateAll=pace+rate;
   winning=(1.-exp(-turn*rateAll))*rate/rateAll;
   income=winning*(expect*(1.+.50*dealer)+benefit);
   placed=winning+(1.-winning)*exp(-turn*pace);
   quality=f[109]*50.;
   opp=ri*(1.-winning)*1000.;
   safe=(1.-winning)*(!ri)*clamp(1.-attack*.1,.1,1.);
   theory=income+placed*1380.-opp-1000.+(ri?0.:210.)-330.*ri*threat;
   if(!left)theory=1480.-1000.*ri;
  }else{
   double connected=f[121]/(one?17.:5.);
   double powerLive=(active+.72*f[132]/5.+.70*f[130]/12.);
   double step=1.-exp(-powerLive*turns/leftN);
   double readyChance=step;
   if(st>=2)readyChance*=min(.92,.55*connected*turns/leftN);
   if(st>=3)readyChance=step*.31*min(1.,turns*.23)*std::pow(.69,st-3);
   double speed=one?bounded(connected,4.8):two?.31+.19*bounded(connected,21.):.38;
   winning=readyChance*speed;
   double excess=(open?1550.:3670.)+1670.*min(4.,power)+f[22]*420.;
   double cost=one?.65*(f[142]/.012)+.35*excess:excess;
   income=winning*(cost*(1.+.49*dealer)+benefit);
   placed=readyChance;
   quality=one?f[139]/.023:0.;
   theory=income+placed*1200.-1400.+max(-150.,(1.-placed)*120.);
   if(!left)theory=-1750.;
  }
  // Point-scale prior. The fitted terms are learned from the two actual
  // settlements on the same deal, never the desirability of the teacher.
  double carry=theory*(1.-min(.75,prob))-risk;
  prior=raw*.35+carry*.65;
  put(.21*mu);put(.13*future);put(.35*theory);put(income*.21);
  put(price(f[224],10.)*.23);put(price(f[225],6.25)*.31);put(price(f[226],3.7)*.44);
  put(210.*prob);put(530.*prob*big);put(1200.*prob*threat);put(prob*1300.*winning);
  put(300.*placed);put(1250.*winning);put(1150.*winGuess);put(1600.*dangerGuess);
  put(520.*f[253]/255.);put(290.*f[255]*.01);put(120.*power);
  put(160.*open);put(190.*(f[40]>0&&open));put(150.*f[22]);put(45.*f[24]);put(75.*f[23]);
  put(105.*f[42]);put(88.*f[45]);put(83.*f[46]);put(37.*f[48]);put(85.*f[49]);
  put(10.*f[54]);put(9.*active);put(80.*f[103]);put(32.*f[14]);put(47.*f[15]);
  put(42.*f[19]);put(51.*f[20]);put(35.*f[25]);put(49.*f[26]);put(22.*f[28]);
  put(42.*f[34]);put(45.*f[35]);put(30.*f[36]);put(27.*f[37]);put(32.*f[38]);
  put(55.*f[49]);put(34.*f[50]);put(42.*f[51]);put(34.*f[52]);put(21.*f[53]);
  put(150.*(f[50]>=10));put(102.*(!f[19]));put(94.*(f[19]==1));put(110.*(f[17]==st));
  put(70.*(f[16]>st));put(110.*(f[18]==st));put(72.*f[76]);put(44.*f[77]);
  put(110.*ri);put(170.*st);put(350.*one);put(310.*two);put(410.*ready);
  put(50.*f[152]);put(65.*f[153]);put(38.*f[154]);put(32.*f[155]);put(57.*f[156]);
  put(38.*f[157]);put(47.*f[158]);put(68.*f[159]);put(93.*f[160]);put(40.*f[161]);
  put(50.*f[162]);put(42.*f[163]);put(26.*f[164]);put(36.*f[165]);put(88.*f[166]);
  put(42.*f[167]);put(92.*f[168]);put(70.*f[169]);put(32.*f[170]);put(66.*f[171]);
  put(26.*f[172]);put(36.*f[174]);put(40.*f[175]);put(35.*f[176]);put(48.*f[177]);
  put(42.*f[178]);put(47.*f[180]);put(27.*f[181]);
  put(2.1*f[182]);put(1.9*f[183]);put(2.5*f[184]);put(4.1*f[185]);put(2.1*f[186]);
  put(45.*f[187]);put(10.*f[188]);put(6.*f[89]);put(5.*f[90]);put(2.8*f[91]);
  put(2.5*f[92]);put(4.*f[93]);put(4.*f[94]);put(4.*f[95]);put(3.*f[96]);
  put(1.6*f[97]);put(1.4*f[98]);put(3.*f[99]);put(1.7*f[100]);put(18.*f[101]);put(22.*f[102]);
  put(31.*f[230]);put(115.*f[231]);put(94.*f[232]);put(45.*f[233]);put(42.*f[234]);
  put(24.*f[235]);put(34.*f[236]);put(25.*f[237]);put(37.*f[238]);put(29.*f[239]);
  put(42.*f[240]);put(18.*f[241]);put(110.*f[243]);put(18.*f[244]);put(86.*f[245]);
  put(46.*f[246]);put(37.*f[247]);
  if(n>128)throw std::runtime_error("utility common overflow");
  n=128;
  if(ready){
   put(440.*ri);put(375.*ri*threat);put(380.*ri*last);put(300.*ri*early);put(350.*ri*big);
   put(370.*ri*dealer);put(300.*ri*f[115]);put(280.*ri*f[71]);put(410.*ri*winning);put(360.*ri*(left<4));
   put(230.*f[71]);put(215.*(attack==0.));put(200.*(draw==0.));put(80.*attack);put(70.*draw);
   put(95.*f[108]*.1);put(5.*f[106]);put(4.*f[107]);put(.19*quality);put(2.*f[110]);
   put(40.*f[111]);put(55.*f[112]);put(56.*f[113]);put(47.*f[114]);put(5.*f[116]);
   put(5.*f[117]);put(4.*f[119]);put(5.*f[66]);put(4.*f[67]);put(42.*f[69]);
   put(300.*safe);put(340.*winning*threat);put(360.*winning*last);put(120.*dealer*attack);
   put(300.*(f[112]&&f[66]>=61));put(210.*(f[64]>=5));put(174.*(f[64]==1));
   put(175.*(f[64]<f[65]));put(220.*(ri&&f[64]<4));put(200.*(threat&&f[64]<4));
  }
  n=168;
  if(one||two){
   double mag=one?1.:.65;
   if(two)n=197;
   put(120.*active*(one?.18:.08));put(250.*width);put(320.*placed);put(360.*winning);
   put(130.*power);put(90.*power*width);put(137.*f[103]);
   for(int j:{120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,136,139,140,141,142,145,149})
    put(mag*f[j]*(j==149?7.:j==126||j==127||j==128||j==136?.90:2.3));
  }
  n=226;
  for(double context:{threat,late,big,open,static_cast<double>(dealer)}){
   put(context*170.*ready);put(context*110.*one);put(context*100.*st);put(context*110.*ri);
   put(context*7.*active);put(context*80.*val(f));put(context*68.*f[22]);put(context*44.*f[14]);
   put(context*425.*winning);put(context*.09*theory);put(context*115.*width);put(context*85.*f[103]);
  }
  if(n>dim)throw std::runtime_error("utility interaction overflow");
 }
 static double price(int x,double k){return k*x;}
 static double val(const byte*f){return f[42]-.75*f[45];}
};
struct Judge {
 double weight[dim]{};
 bool active=false;
 void read(const std::string&path){
  std::ifstream f(path);if(!f){active=false;return;}
  for(auto&x:weight)if(!(f>>x&&std::isfinite(x)))throw std::runtime_error("wrong pair coefficients");
  active=true;
 }
 double score(const byte*key)const{
  Features e;e.fill(key);double value=e.prior;
  for(int j=0;j<dim;j++)value+=e.x[j]*weight[j];
  return value;
 }
};
inline Judge model;
}
