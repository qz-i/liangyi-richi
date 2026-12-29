// Match-level first-place objective, using only public scores and seat.
// A fast, cheap win can close out a lead. When far behind it may remove
// the final opportunity to overtake; preserve a scoring improvement.
struct Position {
 double chase,hold,time;
 int deficit;bool final,close,own;
};
Position standingsFor(int s)const{
 int gap=lead(s);
 double late=rd<3?.13:rd<5?.28:rd==5?.41:rd==6?.67:1.;
 double step=rd>=7?6000.:rd>=5?10300.:16000.;
 double chase=gap<0?min(1.,(-gap+1500)/step)*late:0.;
 double hold=gap>=0?min(1.,(gap+2500)/step)*late:0.;
 return {chase,hold,late,max(0,-gap+100),rd==7,gap>=0&&gap<3800,s==dealer};
}
void tunePosition(int s,double*m)const{
 auto t=standingsFor(s);
 double protect=t.hold*m[ADVANTAGE],attack=t.chase*m[ADVANTAGE];
 bool declared=false;SEAT(j)if(j!=s&&p[j].ri)declared=true;
 // The pressure of an existing declaration depends on our current
 // route, so let the risk surface retain control of precise tile choice.
 m[RISK]*=(1.+.55*protect)/(1.+.27*attack);
 m[WAIT]*=(1.+.38*protect);
 m[DECLARE]*=(1.+.7*attack)/(1.+.6*protect);
 m[DORA]*=(1.+.35*attack)/(1.+.33*protect);
 m[ACCEPT]*=(1.+.25*protect)/(1.+.13*attack);
 if(!declared){
  m[CLAIM]*=(1.+.24*protect)/(1.+.32*attack);
  m[OPENING]*=(1.+.39*attack)/(1.+.34*protect);
 }
 if(t.own){
   m[CLAIM]*=1.13;m[WAIT]*=1.15;m[RISK]*=.87;
 }
}
void matchTilt(int s,const double*m,Eval*choices,int n,int least,int opponents,int gap){
 const auto&x=p[s];auto t=standingsFor(s);
 int dora=0;
 LOOP(i,x.nm){
  auto&g=x.m[i];
  LOOP(j,3+(g.type>=MINKAN))dora+=(g.tiles[j]/4==info.dor)+red(g.tiles[j]);
 }
 for(U u=x.kinds;u;u&=u-1){
  int k=lsb(u);dora+=(k==info.dor)*x.cnt(k)+(red(4*k)&&!!(x.hand[k]&1));
 }
 bool last=t.final&&!t.own,protect=t.hold>0;
 const double force=m[ENDGAME]*t.time;
 LOOP(i,n){
  auto&a=choices[i];if(a.merit< -1e6)continue;
  int k=a.tile/4;
  int held=dora-(k==info.dor)-red(a.tile);
  bool paid=a.pay>0&&!a.furiten;double need=t.deficit-300*honba-pot*1000;
  if(!a.st){
   bool alternative=false;
   LOOP(j,n)if(!choices[j].ri&&choices[j].tile==a.tile&&choices[j].pay>0&&!choices[j].furiten)alternative=true;
   if(a.ri){
    if(alternative&&a.pay>=8000&&t.hold>0)a.merit-=m[LIMIT]*100.;
    if(!alternative&&!a.furiten&&a.live>=3&&info.left>=8)a.merit+=m[DECLARE]*245.;
    if(alternative&&a.live<=3&&opponents)a.merit-=m[DANGER]*122.;
    if(info.left<=3)a.merit-=(4-info.left)*205.;
   }
   if(last&&need>0){
    // An off-target cheap ron can end the hanchan in second place.
    if(a.pay>=need)a.merit+=force*1050.;
    else if(a.pay*1.5>=need)a.merit+=force*(a.ri?520.:270.);
    else if(!a.ri&&paid)a.merit-=force*1000.;
    else if(a.ri&&need>=16000.&&a.pay<=3900.)a.merit-=force*660.;
   }
   if(protect&&paid&&!a.ri&&a.live>3)a.merit+=t.hold*580.;
  }else{
   if(least==0&&info.left<13)a.merit-=m[SACRIFICE]*140.;
   if(t.final&&t.own)a.merit+=force*(min(40,a.live)*10.-a.st*245.);
   if(last&&need>5100&&held>0)a.merit+=force*min(3,held)*140.;
   // When several weak hands compete, a cheap tile which lets the next
   // seat call can be expensive; protect visible bonus and value honors.
   if(info.left<56&&info.left>9&&!opponents&&publicN[k]==0){
    int actionable=0;SEAT(j)if(j!=s&&p[j].value(k,info.round))actionable++;
    if(actionable&&x.cnt(k)==1)a.merit-=m[YAKU]*actionable*14.;
   }
   if(held<=0&&opponents&&!x.open&&least>=1)a.merit-=m[FOLD]*a.risk*43.;
  }
 }
}
