#pragma once
#include "equity.hpp"
#include <algorithm>
#include <cstring>
#include <cmath>
#include <stdexcept>
namespace calls17 {
using std::min;
using std::max;
struct Packet{
 unsigned char x[640]{};
 void fill(const unsigned char*input,const int*before,int button,int rd){
  std::memcpy(x,input,320);
  int n=320;
  auto put=[&](double v){if(n>=640)throw std::runtime_error("offer packet");x[n++]=std::clamp(int(v+.5),0,255);};
  auto signedFeature=[&](double v){put(v+128.);};
  int player=0,above=0,tied=0,low=100000,high=-100000,close=100000;
  for(int j=1;j<4;j++){
   int diff=before[j]-before[0];
   above+=diff>0;tied+=diff==0;
   high=max(high,diff);low=min(low,diff);
   if(abs(diff)<abs(close))close=diff;
   signedFeature(diff/200.);signedFeature(diff/90.);signedFeature(diff/500.);
   put(button==j);put(std::abs(diff)<=2400);put(std::abs(diff)<=5800);
  }
  put(button==0);put(rd);put(rd==7);put(above);put(tied);
  signedFeature(high/265.);signedFeature(low/265.);signedFeature(close/96.);
  put(above==0&&rd==7);put(above<2&&rd>=6);put(above>=2&&rd>=6);put(above==3&&rd==7);
  for(int role=1;role<=3;role++){
   double base=tables::scores.estimate(rd,button,0,before,role);
   put(base*250.);
   for(int cash:{1400,3000,5200,8500,13000}){
    double sum=0;
    for(int j=1;j<4;j++){
     int board[4];std::memcpy(board,before,sizeof board);board[0]+=cash;board[j]-=cash;
     int r=rd+(button!=0);double delta;
     if(r==8){
      int ahead=0,ties=0;
      for(int k=1;k<4;k++){ahead+=board[k]>board[0];ties+=board[k]==board[0];}
      delta=role==1?double(!ahead&&!ties):role==3?double(2*ahead+ties<=2):1.-(ahead+.5*ties)/3.;
     }else delta=tables::scores.estimate(r,(button+(button!=0))%4,0,board,role);
     sum+=delta-base;
    }
    signedFeature(sum*70.);
   }
  }
  // Compare the plausible points available to an open hand to each gap.
  double amount=std::max(1000.,input[144+135]*88.)*(button?1.:1.5)+300.*input[5]+1000.*input[4];
  for(int j=1;j<4;j++){
   int d=before[j]-before[0];
   signedFeature((d-amount)/120.);signedFeature((d-2.*amount)/120.);
   put(d>0&&d<=amount);put(d>0&&d<=2.*amount);
  }
  put(input[3]<12);put(input[3]<4);put(input[0]!=input[144]);put(input[144]==0);
  if(n!=384)throw std::runtime_error("unexpected offer context length");
  for(int i=0;i<144;i++)signedFeature((int(input[i+144])-input[i])*(i>=128?.6:1.));
  for(int i=0;i<112;i++){
   double w=i<32?input[0]-input[144]:i<64?input[3]/60.:i<96?double(input[6]>0):double(!input[10]);
   signedFeature(w*(int(input[i+144])-input[i]));
  }
 }
};
inline double utility(const int*score,int rd,int button,int r){
 if(rd<8)return tables::scores.estimate(rd,button,0,score,r);
 int ahead=0,eq=0;
 for(int i=1;i<=3;i++){ahead+=score[i]>score[0];eq+=score[i]==score[0];}
 return r==1?double(!ahead&&!eq):r==3?double(2*ahead+eq<=2):(3.-ahead-.5*eq)/3.;
}
}
