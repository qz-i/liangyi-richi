#define PUBLIC_CALL_MODEL 1
#include "call-features.hpp"
#include "call-table.hpp"
static double callEstimate(const CallFeatures&f){
 int value=0;
 for(int root:callRoots){
  const auto*p=callNodes+root;
  while(p->k!=255)p=callNodes+(f.x[p->k]<=p->b?p->l:p->r);
  value+=p->leaf;
 }
 return value*.01;
}
CallOption decideCall(int s,int t,bool chi){
 ClaimData sample;auto normal=claimPlan(s,t,chi,&sample);
 if(!sample.proposal.type)return normal;
 auto &candidate=sample.proposal;
 double tune[KNOBS];adapt(s,tune);
 double v=callEstimate(callFeatures(s,t,sample));
 // Keep a fraction of the earlier hand-crafted speed/score tradeoff.
 // Winning quickly will protect a late lead. Keep expensive routes open
 // while chasing unless the call itself supplies a winning opportunity.
 double blend=min(.98,max(.32,tune[CLAIM]*.52));
 double adjustment=(tune[OPENING]-.9)*135.;
 auto standings=standingsFor(s);
 if(standings.hold>0&&sample.after.feature[0]<sample.before.feature[0])
    v+=standings.hold*(standings.final?580.:230.);
 if(standings.chase>0&&sample.after.feature[42]<2&&!p[s].open&&!standings.own)
    v-=standings.chase*(standings.final?550.:180.);
 if(standings.own&&sample.after.feature[0]==0)v+=80.;
 if(info.left<11)v+=float(11-info.left)*16.;
 double gain=v*blend+(1.-blend)*candidate.gain-adjustment;
 return gain>0?candidate:CallOption{};
}
