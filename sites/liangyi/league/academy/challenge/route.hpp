// Included inside Game. All feature extraction is shared by training,
// public-position reproduction and play. Never pass wall seats or labels.
struct RouteTable {
 int unseen[34]{},known=0,contest=0,declared=0,first=0;
 double mass[34]{},ron[34]{},release[34]{},chance[34]{};
 U safeRi=0,goodRi=~U(0);
 Threat th[4]{};
};
RouteTable publicTable(int s)const{
 RouteTable t;const auto&me=p[s];
 SEAT(j)if(j!=s){
  t.th[j]=threat(j);t.declared+=p[j].ri;t.contest+=p[j].open;
  if(p[j].ri){t.safeRi|=t.th[j].safe;t.goodRi&=t.th[j].safe;}
 }
 if(!t.declared)t.goodRi=0;
 double sum=0;
 LOOP(k,34){
  int pub=publicN[k],n=me.cnt(k);t.unseen[k]=4-n-pub;assert(t.unseen[k]>=0);
  double remain=shelf::mass[shelf::slot(info.left,k,info.dor,me.wind,info.round,pub,n)];
  if(!remain)remain=1.;
  t.mass[k]=remain*t.unseen[k];sum+=t.mass[k];t.known+=t.unseen[k];
  int u=0,v=0;SEAT(j)if(j!=s){
   u+=bool(p[j].river&bit(k));v+=k>=31||k==p[j].wind||k==info.round;
  }
  double loose=(k>=27?(pub?1.55:v?1.09:1.38):outside(k)?1.32:k%9==1||k%9==7?1.09:.84);
  if(k==info.dor)loose*=.62;
  if(t.declared){loose+=(1.0-loose)*min(1.,.29*t.declared);loose*=t.safeRi&bit(k)?1.20:.88;}
  t.release[k]=loose;
  t.chance[k]=clamp(.85+(loose-1.)*.47+.07*u,.46,1.35);
 }
 double factor=t.known/max(1.,sum);
 LOOP(k,34){
  t.mass[k]*=factor;
  t.ron[k]=t.mass[k]*t.release[k];
 }
 return t;
}
struct Road {
 static constexpr int size=224;
 B f[size]{};
 int n=0;
 void add(double x){assert(n<size);f[n++]=B(clamp(int(x+.5),0,255));}
 void set(int k,double x){assert(k<size);f[k]=B(clamp(int(x+.5),0,255));}
};
struct Exit {
 double ron=0,tsumo=0,amount=0,drawPay=0,mixed=0,quality=0,high=0,low=0;
 int alive=0,valid=0,ready=0,terminal=0,cheap=0;
};
struct Ahead {
 double live=0,linked=0,contact=0,pair=0,free=0,ready=0,bonus=0,wide=0,weak=0;
 double total=0,rich=0,speed=0,peak=0,cash=0,paid=0,open=0,winning=0,center=0,good=0;
 double self=0,pon=0,chi=0,redundant=0,secure=0,danger=0,overall=0;
};
static int basicBonus(const Score&sc,int more){
 if(sc.yak)return sc.base;
 int han=sc.han+more;
 int plus=han>=4?(sc.fu>=100?2:sc.fu>=70?1:0):0;
 int exp2=han+2+plus;
 return exp2>=15?8000:exp2>=13?6000:exp2>=10?4000:exp2>=8?3000:exp2==7?2000:min(2000,sc.fu<<exp2);
}
static double plusValue(const Score&sc,double p1,double p2){
 if(!sc.base)return 0.;
 return sc.base+(basicBonus(sc,1)-sc.base)*p1+(basicBonus(sc,2)-sc.base)*p2;
}
// Estimate every legal wait separately. A tile win by discard can be forbidden
// while self-drawing it remains valid. Visible counts include the spent cuts.
Exit waitProjection(int s,const RouteTable&t,Player&a,U wa,U river,bool ri,int drawKind=-1,bool detailed=false)const{
 Exit z;bool fur=wa&river;
 Info shown=info;shown.first=false;shown.left=1;
 a.ri=ri;
 a.dr=detailed&&ri&&info.first&&!a.discards;
 double gross=0,qty=0;
 for(U q=wa;q;q&=q-1){
  int k=lsb(q),left=t.unseen[k]-(k==drawKind);
  if(left<=0)continue;
  int mask=15&~(a.hand[k]|a.fixed[k]);if(!mask)continue;
  if(red(4*k)&&(mask&14))mask&=14;
  int target=4*k+lsb(mask);
  shown.ura=0;while(a.hand[shown.ura]||a.fixed[shown.ura]||shown.ura==k)++shown.ura;
  Score v=score(a,target,fur?0:1,shown);
  Score ts=detailed&&!fur?score(a,target,0,shown):v;
  if(!ts.base&&!v.base)continue;
  // First-order ura expectation using the number of unseen indicators.
  // A tile held twice yields two han from a single matching indicator.
  double p1=ri?.295:0.,p2=ri?.092:0.;
  if(detailed&&ri){
   int one=0,two=0,three=0;
   for(U m=a.kinds|bit(k);m;m&=m-1){
    int b=lsb(m),u=b<27?(b%9==0?b+8:b-1):b==27?30:b==31?33:b-1;
    int copies=t.unseen[u]-(u==k)-(u==drawKind);
    int value=a.cnt(b)+(k==b);
    if(value==1)one+=copies;if(value==2)two+=copies;if(value>=3)three+=copies;
   }
   int unknown=max(1,t.known-1-(drawKind>=0));
   double ipp=info.left>=4?.165:info.left*.034;
   p1=(one*(1.-ipp)+ipp*max(0,unknown-one-two-three))/unknown;
   p2=(two+three+ipp*one)/unknown;
  }
  double active=left*t.mass[k]/t.unseen[k];
  double discard=(fur||!v.base)?0.:active*t.release[k];
  double self=ts.base?active:0.;
  double ronPay=plusValue(v,p1,p2)*4.;
  double tsumoPay=plusValue(ts,p1,p2)*4.;
  z.ron+=discard;z.tsumo+=self;
  z.amount+=discard*ronPay;z.drawPay+=self*tsumoPay;
  if(discard)z.valid+=left;
  if(self)z.alive+=left;
  z.ready+=left;
  z.terminal+=outside(k)*left;
  z.cheap+=(ronPay<=2600&&discard>0)*left;
  z.high=max(z.high,max(ronPay,tsumoPay));
  double weight=discard*.63+self*.37;
  double expected=discard*ronPay*.63+self*tsumoPay*.37;
  gross+=expected;qty+=weight;
 }
 a.ri=a.dr=false;
 if(z.ron)z.amount/=z.ron;
 if(z.tsumo)z.drawPay/=z.tsumo;
 z.mixed=qty;
 z.quality=(gross+qty*(1400.+honba*300+pot*1000))/(qty+4.65);
 return z;
}
static int publicDraw(const Player&a,int kind){
 int mask=15&~(a.hand[kind]|a.fixed[kind]);
 if(mask&14)mask&=14;
 return mask?4*kind+lsb(mask):-1;
}
static bool simpleOpenRoute(const Player&a,int round){
 bool simple=!(a.kinds&ORPH);
 LOOP(j,a.nm){
  const auto&m=a.m[j];
  if(m.type!=CHI&&(m.kind>=31||m.kind==a.wind||m.kind==round))return true;
  if(outside(m.kind)||(m.type==CHI&&outside(m.kind+2)))simple=false;
 }
 for(U q=a.kinds>>27;q;q&=q-1){
  int k=27+lsb(q);
  if(a.cnt(k)>=3&&(k>=31||k==a.wind||k==round))return true;
 }
 return simple;
}

