#pragma once
#include "walk.hpp"
// Rows are constructed before any outcomes are considered. A data observer
// subsequently stores the settlements of the recorded hand and interventions.
struct End16{
 int delta[4];float utility[3];B event,instant,repeat,ready;
};
struct Pair16{
 Game::Vector16 x[2];
 End16 end[2];
 float prior[2];uint32_t index;uint16_t hand;B seat,turn;
 uint16_t move[2];B category,chosen,alts,quality;
 float cost[2];
};
static_assert(sizeof(End16)==32&&sizeof(Pair16)==864);
struct Collector16{
 int every,mode,draws[500][4]{};RNG sample;FILE*out=nullptr;
 long long trials=0,checks=0,n=0,diff=0,nonzero=0,moves=0,skipped=0;
 static B event(const HandRow&h,int s,bool ready){
  if(h.nw)return h.s[s].won?(h.from==255?1:0):h.s[s].dealt?2:h.from==255?3:4;
  return ready?5:6;
 }
 End16 result(const Game&start,const Game*end,const HandRow&record,int s,bool immediate){
  auto&h=end?end->h:record;End16 z{};
  bool ready=end?!!end->p[s].wait:h.s[s].ready;
  z.event=event(h,s,ready);z.instant=immediate;z.ready=ready;
  z.repeat=end?(h.nw?bool(h.s[end->dealer].won):!!end->p[end->dealer].wait):h.repeat;
  int board[4];
  SEAT(i){
   int j=(s+i)%4;
   int first=record.s[j].before;
   z.delta[i]=end?end->score0[j]-first:h.s[j].delta;
   board[j]=first+z.delta[i];
  }
  for(int r=1;r<=3;r++)z.utility[r-1]=start.shift16(s,r,board,z.repeat);
  return z;
 }
 void operator()(Walk&vw,int s,int draw,U ban,int tile,bool ri,bool immediate){
  auto&g=vw.g;auto&h=vw.finish;auto&me=g.p[s];
  Player after=me;after.drop(tile);
  int st=ri?0:shanten(after);
  if(mode==0&&st>0)return;
  if(mode==1&&st==0)return;
  if(mode==2&&st!=1)return;
  if(mode==3&&st<2)return;
  int threat=0;SEAT(i)if(i!=s)threat+=g.p[i].ri;
  unsigned weight=every;
  if(mode==1){
   if(st>=2)weight=weight*(st==2?47:24)/100;
   if(g.info.left<=10)weight=weight*170/100;
   if(threat)weight=weight*136/100;
   if(after.cnt(g.info.dor)>=2||tile/4==g.info.dor||red(tile))weight=weight*145/100;
  }
  if(sample.next()%1000>=weight)return;
  g.visibleRed16=vw.redMask;
  SEAT(i){g.w[i]=shared;g.kernel[i]=&bot[draws[h.match][i]];}
  bool check=trials<2||sample.next()%600==0;
  if(check){
   Game ctrl=g;ctrl.wr=nullptr;ctrl.buffer=nullptr;ctrl.tracking=-1;
   ctrl.finishCounterfactual(s,draw,tile,ri);
   SEAT(i)if(ctrl.score0[i]!=h.s[i].before+h.s[i].delta)throw runtime_error("reference hand mismatch");
   auto c=result(g,&ctrl,h,s,immediate),d=result(g,nullptr,h,s,immediate);
   if(memcmp(&c,&d,sizeof c))throw runtime_error("classification mismatch");
   ++checks;
  }
  ++trials;
  auto saved=g.kernel[s];g.kernel[s]=&bot[8];
  Game::RouteMove list[32];int count=g.pathOptions(s,draw,ban,list,st==0||threat||g.info.left<12);
  if(!count)throw runtime_error("empty hand");
  int origin=-1,best=-1,low=9,other=-1;
  LOOP(i,count){
   auto&e=list[i].eval;
   if(e.tile==tile&&e.ri==ri)origin=i;
   if(e.tile==tile&&e.ri!=ri)other=i;
   low=min(low,e.st);
   if(best<0||e.merit>list[best].eval.merit)best=i;
  }
  if(origin<0)throw runtime_error("played move not legal");
  auto frame=g.frame(s);
  if(list[origin].eval.merit<-1e6){
   auto&v=list[origin];
   g.scoreRoute(s,frame,v,after,g.improvements(after,tile/4,v.eval.st),low);
  }
  int ids[8],length=0;B category[8]{};bool taken[32]{};taken[origin]=true;
  auto mark=[&](int which,int reason){
   if(which<0||taken[which]||length>=7)return;
   if(list[which].eval.merit<-1e6)return;
   taken[which]=true;category[length]=reason;ids[length++]=which;
  };
  auto&e0=list[origin].eval;
  auto choose=[&](int kind){
   double top=-1.e10;int ix=-1;
   LOOP(i,count){
    if(taken[i])continue;
    auto&v=list[i];auto&e=v.eval;if(e.merit<-1e6)continue;
    double cur=e.merit;
    if(kind==1&&(e.st||e.tile==tile))continue;
    if(kind==2){if(!e.st)continue;cur-=v.price.risk*.7;}
    if(kind==3){if(e.st!=low)continue;cur+=e.live*10.+v.state.f[42]*160.;}
    if(kind==4){if(e.st!=low)continue;cur=v.price.mean-v.price.risk+e.live*4.;}
    if(kind==5){if(e.st>low+1)continue;cur=.25*e.merit-1.5*v.price.risk;}
    if(cur>top){ix=i;top=cur;}
   }
   return ix;
  };
  if(other>=0)mark(other,1); // declaration only, with exactly the same discard
  if(best!=origin)mark(best,2);
  if(!e0.st){
   int ix=choose(1);
   if(ix>=0){
    mark(ix,3);
    LOOP(i,count)if(list[i].eval.tile==list[ix].eval.tile&&i!=ix)mark(i,4);
   }
   if((threat||e0.live<4||e0.furiten||list[origin].price.risk>390.)&&length<4){
    int back=choose(2);
    if(back>=0&&(e0.merit<list[back].eval.merit+1900.||sample.next()%100<21))mark(back,5);
   }
  }else{
   int ix=choose(0);
   if(ix>=0&&(!length||sample.next()%100<37))mark(ix,6);
   if(sample.next()%100<37)mark(choose(3+sample.next()%2),7);
   if((threat||list[origin].price.risk>=200.)&&sample.next()%100<53)mark(choose(5),8);
  }
  if(!length){skipped++;g.kernel[s]=saved;return;}
  Game::Public16 cache{};auto src=g.compute16(s,list[origin],cache,frame);
  if(check){
   // Perturb every private rival state and the unseen wall. Public outputs
   // must be identical. The same guard is also run at live-policy level.
   Game mask=g;mask.info.ura=(g.info.ura+15)%34;
   fill(begin(mask.deck),end(mask.deck),-1);mask.rng.v=0;
   SEAT(j)if(j!=s){
    auto&o=mask.p[j];memset(o.hand,0,sizeof o.hand);o.kinds=o.odd=o.wait=o.four=0;
    o.n=0;o.perma=o.temp=false;memset(o.codes,0,sizeof o.codes);
   }
   Game::Public16 masked{};auto redo=mask.compute16(s,list[origin],masked,mask.frame(s));
   if(memcmp(&src.f,&redo.f,sizeof src.f))throw runtime_error("unobserved information affected the vector");
  }
  End16 baseline=result(g,nullptr,h,s,immediate);
  moves+=best!=origin;
  LOOP(r,length){
   int next=ids[r];auto&mv=list[next];auto&e=mv.eval;
   auto dst=g.compute16(s,mv,cache,frame);
   Game alt=g;alt.kernel[s]=saved;alt.tracking=-1;alt.wr=nullptr;alt.buffer=nullptr;
   alt.finishCounterfactual(s,draw,e.tile,e.ri);
   bool hit=alt.h.nw&&alt.h.from==s&&alt.serial==g.serial+2;
   Pair16 z{};z.x[0]=src.f;z.x[1]=dst.f;
   z.end[0]=baseline;z.end[1]=result(g,&alt,h,s,hit);
   z.prior[0]=src.preferred;z.prior[1]=dst.preferred;
   z.index=h.match;z.hand=vw.hand;z.seat=s;z.turn=me.discards;
   z.move[0]=tile+136*int(ri);z.move[1]=e.tile+136*int(e.ri);
   z.category=category[r];z.chosen=best==next;z.alts=length;z.quality=low;
   z.cost[0]=src.risk;z.cost[1]=dst.risk;
   int change=z.end[1].delta[0]-z.end[0].delta[0];
   diff+=change;nonzero+=change!=0;n++;
   if(fwrite(&z,sizeof z,1,out)!=1)throw runtime_error("labelling failed");
  }
  g.kernel[s]=saved;
 }
};
void generatePairs(){
 string path,dir;Collector16 task;unsigned seed;
 cin>>path>>dir>>seed>>task.every;
 task.mode=task.every/10000;task.every%=10000;
 task.sample.v=seed;
 for(auto&match:task.draws)for(auto&i:match){cin>>i;assert(i>=0&&i<8);}
 task.out=fopen(path.c_str(),"wb");if(!task.out)throw runtime_error("no label file");
 Walk replay;replay.read(dir,task);
 if(fclose(task.out))throw runtime_error("close training file");
 cout<<replay.total<<" "<<replay.cuts<<" "<<task.trials<<" "<<task.checks<<" "<<task.n<<" "<<task.diff<<" "<<task.nonzero<<" "<<task.moves<<" "<<task.skipped<<endl;
}
