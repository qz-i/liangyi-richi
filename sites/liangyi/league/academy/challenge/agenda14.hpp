// Learned comparison, incremental over the survival network. All remaining
// coefficients are fit in complete matches against an independent schedule.
#include "safety14.hpp"
struct Adjust14 {
 double per[4]{},prob=0.,cost=0.,near=0.;
};
Adjust14 shield14(int s,int t,const RouteFrame&ctx)const{
 const int k=t/4;const auto&b=*kernel[s];const auto*opt=b.tweak[3];auto m=b.v;
 const auto&a=ctx.finish;Adjust14 result;
 SEAT(j)if(j!=s){
  auto&th=ctx.visible.th[j];if((th.safe&bit(k))||(k>=27&&publicN[k]+p[s].cnt(k)==4))continue;
  if(!th.mode&&th.num<3)continue;
  auto u=field14(s,j,t,th);
  auto nn=trained14::danger.apply(u.x);auto z=nn.z;
  double pp=trained14::prob(z[0]);
  double spend=trained14::prob(z[2])*24000.;
  double avg=clamp(exp(double(z[1]))*8000.,0.,36000.);
  double cost=(pp*spend*.50+avg*.50);
  if(!th.mode&&th.num<7)cost*=.65;
  double prop=clamp(a.portion*b.tweak[1][13],0.,1.);
  double pos=1.+prop*(a.instant[j]-1.);
  double rate=th.ri?m[0]:th.mode?m[1]:m[2];
  result.per[j]=(cost+honba*300.*pp)*pos*rate;result.prob+=pp;
  result.cost+=result.per[j];
  result.near+=trained14::prob(z[4]);
 }
 result.cost*=max(.28,1.+m[8]*ctx.intent.lock-m[9]*ctx.intent.chase);
 return result;
}
double enhanced14(int s,const RouteFrame&ctx,const RouteMove&mv,int best,double merit)const{
 const auto&b=*kernel[s];const auto*m=b.v;auto v=b.tweak[2];auto cfg=b.tweak[3];
 const auto&e=mv.eval;const auto&pr=mv.price;const auto&d=mv.outcome;
 const int st=min(3,e.st);auto f=mv.state.f;
 double survive=1.-min(.69,pr.prob);
 double base=pr.mean*survive-pr.risk;
 double raceDelta=survive*ctx.finish.portion*(mv.position-mv.point);
 double hint=0.;LOOP(j,32)hint+=b.tweak[0][j]*mv.adj[j];
 double taught=m[23]*clamp(hint,-480.,480.);
 double residual=merit-base-raceDelta-taught;
 double weight=v[st]*(ctx.visible.declared?v[4]:1.);
 double limit=max(400.,v[6]),adv=0,forward=0,defend=0,prob=d.win(),dealt=d.p[2];
 auto key=roadKey(s,mv);
 if(weight){
  if(!paired::model.active)throw runtime_error("missing comparison table");
  adv=weight*clamp(paired::model.score(key.x)-base,-limit,limit);
 }
 if(v[10+st]||v[14]||v[15]){
  auto w=trained14::change.apply(key.x);
  double scale=v[10+st]*(ctx.visible.declared?v[16]:1.);
  adv+=scale*clamp(8000.*w.z[7]*survive,-limit,limit);
  // Relative win and deal-in margins, trained by the same matched loss.
  forward=clamp(double(w.z[14]),-.5,.5);
  defend=clamp(double(w.z[15]),-.5,.5);
 }
 double change=0.;
 if(cfg[11]>0.){
  auto h=shield14(s,e.tile,ctx);
  double newer=pr.mean*(1.-min(.69,h.prob))-h.cost;
  change=(newer-base)*cfg[11];
 }
 double speed=ctx.intent.protect,need=ctx.intent.chase;
 int threat=ctx.visible.declared;bool ri=e.ri;
 double tempo=clamp(info.left/24.,0.,1.);
 double evaluation=base+adv+raceDelta+v[5]*residual+taught+change;
 evaluation+=v[14]*forward-v[15]*defend;
 if(e.st>best)evaluation-=v[7];
 if(ri&&info.left<4)evaluation-=v[8];
 if(!e.st&&!f[65]&&info.left>6)evaluation-=v[9];
 double late=(rd>=7?1.:rd==6?.52:rd>=4?.19:.05);
 evaluation+=v[17]*prob-v[18]*dealt;
 evaluation+=v[19]*prob*speed+v[20]*dealt*need;
 evaluation+=tempo*(v[21]*(f[42]-.72*f[45])+v[22]*f[22]+v[23]*f[103]);
 if(ri){
  evaluation+=v[24]+v[25]*(f[64]>=5)+v[26]*!!threat;
  evaluation-=v[27]*speed;
  evaluation+=v[28]*need;
  if(e.furiten||!f[64])evaluation-=v[29];
 }
 if(st==1)evaluation+=v[30]*tempo*f[140];
 if(st==2)evaluation+=v[31]*tempo*f[140];
 return evaluation;
}
