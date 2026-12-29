// A public scoreboard introduces a nonlinear utility for each concrete
// payment. The game result itself continues to use exact ordinary scoring.
// Mix the utility with point EV, with most weight on the final dealer turn.
struct Race {
 double portion=0.,mult=0.,curve=0.,flat=0.;
 double reward[4][8]{},neutral=0.,ready=0.,miss=0.,instant[4]{};
};
double goalScore(int s,const int*board,double noise)const{
 int role=kernel[s]->revision%4;
 if(noise<=1.){
  int above=0,ties=0;
  SEAT(j)if(j!=s){above+=board[j]>board[s];ties+=board[j]==board[s];}
  double rank=1.-(above+.5*ties)/3.,first=above+ties==0,top=2*above+ties<=2;
  if(role==1)return .97*first+.03*rank;
  if(role==2)return rank;
  if(role==3)return .97*top+.03*rank;
  return .26*first+.41*top+.33*rank;
 }
 return placeMetric(s,board,noise);
}
Race race(int s)const{
 Race a;
 const auto*c=kernel[s]->tweak[1];
 auto cfg=kernel[s]->tweak[3];
 bool fitted=cfg[0]>0.&&kernel[s]->revision>=300;
 if(rd<(fitted?int(cfg[1]):4)||c[12]<=0)return a;
 if(fitted&&tables::scores.cells.empty())throw std::runtime_error("requested untrained race table");
 double coeff=fitted?cfg[2+min(rd,7)]:rd==7?1.:rd==6?.58:rd==5?.27:.13;
 a.portion=min(.995,c[12]*coeff);
 double noise=rd==7?1.:rd==6?4850.:rd==5?6600.:7900.;
 double again=sqrt(noise*noise+22500000.);
 auto forecast=[&](const int*b,bool extra){
  if(fitted&&(rd<7||extra)){
   int next=rd+(!extra),button=extra?dealer:(dealer+1)%4;
   double score=tables::scores.estimate(next,button,s,b,kernel[s]->revision%4);
   if(cfg[0]>=1.)return score;
   return cfg[0]*score+(1.-cfg[0])*goalScore(s,b,extra?again:noise);
  }
  return goalScore(s,b,extra?again:noise);
 };
 a.flat=forecast(score0,false);
 int up[4],down[4];SEAT(j)up[j]=down[j]=score0[j];
 up[s]+=4500;down[s]-=4500;
 double diff=forecast(up,false)-forecast(down,false);
 a.mult=9000./max(fitted?max(.06,cfg[10]):.31,diff);
 // Opponents do not need to be identified. Readiness weights depend on
 // publicly declared riichi, called melds, and remaining turns only.
 double weight[4]{},total=0;
 SEAT(j)if(j!=s){
  weight[j]=p[j].ri?4.7:p[j].open?.90+.54*p[j].open:.74;
  total+=weight[j];
 }
 auto delta=[&](int b[],bool extra){
  return (forecast(b,extra)-a.flat)*a.mult;
 };
 SEAT(j)if(j!=s){
  double w=weight[j]/total;
  int p0[4];SEAT(k)p0[k]=score0[k];
  // A ron between two other players can also move the focal seat.
  SEAT(k)if(k!=s&&k!=j){
   int amount=(j==dealer?8400:5600)+300*honba;
   int v[4];memcpy(v,p0,sizeof v);
   v[j]+=amount+pot*1000;v[k]-=amount;
   a.neutral+=.5*w*delta(v,j==dealer);
  }
  double raw=0.,scaled=0.;
  LOOP(i,8){
   int b[4],cash=int(horizon::buckets[i]);
   int gain=cash*(s==dealer?3:2)/2+300*honba;
   memcpy(b,p0,sizeof b);b[s]+=gain+pot*1000;b[j]-=gain;
   a.reward[0][i]+=delta(b,s==dealer)/3.;
   if(!a.reward[1][i]){
    memcpy(b,p0,sizeof b);b[s]+=pot*1000;
    SEAT(k)if(k!=s){
     int paid=((cash*(s==dealer||k==dealer?2:1)+399)/400)*100+honba*100;
     b[k]-=paid;b[s]+=paid;
    }
    a.reward[1][i]=delta(b,s==dealer);
   }
   memcpy(b,p0,sizeof b);b[s]-=cash;b[j]+=cash+pot*1000;
   double loss=delta(b,j==dealer);
   a.reward[2][i]+=w*loss;
   if(i==1||i==2||i==4||i==5){raw+=cash;scaled-=loss;}
   // The tsumo head estimates the total paid by this seat scaled by
   // two if dealer and three otherwise. Rebuild a zero-sum transfer.
   int own=int(round(double(cash)/(s==dealer?2:3)/100))*100;
   memcpy(b,p0,sizeof b);b[j]+=pot*1000;
   SEAT(k)if(k!=j){
    int pay=own*(j==dealer||k==dealer?2:1)/(j==dealer||s==dealer?2:1);
    b[k]-=pay;b[j]+=pay;
   }
   a.reward[3][i]+=w*delta(b,j==dealer);
  }
  a.instant[j]=clamp((scaled+a.neutral*4.)/raw,.015,3.5);
 }
 // Average uniformly over subsets of ready opponents conditional on
 // whether this player is ready. Actual payments are always 3,000 total.
 for(int k=0;k<16;k++)if(!(k&(1<<s))){
  double prob=1.;
  SEAT(j)if(s!=j){
   double q=p[j].ri?1.:p[j].open?.68:.43;
   prob*=(k&(1<<j))?q:1.-q;
  }
  if(!prob)continue;
  for(int mine=0;mine<2;mine++){
   int mask=k|(mine<<s),n=__builtin_popcount(unsigned(mask));
   int b[4];SEAT(j)b[j]=score0[j]+(!n||n==4?0:(mask&(1<<j))?3000/n:-3000/(4-n));
   (mine?a.ready:a.miss)+=prob*delta(b,mask&(1<<dealer));
  }
 }
 return a;
}
