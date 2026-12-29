// Map the pre-action, public comparison to expected points, swing and
// changes in terminal placement. Pair order is reference then challenger.
struct PairInference16{
 double amount=0.,impact=0.,change=0.,win=0.,paid=0.,draw=0.,survival=0.,utility[4]{};
};
PairInference16 compare16(const Route16&before,const Route16&after,bool ready)const{
 auto a=before.f.x,b=after.f.x;
 B input[640];
 LOOP(i,640){
  int c=coord16[i];
  input[i]=c<384?a[c]:c<768?b[c-384]:B(clamp(128+(int)b[c-768]-(int)a[c-768],0,255));
 }
 auto out=ready?atWait16.apply(input):during16.apply(input);
 auto z=out.z;
 double estimate=after.preferred-before.preferred;
 PairInference16 r;
 double direct=z[0]*8000.,residual=z[2]*8000.+estimate,split=(z[8]+z[9])*8000.;
 r.survival=z[14]*8000.-(after.risk-before.risk);
 r.amount=.34*direct+.30*residual+.17*split+.19*r.survival;
 double delta=max(0.,z[1]*8000.);
 r.impact=delta*delta/(9000000.+delta*delta);r.change=trained14::prob(z[10]);
 r.win=z[4];r.paid=z[5];r.draw=z[6]*4000.;
 r.utility[1]=z[11]/3.2;r.utility[2]=z[12]/4.;r.utility[3]=z[13]/3.2;
 r.utility[0]=.27*r.utility[1]+.41*r.utility[3]+.32*r.utility[2];
 return r;
}
int mentor16=-1;
int decision16(int s,int draw,U ban,bool&declare,bool inspect=false){
 auto config=kernel[s]->tweak[4];auto rank=kernel[s]->tweak[5];
 const int role=kernel[s]->revision%4;
 // Identify the frozen teacher's public choice. No opponent is queried.
 mentor16=-1;
 RouteMove moves[32];bool strong=false;
 SEAT(j)if(s!=j)strong|=p[j].ri;
 auto&h=p[s];bool full=inspect||(strong&&config[11]>0.)||info.left<12;
 int count=pathOptions(s,draw,ban,moves,full);
 assert(count>0);
 int anchor=-1,standard=-1,low=10;
 LOOP(i,count){
  auto&e=moves[i].eval;low=min(low,e.st);
  if(e.tile+(e.ri?136:0)==mentor16)anchor=i;
  if(standard<0||e.merit>moves[standard].eval.merit)standard=i;
 }
 if(anchor<0){
  auto prior=fixedChoices(s,draw,ban);
  auto&top=prior.ev[prior.best];
  LOOP(i,count)if(moves[i].eval.tile==top.tile&&moves[i].eval.ri==top.ri)anchor=i;
 }
 if(anchor<0)anchor=standard;
 bool wait=moves[anchor].eval.st==0;
 if(wait&&!full){
  // Include folding and hand rebuilding only if there is a credible reason.
  auto&v=moves[anchor];
  if(config[11]>0.&&(v.eval.live<4||v.eval.furiten||v.price.risk>380.)){
   RouteMove fresh[32];int n=pathOptions(s,draw,ban,fresh,true);int code=v.eval.tile+136*v.eval.ri;
   count=n;standard=-1;
   LOOP(i,n){
    moves[i]=fresh[i];auto&e=moves[i].eval;
    if(e.tile+136*e.ri==code)anchor=i;
    if(standard<0||e.merit>moves[standard].eval.merit)standard=i;
   }
  }
 }
 auto&ref=moves[anchor];auto&old=ref.eval;
 auto ctx=frame(s);
 if(old.merit<-1.e6){
  Player a=h;a.drop(old.tile);scoreRoute(s,ctx,ref,a,improvements(a,old.tile/4,old.st),low);
 }
 int place=rd==7?3:rd==6?2:rd>=4?1:0;
 auto take=[&](int i){auto&e=moves[i].eval;declare=e.ri;return e.tile;};
 double alpha=config[min(3,old.st)];
 bool model=(wait?atWait16.active:during16.active)&&alpha>0.;
 if(strong)alpha*=config[4];
 if(!model&&!inspect&&config[12]==0.&&config[13]==0.)return take(standard);
 Public16 cache{};
 Route16 origin{};
 if(model)origin=compute16(s,ref,cache,ctx);
 double best=0.;int choice=anchor;
 // Placement margin units are capped in clear leads and large deficits.
 double unit=clamp(ctx.finish.mult,7000.,37500.);
 double macro=rank[place];
 if(!role)macro*=rank[4];
 if(role==2)macro*=rank[5];
 if(inspect)cout<<count<<" "<<anchor;
 double teacherFix=improve15(s,ctx,ref,low);
 auto plan=[&](const Route16&u,int goal){
  if(goal)return u.finish[goal]+u.danger[goal];
  double m[]={0.,.27,.41,.32};
  return .27*(u.finish[1]+u.danger[1])+.41*(u.finish[3]+u.danger[3])+.32*(u.finish[2]+u.danger[2]);
 };
 int ranked[32];LOOP(i,count){
  ranked[i]=0;
  LOOP(j,count)ranked[i]+=moves[j].eval.merit>moves[i].eval.merit;
 }
 LOOP(i,count){
  auto&v=moves[i];auto&e=v.eval;
  double legacy=e.merit-old.merit,score=legacy;
  bool active=model&&i!=anchor&&e.merit>-1.e6;
  if(active&&!inspect){
   if(wait){
    if(e.st&&(e.st>1||ranked[i]>4||legacy<-2750.))active=false;
   }else{
    if(ranked[i]>=int(config[10])&&legacy<-config[9])active=false;
    if(e.st>old.st+1||legacy<-2800.)active=false;
   }
  }
  PairInference16 q;
  if(active){
   Route16 u=compute16(s,v,cache,ctx);
   q=compare16(origin,u,wait);
   double p=q.amount;
   p+=config[5]*(q.survival-p);
   p+=config[6]*q.win-config[7]*q.paid+config[8]*q.draw;
   // Keep a point-based prior when the utility response is uncertain.
   double equity=unit*q.utility[role];
   if(rd<=3&&rank[0])equity=clamp(q.utility[role]*44000.,-3500.,3500.);
   double balance=p+macro*(equity-p);
   if(wait&&place>=2&&e.st==0){
    double eval=unit*(plan(u,role)-plan(origin,role));
    double reference=u.income-origin.income-(u.risk-origin.risk);
    reference+=1460.*(u.chance-origin.chance);
    reference-=1000.*((1.-u.win)*e.ri-(1.-origin.win)*old.ri);
    double paybar=eval-clamp(reference,-5000.,5000.);
    balance+=rank[6+place]*clamp(paybar,-3600.,3600.);
   }
   double conf=clamp(alpha*(1.+config[14]*(q.impact-.42)),0.,1.38);
   double limit=config[15]+q.impact*config[16];
   score=legacy+conf*clamp(balance-legacy,-limit,limit);
   double threshold=config[17+min(3,old.st)]+config[21]*q.impact;
   if(strong)threshold*=config[22];
   score-=threshold;
   if(!e.st&&e.ri!=old.ri&&e.tile==old.tile)score+=config[23]*(int(e.ri)-int(old.ri));
   if(e.st>old.st)score-=config[24];
   if(old.st&&!e.st)score+=config[25];
  }else if(model&&i!=anchor&&!inspect)score-=config[26];
  if(i!=anchor&&e.merit>-1.e6){
   score+=config[12]*(improve15(s,ctx,v,low)-teacherFix);
   score+=config[13]*((v.price.mean-v.price.risk)-(ref.price.mean-ref.price.risk));
   if(info.left<4&&e.ri)score-=config[27];
   if(e.ri&&info.left<9)score-=config[28];
   if(e.ri&&e.furiten)score-=config[29];
  }
  if(inspect){
   cout<<" "<<e.tile+136*e.ri<<" "<<e.st<<" "<<e.live<<" "<<score<<" "<<legacy<<" "<<q.amount<<" "<<q.impact<<" "<<q.utility[role]<<" "<<e.merit;
  }
  if(score>best){best=score;choice=i;}
 }
 if(inspect)cout<<" "<<choice<<endl;
 return take(choice);
}
