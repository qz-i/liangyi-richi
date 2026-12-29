#pragma once
#include "walk.hpp"
// Counterfactual labels only. Neither the observed final outcome nor the
// hidden seats below are arguments of the public scoring routines.
struct ChoiceRow {
 B x[256];
};
struct Matched {
 ChoiceRow base,challenger;
 int baseNet,newNet;
 uint32_t index;uint16_t hand;
 B seat,turn;
 int16_t costs[2],values[2],merit[2];
 B end[4];
};
static_assert(sizeof(Matched)==544);
struct Challenger {
 int every=0;RNG sampling;FILE*out=nullptr;
 int draws[500][4]{};
 long long trials=0,checks=0,n=0,diff=0,nonzero=0,moves=0,close=0,fail=0;
 static int coded(double u){return clamp(int(round(u)),-32767,32767);}
 int rank(int s,const int *score){
  int above=0;SEAT(j)above+=(score[j]>score[s])+(score[j]>=score[s]&&j!=s);
  return above;
 }
 static int finishType(const HandRow&h,int s){
  if(h.nw)return h.s[s].won?(h.from==255?1:0):h.s[s].dealt?2:h.from==255?3:4;
  return h.s[s].ready?5:6;
 }
 Game simulate(const Game&g,int s,int draw,int tile,bool ri){
  Game other=g;other.wr=nullptr;other.tracking=-1;other.buffer=nullptr;
  other.finishCounterfactual(s,draw,tile,ri);
  other.h.s[s].ready=bool(other.p[s].wait);
  return other;
 }
 void operator()(Walk&vw,int s,int draw,U ban,int tile,bool ri,bool immediate){
  auto&g=vw.g;const auto&end=vw.finish;
  if(sampling.next()%1000>=unsigned(every))return;
  assert(end.match<500);
  SEAT(i){g.w[i]=shared;g.kernel[i]=&bot[draws[end.match][i]];}
  // Verify that reconstructing the observed decision also reproduces
  // every seat's terminal score before accepting any alternative labels.
  if(trials<3||sampling.next()%300==0){
   auto z=simulate(g,s,draw,tile,ri);
   SEAT(i)if(z.score0[i]!=end.s[i].before+end.s[i].delta){
    cerr<<"replay: "<<vw.index<<" "<<end.match<<" "<<vw.hand<<" "<<s<<" "<<i<<" "<<g.p[s].discards<<" "<<z.score0[i]<<" "<<end.s[i].before+end.s[i].delta<<endl;
    throw runtime_error("counterfactual control divergence");
   }
   checks++;
  }
  trials++;
  auto orig=g.kernel[s];g.kernel[s]=&bot[8];
  Game::RouteMove all[32];int count=g.pathOptions(s,draw,ban,all,false);
  int current=-1,next=-1,best=-1,order[32],len=0;
  LOOP(i,count){
   auto&mv=all[i].eval;
   if(mv.tile==tile&&mv.ri==ri)current=i;
   if(mv.merit<-1e6)continue;
   if(best<0||mv.merit>all[best].eval.merit)best=i;
   if(mv.tile==tile&&mv.ri==ri)continue;
   int at=len++;
   while(at>0&&all[order[at-1]].eval.merit<mv.merit){order[at]=order[at-1];at--;}
   order[at]=i;
  }
  if(current<0){fail++;g.kernel[s]=orig;return;}
  if(!len){g.kernel[s]=orig;return;}
  if(all[current].eval.merit<-1e6){
   auto ctx=g.frame(s);auto&v=all[current];
   Player h=g.p[s];h.drop(tile);
   g.scoreRoute(s,ctx,v,h,g.improvements(h,tile/4,v.eval.st),all[best].eval.st);
  }
  double u=sampling.r();
  if(best!=current){moves++;next=order[u<.84?0:u<.94?min(1,len-1):sampling.next()%min(5,len)];}
  else{
   if(u<.42){g.kernel[s]=orig;return;}
   next=order[u<.81?0:u<.91?min(1,len-1):sampling.next()%min(6,len)];
  }
  auto&b=all[current];auto&a=all[next];
  if(b.eval.merit-a.eval.merit>3500.){g.kernel[s]=orig;return;}
  // Input order is preserved in the file. The target is always alternative
  // minus actual; the model itself uses a shared action scorer for both.
  Matched z{};
  auto encode=[&](ChoiceRow&row,const Game::RouteMove&a,int i){
   auto f=g.roadKey(s,a);
   memcpy(row.x,f.x,sizeof row.x);
   z.costs[i]=coded(a.price.risk);z.values[i]=coded(a.price.mean);z.merit[i]=coded(a.eval.merit);
  };
  encode(z.base,b,0);encode(z.challenger,a,1);
  g.kernel[s]=orig;
  auto changed=simulate(g,s,draw,a.eval.tile,a.eval.ri);
  int before=end.s[s].before;
  z.baseNet=end.s[s].delta;z.newNet=changed.score0[s]-before;
  z.index=end.match;z.hand=vw.hand;z.seat=s;z.turn=g.p[s].discards;
  z.end[0]=finishType(end,s);z.end[1]=finishType(changed.h,s);
  z.end[2]=immediate;z.end[3]=changed.h.nw&&changed.h.from==s&&changed.serial==g.serial+2;
  if(fwrite(&z,sizeof z,1,out)!=1)throw runtime_error("write failed");
  n++;diff+=z.newNet-z.baseNet;nonzero+=z.newNet!=z.baseNet;
 }
};
void generatePairs(){
 string path,dir;Challenger task;unsigned seed;
 cin>>path>>dir>>seed>>task.every;
 task.sampling.v=seed;
 for(auto&Match:task.draws)for(auto&i:Match){cin>>i;assert(i>=0&&i<8);}
 task.out=fopen(path.c_str(),"wb");if(!task.out)throw runtime_error("no label file");
 Walk replay;replay.read(dir,task);
 if(fclose(task.out))throw runtime_error("could not finish recording paired data");
 cout<<replay.total<<" "<<replay.cuts<<" "<<task.trials<<" "<<task.checks<<" "<<task.n<<" "<<task.diff<<" "<<task.nonzero<<" "<<task.moves<<" "<<task.fail<<endl;
}
