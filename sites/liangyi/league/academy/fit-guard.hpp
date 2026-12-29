// CPU-only labels. Real opponent tiles are consulted to form the training
// target, never by the predictors in defense.hpp or the held-out policy.
struct Solver{
 double w[Guard::N]{},z[Guard::N]{},s[Guard::N]{};
 long long visits=0,cnt[6]{},hits[6]{};
 double sums[6]{},calc[6]{},dev[6]{};
 void init(){
  LOOP(g,6)w[g*Guard::width]=g<2?-6.:g<4?-4.2:-3.;
 }
 void observe(Guard&f,double y,bool train){
  int group=f.ix[0]/Guard::width;
  double pred=f.estimate(w);
  if(train){
   double e=y-pred;
   ++visits;
   LOOP(i,f.n){
    int q=f.ix[i];
    z[q]+=pred;
    double step=.32/(40.+sqrt(z[q]*60.)+.00095*z[q]);
    w[q]+=step*(e-0.00015*w[q]);
    if(visits>2000000)s[q]+=e;
   }
  }else{
    cnt[group]++;hits[group]+=y>0;sums[group]+=y;calc[group]+=pred;dev[group]+=pred-y*log(pred);
  }
 }
 void save(){
  printf("inline static constexpr float guardTable[Guard::N]={\n");
  LOOP(i,Guard::N)printf("%.8g,%s",w[i],i%12==11?"\n":"");
  printf("};\n");
  LOOP(g,6)fprintf(stderr,"class %d: %lld / %lld, paid %.2f predicted %.2f deviance %.7f\n",g,hits[g],cnt[g],sums[g]*6000/cnt[g],calc[g]*6000/cnt[g],dev[g]/cnt[g]);
  fprintf(stderr,"targets: %lld\n",visits);
 }
};
static Solver solver;
static bool trainGuard;
static RNG subsample;
void observeDecision(int s){
 auto &me=p[s];
 SEAT(j)if(j!=s&&w[j].id>=34&&w[j].id<=36){
  const auto &o=p[j];
  bool ready=o.wait&&!o.temp&&!o.perma&&!(o.river&o.wait);
  if(!o.ri&&!o.open&&subsample.next()%9!=0)continue;
  if(o.open&&subsample.next()%2!=0)continue;
  auto th=threat(j);
  for(U q=me.kinds;q;q&=q-1){
   int k=lsb(q),t=me.first(k);Guard f;
   if(!guards(f,s,j,k,th))continue;
   double y=0;
   if(ready&&(o.wait&bit(k))){
    auto sc=score(o,t,1,info);
    y=sc.base/(1500.*(red(t)?1.50:1.));
   }
   solver.observe(f,y,trainGuard);
  }
 }
}
