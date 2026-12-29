#define ROAD_PRED
#include "walk.hpp"
// Only the labels use future events. Exclude a direct loss on this cut,
// which the separate hazard learner sees whether the cut was played or not.
struct Outcome {
 B input[224],event,declared,ready,dealer,ended,open,owner,spare;
 int delta,paid;
};
static_assert(sizeof(Outcome)==240);
struct Labeler {
 RNG selector;int keep;FILE*f;long long size=0,hist[8]{},outcomes[8]{};
 int seatOnly=-1;
 void operator()(Walk&vw,int s,int draw,U ban,int tile,bool ri,bool immediate){
  if(immediate||(seatOnly>=0&&s!=seatOnly))return;
  auto&g=vw.g;Player h=g.p[s];h.drop(tile);
  int st=waits(h)?0:max(1,shanten(h));
  int fraction=st==0?680:st==1?262:st==2?152:88;
  if(selector.next()%100000>=unsigned(fraction*keep))return;
  auto table=g.publicTable(s);
  Game::Road r=g.roads(s,table,h,tile,ri,st,g.improvements(h,tile/4,st));
  const auto&end=vw.finish;auto&q=end.s[s];
  int event=q.won?(end.from==255?1:0):q.dealt?2:end.nw?(end.from==255?3:4):(q.ready?5:6);
  Outcome z{};
  memcpy(z.input,r.f,sizeof z.input);
  z.event=event;z.declared=!!q.ri;z.ready=q.ready;z.dealer=g.dealer==s;
  z.ended=end.left;z.open=!!q.open;z.owner=s;z.delta=q.delta;
  z.paid=-q.delta-1000*z.declared;
  if(q.won){
   LOOP(i,end.nw)if(vw.wins[i].seat==s)z.paid=vw.wins[i].points;
   assert(z.paid>0);
   // Extra sticks won after this position. Multi-ron may deny the pool
   // to a later winner, so preserve the sign with a fixed offset.
   int extra=q.delta-z.paid-1000*g.pot-300*g.honba;
   assert(extra%1000==0);z.spare=clamp(16+extra/1000,0,31);
  }
  if(!fwrite(&z,sizeof(z),1,f))throw runtime_error("write failed");
  size++;hist[min(7,st)]++;outcomes[event]++;
 }
};
int main(int argc,char**argv){
 if(argc<6)return 1;
 init();shelf::load(argv[1]);Walk g;Labeler l;
 l.selector.v=stoul(argv[3]);l.keep=atoi(argv[4]);
 if((l.f=fopen(argv[2],"wb"))==nullptr)return 2;
 for(int i=5;i<argc;i++){
  g.read(argv[i],l);
  if(i%8==0)cerr<<g.total<<" hands, "<<l.size<<" labels\n";
 }
 if(fclose(l.f))throw runtime_error("flush failed");
 cout<<g.total<<" hands, "<<g.cuts<<" choices, "<<l.size<<" labelled. Shanten";
 for(auto n:l.hist)cout<<" "<<n;cout<<" outcomes";
 for(auto n:l.outcomes)cout<<" "<<n;cout<<endl;
}
