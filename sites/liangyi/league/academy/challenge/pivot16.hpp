// Inside Game. Only public information is accessible to these features.
// All hypothetical payoffs mask the real under-indicator. The training
// observer and the competition call the same function to build each row.
struct Public16 {
 bool filled[34]{};
 struct Tile {
  double price[4]{},hit[4]{},ready[4]{},soon[4]{},shortage[4]{},release[4]{},four[4]{};
  double live=0.,held=0.,next=0.,offer=0.,first=0.,next4=0.,wall=0.,risk=0.,prob=0.,any=0.;
 };
 Tile tile[34];
};
struct Vector16{
 unsigned char x[384]{};
};
struct Route16{
 Vector16 f;
 double risk=0.,prob=0.,income=0.,opportunity=0.,win=0.,preferred=0.,chance=0.;
 double finish[4]{},early[4]{},danger[4]{};
};
static double assess16(const int*points,int s,int role,int next,int button){
 if(next<8)return tables::scores.estimate(next,button,s,points,role);
 int ahead=0,eq=0;
 SEAT(i)if(i!=s){ahead+=points[i]>points[s];eq+=points[i]==points[s];}
 double first=!ahead&&!eq,top=(2*ahead+eq<=2),rank=(3.-ahead-.5*eq)/3.;
 return role==1?first:role==3?top:role==2?rank:first*.28+top*.4+rank*.32;
}
double shift16(int s,int role,const int*points,bool repeat)const{
 int next=rd+!repeat,button=(dealer+!repeat)%4;
 return assess16(points,s,role,next,button)-assess16(score0,s,role,rd,dealer);
}
const Public16::Tile& tile16(int s,int k,Public16&cache,const RouteFrame&ctx)const{
 auto&v=cache.tile[k];if(cache.filled[k])return v;
 cache.filled[k]=true;
 int n=ctx.visible.unseen[k];int tile=p[s].cnt(k)?p[s].first(k):k*4+1;
 double rel=0.,next=0.,wall=0.,now=0.;
 SEAT(j)if(j!=s){
  auto&th=ctx.visible.th[j];
  auto input=field14(s,j,tile,th,false);
  auto pred=trained14::danger.apply(input.x);auto y=pred.z;
  auto q=[&](int a){return double(trained14::prob(y[a]));};
  bool safe=(th.safe&bit(k))||(k>=27&&!n);
  double hit=safe?0.:q(0),cost=safe?0.:.5*(hit*q(2)*24000.+8000.*exp(clamp(double(y[1]),-16.,1.)));
  if(!th.mode&&th.num<6){double factor=clamp((th.num-1.)*.19,0.,1.);cost*=factor;hit*=factor;}
  v.price[j]=cost+300.*honba*hit;v.hit[j]=hit;
  v.prob+=hit;v.risk+=v.price[j];v.ready[j]=q(4);v.soon[j]=q(5);
  v.shortage[j]=n*q(6);v.held+=v.shortage[j];wall+=q(7)*n;
  v.release[j]=n?q(8):0.;v.four[j]=n?q(9):0.;
  rel+=v.release[j];next+=v.four[j];now+=v.ready[j];
 }
 double known=max(1.,double(ctx.visible.known)),left=info.left;
 // Reconcile three noisy marginal predictions with the available copies.
 double adjusted=(n-std::min(v.held,n*.99))*left/(left+13.);
 v.wall=clamp((wall/3.)*.48+adjusted*.52,0.,double(n));
 double prior=ctx.visible.mass[k]/known;
 v.live=left>0?clamp((v.wall/left)*.79+prior*.21,prior*.11,prior*2.25):0.;
 v.next=rel;v.next4=next;
 v.any=now;
 return v;
}
// Conditional score distribution of a legal winning tile, weighted by the
// number of unseen indicator candidates and red tiles. No actual wall reads.
struct Win16{
 double amount=0.,first=0.,pay[4]{},lift[4]{},early[4]{},base=0.,bonus=0.;
};
Win16 reward16(int s,const Player&a,int k,bool ron,bool ri,int from,
    const RouteTable&table,bool finalTile=false)const{
 Win16 w{};
 int unknown=table.unseen[k];if(!unknown)return w;
 int normal=k*4+1;
 Info visible=info;visible.ura=0;visible.left=finalTile?0:1;visible.first=false;
 while(a.hand[visible.ura]||a.fixed[visible.ura]||visible.ura==k)visible.ura++;
 auto scored=score(a,normal,ron?1:0,visible);
 if(!scored.base)return w;
 int kanHits[6]{};int total=0;
 if(ri){
  LOOP(i,34){
   int n=table.unseen[i]-(i==k);if(n<=0)continue;
   int j=dora(i*4);
   int multi=a.cnt(j)+(j==k)+__builtin_popcount(a.fixed[j]);
   kanHits[std::min(5,multi)]+=n;total+=n;
  }
 }else{total=1;kanHits[0]=1;}
 bool possible=red(k*4)&&!(visibleRed16&(1<<(k/9)))&&!(p[s].hand[k]&1);
 double prob=possible?1./unknown:0.;
 double han[8]{};
 LOOP(i,6){
  han[i]+=kanHits[i]*(1.-prob)/total;
  han[i+1]+=kanHits[i]*prob/total;
 }
 double ipp=ri?clamp((1.+.35*table.declared)/max(1.,info.left/5.),.105,.82):0.;
 for(int i=0;i<8;i++){
  double pr=han[i];if(pr<=0.)continue;
  for(int ip=0;ip<=(ri?1:0);ip++){
   double mult=pr*(ip?ipp:1.-ipp);
   int b=basicBonus(scored,i+ip);
   int outcome[4];memcpy(outcome,score0,sizeof outcome);
   int cash=0;
   SEAT(j)if(j!=s&&(!ron||j==from)){
    int dollars=ron?(b*(s==dealer?6:4)+99)/100*100+300*honba:
      (b*(s==dealer||j==dealer?2:1)+99)/100*100+100*honba;
    outcome[j]-=dollars;cash+=dollars;w.pay[j]+=dollars*mult;
   }
   cash+=1000*pot;outcome[s]+=cash;
   w.amount+=mult*cash;if(ip||!ri)w.first+=pr*cash;
   w.base+=mult*(i+ip==0)*cash;w.bonus+=mult*(i+ip);
   if(rd>=4)for(int r=1;r<=3;r++){
    double shift=shift16(s,r,outcome,s==dealer);
    w.lift[r]+=mult*shift;if(ip||!ri)w.early[r]+=pr*shift;
   }
  }
 }
 return w;
}
Route16 compute16(int s,const RouteMove&v,Public16&view,const RouteFrame&ctx)const{
 const auto&e=v.eval;const auto&t=ctx.visible;
 int k=e.tile/4;assert(k>=0&&e.tile>=0);
 auto&h=p[s];const auto&z=tile16(s,k,view,ctx);
 auto key=roadKey(s,v);Route16 rt;auto x=rt.f.x;memcpy(x,key.x,256);
 auto put=[&](int j,double a){assert(j>=256&&j<384);x[j]=B(clamp(int(a+.5),0,255));};
 auto cent=[&](int j,double a){put(j,128.+a);};
 rt.risk=z.risk;rt.prob=min(.8,z.prob);
 double damp=1.-rt.prob;
 put(256,z.risk*.072);put(257,z.risk*.024);put(258,rt.prob*860.);
 put(259,z.any*70.);put(260,z.held*60.);put(261,z.wall*62.);put(262,z.next*1050.);put(263,z.next4*1050.);
 double high=0.,open=0.,dama=0.,riskRi=0.,later=0.,hasSafe=0.,power=0.;
 int turn=0;double opps=0.;
 for(int i=1;i<=3;i++){
  int j=(s+i)%4;auto&th=t.th[j];int at=264+(i-1)*8;
  put(at,th.mode+3*int(th.dealer)+6*int(p[j].ip));
  put(at+1,z.hit[j]*960.);put(at+2,z.price[j]*.09);put(at+3,z.ready[j]*250.);
  put(at+4,z.soon[j]*250.);put(at+5,th.bonus);put(at+6,th.num);
  cent(at+7,(score0[j]-score0[s])/360.);
  high=max(high,z.price[j]);opps+=z.soon[j];turn=max(turn,th.num);
  if(th.mode==2)riskRi+=z.price[j];else if(th.mode==1)open+=z.price[j];else dama+=z.price[j];
  power+=z.ready[j]*(1.+.3*th.bonus+.4*th.dealer);
  if(th.safe&bit(k))hasSafe+=z.ready[j];
  if(rd>=4&&z.hit[j]>.0005){
   double avg=z.price[j]/z.hit[j];
   for(double a:{.58,1.42}){
    int amount=std::max(1000,int(round(a*avg/100.))*100);
    int b[4];memcpy(b,score0,sizeof b);b[s]-=amount;b[j]+=amount+pot*1000;
    for(int r=1;r<=3;r++)rt.danger[r]+=z.hit[j]*.5*shift16(s,r,b,j==dealer);
   }
  }
 }
 put(288,high*.096);put(289,riskRi*.09);put(290,open*.11);put(291,dama*.3);
 put(292,power*55.);put(293,hasSafe*80.);put(294,opps*80.);put(295,turn);
 Player a=h;a.drop(e.tile);U outs=improvements(a,k,e.st);
 U river=a.river|bit(k);bool fur=outs&river;
 double w=0.,n=0.,pon=0.,chi=0.,honor=0.,safe=0.,bonus=0.,dist=0.;
 int sets=0,twos=0,like=0,spare=0,inactive=0,lone=0;
 for(U y=a.kinds;y;y&=y-1){
  int j=lsb(y);bool reward=a.value(j,info.round)||j==info.dor;
  int count=a.cnt(j);sets+=count>=3;twos+=count==2;
  like+=count==2&&j<27&&bool(look[j].near&a.kinds);
  spare+=count==1&&j<27&&bool(look[j].near&a.kinds)&&!(a.kinds&look[j].gap);
  if(reward&&count==1)lone+=t.unseen[j]>1;
  if(t.unseen[j]==0)inactive+=count;
 }
 put(296,sets);put(297,twos);put(298,like);put(299,spare);put(300,lone);put(301,inactive);
 put(302,h.cnt(k)==2&&(k<27&&bool(look[k].near&h.kinds)));
 put(303,k<27&&k/9==info.dor/9?abs(k-info.dor):10);
 // Separately enumerate ron and tsumo. Some apparently wide waits have
 // neither a yaku nor a legal ron, and some only pay on a particular tile.
 double ronP=0.,drawP=0.,ronPay=0.,drawPay=0.,ronFirst=0.,drawFirst=0.;
 double legal=0.,possible=0.,dormant=0.,offered=0.,waiting=0.,loose=0.,dora=0.;
 double follow=0.,riskFuture=0.,width=0.,partial=0.,mixed=0.,cheap=0.,peak=0.;
 double ronExtra=0.,drawExtra=0.,avgLeft=0.,um=0.,release=0.;
 if(!e.st){a.ri=e.ri;a.dr=e.ri&&info.first&&!h.discards;a.ip=false;}
 for(U y=outs;y;y&=y-1){
  int j=lsb(y),u=t.unseen[j];if(!u)continue;
  int c=a.cnt(j);double stock=t.mass[j];n+=u;w+=stock;
  if(c>=2)pon+=stock;
  if(j<27){
   int d=j%9;
   if((d>1&&a.cnt(j-1)&&a.cnt(j-2))||(d<7&&a.cnt(j+1)&&a.cnt(j+2))||(d&&d<8&&a.cnt(j-1)&&a.cnt(j+1)))chi+=stock;
  }
  honor+=stock*(j>=27);bonus+=stock*(j==info.dor);safe+=stock*!!(t.safeRi&bit(j));dist+=stock*outside(j);
  if(e.st)continue;
  const auto&v0=tile16(s,j,view,ctx);
  double odds=v0.live;
  bool redOpen=red(4*j)&&!(visibleRed16&(1<<(j/9)))&&!(h.hand[j]&1);
  if(redOpen)dora+=odds/u;
  dormant+=v0.held;waiting+=v0.wall;avgLeft+=v0.live;
  width+=v0.live*!!(t.safeRi&bit(j));loose+=v0.next;
  follow+=v0.next4;um+=stock*(c==0);
  auto ts=reward16(s,a,j,false,e.ri,-1,t,info.left==4);
  if(ts.amount){
   drawP+=odds;drawPay+=odds*ts.amount;drawFirst+=odds*ts.first;possible+=u;drawExtra+=odds*ts.bonus;
   peak=max(peak,ts.amount);
   for(int r=1;r<=3;r++){rt.finish[r]+=odds*ts.lift[r];rt.early[r]+=odds*ts.early[r];}
  }
  if(!fur){
   double any=0.;
   for(int i=1;i<=3;i++){
    int q=(s+i)%4;
    auto pay=reward16(s,a,j,true,e.ri,q,t,info.left==i);
    if(!pay.amount)continue;
    if(i==1)legal+=u;
    double rel=v0.release[q]*.46+.54*v0.four[q];
    double prior=t.ron[j]/max(1.,double(t.known));
    rel=rel*.77+.23*prior;
    if(p[q].ri)rel=.93*odds+.07*rel;
    else if(e.ri)rel*=outside(j)?1.04:.92;
    if(info.left<i)rel=0.;
    offered+=v0.release[q];release+=v0.four[q];any+=rel;
    ronP+=rel;ronPay+=rel*pay.amount;ronFirst+=rel*pay.first;ronExtra+=rel*pay.bonus;
    if(pay.amount<3000)cheap+=rel;
    for(int r=1;r<=3;r++){rt.finish[r]+=rel*pay.lift[r];rt.early[r]+=rel*pay.early[r];}
   }
   if(!any)partial+=stock;
  }else partial+=stock;
 }
 put(304,n*3.);put(305,w*3.);put(306,pon*10.);put(307,chi*4.);put(308,honor*8.);
 put(309,bonus*28.);put(310,safe*5.);put(311,dist*7.);
 if(!e.st){
  double turns=info.left/4.,mine=info.left/4;
  double endRate=.068+.102*z.any+.032*opps+.024*power;
  double rate=ronP+drawP+endRate;
  auto horizon=[&](double count){return (1.-exp(-count*rate))/rate;};
  double ronTime=horizon(info.left<=3?(info.left>0?1.:0.):turns+.24);
  double drawTime=horizon(mine)*exp(-.51*endRate);
  double win=clamp(ronTime*ronP+drawTime*drawP,0.,.94);
  double gain=ronTime*ronPay+drawTime*drawPay;
  double early=(ronP+drawP)*min(1.,turns+.24);
  rt.win=win;rt.income=gain;rt.opportunity=ronP+drawP;rt.chance=exp(-rate*turns);
  // Placement utility is reviewed independently of point EV.
  for(int r=1;r<=3;r++){
   rt.finish[r]*=win/max(.00001,ronP+drawP);
   rt.early[r]*=min(1.,turns+.24);
  }
  put(312,legal*10.);put(313,possible*10.);put(314,dormant*25.);put(315,waiting*22.);
  put(316,avgLeft*1300.);put(317,width*1200.);put(318,loose*660.);put(319,follow*660.);
  put(320,drawP*1350.);put(321,ronP*680.);put(322,drawPay*.13);put(323,ronPay*.072);
  put(324,drawFirst*.12);put(325,ronFirst*.07);put(326,offered*685.);put(327,release*685.);
  put(328,drawPay/max(.0001,drawP)/80.);put(329,ronPay/max(.0001,ronP)/80.);
  put(330,ronExtra/max(.0001,ronP)*140.);put(331,drawExtra/max(.0001,drawP)*140.);
  put(332,peak/95.);put(333,partial*10.);put(334,cheap*870.);put(335,um*12.);
  put(336,win*250.);put(337,gain/47.);put(338,rt.chance*250.);put(339,early*490.);
  put(340,endRate*300.);put(341,drawTime*37.);put(342,ronTime*34.);put(343,dora*2200.);
  put(344,e.ri&&info.left<8);put(345,e.ri&&info.left<12);put(346,e.ri&&legal<=2.);
  put(347,e.ri&&possible<=3.);put(348,legal&&!e.ri);put(349,possible&&!legal);
  put(350,win*e.ri*250.);put(351,rt.chance*e.ri*250.);
 }
 auto&o=v.outcome;
 for(int j=0;j<7;j++)put(352+j,o.p[j]*255.);
 put(359,v.price.prob*860.);
 double orig=v.price.mean*damp-z.risk;
 double analytic=rt.income-(1.-rt.win)*e.ri*1000.+rt.chance*1460.;
 double raw=paired::model.score(key.x);
 auto w0=trained14::change.apply(key.x);
 double value=v.price.mean+8000.*w0.z[7];
 cent(360,orig/50.);cent(361,raw/50.);cent(362,(value*damp-z.risk)/50.);cent(363,e.merit/50.);
 cent(364,w0.z[7]*330.);cent(365,w0.z[14]*360.);cent(366,w0.z[15]*530.);
 cent(367,(analytic*damp-z.risk)/57.);
 for(int r=1;r<=3;r++){
  cent(367+r,rt.finish[r]*260.);
  cent(370+r,rt.early[r]*570.);
  cent(373+r,rt.danger[r]*1150.);
 }
 cent(377,(v.position-v.point)/55.);cent(378,(v.compulsory-orig)/22.);
 put(379,ctx.intent.protect*200.);put(380,ctx.intent.chase*200.);
 put(381,info.left<=3);put(382,h.cnt(k));put(383,bool(e.ri));
 rt.preferred=.55*orig+.27*raw+.18*(value*damp-z.risk);
 return rt;
}
