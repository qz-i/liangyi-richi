// Unlike inference, this offline teacher is allowed to inspect realized
// rewards. The two continuations share all tiles up to the claim decision.
struct SampleCall{CallFeatures features;int change,margin,original;};
static SampleCall callObservations[96];
inline static int callCount=0;
inline static bool switched=false,inside=false,chosenChi=false;
static CallOption forcedClaim;
CallOption collectCall(int f,int s,int t,bool chi){
 if(w[s].id!=37)return considerCalls(s,t,chi);
 if(inside){
  if(switched&&chosenChi==chi){switched=false;return forcedClaim;}
  return considerCalls(s,t,chi);
 }
 ClaimData data;auto result=claimPlan(s,t,chi,&data);
 if(!data.proposal.type)return result;
 assert(callCount<96);
 auto &obs=callObservations[callCount++];obs.features=callFeatures(s,t,data);
 obs.original=result.type!=0;
 Game next=*this;next.wr=nullptr;
 forcedClaim=result.type?CallOption{}:data.proposal;chosenChi=chi;
 switched=inside=true;
 next.continueCall(f,t);
 assert(!switched);
 inside=false;
 obs.change=next.score0[s];obs.margin=next.lead(s);
 return result;
}
void saveCalls(){
 int s=0;while(s<4&&w[s].id!=37)++s;assert(s<4);
 LOOP(j,callCount){
  auto &r=callObservations[j];
  int sign=r.original?-1:1;
  r.change=sign*(r.change-score0[s]);r.margin=sign*(r.margin-lead(s));
  fwrite(&r,sizeof r,1,stdout);
 }
 callCount=0;
}
