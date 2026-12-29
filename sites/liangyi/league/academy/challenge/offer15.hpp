// Shared measurement of a legal opening and its best compulsory discard.
// No access to the wall, the other seats' private tiles or their decisions.
struct Opening15 {
 B x[320]{};
 int n=0;
 void put(double v){assert(n<320);x[n++]=B(clamp(int(v+.5),0,255));}
};
struct Proposal15 {
 CallOption op;
 int cut=-1,st=9;
 double prior=0.,after=0.,risk=0.,tempo=0.,win=0.;
 Opening15 state;
};
struct Offers15 {
 Proposal15 list[4];
 int n=0;
};
static void chart15(Opening15&f,const RouteMove&u){
 static constexpr int idx[]={
  0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,
  16,17,19,20,21,22,23,24,25,26,27,28,29,30,31,32,
  33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,
  49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,
  65,66,67,68,69,70,71,72,76,77,78,80,81,88,89,90,
  91,92,93,94,95,97,99,100,103,104,105,106,107,108,109,110,
  120,121,122,124,125,126,128,129,130,131,132,133,134,139,140,141,
  142,143,144,145,149,152,153,155,157,161,162,163,164,165,168,173
 };
 for(int j:idx)f.put(u.state.f[j]);
 auto&o=u.outcome;auto&v=u.price;
 for(int j=0;j<7;j++)f.put(o.p[j]*255.);
 for(int j=0;j<4;j++)f.put(o.value(j)/88.);
 f.put(o.p[39]*255.);f.put(o.p[44]*255.);f.put(o.p[45]*255.);
 f.put(128.+v.mean/55.);f.put(128.+o.p[43]*148.);
}
Offers15 proposals15(int s,int t,bool chi,int from=-1){
 Offers15 result;auto&x=p[s];
 const int k=t/4;
 if(x.ri||x.nm>=4||!info.left||(chi&&k>=27))return result;
 if((chi&&!(x.kinds&(look[k].near|look[k].gap)))||(!chi&&x.cnt(k)<2))return result;
 int lo=max(k-k%9,k-2),hi=min(k-k%9+6,k);
 if(chi){
  bool ok=false;
  for(int r=lo;r<=hi;r++)ok|=x.cnt(r+(k==r))&&x.cnt(r+2-(k==r+2));
  if(!ok)return result;
 }
 int prior=shanten(x);
 int suits[4]{},outer=0,wind=0,pair=0;
 bool honor=x.value(k,info.round);
 for(U q=x.kinds;q;q&=q-1){
  int u=lsb(q),n=x.cnt(u);suits[u/9]+=n;outer+=outside(u)*n;
  wind+=x.value(u,info.round)&&n>=3;
  pair+=x.value(u,info.round)&&n==2&&publicN[u]<2;
 }
 int edge=0,threats=0;
 LOOP(i,x.nm){
  auto&b=x.m[i];suits[b.kind/9]+=3;
  wind+=b.type!=CHI&&x.value(b.kind,info.round);
  edge+=outside(b.kind)||(b.type==CHI&&outside(b.kind+2));
 }
 SEAT(j)if(j!=s)threats+=p[j].ri;
 int high=max({suits[0],suits[1],suits[2]});
 bool color=high+suits[3]>=10&&(k>=27||suits[k/9]==high);
 bool easy=wind||honor||pair||color||(!outside(k)&&!edge&&outer<=3);
 if(!easy&&info.left>14&&prior>=2)return result;
 if(!honor&&!wind&&prior>=4&&info.left>17&&!color&&!x.open)return result;
 Player orig=x;RouteMove base;bool made=false;
 auto measure=[&](int r,int a,int b,U forbidden,int type){
  Player open=orig;open.drop(a,true);open.drop(b,true);open.fixed[k]|=1<<(t%4);
  if((open.fixed[k]|open.hand[k])==15)open.four|=bit(k);
  open.m[open.nm++]={r,type,(s+3)%4,t,{a,b,t,0}};open.open++;
  if(!(open.kinds&~forbidden))return;
  int now=shanten(open);
  if(now>prior)return;
  if(now==prior&&(!honor||wind)&&!color&&!(prior==0&&orig.open)&&info.left>9)return;
  if(now==prior&&!prior&&!orig.open&&info.left>6)return;
  if(now>=2&&threats&&info.left>12&&!honor)return;
  if(now>0&&!wind&&!pair&&!color&&!honor&&info.left>13&&(outside(r)||(type==CHI&&outside(r+2))))return;
  if(!made){
   Player cp=orig;base.eval.tile=-4;base.eval.st=prior;
   auto context=frame(s);
   scoreRoute(s,context,base,cp,improvements(cp,-1,prior),prior);
   made=true;
  }
  bool first=info.first,ip[4];info.first=false;
  SEAT(j){ip[j]=p[j].ip;p[j].ip=false;}
  publicN[a/4]++;publicN[b/4]++;x=open;
  RouteMove moves[32];int n=pathOptions(s,-1,forbidden,moves);
  publicN[a/4]--;publicN[b/4]--;x=orig;
  info.first=first;SEAT(j)p[j].ip=ip[j];
  if(!n)return;
  int win=0;
  for(int i=1;i<n;i++)if(moves[i].eval.merit>moves[win].eval.merit)win=i;
  const auto&take=moves[win];const auto&e=take.eval;auto g=take.state.f;
  if(!e.st&&!g[65]&&info.left>13)return;
  if(e.st>prior&&info.left>8)return;
  if(e.st&&!g[22]&&!g[24]&&(g[40]||g[19]>=3)&&g[50]<10&&info.left>14)return;
  assert(result.n<4);auto&m=result.list[result.n++];
  m.op={a,b,r,type,forbidden,0.};m.cut=e.tile;m.st=e.st;
  m.prior=base.price.mean;m.after=take.price.mean;m.risk=take.price.risk;
  m.tempo=take.compulsory-base.compulsory;
  m.win=take.outcome.win()-base.outcome.win();
  auto&f=m.state;
  chart15(f,base);chart15(f,take);
  assert(f.n==288);
  for(int v:{rd,type,k>=27?5:min(k%9,8-k%9),int(outside(k)),int(k==info.dor),int(red(t)),int(honor),
             int(color),outer,wind,pair,edge,threats,prior+5-e.st,publicN[k],int(x.cnt(k)),
             int(red(a)||red(b)),int((a/4==info.dor)+(b/4==info.dor)),high,suits[3]})f.put(v);
  f.put(take.price.riRisk*.10);f.put(take.price.openRisk*.12);f.put(take.price.damaRisk*.25);
  f.put(take.price.risk*.10);f.put(take.price.prob*800);
  f.put(128.+m.tempo/18.);f.put(128.+(m.after-m.prior)/18.);f.put(128.+m.win*350.);
  f.put(128.+(int(g[54])-int(base.state.f[54])));f.put(int(e.furiten));
  f.put(128+lead(s)/500.);f.put(128.+(m.after*(1.-min(.69,take.price.prob))-m.risk-m.prior)/18.);
  assert(f.n==320);
 };
 if(chi){
  for(int r=lo;r<=hi;r++){
   int i=r+(k==r),j=r+2-(k==r+2);
   if(!x.cnt(i)||!x.cnt(j))continue;
   U ban=bit(k);
   if(r==k&&k%9<6)ban|=bit(k+3);
   if(r+2==k&&k%9>2)ban|=bit(k-3);
   measure(r,x.first(i),x.first(j),ban,CHI);
  }
 }else if(x.cnt(k)>=2){
  int a=x.first(k),m=x.hand[k]^(1<<(a%4));
  if(red(k*4)&&(m&14))m&=14;
  int b=k*4+lsb(m);if(a>b)swap(a,b);
  measure(k,a,b,bit(k),PON);
 }
 return result;
}