// Project the next improving draw, with the choice of discard optimised
// *after* the draw. Shared counts are fixed at the actual public position.
Ahead followRoad(int s,const RouteTable&t,const Player&init,int cut,int st,U moves)const{
 Ahead out;Player a=init;U ownRiver=a.river|(cut<0?0:bit(cut));
 for(U mask=moves;mask;mask&=mask-1){
  int k=lsb(mask);double mult=t.mass[k];
  if(mult<=0)continue;
  int id=publicDraw(a,k);if(id<0)continue;
  bool pon=a.cnt(k)>=2,chi=false;
  if(k<27){
   int r=k%9;
   chi=(r>=2&&a.cnt(k-1)&&a.cnt(k-2))||(r>=1&&r<=7&&a.cnt(k-1)&&a.cnt(k+1))||(r<=6&&a.cnt(k+1)&&a.cnt(k+2));
  }
  a.add(id);View view;view.read(a);
  double best=-1.,quick=0.,peek=0.,amt=0.,quality=0.,pw=0.,pri=0.,cover=0,open=0,contact=0,carry=0.;
  int opts=0;
  for(U q=a.kinds;q;q&=q-1){
   int j=lsb(q);if(j==k)continue;
   auto part=view.minus(a,j);bool single=a.cnt(j)==1;
   U wa=0;
   if(st==1){wa=view.ready(a,j,single,part);if(!wa)continue;}
   else if(view.shape(a,j,single,part)!=st-1)continue;
   int rem=a.first(j);a.drop(rem);
   double v=0,w=0,val=0,wi=0,top=0,sp=0;
   bool canOpen=simpleOpenRoute(a,info.round);
   if(st==1){
    auto e=waitProjection(s,t,a,wa,ownRiver|bit(j),!a.open,k);
    w=e.mixed;wi=e.ron;v=e.quality;top=e.high;sp=e.tsumo;
    val=(e.amount*e.ron*.63+e.drawPay*e.tsumo*.37)/max(.001,w);
    if(e.ready)opts++;
   }else{
    auto next=improvements(a,j,st-1);
    double nice=0.,pair=0.;
    for(U b=next;b;b&=b-1){
     int u=lsb(b),copies=t.unseen[u]-(k==u);if(copies<=0)continue;
     double n=t.mass[u]*copies/t.unseen[u];w+=n;
     if(a.cnt(u)>1)pair+=n;
     if(!outside(u)&&!a.cnt(u))nice+=n;
     if(u==info.dor)top+=n;
    }
    wi=nice;sp=pair;val=top;
    v=w+.17*nice+pair*(canOpen?.54:.06)+top*.5+1.8*canOpen;
    if(j==info.dor||red(rem))v-=4.;
    if(w)opts++;
   }
   double safety=!t.declared?1.:(t.goodRi&bit(j))?1.:(t.safeRi&bit(j))?.5:0.;
   quick=max(quick,w);peek=max(peek,top);
   if(pon||chi){
    if(canOpen){
     double scale=pon?1.75:1.;
     contact=max(contact,w*scale);
    }
   }
   v*=1.-(1.-safety)*(st==1?.085:.16);
   if(v>best){
    best=v;pw=w;pri=wi;amt=val;quality=top;cover=safety;
    open=canOpen;carry=sp;
   }
   a.add(rem);
  }
  a.drop(id);
  out.live+=mult;
  if(best<0)continue;
  out.linked+=mult*pw;out.wide+=mult*(pw>=(st==1?5.35:17.));
  out.weak+=mult*(pw<(st==1?2.:7.));out.free+=mult*pri;
  out.ready+=mult*(pw>0);out.redundant+=mult*(opts>=2);
  out.pair+=mult*carry;out.peak=max(out.peak,peek);
  out.rich+=mult*quality;out.total+=mult*best;out.cash+=mult*amt;
  out.speed+=mult*quick;out.open+=mult*open;
  out.secure+=mult*cover;out.contact+=mult*min(1.,contact);
  out.pon+=mult*pon*(contact>0);out.chi+=mult*chi*(contact>0);
  out.good+=mult*contact;out.overall+=mult*pw*amt;
 }
 return out;
}
Road roads(int s,const RouteTable&t,Player&hand,int tile,bool ri,int st,U live)const{
 Road r;
 ShapeInput shape;planFeatures(shape,s,hand,tile,ri,st,live);
 auto x=r.f;memcpy(x,shape.feature,88);r.n=88;
 int cut=tile>=0?tile/4:-1;
 U river=hand.river|(cut<0?0:bit(cut));
 double raw=0,other=0,fast=0,secured=0,held=0,contact=0,open=0,dora=0,near=0,pairs=0,middle=0,pon=0,dead=0;
 int fresh=0,thin=0,wide=0;
 bool compatible=simpleOpenRoute(hand,info.round);
 for(U m=live;m;m&=m-1){
  int k=lsb(m),avail=t.unseen[k];if(avail<=0)continue;double prob=t.mass[k];raw+=prob;
  other+=t.ron[k];fast+=prob*t.chance[k];
  if(t.goodRi&bit(k))secured+=prob;
  if(hand.cnt(k)>=2){
   held+=prob;pon+=prob*(compatible||hand.value(k,info.round));
  }
  if(!hand.cnt(k))contact+=prob;
  if(k<27&&!outside(k))open+=prob;
  if(k==info.dor)dora+=prob;
  if(k<27&&info.dor/9==k/9&&abs(k-info.dor)==1)near+=prob;
  if(hand.cnt(k)==1)pairs+=prob;
  if(k<27&&k%9>=2&&k%9<=6)middle+=prob;
  if(avail==4)fresh++;
  if(avail==1)thin++;
  if(river&bit(k))dead+=prob;
 }
 r.add(raw*3.);r.add(other*3.);r.add(fast*3.);r.add(secured*5.);r.add(held*6.);r.add(contact*3.);r.add(open*3.);
 r.add(dora*15.);r.add(near*12.);r.add(pairs*6.);r.add(middle*5.);r.add(pon*12.);r.add(dead*6.);
 r.add(fresh);r.add(thin);r.add(compatible);
 assert(r.n==104);
 if(!st){
  auto e=waitProjection(s,t,hand,live,river,ri,-1,true);
  r.add(e.ron*10);r.add(e.tsumo*10);r.add(e.amount/100.);r.add(e.drawPay/100.);
  r.add(e.mixed*10);r.add(e.quality/50.);r.add(e.high/110.);
  r.add(e.alive);r.add(e.valid);r.add(e.terminal);r.add(e.cheap);r.add(ri&&info.first&&!hand.discards);
  r.add(min(1.,info.left/28.)*e.mixed*9);
  r.add(min(1.,info.left/23.)*e.quality/50.);
  r.add(e.ron==0&&e.tsumo>0);r.add((e.amount*e.ron+e.drawPay*e.tsumo)/1300.);
 }
 r.n=120;
 if(st==1||st==2){
  auto f=followRoad(s,t,hand,cut,st,live);
  double n=max(.01,f.live);bool one=st==1;
  double odds=n/(n+(one?15.:24.));
  r.add(f.ready*4);r.add(f.linked/n*(one?17:5));r.add(f.free/n*(one?17:5));r.add(f.pair/n*(one?17:8));
  r.add(f.wide*5);r.add(f.weak*5);r.add(f.wide*250/n);r.add(f.weak*250/n);
  r.add(f.ready*250/n);r.add(f.open*5);r.add(f.pon*12);r.add(f.chi*6);
  r.add(f.contact*5);r.add(250*f.contact/n);r.add(f.good/n*(one?15:4));r.add(f.secure*5);
  r.add(f.secure*250/n);r.add(f.redundant*6);r.add(f.speed/n*(one?17:5));r.add(f.total/n*(one?.023:5));
  r.add(f.total/n*odds*(one?.047:7));r.add(f.linked/n*odds*(one?27:7));r.add(f.cash/n*(one?.012:30));
  r.add(f.rich/n*(one?.009:30));r.add(f.peak*(one?.009:30));r.add(f.overall/n*(one?.0014:1.));
  r.add(f.total*(one?.0012:.14));r.add(f.linked*(one?1.1:.17));r.add(f.good*(one?1.1:.17));r.add(f.wide+f.contact);
  r.add(f.live>0);r.add(f.live==0);
 }
 r.n=152;
 int runs=0,openTwo=0,mid=0,outer=0,weak=0,crimp=0,cross=0,wideLink=0,loose=0,pairFlex=0;
 int liveY=0,hon=0,opp=0,rare=0,ryan=0,missing=0,twins=0,fixedY=0,simple=0,belt=0,furit=0,kan=0,looseEnd=0;
 int pairFloat=0,goodPair=0,badOrphan=0,blank=0,exposed=0,safeHand=0,weakHand=0;
 double linked=0,total=0,waits=0,bonusMass=0,connect=0;
 int suits[3]{};
 for(U q=hand.kinds;q;q&=q-1){
  int k=lsb(q),n=hand.cnt(k),z=k%9;
  bool y=hand.value(k,info.round),bonus=info.dor==k||(red(4*k)&&(hand.hand[k]&1));
  if(t.goodRi&bit(k))safeHand+=n;
  if(t.declared&&!(t.safeRi&bit(k)))weakHand+=n;
  int safeN=0;SEAT(j)if(j!=s)safeN+=bool(t.th[j].safe&bit(k));
  opp+=safeN>=2;belt+=bonus&&!safeN;
  simple+=!outside(k)*n;if(t.unseen[k]==0)rare++;
  if(y&&n>=3)fixedY+=(1+(k==hand.wind&&k==info.round));
  if(y&&n==2)liveY+=t.unseen[k];
  if(k>=27){hon+=n;blank+=n==1&&!y;badOrphan+=n==1&&!t.unseen[k];continue;}
  suits[k/9]+=n;
  auto at=[&](int d){return z+d>=0&&z+d<9?hand.cnt(k+d):0;};
  int adj=at(-1)+at(1),gap=at(-2)+at(2);
  if(!adj&&!gap&&n==1){weak++;outer+=outside(k);mid+=z>=2&&z<=6;looseEnd+=z==1||z==7;}
  if(!adj&&gap&&n==1)crimp++;
  if(at(1)&&at(2))runs++;
  int branches=at(1)*at(2)+at(-1)*at(1)+at(-1)*at(-2);
  if(branches>=2)cross++;
  if(at(1)){
   double l=z?t.mass[k-1]:0.,b=z<7?t.mass[k+2]:0.;
   openTwo+=l&&b;linked+=l+b;
   if(!at(-1)&&!at(2)){
    waits+=l+b;wideLink+=l&&b&&n==1&&at(1)==1;
    if(l&&b)ryan++;
   }
  }
  if(at(2)&&!at(1)){missing++;total+=t.mass[k+1];}
  if(n>=2){
   pairFlex+=adj!=0;pairFloat+=!adj&&!gap;
   if(at(1)>=2&&at(2)>=2)twins++;
   if(t.unseen[k])goodPair++;
  }
  if(n==1&&!adj&&!gap&&z&&z<8)connect+=t.mass[k-1]+t.mass[k+1];
  if(bonus)bonusMass+=adj+gap*0.5;
  if(!adj&&bonus)loose+=n==1;
  if(river&bit(k))furit++;
 }
 LOOP(i,hand.nm){
  auto&m=hand.m[i];kan+=m.type>=MINKAN;
  if(m.kind<27)suits[m.kind/9]+=3;else hon+=3;
  if(m.type!=CHI&&hand.value(m.kind,info.round))fixedY+=1+(m.kind==hand.wind&&m.kind==info.round);
  exposed+=m.type==CHI;
 }
 for(int v:{runs,openTwo,mid,outer,weak,crimp,cross,wideLink,loose,pairFlex,liveY,hon,opp,rare,ryan,missing,
            twins,fixedY,simple,belt,furit,kan,looseEnd,pairFloat,goodPair,badOrphan,blank,exposed,safeHand,weakHand})r.add(v);
 r.add(linked*3.);r.add(total*6.);r.add(waits*5.);r.add(bonusMass*10.);r.add(connect*4.);
 r.add(min({suits[0],suits[1],suits[2]}));r.add(suits[0]*suits[1]+suits[1]*suits[2]+suits[2]*suits[0]);
 r.add(int(!hand.open&&hand.nm==0&&st==x[17]));r.add(x[22]+x[42]);r.add(13-x[50]);
 assert(r.n==192);
 int extreme=0,bet=0,pressure=0,raised=0,turn=0,second=0,riDealer=0,reach=0,threatOpen=0,big=0;
 int run=0,threatVisible=0,riverCount=0,nearEnd=0,otherHalf=0,outer2=0,compete=0,jun=0;
 SEAT(j)if(j!=s){
  const auto&o=p[j];auto th=t.th[j];
  extreme=max(extreme,3*o.open+o.discards);bet+=th.bonus;turn=max(turn,o.discards);
  pressure+=o.ip;raised+=o.ri*(o.discards-th.at);second+=o.open>=2;riDealer+=o.ri&&j==dealer;
  reach+=th.at;threatOpen+=o.open&&j==dealer;big=max(big,th.bonus+o.open+3*o.ri+(j==dealer));
  run+=o.draws;threatVisible+=bool(o.ri||o.open);riverCount+=countb(o.river);
  nearEnd+=o.open>=3;otherHalf+=o.discards>=8;outer2+=countb(o.river&ORPH);compete+=th.kans;jun+=o.dr;
 }
 for(int v:{extreme,bet,pressure,raised,turn,second,riDealer,reach,threatOpen,big,run,threatVisible,riverCount,nearEnd,otherHalf,outer2,compete,jun})r.add(v);
 r.add(info.left<=3);r.add(info.left==0);r.add((info.left+3)/4);r.add(rd);r.add(info.left%4);
 r.add(t.known);r.add(!ri&&!hand.open);r.add(info.first&&ri);
 r.add(min(240.,raw*(x[42]+1.)));r.add(min(240.,raw*(1+fixedY)));
 r.add(x[64]*x[66]*.18);r.add(x[65]*x[67]*.18);
 r.add(ri&&info.left<=4);r.add(lead(s)>0&&rd>=6);
 assert(r.n==Road::size);return r;
}
