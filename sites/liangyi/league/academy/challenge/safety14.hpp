// Shared opponent features. Include inside Game. Input ends strictly before
// the next discard. All opponent accesses here refer to exposed information.
struct Field14 {
 B x[112]{};
 int n=0;
 void add(int a){assert(n<112);x[n++]=B(clamp(a,0,255));}
};
Field14 field14(int s,int j,int t,const Threat&th,bool announce=false)const{
 const int k=t/4,r=k%9;
 auto&me=p[s];auto&o=p[j];const U mask=th.safe;
 Field14 u;
 int count=0,other=0,early=0,orphan=0,center=0,first=0,last=0,whole=0,active=0;
 int firstRank=30,lastRank=0,earliest=30;
 for(U b=o.river;b;b&=b-1){
  int v=lsb(b),at=riverAt[j][v];bool same=k/9==v/9;
  count+=v>=27;other+=outside(v);early+=at<=5&&!outside(v);orphan+=at<=5&&outside(v);
  if(!outside(v))earliest=min(earliest,at);
  if(same){
   center+=!outside(v);first+=at<=4;last+=at>5;whole++;
   firstRank=min(firstRank,at);lastRank=max(lastRank,at);active+=at==th.at;
  }
 }
 int ch=0,pon=0,same=0,off=0,bonus=0,yd=0,outer=0,handHonors=0;
 LOOP(m,o.nm){
  auto&z=o.m[m];ch+=z.type==CHI;pon+=z.type==PON;
  if(z.kind>=27)handHonors++;
  else if(z.kind/9==k/9)same++;else off++;
  yd+=(z.kind>=31||z.kind==info.round||z.kind==o.wind)+(z.kind==o.wind&&z.kind==info.round);
  outer+=outside(z.kind)||(z.type==CHI&&outside(z.kind+2));
  LOOP(a,3+(z.type>=MINKAN))bonus+=red(z.tiles[a])+(z.tiles[a]/4==info.dor);
 }
 int rivals=0,open=0,otherSafe=0,openSafe=0,doraVisible=publicN[info.dor]+me.cnt(info.dor);
 int mySafe=0,nonRi=0,empties=0,earlyRi=0;
 SEAT(z)if(z!=j){
  rivals+=p[z].ri;open+=p[z].open;
  bool safeK=bool((p[z].river|safe[z])&bit(k));
  if(z!=s)nonRi+=safeK;
  if(p[z].ri){otherSafe+=safeK;earlyRi+=declaredAt[z]<=7;}
  if(p[z].open)openSafe+=safeK;
 }
 for(U b=me.kinds;b;b&=b-1){int v=lsb(b);mySafe+=bool(mask&bit(v));}
 u.add(th.mode);u.add(th.num);u.add(th.at);u.add(info.left);u.add(o.nm);u.add(th.kans);u.add(th.bonus);u.add(o.ip);
 u.add(j==dealer);u.add(k>=27);u.add(k>=27?5:min(r,8-r));u.add(publicN[k]+me.cnt(k));u.add(me.cnt(k));u.add(publicN[k]);u.add(k==info.dor);u.add(red(t));
 u.add((k>=31||k==info.round||k==o.wind));u.add((k==info.round)+(k==o.wind));u.add(k>=31);
 for(int v:{count,other,early,orphan,center,first,last,whole,active,firstRank,lastRank,earliest,ch,pon,same,off,bonus,yd,outer,handHonors})u.add(v);
 u.add(countb(mask));u.add(countb(mask&ORPH));u.add(th.num+3*o.open);
 u.add(th.num-th.at);u.add(mySafe);u.add(k<27&&info.dor/9==k/9?abs(k-info.dor):10);
 u.add(bool(me.river&bit(k)));u.add(rivals);u.add(open);
 assert(u.n==48);
 int path=0,side=0,edge=0,nearSafe=0;
 if(k<27){
  for(int dir: {r<=4?-1:1,r<=4?1:-1}){
   int span=dir==1?8-r:r;
   auto cnt=[&](int b){int a=k+dir*b;return span<b?5:publicN[a]+me.cnt(a);};
   auto seen=[&](int b){return span>=b&&bool(mask&bit(k+dir*b));};
   auto when=[&](int b){if(span<b)return 0;int at=riverAt[j][k+dir*b];return at==th.at&&at?24:at;};
   auto pub=[&](int b){return span>=b?publicN[k+dir*b]:5;};
   int a=cnt(1),b=cnt(2),c=cnt(3),h=span>=3&&!seen(3)&&a<4&&b<4;
   path+=h;side+=a<4;edge+=a<4&&b<4&&span==2;nearSafe+=seen(1)+seen(2);
   for(int v:{span,a,b,c,min(a,b),max(a,b),pub(1),pub(2),pub(3),int(seen(1)),int(seen(2)),int(seen(3)),when(1),when(2),when(3),h,h?(4-a)*(4-b):0,when(4),int(span>=1&&k+dir==info.dor),int(span>=2&&k+2*dir==info.dor)})u.add(v);
  }
 }
 u.n=88;u.add(path);u.add(side);u.add(edge);u.add(nearSafe);
 u.add(bool(mask&bit(k)));u.add(bool(o.river&bit(k)));u.add(riverAt[j][k]);u.add(!!(declaredAt[j]&&riverAt[j][k]==declaredAt[j]));
 for(int v:{nonRi,otherSafe,openSafe,doraVisible,earlyRi})u.add(v);
 u.add(rd);u.add(128+lead(j)/500);u.add(me.open);u.add(me.ri||announce);
 u.add(s==dealer);u.add(!!(me.ri&&me.ip)||announce);u.add(lead(s)/500+128);
 u.add(k==me.wind);u.add(4-countb(me.fixed[k]));
 double raw=hazard(s,j,t,th);
 u.add(int(raw*.115+.5));u.add(int(raw*.015+.5));
 assert(u.n==112);
 return u;
}
