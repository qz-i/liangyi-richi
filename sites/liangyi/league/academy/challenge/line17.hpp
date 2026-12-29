// If keeping minimum shanten forces a narrow shape, explicitly consider
// discarding a weak block. Rank the extra candidates by visible availability
// and the ability to retain bonuses, then evaluate them under the same policy.
void widen17(int s,const RouteFrame&ctx,RouteMove*list,int count,int low){
 if(low<=0||low>=4||info.left<13)return;
 auto&me=p[s];auto&t=ctx.visible;
 int widest=0;double best=-1.e9;
 LOOP(i,count)if(list[i].eval.st==low){
  widest=max(widest,list[i].eval.live);
  best=max(best,list[i].eval.merit);
 }
 int lim=low==1?14:low==2?25:31;
 if(widest>lim)return;
 int chosen[2]={-1,-1};U ways[2]{};double merit[2]={0.,0.};
 LOOP(i,count){
  auto&v=list[i];auto&e=v.eval;
  if(e.st!=low+1||e.merit>-1.e6||e.ri)continue;
  Player a=me;a.drop(e.tile);int cut=e.tile/4;
  auto outs=improvements(a,cut,e.st);
  double sum=0.,secure=0.,easy=0.,valuable=0.;
  for(U q=outs;q;q&=q-1){
   int k=lsb(q);double n=t.mass[k];sum+=n;
   if(k==info.dor||a.value(k,info.round))valuable+=n;
   if(t.goodRi&bit(k))secure+=n;
   if(!outside(k))easy+=n;
  }
  if(sum<max(8.,widest*(low==1?1.8:1.45)))continue;
  double val=sum+.17*easy+.31*valuable+.15*secure-.021*v.price.risk;
  if(cut==info.dor||red(e.tile))val-=14.;
  if(a.value(cut,info.round)&&me.cnt(cut)>=2)val-=9.;
  if(val>merit[1]){
   int w=1;
   if(val>merit[0]){
    chosen[1]=chosen[0];ways[1]=ways[0];merit[1]=merit[0];w=0;
   }
   chosen[w]=i;ways[w]=outs;merit[w]=val;
  }
 }
 LOOP(i,2)if(chosen[i]>=0){
  auto&v=list[chosen[i]];Player a=me;a.drop(v.eval.tile);scoreRoute(s,ctx,v,a,ways[i],low);
 }
}
struct Bridge17 {
 double value=0.,live=0.,benefit=0.,valid=0.,pressure=0.;int ok=0,st=10;
};
// One step after a prospective pon/chi. A mandatory discard must meet the
// game's swap rule and preserve a real hand. An open dead wait is not a win.
Bridge17 bridge17(int s,const Player&before,const RouteFrame&ctx,int t,int r,int type,int a,int b,int st,int first)const{
 Player hand=before;int k=t/4;Bridge17 z;auto&tab=ctx.visible;
 hand.drop(a,true);hand.drop(b,true);hand.fixed[k]|=1<<(t%4);
 if((hand.hand[k]|hand.fixed[k])==15)hand.four|=bit(k);
 hand.m[hand.nm++]={r,type,(s+3)%4,t,{a,b,t,0}};hand.open++;
 U ban=bit(k);if(type==CHI&&k==r&&r%9<6)ban|=bit(k+3);
 if(type==CHI&&k==r+2&&r%9>0)ban|=bit(k-3);
 if(!(hand.kinds&~ban))return z;
 View v;v.read(hand);double best=-1.e20;
 for(U q=hand.kinds&~ban;q;q&=q-1){
  int j=lsb(q);auto part=v.minus(hand,j);bool single=hand.cnt(j)==1;
  U wa=0;
  if(st==1){wa=v.ready(hand,j,single,part);if(!wa)continue;}
  else if(v.shape(hand,j,single,part)!=st-1)continue;
  int tile=hand.first(j);hand.drop(tile);
  double live=0.,money=0.,quality=0.,actual=0.;
  if(st==1){
   auto wait=waitProjection(s,tab,hand,wa,hand.river|bit(j)|bit(first),false,k,true);
   live=wait.mixed;money=wait.quality;actual=wait.ron;
   quality=money+95.*live+80.*min(4.,actual);
  }else{
   U outs=improvements(hand,j,st-1);
   for(U m=outs;m;m&=m-1){
    int u=lsb(m);int n=tab.unseen[u]-(u==k);if(n>0)live+=n*tab.mass[u]/tab.unseen[u];
   }
   bool simple=simpleOpenRoute(hand,info.round);bool value=simple;
   for(U u=hand.kinds>>27;u;u&=u-1){
    int y=27+lsb(u);value|=hand.cnt(y)>=2&&hand.value(y,info.round)&&tab.unseen[y]>0;
   }
   actual=simple?1.:value?.42:0.;
   quality=live*(.23+.77*actual)*47.;money=quality;
  }
  double hazard=0.;
  if(tab.declared&&!(tab.goodRi&bit(j))){
   SEAT(u)if(u!=s&&p[u].ri&&!(tab.th[u].safe&bit(j)))hazard+=this->hazard(s,u,tile,tab.th[u]);
  }
  quality-=hazard*.62;
  quality-=1200.*(red(tile)||j==info.dor);
  if(quality>best){
   best=quality;z.value=quality;z.live=live;z.benefit=money;z.valid=actual;z.pressure=hazard;z.ok=1;z.st=st-1;
  }
  hand.add(tile);
 }
 return z;
}
void flow17(int s,const Player&post,const RouteMove&v,U outs,Public16&cache,const RouteFrame&ctx,B*f)const{
 const auto&t=ctx.visible;const auto&e=v.eval;int st=e.st,cut=e.tile/4;
 if(st<=0)return;
 auto put=[&](int i,double a){assert(i>=312&&i<352);f[i]=B(clamp(int(a+.5),0,255));};
 double own=0.,hand=0.,live=0.,per=0.,future=0.,upper=0.,bonus=0.,safe=0.,honor=0.,draw=0.;
 double pon=0.,chi=0.,first=0.,sweet=0.,price=0.,wide=0.,value=0.,risk=0.,closing=0.,combo=0.;
 double ready=0.,sticks=0.,bad=0.,longest=0.,te=0.,handback=0.,next=0.,loosely=0.;
 int moves=0,limit=0,multi=0;
 double k0=max(1.,double(t.known));
 bool calls=st<=2&&post.nm<4&&info.left>=2;
 for(U q=outs;q;q&=q-1){
  int k=lsb(q),n=t.unseen[k];if(n<=0)continue;
  int c=post.cnt(k);double mass=t.mass[k],op=mass/k0;
  auto&z=tile16(s,k,cache,ctx);
  double inc=z.live;
  own+=inc;hand+=z.held;live+=z.wall;per+=mass;future+=z.next4;upper+=z.next;
  bonus+=inc*(k==info.dor);safe+=inc*!!(t.safeRi&bit(k));honor+=inc*(k>=27);draw+=inc*c;
  if(c==1)loosely+=inc;
  if(c==2)ready+=inc;
  bool yakuhai=k>=31||k==info.round||k==post.wind;
  if(yakuhai)sticks+=inc;
  if(k<27&&info.dor/9==k/9&&abs(k-info.dor)<=1)bad+=inc;
  if(!calls)continue;
  int id=publicDraw(post,k);if(id<0)continue;
  auto add=[&](const Bridge17&m,bool isPon){
   if(!m.ok)return;
   double early=isPon?z.next:z.release[(s+3)%4];
   double offer=isPon?z.next4:z.four[(s+3)%4];
   double freq=clamp(.52*offer+.48*early,op*.065,op*(isPon?6.5:2.7));
   if(isPon)pon+=freq;else chi+=freq;
   first+=early;moves++;multi+=m.live>=(st==1?4.7:16.);
   if(m.valid>0.){
    sweet+=freq;wide+=freq*m.live;price+=freq*m.benefit;
    value+=freq*max(0.,m.value);risk+=freq*m.pressure;
    longest=max(longest,m.live);
    if(yakuhai)closing+=freq;
    if(m.live>=(st==1?4.7:16.))combo+=freq;
   }else limit++;
  };
  Bridge17 best{};
  if(c>=2){
   int a=post.first(k),mask=post.hand[k]^(1<<(a%4));if(red(k*4)&&(mask&14))mask&=14;
   int b=4*k+lsb(mask);
   auto m=bridge17(s,post,ctx,id,k,PON,a,b,st,cut);
   if(m.ok){add(m,true);best=m;}
  }
  if(k<27){
   Bridge17 bestChi{};
   for(int r=max(k-k%9,k-2);r<=min(k,k-k%9+6);r++){
    int i=r+(r==k),j=r+2-(k==r+2);if(!post.cnt(i)||!post.cnt(j))continue;
    auto m=bridge17(s,post,ctx,id,r,CHI,post.first(i),post.first(j),st,cut);
    if(m.ok&&(!bestChi.ok||m.value>bestChi.value))bestChi=m;
   }
   if(bestChi.ok&&(!best.ok||bestChi.value>best.value+420.))add(bestChi,false);
  }
 }
 // Non-improving draws that can replace a weak block without losing
 // shanten. Most useful where a one-away hand has very few draws left.
 if(st==1&&e.live<=15&&info.left>10){
  double target=max(0.,per);
  for(int k=0;k<27;k++){
   if(outs&bit(k)||!t.unseen[k])continue;
   if(!((look[k].near|look[k].gap|bit(k))&post.kinds)&&k!=info.dor)continue;
   int tile=publicDraw(post,k);if(tile<0)continue;
   Player q=post;q.add(tile);View view;view.read(q);double best=target;
   for(U b=q.kinds&~bit(k);b;b&=b-1){
    int j=lsb(b);if(j==info.dor)continue;
    auto part=view.minus(q,j);if(view.shape(q,j,q.cnt(j)==1,part)!=1)continue;
    int u=q.first(j);q.drop(u);
    auto wa=improvements(q,j,1);double supply=0.;
    for(U y=wa;y;y&=y-1){
     int pos=lsb(y),n=t.unseen[pos]-(k==pos);
     if(n>0)supply+=n*t.mass[pos]/t.unseen[pos];
    }
    q.add(u);best=max(best,supply);
   }
   double diff=best-target,mass=t.mass[k];
   te+=mass*diff;handback+=mass*(diff>4.5);next+=mass*(diff>10.);
  }
 }
 double rounds=info.left/4.,chance=own+sweet,rate=.085+ctx.visible.declared*.105+ctx.visible.contest*.017;
 double reach=1.-exp(-rounds*chance);
 double beat=chance/(chance+rate)*(1.-exp(-rounds*(chance+rate)));
 double mass=max(.001,sweet);
 put(312,own*380.);put(313,hand*4.);put(314,live*4.);put(315,per*3.);
 put(316,future*125.);put(317,upper*125.);put(318,bonus*2000.);put(319,safe*500.);
 put(320,honor*1200.);put(321,draw*380.);put(322,loosely*720.);put(323,ready*950.);
 put(324,sticks*1800.);put(325,bad*950.);put(326,pon*520.);put(327,chi*650.);
 put(328,first*350.);put(329,sweet*460.);put(330,wide*30.);put(331,price*.11);
 put(332,value*.087);put(333,risk*.42);put(334,closing*980.);put(335,combo*610.);
 put(336,moves);put(337,limit);put(338,multi);put(339,longest*6.);
 put(340,wide/mass*6.);put(341,price/mass*.038);put(342,value/mass*.034);put(343,te*.29);
 put(344,handback*3.);put(345,next*4.);put(346,reach*250.);put(347,beat*250.);
 put(348,own/(chance+.001)*250.);put(349,beat*(st==1?f[126]:f[54]*4.));
 put(350,beat*(f[42]+1)*55.);put(351,(te/(k0*max(1.,per)))*176.);
}
