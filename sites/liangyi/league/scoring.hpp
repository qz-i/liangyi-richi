#pragma once
#include "common.hpp"
struct Info{int round,dealer,left,dor,ura; bool first;};
Score score(const Player&p,int tile,int src,const Info&i){ // 0 draw 1 discard 2 rinshan 3 chankan
 const bool self=src%2==0, closed=!p.open;int k=tile/4;
 int c[34]={},norm[34]={},suits=0,aka=0,om=0,ur=0;U all=0;bool balanced=true;
 LOOP(t,34){
  c[t]=p.cnt(t)+(t==k);
  norm[t]=c[t]+__builtin_popcount(p.fixed[t]);
  if(norm[t]){all|=bit(t);suits|=1<<(t/9);}
  if(red(4*t)&&(((p.hand[t]|p.fixed[t])&1)||tile==4*t))aka++;
 }
 om=norm[i.dor];ur=p.ri?norm[i.ura]:0;
 LOOP(j,p.nm)if(p.m[j].type>=MINKAN)norm[p.m[j].kind]--;
 for(U q=all;q;q&=q-1){int t=lsb(q);if(norm[t]!=norm[mirror(t)]){balanced=false;break;}}
 int h0=0,z0=0;U a0=0,b0=0;auto add=[&](int y,int x=1){a0|=bit(y);h0+=x;};auto yak=[&](int y,int n=1){b0|=bit(y);z0+=n;};
 if(p.ri){if(p.dr)add(DOUBLE_RI,2);else add(RI);if(p.ip)add(IP);}
 if(self&&closed)add(TUMO);if(src==2)add(RIN);else if(src==3)add(ROBKAN);else if(!i.left)add(self?LASTDRAW:LASTRON);
 if(self&&closed&&!p.nm&&i.first&&p.draws==1)yak(p.wind==27?TENHOU:CHIIHOU);
 if(suits==8)yak(TSUISO);if(!(all&~ORPH)&&!(suits&8))yak(CHINROU);
 if(!(all&~GREEN))yak(RYUISO);
 if(!p.nm&&all==ORPH)yak(c[k]==2?KOKU13:KOKU);
 if(!p.nm&&__builtin_popcount(suits)==1&&!(suits&8)){
  bool good=true,pure=true;int start=k/9*9;
  LOOP(j,9){int n=(j==0||j==8)?3:1;good&=c[start+j]>=n;pure&=c[start+j]-(start+j==k)==n;}
  if(good)yak(pure?PURE9:CHUUREN);
 }
 if(balanced)add(LY,closed?4:3);
 if(!(all&ORPH))add(TAN);
 if((suits&8)&&(suits&7)&&!(all&~ORPH))add(HONROU,3);
 if(__builtin_popcount(suits&7)==1){if(suits&8)add(HONITSU,closed?3:2);else add(CHINITSU,closed?6:5);}
 Score best;
 auto consider=[&](int h,int z,U a,U b,int fu,int raw,int wait){
  if(!h&&!z)return;
  h+=om+ur+aka;if(om)a|=bit(OMOTE);if(ur)a|=bit(URA);if(aka)a|=bit(AKA);
  int plus=h>=4?(fu>=100?2:fu>=70?1:0):0;
  int x=h+2+plus,base=z?8000*z:x>=15?8000:x>=13?6000:x>=10?4000:x>=8?3000:x==7?2000:min(2000,fu<<x);
  if(!z&&plus)a|=bit(plus==1?PLUS1:PLUS2);
  if(!z&&x>=15)a|=bit(KAZOE);
  if(make_tuple(base,z,x,fu)>make_tuple(best.base,best.yak,best.han+2+best.plus,best.fu))
    best={z?b:a,h,fu,raw,plus,base,z,wait,om,aka,ur};
 };
 if(!p.nm&&all==ORPH){consider(h0-3-(balanced?4:0),z0,a0,b0,0,0,c[k]==2?KOKU13W:KOKUW);return best;}
 if(!p.nm&&(p.odd^bit(k))==0){
  U y=a0|bit(CHIITOI);
  if(p.four||p.cnt(k)==3)y|=bit(FOURPAIR);
  consider(h0+2,z0,y,b0,25,25,TANKI);
 }
 split(c,[&](int pair,int*g,int n){
  LOOP(j,p.nm)g[n+j]=p.m[j].kind+(p.m[j].type==CHI?0:34);
  for(int idx=-1;idx<n;idx++){
   int wait;
   if(idx==-1){if(pair!=k)continue;wait=TANKI;}
   else if(g[idx]>=34){if(g[idx]!=k+34)continue;wait=SHANPON;}
   else {int d=k-g[idx];if(d<0||d>2)continue;wait=d==1?KANCHAN:(g[idx]%9==0&&d==2)||(g[idx]%9==6&&d==0)?PENCHAN:RYANMEN;}
   int h=h0,z=z0;U a=a0,b=b0;
   auto y=[&](int v,int hn=1){a|=bit(v);h+=hn;};auto nat=[&](int v,int zn=1){b|=bit(v);z+=zn;};
   int seq[27]={},ns=0,nc=0,nk=0,twins=0,eyes=pair>=31?2:2*((pair==p.wind)+(pair==i.round));
   int fu=20+eyes+2*(wait==TANKI||wait==KANCHAN||wait==PENCHAN)+(closed&&!self?10:0);
   U trip=0;bool outer=outside(pair);
   LOOP(j,4){
     if(g[j]<34){int t=g[j];ns++;twins+=++seq[t]%2==0;outer&=t%9==0||t%9==6;continue;}
     int t=g[j]-34;trip|=bit(t);bool o=outside(t);outer&=o;
     bool concealed=(j<n||p.m[j-n].type==ANKAN)&&(self||idx!=j);
     bool kan=j>=n&&p.m[j-n].type>=MINKAN;
     nc+=concealed;nk+=kan;fu+=(kan?8:2)*(concealed?2:1)*(o?2:1);
   }
   bool pin=ns==4&&wait==RYANMEN&&!eyes;
   if(pin){if(closed)y(PIN);else{fu+=10;a|=bit(OPENPIN);}}else if(self)fu+=2;
   if(twins==2)y(RYAN,closed?4:3);
   else if(twins==1){if(closed)y(IPPEI);else{fu+=10;a|=bit(OPENIP);}}
   if(trip&bit(p.wind))y(SELF);if(trip&bit(i.round))y(ROUND);
   LOOP(t,3)if(trip&bit(31+t))y(HAKU+t);
   if(!ns)y(TOI,2);
   if(nc==4)nat(wait==TANKI?SUANTANKI:SUAN);else if(nc==3)y(SANAN,2);
   if(nk==4)nat(SUUKAN,2);else if(nk==3)nat(SANKAN);
   int dragons=countb(trip>>31),winds=countb((trip>>27)&15);
   if(dragons==3)nat(DAISAN);else if(dragons==2&&pair>=31)y(SHOSAN,2);
   if(winds==4)nat(DAISHI,2);else if(winds==3&&pair>=27&&pair<=30)nat(SHOSHI);
   LOOP(t,7)if(seq[t]&&seq[t+9]&&seq[t+18]){y(THREESEQ,closed?2:1);break;}
   if(trip&(trip>>9)&(trip>>18)&511)y(THREETRIP,3);
   for(int t:{0,9,18})if(seq[t]&&seq[t+3]&&seq[t+6]){y(STRAIGHT,closed?2:1);break;}
   if(outer&&ns){if(suits&8)y(CHANTA,closed?2:1);else y(JUNCHAN,closed?3:2);}
   consider(h,z,a,b,(fu+9)/10*10,fu,wait);
  }
  return false;
 });
 return best;
}
