// Legal calls are compared against passing using the same after-discard
// continuation model. Only inspect owned tiles and actual public calls.
struct ClaimData {
 ShapeInput before,after;
 CallOption proposal;
 double passValue=0,callValue=0,risk=0;
};
CallOption claimPlan(int s,int t,bool chi,ClaimData* sample=nullptr){
 int k=t/4;auto&x=p[s];CallOption best;
 if(x.ri||x.nm>=4||(chi&&k>=27))return best;
 int st=shanten(x);bool hon=x.value(k,info.round);
 if(st==0)return best;
 int declared=0;
 SEAT(j)if(j!=s&&p[j].ri)declared++;
 double m[KNOBS];adapt(s,m);bool leadLate=rd>=6&&lead(s)>0;
 int common=0,off=0,pure[4]={},badFixed=0,exposed=0;
 LOOP(j,x.nm){
  auto &md=x.m[j];int a=md.kind;
  common+=md.type!=CHI&&x.value(a,info.round);
  badFixed+=outside(a)||(md.type==CHI&&outside(a+2));
  pure[a/9]+=3;
  LOOP(l,3+(md.type>=MINKAN))exposed+=red(md.tiles[l])+(md.tiles[l]/4==info.dor);
 }
 for(U q=x.kinds;q;q&=q-1){
  int z=lsb(q);
  pure[z/9]+=x.cnt(z);
  if(outside(z))off+=x.cnt(z);
  if(z>=27&&x.value(z,info.round)&&x.cnt(z)>=3)common++;
  if(z==info.dor)exposed+=x.cnt(z);
  if(red(z*4)&&x.hand[z]&1)exposed++;
 }
 bool value=common||hon;
 bool flush=pure[3]+max(pure[0],max(pure[1],pure[2]))>=11;
 if(!value&&!flush&&(badFixed||outside(k)||off>2))return best;
 if(!value&&outside(k)&&!flush)return best;
 if(!chi&&x.cnt(k)==3){
  if(nkan<4&&!declared&&value&&x.nm>0){
   int a=x.first(k);int b=k*4+lsb(x.hand[k]^(1<<(a&3)));
   return {a,b,k,MINKAN,0,1.};
  }
  return best;
 }
 bool computed=false;double baseline=0;
 auto test=[&](int r,int a,int b,U forbidden,int type){
  if(!value&&!flush&&type==CHI&&(outside(r)||outside(r+2)))return;
  Player opened=x;opened.drop(a,true);opened.drop(b,true);opened.fixed[k]|=1<<(t%4);
  if((opened.fixed[k]|opened.hand[k])==15)opened.four|=bit(k);
  opened.m[opened.nm++]={r,type,(s+3)%4,t,{a,b,t,0}};opened.open++;
  int after=shanten(opened);
  if(after>=st&&(!hon||st<=1||after>st))return;
  if(declared&&after>0)return;
  if(after>=3&&!x.open&&exposed<2&&!hon)return;
  int bonus=exposed+red(t)+(k==info.dor);
  if(!computed){
   computed=true;ShapeInput f;
   planFeatures(f,s,x,-4,false,st,improvements(x,-1,st));
   baseline=afterValue(f);
   if(sample){sample->before=f;sample->passValue=baseline;}
  }
  double risk=0;int bestLive=-1;double bestValue=-1e9;
  ShapeInput selected;
  // Exposing these tiles reduces the publicly unaccounted count.
  ++publicN[a/4];++publicN[b/4];
  for(U q=opened.kinds&~forbidden;q;q&=q-1){
   int u=lsb(q);int cut=opened.first(u);
   Player reduced=opened;reduced.drop(cut);
   if(shanten(reduced)!=after)continue;
   auto wa=improvements(reduced,u,after);
   ShapeInput f;planFeatures(f,s,reduced,cut,false,after,wa);
   auto g=f.feature;
   if(after==0&&!g[64])continue;
   if(after>0&&!g[22]&&(g[19]>0||g[40])&&!g[24]&&g[50]<11)continue;
   double amount=afterValue(f);
   if(after==0){
    amount+=m[WAIT]*(min(int(g[64]),9)-4)*52.;
    if(g[64]<2)amount-=150.;
   }
   double immediate=0;
   SEAT(j)if(s!=j&&(p[j].ri||p[j].open))immediate+=hazard(s,j,cut,threat(j));
   amount-=immediate*(p[s].wind==27?.85:1.);
   if(amount>bestValue){
    bestLive=g[54];risk=immediate;bestValue=amount;
    if(sample)selected=f;
   }
  }
  --publicN[a/4];--publicN[b/4];
  if(bestLive<0)return;
  double cost=m[OPENING]*(x.open?28.:125.);
  if(!x.open&&!hon&&after>0)cost+=145.;
  if(hon&&!common)cost-=100.;
  if(x.open||hon)cost-=70.;
  double v=bestValue-baseline-cost+m[CLAIM]*115.;
  if(!after)v+=90.;
  if(bonus>=2)v+=m[DORA]*65.;
  if(leadLate)v+=rd==7?620.:215.;
  if(rd==7&&lead(s)<-5500&&x.wind!=27&&bonus<2&&!x.open)v-=540.;
  if(info.left<=16)v+=(16-info.left)*27.;
  if(declared&&risk>440&&bonus<2&&!leadLate)v-=170.;
  if(sample&&v>sample->proposal.gain){
   sample->proposal={a,b,r,type,forbidden,v};sample->after=selected;
   sample->risk=risk;sample->callValue=bestValue;
  }
  if(v>0&&v>best.gain)best={a,b,r,type,forbidden,v};
 };
 auto use=[&](int z){return 4*z+lsb(x.hand[z]);};
 if(!chi){
  if(x.cnt(k)<2)return best;
  int a=use(k),b=k*4+lsb(x.hand[k]^(1<<(a&3)));
  test(k,a,b,bit(k),PON);
 }else{
  for(int l=max(k-k%9,k-2);l<=min(k-k%9+6,k);l++){
   int i=l+(l==k),j=l+2-(l+2==k);
   if(!x.hand[i]||!x.hand[j])continue;
   U ban=bit(k);if(l==k&&l%9<6)ban|=bit(k+3);if(l+2==k&&l%9>0)ban|=bit(k-3);
   test(l,use(i),use(j),ban,CHI);
  }
 }
 return best;
}
