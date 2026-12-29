// Policy improvement using paired counterfactuals. The two positions have
// the same initial draw, opponents and continuation. Selection features
// are frozen BEFORE the copy of the board is played through to its result.
struct Comp {
 B raw[236]{};
};
Comp signature(int s,const Candidate&a){
 Comp out;auto h=out.raw;memcpy(h,a.state.x,sizeof a.state.x);
 auto add=[&](int k,double x){h[k]=B(clamp(int(x+.5),0,255));};
 auto &x=p[s];int t=a.eval.tile,k=t/4;
 add(204,a.price.risk*.10);add(205,a.price.riRisk*.10);add(206,a.price.openRisk*.15);
 add(207,a.price.damaRisk*.22);add(208,a.price.prob*1200);add(209,128+a.price.mean/36.);
 add(210,128+a.eval.merit/36.);add(211,red(t));add(212,k==info.dor);add(213,k>=27);
 add(214,x.value(k,info.round));add(215,x.cnt(k));add(216,publicN[k]);add(217,outside(k));add(218,k<27?min(k%9,8-k%9):5);
 add(219,countb(x.kinds&look[k].near));add(220,countb(x.kinds&look[k].gap));
 add(221,(x.river&bit(k))!=0);add(222,x.cnt(mirror(k)));
 add(223,128+lead(s)/500.);add(224,a.eval.furiten);
 add(225,a.price.risk*.022);add(226,128+a.price.mean/100.);add(227,128+a.eval.merit/100.);
 int safe=0,danger=0,open=0,honor=0,before=0,behind=0;
 SEAT(j)if(s!=j){
  bool ok=bool((p[j].river|this->safe[j])&bit(k));
  safe+=ok;danger+=p[j].ri&&!ok;open+=p[j].open*!ok;honor+=p[j].value(k,info.round);
  before+=score0[j]>score0[s];behind+=(score0[j]+8000>=score0[s]&&score0[j]<score0[s]);
 }
 h[228]=safe;h[229]=danger;h[230]=open;h[231]=honor;h[232]=before;h[233]=behind;
 h[234]=a.eval.ri;h[235]=B(a.eval.st==1);
 return out;
}
struct Diff {
 B x[252];
 int actual,relative;
};
inline static constexpr int keyState[]={0,1,2,3,4,6,7,8,10,11,12,14,16,17,19,22,24,25,34,40,42,45,49,50,54,55,57,60,61,62,64,65,66,67,68,69,71,76,77,81,109,113,125,126,127,130,132,134,135,137,138,143,145,148,149,153,164,182,188,194,204,205,206,207,209,210,212,215,216,223,224,232,233,234};
Diff differenceInput(const Comp&a,const Comp&b){
 Diff f{};int n=0;
 auto add=[&](int v){assert(n<252);f.x[n++]=B(clamp(v,0,255));};
 // Context and two-sided change. The same function is used at inference.
 for(int k:keyState){add(a.raw[k]);add(b.raw[k]);}
 constexpr int changes[]={0,2,14,16,17,18,19,20,21,22,23,24,25,26,28,34,36,37,40,42,45,46,49,50,52,53,54,55,56,57,60,61,62,63,64,65,66,67,68,69,70,71,76,77,78,81,92,98,101,102,103,113,119,124,125,126,127,130,131,132,133,134,135,136,137,138,139,142,144,145,146,148,149,150,152,159,162,163,169,170,172,178,183,188,193,198,204,205,206,207,208,209,210,211,212,214,215,216,217,218,219,220,225,229};
 static_assert(sizeof(changes)/sizeof(int)+2*sizeof(keyState)/sizeof(int)<=252);
 for(int k:changes)add(128+int(b.raw[k])-int(a.raw[k]));
 return f;
}
#ifdef PAIR_SAMPLES
inline static FILE* pairedLog=nullptr;
inline static RNG mutations{81746231u};
inline static int pairN=0;
inline static long long pairTotal=0;
inline static Diff comparisons[96];
inline static bool replaying=false;
inline static Policy const* reference=nullptr;
void alternative(int s,int draw,U ban,Candidate*list,int n,int best){
 if(replaying||watched!=s||n<2||p[s].four||p[s].ri)return;
 const auto&t=list[best];double pct=t.eval.st==0?.92:t.eval.st==1?.54:t.price.risk>=130?.56:.34;
 if(mutations.r()>pct)return;
 int order[32],len=0;
 LOOP(i,n)if(i!=best&&list[i].eval.merit>-1.e6){
  int j=len++;
  while(j>0&&list[order[j-1]].eval.merit<list[i].eval.merit){order[j]=order[j-1];--j;}
  order[j]=i;
 }
 if(!len)return;
 double u=mutations.r();int second=order[u<.71?0:u<.85?min(1,len-1):mutations.next()%len];
 if(u<.39&&reference){
  auto old=kernel[s];kernel[s]=reference;bool dec=false;int pick=pickTile(s,draw,ban,dec);kernel[s]=old;
  LOOP(i,len)if(list[order[i]].eval.ri==dec&&list[order[i]].eval.tile==pick){second=order[i];break;}
 }
 auto&a=list[second];if(t.eval.merit-a.eval.merit>3700.)return;
 auto ex=signature(s,t),ey=signature(s,a);
 bool reverse=mutations.next()>>31;
 Diff rec=reverse?differenceInput(ey,ex):differenceInput(ex,ey);
 Game other=*this;other.wr=nullptr;other.tracking=-1;other.buffer=nullptr;
 replaying=true;other.finishCounterfactual(s,draw,a.eval.tile,a.eval.ri);replaying=false;
 rec.actual=other.score0[s];rec.relative=other.lead(s);
 assert(pairN<96);flip[pairN]=reverse;comparisons[pairN++]=rec;
}
inline static bool flip[96];
void finishLabels(){
 int s=watched;
 LOOP(i,pairN){
  auto &r=comparisons[i];r.actual-=score0[s];r.relative-=lead(s);
  if(flip[i]){r.actual=-r.actual;r.relative=-r.relative;}
  assert(fwrite(&r,sizeof(r),1,pairedLog)==1);pairTotal++;
 }
 pairN=0;
}
#endif
void pairedRevision(int s,Candidate*list,int n){
 auto &c=kernel[s]->tweak[1];if(c[0]<=0||!research::paired.roots||n<2)return;
 int order[32],count=0;
 LOOP(i,n){
  if(list[i].eval.merit<-1e6)continue;
  int j=count++;while(j>0&&list[order[j-1]].eval.merit<list[i].eval.merit){order[j]=order[j-1];--j;}
  order[j]=i;
 }
 if(count<2)return;
 auto&a=list[order[0]];Comp first=signature(s,a);
 for(int j=1;j<min(count,6);j++){
  auto&b=list[order[j]];double diff=a.eval.merit-b.eval.merit;
  if(diff>(c[2]>0?c[2]:2500.))continue;
  Comp other=signature(s,b);
  auto x=differenceInput(first,other),y=differenceInput(other,first);
  double d=500.*(research::paired(x.x)-research::paired(y.x));
  double shift=c[0]*(d+diff-c[1]);
  b.eval.merit+=shift;
 }
}
