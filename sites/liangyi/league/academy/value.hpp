// Continuation value of a surviving discard. Trained on prior-generation
// games. Independent risk and local shape terms remain available so that
// unreliable extrapolation to rarely chosen moves cannot dominate play.
struct ValueNode {B k,b;unsigned short l,r;int leaf;};
#include "value-table.hpp"
#include "attack-table.hpp"
static double afterValue(const ShapeInput&state){
#ifdef REVIEW_VECTOR
 static const Compact forest(valueNodes,valueRoots);
 int value=forest.eval(state.feature);
#else
 int value=0;
 for(int p:valueRoots){
  const ValueNode*node=valueNodes+p;
  while(node->k!=255)node=valueNodes+(state.feature[node->k]<=node->b?node->l:node->r);
  value+=node->leaf;
 }
#endif
 return value*.01;
}
static double attackingValue(const ShapeInput&state){
#ifdef REVIEW_VECTOR
 static const Compact forest(attackNodes,attackRoots);
 int value=forest.eval(state.feature);
#else
 int value=0;
 for(int p:attackRoots){
  const ValueNode*node=attackNodes+p;
  while(node->k!=255)node=attackNodes+(state.feature[node->k]<=node->b?node->l:node->r);
  value+=node->leaf;
 }
#endif
 return value*.01;
}
void forecast(int s,const double*m,Eval*choices,int n,int least,int opponents,int gap){
 const auto &x=p[s];int rev=tacticsFor(s);
 bool late=rd==7,leading=late&&gap>0;
 double maxRaw=-1e12,minRisk=1e8;
 LOOP(j,n){maxRaw=max(maxRaw,choices[j].merit);minRisk=min(minRisk,choices[j].risk);}
 double blend=m[BACK]*105.;
 double def=m[RISK]*.083;
 if(late&&gap>0)def*=1.+m[ADVANTAGE]*.93;
 if(late&&gap<0&&x.wind!=27)def*=.55;
 const double tempo=info.left<10?.45:1.;
 LOOP(j,n){
  auto&a=choices[j];double raw=a.merit;
  if(raw< -1e6)continue;
  if(!opponents&&a.st>least+1){a.merit=-1e7;continue;}
  if(!opponents&&a.st>least&&raw<maxRaw-4.6){a.merit=-1e7+raw;continue;}
  if(opponents&&a.st>least+1&&a.risk>minRisk+.15&&raw<maxRaw-2.){a.merit=-1e7+raw;continue;}
  int k=a.tile/4;
  Player copy=x;copy.drop(a.tile);
  U wa=improvements(copy,k,a.st);
  ShapeInput f;planFeatures(f,s,copy,a.tile,a.ri,a.st,wa);
  double v;
#ifdef REVIEW_CACHE
  static_assert(ShapeInput::size==sizeof(a.plan));
  a.planned=true;a.outsMask=wa;memcpy(a.plan,f.feature,sizeof(a.plan));
  const double basePrediction=a.planValue=afterValue(f);
#else
  const double basePrediction=afterValue(f);
#endif
  // More weight on big wins when chasing a score and on net payment
  // when guarding a late lead. Rotate policies on disjoint deal sets.
  if(rev>=11){
    double mix=rev==11?1.:min(1.,m[SHAPE]);
    if(rev>=13){
     auto t=standingsFor(s);
     mix=rev==13?0.:min(1.,max(0.,mix+.6*t.chase-.73*t.hold));
     if(rev==15)mix=(opponents||t.hold>.3)?0.:1.;
    }
    if(opponents)mix*=.58;
    if(rd>=6&&gap>0)mix*=.18;
    if(rd>=6&&gap<=-8000)mix=min(1.,mix+.23);
    v=(mix>0?mix*attackingValue(f):0.)+(1.-mix)*(mix>=1.?0.:basePrediction);
  }else v=basePrediction;
  // The learned target already includes eventual deal-ins. This tile's
  // direct ron risk is priced here since it was censored during fitting.
  const double immediate=a.risk*700.;
  double firstRisk=immediate*(def+(v>0?v/7200.:0.));
  if(leading&&gap>8000)v=min(v,2400.);
  a.merit=v-firstRisk+blend*tempo*(raw-maxRaw);
  // Costs and bonuses which were infrequent in the fitting games.
  if(a.ri && (info.left==0||a.live==0))a.merit-=1600.;
  if(a.st==0&&!a.live&&info.left>4)a.merit-=500.;
  if(a.st==0&&a.ri&&a.furiten)a.merit-=m[FURITEN]*65.;
  if(a.st==0&&a.ri&&leading&&a.pay>0)a.merit-=m[LIMIT]*320.;
  if(late&&!leading&&(!a.st||a.st==1)&&gap<0){
   if(a.st==0&&a.pay+1000*pot+300*honba>=-gap)a.merit+=m[PUSH]*100.;
   if(a.st==0&&a.ri&&-gap>a.pay)a.merit+=m[DECLARE]*200.;
  }
  if(!a.st&&!a.ri&&!a.pay&&info.left>8)a.merit-=840.;
  if(x.open && !a.st && f.feature[64]==0 && info.left>5)a.merit-=600.;
  if(rev>=7)strategicAdjustment(s,m,a,f,gap,opponents);
 }
}
void strategicAdjustment(int s,const double*m,Eval&a,const ShapeInput&f,int gap,int threats){
 int turn=p[s].discards;
 auto g=f.feature;
 double time=max(.25,min(1.,info.left/18.));
 bool chase=rd>=6&&gap<0;
 bool ahead=rd>=6&&gap>0;
 // Favor feasible, scoring routes. Keep long closed routes when there is
 // enough time, and favor winning speed if protecting a late lead.
 if(!a.st){
  if(!a.ri&&g[64] && a.pay>=7700.)a.merit+=m[LIMIT]*65.;
  if(a.ri){
   a.merit+=m[DECLARE]*110.-m[LAST]*max(0,6-info.left)*15.;
   if(threats&&g[64]<=3)a.merit-=m[DANGER]*130.;
   if((p[s].wind==27||chase)&&info.left>=15)a.merit+=m[PUSH]*62.;
  }
  if(g[64]>0)a.merit+=m[WAIT]*(ahead?160:75)*min(10,int(g[64]));
  return;
 }
 int isolated=g[45],normal=g[42]-isolated;
 double keep=chase?1.5:ahead?.6:1.;
 a.merit+=m[DORA]*time*keep*(min(normal,4)*120.+isolated*31.);
 a.merit+=m[ACCEPT]*time*(a.st==1?94.:a.st==2?54.:26.)*min(54,a.live);
 a.merit+=time*(m[SIMPLE]*(g[19]==0?110.:g[78]==0?33.:0.)+m[YAKU]*(g[22]*90.+g[24]*27.));
 a.merit-=time*m[PROGRESS]*a.st*16.;
 if(a.st>=2&&g[6]>0)a.merit-=m[FOLD]*a.risk*38.;
 if(a.st==1&&g[54]<6)a.merit-=m[SIDE]*time*60.;
 if(g[10] && !g[22] && g[40] && !g[24] && g[50]<11)a.merit-=520.;
 if(g[50]>=11&&turn<9)a.merit+=m[FLUSH]*100.*(g[50]-10);
}
