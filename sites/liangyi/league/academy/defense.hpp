// Inference uses the acting player's tiles and public information only.
// Training observes potential ron payments after a simulated decision.
// There is a separate Poisson risk surface for closed, open and declared
// opponents, and for honors vs suits. The output is expected points paid.
struct Guard {
 static constexpr int width=768,N=6*width;
 int ix[40],n=0;
 static double inverse(double x){
  // exp(x), range reduced without a dependency on a web math library.
  x=max(-11.,min(x,2.));
  int z=int(x*1.4426950408889634+12.)-12;
  double a=x-z*.6931471805599453;
  return (1.+a*(1.+a*(.5+a*(1./6+a*(1./24+a*(1./120+a/720.))))))*(double(1<<(z+18))/262144.);
 }
 template<class T> double estimate(const T*w)const{
  double v=0.; LOOP(j,n)v+=w[ix[j]];
  return inverse(v);
 }
};
B riverAt[4][34]{},declaredAt[4]{};
void noteRiver(int s,int t,bool ri){
 int at=p[s].discards+1;
 if(!riverAt[s][t/4])riverAt[s][t/4]=at;
 if(ri)declaredAt[s]=at;
}
struct Threat{
 U safe,visible;
 int ri,mode,num,at,kans,bonus;
 bool dealer;
};
Threat threat(int j) const{
 auto &o=p[j];auto mask=o.river|safe[j];
 int mode=o.ri?2:o.open?1:0;
 int kans=0,bonus=0;
 LOOP(i,o.nm){
  const auto&m=o.m[i];kans+=m.type>=MINKAN;
  LOOP(q,3+(m.type>=MINKAN))bonus+=red(m.tiles[q])+(m.tiles[q]/4==info.dor);
  if(m.type!=CHI)bonus+=(m.kind==o.wind)+(m.kind==info.round)+(m.kind>=31);
 }
 return {mask,o.river,int(o.ri),mode,o.discards,int(declaredAt[j]),kans,bonus,j==dealer};
}
bool guards(Guard&f,int s,int j,int k,const Threat&th)const{
 if(th.safe&bit(k))return false;
 const auto &hero=p[s],&o=p[j];
 int pub=publicN[k],own=hero.cnt(k);
 int known=pub+own;
 bool honor=k>=27;
 if(honor&&known>=4)return false;
 const int block=(th.mode*2+int(honor))*Guard::width;
 auto mark=[&](int t){f.ix[f.n++]=block+t;};
 mark(0);mark(1+min(19,th.num));mark(21+min(19,th.at));
 mark(41+min(4,o.nm));mark(46+min(6,th.bonus));
 mark(53+min(2,th.kans));mark(56+(info.dor==k));
 mark(58+min(5,countb(th.safe)/4));
 mark(64+o.ip);mark(66+(info.left==0));
 mark(68+min(12,(o.nm>0)*4+min(o.discards/3,8)));
 mark(81+min(7,th.num-th.at));
 if(honor){
  mark(90+5*pub+own);
  mark(117+5*(int(k>=31)+2*(k==info.round)+4*(k==o.wind))+known);
  mark(160+5*(k==info.dor)+known);
  mark(170+5*min(4,th.num/4)+known);
  mark(200+countb(th.visible>>27));
  return true;
 }
 int m=k%9,r=m<5?m:8-m;
 auto knownCount=[&](int u){return publicN[u]+hero.cnt(u);};
 mark(90+r*5+known);mark(115+r*5+pub);
 int path=0,blocked=0,side=0;
 for(int dir=-1;dir<=1;dir+=2){
  int span=dir==1?8-m:m;
  if(span<=0)continue;
  int u=k+dir,near=knownCount(u),gap=span>=2?knownCount(u+dir):5;
  int at=riverAt[j][u],at2=span>=2?riverAt[j][u+dir]:0;
  bool suji=span>=3&&(th.safe&bit(k+3*dir));
  int ok=span>=3&&!suji;
  path+=ok;
  if(ok&&(near==4||gap==4))blocked++;
  int cl=span<2?0:span==2?1:suji?2:3;
  mark(140+cl*30+near*6+gap);
  mark(260+cl*5+publicN[u]);
  mark(280+cl*10+(!at?0:at==th.at?9:min(8,at)));
  mark(320+cl*10+(!at2?0:at2==th.at?9:min(8,at2)));
  mark(360+cl*6+min(5,(at>0)+2*(at2>0)+2*int(near==4||gap==4)));
  if(span>=3){
   int at3=riverAt[j][k+dir*3];
   mark(384+min(r,4)*10+(!at3?0:at3==th.at?9:min(8,at3)));
   mark(434+cl*4+int(at>0)+2*int(at2>0));
  }
  if(near==4||at)side++;
 }
 mark(450+r*9+path*3+blocked);
 mark(495+r*3+side);mark(510+5*(path-blocked)+known);
 mark(525+5*int(k==info.dor)+r);
 mark(535+min(8,abs(info.dor-k)));
 mark(544+min(8,countb(th.visible&(U(511)<<(k/9*9)))));
 mark(553+3*r+min(path,2));
 int flag=0;
 if(m>0&&m<8){
  int l=knownCount(k-1),h=knownCount(k+1);flag=min(l,h)+5*max(l,h);
  mark(570+flag+25*min(2,path-blocked));
 }
 mark(645+r*15+min(known,4)*3+min(2,path-blocked));
 assert(f.n<=40);return true;
}
#include "guard-table.hpp"
double hazard(int s,int j,int t,const Threat&th) const{
 Guard f;
 if(!guards(f,s,j,t/4,th))return 0.;
 auto base=f.estimate(guardTable);
 return base*(red(t)?1.50:1.)*(th.dealer?1.5:1.)*6000.;
}
