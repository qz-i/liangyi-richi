#include "standings.hpp"
// Each candidate is evaluated from the information the acting seat has now.
// A utility component accounts for who can overtake whom in the south round.
struct RouteMove {
 Eval eval;
 Price price;
 Road state;
 horizon::Distribution outcome;
 double adj[32]{},point=0,position=0,compulsory=0;
};
struct RouteFrame {
 Intention intent;
 RouteTable visible;
 Race finish;
};
struct RoadKey {B x[256]{};};
RoadKey roadKey(int s,const RouteMove&v)const{
 RoadKey result;auto y=result.x;memcpy(y,v.state.f,224);
 auto put=[&](int i,double a){y[i]=B(clamp(int(a+.5),0,255));};
 auto &pr=v.price;int t=v.eval.tile,k=t/4;auto&x=p[s];
 put(224,pr.riRisk*.10);put(225,pr.openRisk*.16);put(226,pr.damaRisk*.27);
 put(227,pr.prob*800.);put(228,pr.risk*.08);put(229,pr.risk*.025);
 put(230,k>=31||k==info.round||k==x.wind);put(231,red(t));put(232,k==info.dor);put(233,k>=27);
 put(234,x.cnt(k));put(235,publicN[k]);put(236,outside(k));put(237,k>=27?5:min(k%9,8-k%9));
 put(238,countb(x.kinds&look[k].near));put(239,countb(x.kinds&look[k].gap));
 put(240,bool(x.river&bit(k)));put(241,x.cnt(mirror(k)));
 put(242,128.+lead(s)/500.);put(243,v.eval.furiten);
 int safeCount=0,threats=0,opening=0,wind=0,above=0;
 SEAT(j)if(j!=s){
  bool ok=bool((p[j].river|safe[j])&bit(k));safeCount+=ok;
  threats+=!ok&&p[j].ri;opening+=!ok*p[j].open;wind+=k>=31||k==info.round||k==p[j].wind;
  above+=score0[j]>score0[s];
 }
 put(244,safeCount);put(245,threats);put(246,opening);put(247,wind);put(248,above);
 put(249,128.+pr.mean/42.);put(250,128.+pr.mean/100.);
 put(251,255.*v.outcome.win());put(252,255.*v.outcome.p[2]);
 put(253,255.*v.outcome.p[5]);put(254,128.+v.outcome.p[43]*130.);put(255,v.eval.pay/85.);
 return result;
}
RouteFrame frame(int s)const{return {motive(s),publicTable(s),race(s)};}
struct Payoff {
 double balance=0,position=0,draw=0,win=0,release=0,cost=0,success=0;
};
Payoff projected(int s,const RouteFrame&context,const Road&state,const horizon::Distribution&dist)const{
 Payoff u;auto f=state.f;auto p0=dist.p;const auto&b=context.finish;
 double mult=s==dealer?1.5:1.;
 double pr=dist.win();
 u.success=pr;
 u.win=(p0[0]*dist.value(0)+p0[1]*dist.value(1))*mult;
 u.win+=pr*(pot*1000.+honba*300.+3000.*p0[42]);
 u.cost=(1.-pr)*1000.*(f[2]?1.:p0[39]);
 u.draw=3000.*(p0[5]*p0[40]-p0[6]*p0[41]);
 u.release=p0[2]*dist.value(2)+p0[3]*dist.value(3)/(s==dealer?2:3);
 u.balance=u.win+u.draw-u.release-u.cost;
 u.position=u.balance;
 if(b.portion){
  u.position=p0[4]*b.neutral+p0[5]*b.ready+p0[6]*b.miss;
  LOOP(i,4)LOOP(j,8)u.position+=p0[i]*p0[7+i*8+j]*b.reward[i][j];
  u.position+=pr*3000.*p0[42]-u.cost;
 }
 // There is no further turn or winning opportunity after a surviving
 // last discard. A declaration on that cut always leaves a fresh stick.
 if(info.left==0){
  u.balance=(!f[0]?1480.:-1680.)-1000.*f[2];u.position=(!f[0]?b.ready:b.miss)-1000.*f[2];
 }
 return u;
}
Price peril(int s,int tile,const RouteFrame&ctx){
 auto m=kernel[s]->v;auto c=kernel[s]->tweak[1];auto &target=ctx.finish;Price price;
 int k=tile/4;
 SEAT(j)if(j!=s){
  auto&th=ctx.visible.th[j];
  if((th.safe&bit(k))||(!th.mode&&th.num<4))continue;
  double raw=hazard(s,j,tile,th);
  if(raw<=0)continue;
  double cost=raw;
  if(m[21]>0&&(th.mode||th.num>=8)){
   RiskInput f;
   if(riskState(f,s,j,tile,th))cost+=(exp(research::risk(f.x))*6000.-raw)*m[21];
  }
  if(th.ri)price.riRisk+=cost;else if(th.mode)price.openRisk+=cost;else price.damaRisk+=cost;
  double value=(th.ri?7450.:th.mode?3400.+900.*min(5,th.bonus):5600.)*(th.dealer?1.46:1.);
  if(k==info.dor||red(tile))value*=1.30;
  double pr=min(.65,cost/value);price.prob+=pr;
  double rate=th.ri?m[0]:th.mode?m[1]:m[2];
  double pos=1.+clamp(target.portion*c[13],0.,1.)*(target.instant[j]-1.);
  price.risk+=(cost+honba*300*pr)*rate*pos;
 }
 price.risk*=max(.28,1.+m[8]*ctx.intent.lock-m[9]*ctx.intent.chase);
 return price;
}
double evaluateRoad(int s,const RouteFrame&ctx,RouteMove&v,int best)const{
 const Policy &brain=*kernel[s];auto m=brain.v;auto c=brain.tweak[1];auto f=v.state.f;
 auto&u=v.eval;auto&price=v.price;auto&z=ctx.intent;
 bool ri=u.ri;int st=u.st;
 auto a=projected(s,ctx,v.state,v.outcome);
 price.mean=a.balance;v.point=a.balance;v.position=a.position;
 u.pay=a.win/max(.003,a.success);u.live=f[54];
 u.risk=price.risk/700.;
 double q=v.outcome.p[43]*8000.;
 double ev=a.balance;
 if(info.left>0)ev+=clamp(q-ev,-1250.,1250.)*c[0];
 ev+=ctx.finish.portion*(a.position-ev);
 double survive=1.-min(.69,price.prob);
 // On a direct loss there is no future win, noten payment or riichi fee.
 double score0=survive*ev-price.risk;
 double time=clamp(info.left/23.,.06,1.);
 double speed=1.+m[8]*z.protect-z.chase*.5;
 double active=f[88]/3.,link=f[121]/(st==1?17.:5.);
 double open=f[103],good=f[126]/250.,isolated=f[45],honor=f[24];
 double val=f[42]-.72*isolated;
 double threat=ctx.visible.declared;
 double close=clamp((21.-info.left)/18.,0.,1.);
 double legal=f[104]*.1,draws=f[105]*.1,combined=f[108]*.1;
 double actual=f[109]*50.;
 if(!st){
  // Reward wide legal waits, while retaining separate estimates of
  // dama, riichi and tsumo even for a one-sided yaku or furiten.
  score0+=m[5]*(min(10.,combined)-3.6)*time*speed;
  score0+=c[1]*time*(actual-2380.)*(1.+.45*(s==dealer));
  score0+=m[4]*ri;
  if(ri){
   score0-=m[16]*(u.furiten||!legal);
   score0-=m[17]*max(0.,(14.-info.left)/11.);
   score0-=m[18]*threat*(combined<4.?1.:.38);
   score0-=m[15]*z.protect*(legal>0);
   if(info.left<4)score0-=min(1000.,(4-info.left)*325.);
  }
  if(!draws&&info.left>4)score0-=m[16];
  if(!ri&&!f[10]&&!legal&&draws&&info.left>10)score0-=c[25];
  if(!legal&&f[10]&&info.left>5)score0-=c[26];
  if(info.left<5)score0+=m[22];
  score0+=m[10]*z.protect*(min(9.,legal)/7.+(legal>0));
  if(z.chase&&ri&&u.pay>z.behind*.90)score0+=z.chase*m[10]*.45;
 }else{
  double pressure=threat?c[27]:1.;
  double easily=min(60.,active)*(st==1?1.42:st==2?.93:.58);
  score0+=time*pressure*(m[3]*easily-m[6]*st)*speed;
  score0+=time*(m[7]*val*(1.+z.chase-.63*z.protect)+m[11]*(f[22]||!f[19])+m[12]*min(4.,honor));
  if(st==1||st==2){
   double pace=f[140]-(st==1?57.:59.);
   double quality=f[141]-(st==1?51.:50.);
   score0+=time*pressure*(m[13]*pace+m[14]*quality)*(st==1?1.:.60);
   score0+=time*c[2]*(good-.38);
  }
  if(st>best)score0-=m[19]*max(.26,time);
  if(f[10]&&f[40]&&!f[22]&&!f[24]&&f[50]<11&&info.left>6)score0-=c[26];
  if(threat)score0+=m[20]*min(3,int(f[14]));
  if(info.left<5&&best==0)score0-=m[22]*.55;
 }
 auto h=v.adj;
 h[0]=ri;h[1]=st;h[2]=active*.045;h[3]=f[42];h[4]=isolated;h[5]=f[22];h[6]=honor;
 h[7]=f[19]*.25;h[8]=(legal+draws)*.08;h[9]=price.riRisk*.001;h[10]=price.openRisk*.002;h[11]=price.damaRisk*.004;
 h[12]=st==0;h[13]=st==1;h[14]=combined*.2;h[15]=actual*.00036;h[16]=ri*close;
 h[17]=f[140]*.009;h[18]=f[141]*.008;h[19]=f[149]*.06;h[20]=f[133]*.005;
 h[21]=f[154]*.5;h[22]=f[155]*.5;h[23]=f[156]*.5;h[24]=f[158]*.5;h[25]=f[159]*.5;
 h[26]=f[161]*.5;h[27]=f[163]*.4;h[28]=f[14]*.5;h[29]=f[61]*.1;h[30]=f[51]*.3;h[31]=f[54]*ri*.1;
 double residual=0.;LOOP(j,32)residual+=brain.tweak[0][j]*h[j];
 score0+=m[23]*clamp(residual,-480.,480.);
 return score0;
}
void scoreRoute(int s,const RouteFrame&ctx,RouteMove&v,Player&after,U outs,int best)const{
 auto &e=v.eval;
 v.state=roads(s,ctx.visible,after,e.tile,e.ri,e.st,outs);
 v.outcome=horizon::net.predict(v.state.f);
 e.merit=evaluateRoad(s,ctx,v,best);
 v.compulsory=e.merit;
 if(kernel[s]->revision>=300&&e.tile>=0){
  if(!paired::model.active)throw runtime_error("missing pair weights");
  auto w=kernel[s]->tweak[2];
  auto key=roadKey(s,v);
  double fitted=paired::model.score(key.x);
  double risk=v.price.risk;
  double raw=v.price.mean*(1.-min(.69,v.price.prob))-risk;
  // Replace the estimated continuation differences, keeping an explicit
  // margin for late placement and for the high-regret curriculum.
  double prior=.0;LOOP(i,32)prior+=v.adj[i]*kernel[s]->tweak[0][i];
  double taught=kernel[s]->v[23]*clamp(prior,-480.,480.);
  double positional=ctx.finish.portion*(v.position-v.point);
  double plan=e.merit-raw-taught-positional;
  double weight=w[min(3,e.st)]*(ctx.visible.declared?w[4]:1.);
  double correction=clamp(fitted-raw,-max(500.,w[6]),max(500.,w[6]));
  e.merit=raw+weight*correction+w[5]*plan+positional+taught;
  if(e.st>best)e.merit-=w[7];
  if(info.left<4&&e.ri)e.merit-=w[8];
  if(e.st==0&&!v.state.f[65]&&info.left>6)e.merit-=w[9];
 }
}
int pathOptions(int s,int draw,U ban,RouteMove*list,bool all=false,bool call=false){
 Player&x=p[s];View view;view.read(x);
 RouteFrame ctx=frame(s);int best=20,n=0;auto c=kernel[s]->tweak[1];
 for(U q=x.kinds&~ban;q;q&=q-1){
  int k=lsb(q);auto part=view.minus(x,k);bool single=x.cnt(k)==1;
  U now=view.ready(x,k,single,part);
  auto&mv=list[n++].eval;mv.tile=x.first(k);mv.faces=countb(now);
  mv.st=now?0:max(1,view.shape(x,k,single,part));
  mv.furiten=now&(x.river|bit(k));best=min(best,mv.st);
 }
 if(!n)return 0;
 int orig=n;
 double leastRisk=1.e6;
 LOOP(i,orig){
  auto&A=list[i];auto&u=A.eval;
  A.price=peril(s,u.tile,ctx);
  if(u.st==best)leastRisk=min(leastRisk,A.price.risk);
 }
 LOOP(i,orig){
  auto&A=list[i];auto&u=A.eval;
  if(!all&&u.st>best&&info.left>=4){
   double required=ctx.visible.declared?c[28]*.55:c[28];
   bool avoid=leastRisk>A.price.risk+required;
   if(!avoid&&(call||u.st>best+1||best>=2||c[24]<.5))continue;
   if(!avoid&&best&&c[24]<1.5)continue;
  }
  Player h=x;h.drop(u.tile);U outs=improvements(h,u.tile/4,u.st);
  scoreRoute(s,ctx,A,h,outs,best);
  if(!u.st&&outs&&draw>=0&&!x.open&&!x.ri){
   auto&v=list[n++];v.eval=u;v.eval.ri=true;v.price=A.price;
   scoreRoute(s,ctx,v,h,outs,best);
  }
 }
 if(mentor&&c[3]&&!call){
  auto ref=fixedChoices(s,draw,ban);
  int st=ref.ev[ref.best].st;double factor=c[st==0?5:st==1?6:7];
  if(ctx.visible.declared)factor*=c[8];
  LOOP(i,n){
   auto &mv=list[i].eval;
   LOOP(j,ref.length){
    if(mv.tile!=ref.ev[j].tile||mv.ri!=ref.ev[j].ri)continue;
    if(j==ref.best)mv.merit+=c[3]*factor;
    else mv.merit-=factor*c[4]*clamp(ref.value-ref.ev[j].merit,0.,1600.);
    break;
   }
  }
 }
 return n;
}
int pathPick(int s,int draw,U ban,bool&declare){
 RouteMove list[32];int n=pathOptions(s,draw,ban,list);assert(n);
 int b=0;for(int i=1;i<n;++i)if(list[i].eval.merit>list[b].eval.merit)b=i;
 auto&v=list[b].eval;assert(v.merit>-1e7);
 declare=v.ri;return v.tile;
}

