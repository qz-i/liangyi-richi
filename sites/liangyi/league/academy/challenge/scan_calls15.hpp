#include "walk15.hpp"
struct Consequence15{
 int delta[4];
 B result,repeat,ri,open;
};
struct MatchedCall15 {
 B x[320];Consequence15 outcome[2];
 uint16_t hand;B actor,accepted;
 uint32_t index;
};
static_assert(sizeof(MatchedCall15)==368);
struct Observer15 {
 FILE*out=nullptr;RNG sample;
 int every,draws[500][4];
 long long checks=0,n=0,paired=0,actual=0,total=0,value=0,possible=0;
 static B type(int mine,bool ready,bool won,bool paid,int winners,int from){
  if(winners)return won?from==255?1:0:paid?2:from==255?3:4;
  return ready?5:6;
 }
 Consequence15 recorded(const HandRow&h,int s){
  Consequence15 y{};
  SEAT(j)y.delta[j]=h.s[(s+j)%4].delta;
  auto&v=h.s[s];
  y.result=type(s,v.ready,v.won,v.dealt,h.nw,h.from);
  y.repeat=h.repeat;y.ri=!!v.ri;y.open=v.open;
  return y;
 }
 Consequence15 settled(const Game&g,int s){
  Consequence15 y{};
  SEAT(j){int t=(s+j)%4;y.delta[j]=g.score0[t]-g.h.s[t].before;}
  auto&h=g.h;auto&v=h.s[s];
  y.result=type(s,!!g.p[s].wait,v.won,v.dealt,h.nw,h.from);
  y.repeat=h.nw?h.s[g.dealer].won:!!g.p[g.dealer].wait;
  y.ri=g.p[s].ri;y.open=!!g.p[s].open;
  return y;
 }
 void operator()(Walk&,int,int,U,int,bool,bool){}
 void offer(Walk&vw,int f,int t,int at){
  auto&g=vw.g;
  if(sample.next()%1000>=unsigned(every))return;
  const auto&h=vw.finish;
  SEAT(j){g.w[j]=shared;g.kernel[j]=&bot[draws[h.match][j]];}
  int k=t/4,who=-1,kind=0;
  if(at<h.bytes){
   auto z=vw.actions[at];kind=z&15;
   if(kind==CHI||kind==PON||kind==MINKAN)who=z>>4;
  }
  if(checks<2||sample.next()%1600==0){
   Game plain=g;plain.postOffer15(f,t);
   SEAT(j)if(plain.score0[j]!=h.s[j].before+h.s[j].delta)throw runtime_error("offer replay mismatch");
   checks++;
  }
  for(int d=1;d<=3;d++){
   int s=(f+d)%4;
   auto&x=g.p[s];
   if(x.ri||x.nm>=4)continue;
   bool pon=x.cnt(k)>=2,chi=d==1&&k<27;
   if(!pon&&!chi)continue;
   bool ready=false;Consequence15 pass{};
   for(int ic=0;ic<2;ic++){
    if(ic?!chi:!pon)continue;
    auto saved=g.kernel[s];g.kernel[s]=&bot[8];auto q=g.proposals15(s,t,ic,f);g.kernel[s]=saved;
    possible+=q.n;
    LOOP(j,q.n){
     auto&op=q.list[j];Game alt=g;
     alt.chosen15=s;alt.forced15=op.op;U ban=0;
     int taker=alt.call(f,t,ban);
     alt.chosen15=-1;alt.forced15={};
     if(taker!=s)continue;
     assert(alt.p[s].m[alt.p[s].nm-1].type==op.op.type&&!(ban&bit(op.cut/4)));
     if(!ready){
      if(who==s){
       Game skipped=g;skipped.chosen15=s;skipped.forced15={};
       skipped.postOffer15(f,t);
       pass=settled(skipped,s);
      }else pass=recorded(h,s);
      ready=true;
     }
     alt.finishCounterfactual(s,-1,op.cut,false);
     MatchedCall15 a{};
     memcpy(a.x,op.state.x,320);
     a.outcome[0]=pass;a.outcome[1]=settled(alt,s);
     a.hand=vw.hand;a.actor=s;a.accepted=who==s&&kind==op.op.type;a.index=h.match;
     if(fwrite(&a,sizeof a,1,out)!=1)throw runtime_error("call file");
     n++;actual+=a.accepted;
     int diff=a.outcome[1].delta[0]-pass.delta[0];value+=diff;paired+=diff!=0;
    }
   }
  }
  total++;
 }
};
void generatePairs(){
 Observer15 task;string output,dir;uint32_t seed;
 cin>>output>>dir>>seed>>task.every;task.sample.v=seed;
 for(auto&match:task.draws)for(int&i:match){cin>>i;assert(i>=0&&i<8);}
 task.out=fopen(output.c_str(),"wb");if(!task.out)throw runtime_error("call open");
 Walk game;game.read(dir,task);
 if(fclose(task.out))throw runtime_error("call flush");
 cout<<game.total<<" "<<task.total<<" "<<task.possible<<" "<<task.checks<<" "<<task.n<<" "<<task.value<<" "<<task.paired<<" "<<task.actual<<" "<<task.possible-task.n<<endl;
}