// Simulate every allowed call plus the legal compulsory discard. Compare
// to waiting, including the value of staying closed and keeping the draw.
CallOption pathCall(int s,int t,bool chi){
 auto&x=p[s];int k=t/4;
 if(x.ri||x.nm>=4||(chi&&k>=27))return {};
 int lo=max(k-k%9,k-2),hi=min(k-k%9+6,k);
 if(chi){
  bool valid=false;
  for(int j=lo;j<=hi;j++)valid|=x.cnt(j+(k==j))&&x.cnt(j+2-(k==j+2));
  if(!valid)return {};
 }
 auto m=kernel[s]->v;auto c=kernel[s]->tweak[1];
 if(c[11]>=1.)return studentCall(s,t,chi);
 CallOption baseline;
 if(c[11]>0)baseline=studentCall(s,t,chi);
 if(baseline.type==MINKAN)return baseline;
 int prior=shanten(x);
 auto own=x.value(k,info.round);
 if(prior<=0)return baseline;
 if(prior>=4&&!own&&!x.open)return baseline;
 int fixed=0,pair=0,suit[4]{},edge=0,outer=0,threats=0;
 SEAT(j)if(j!=s)threats+=p[j].ri;
 LOOP(j,x.nm){
  auto&z=x.m[j];fixed+=z.type!=CHI&&x.value(z.kind,info.round);
  edge+=outside(z.kind)||(z.type==CHI&&outside(z.kind+2));
  suit[z.kind/9]+=3;
 }
 for(U q=x.kinds;q;q&=q-1){
  int j=lsb(q),n=x.cnt(j);suit[j/9]+=n;
  outer+=n*outside(j);
  if(x.value(j,info.round)){
   fixed+=n>=3;pair+=n==2&&publicN[j]<2;
  }
 }
 bool ready=own||fixed;
 int dominant=max({suit[0],suit[1],suit[2]});
 bool flush=dominant+suit[3]>=10&&(k>=27||suit[k/9]==dominant);
 bool simples=!edge&&!outside(k)&&outer<=2;
 if(!ready&&!flush&&!simples&&!pair&&prior>1&&info.left>11)return baseline;
 if(!chi&&x.cnt(k)==3&&nkan<4&&ready&&x.open&&!threats&&prior<=2){
  int a=x.first(k),b=4*k+lsb(x.hand[k]^(1<<(a%4)));
  return {a,b,k,MINKAN,0,1.};
 }
 Player orig=x;RouteMove pass;bool measured=false;
 double high=-1e9;CallOption choice;Intention pressure=motive(s);
 auto test=[&](int j,int a,int b,U ban,int type){
  if(!ready&&!flush&&!pair&&info.left>11&&(type==CHI&&(outside(j)||outside(j+2))))return;
  Player opened=orig;opened.drop(a,true);opened.drop(b,true);
  opened.fixed[k]|=1<<(t%4);if((opened.fixed[k]|opened.hand[k])==15)opened.four|=bit(k);
  opened.m[opened.nm++]={j,type,(s+3)%4,t,{a,b,t,0}};opened.open++;
  if(!(opened.kinds&~ban))return;
  int after=shanten(opened);
  if(after>=prior&&!(own&&!fixed&&after==prior))return;
  if(threats&&after>1&&info.left>8&&!ready)return;
  if(!measured){
   Player h=orig;pass.eval.tile=-4;pass.eval.st=prior;
   RouteFrame ctx=frame(s);scoreRoute(s,ctx,pass,h,improvements(h,-1,prior),prior);measured=true;
  }
  bool first=info.first,ip[4];info.first=false;
  SEAT(z){ip[z]=p[z].ip;p[z].ip=false;}
  ++publicN[a/4];++publicN[b/4];x=opened;
  RouteMove list[32];int n=pathOptions(s,-1,ban,list,false,true);
  --publicN[a/4];--publicN[b/4];x=orig;
  info.first=first;SEAT(z)p[z].ip=ip[z];
  int idx=0;for(int i=1;i<n;i++)if(list[i].eval.merit>list[idx].eval.merit)idx=i;
  if(!n)return;
  auto&take=list[idx];auto f=take.state.f;int st=take.eval.st;
  if(!st&&!f[65]&&info.left>7)return;
  if(st&&!ready&&!flush&&!f[24]&&!f[22]&&(f[40]||f[19]>=3)&&info.left>10)return;
  double gain=take.compulsory-pass.compulsory;
  gain+=m[24]+m[25]*bool(orig.open)+m[26]*bool(own&&!fixed)+m[27]*(st==0);
  gain+=m[28]*(min(4,int(f[42]))-1)+m[29]*pressure.protect-m[30]*pressure.chase;
  if(!orig.open&&st>=2&&!own)gain-=m[31];
  if(!st&&info.left<16)gain+=(16-info.left)*c[29];
  if(threats&&st)gain-=c[30];
  if(!orig.open&&!own&&prior==1&&info.left>27)gain-=c[31];
  if(c[11]>0)gain+=c[11]*600.*(baseline.type==type&&baseline.start==j?1.:-1.);
  if(gain>high){high=gain;choice={a,b,j,type,ban,gain};}
 };
 if(chi){
  for(int j=lo;j<=hi;j++){
   int u=j+(k==j),v=j+2-(k==j+2);if(!x.cnt(u)||!x.cnt(v))continue;
   U ban=bit(k);if(j==k&&k%9<6)ban|=bit(k+3);if(j+2==k&&k%9>2)ban|=bit(k-3);
   test(j,x.first(u),x.first(v),ban,CHI);
  }
 }else if(x.cnt(k)>=2){
  int a=x.first(k),b=k*4+lsb(x.hand[k]^(1<<(a%4)));
  test(k,a,b,bit(k),PON);
 }
 return high>0?choice:CallOption{};
}
