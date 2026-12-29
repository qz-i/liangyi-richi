#pragma once
// Read the recorded events with the same tile accounting as the match engine.
// At each observed cut, the scanner owns the true state for labelling only.
// Policy inputs are independently derived from the acting seat and the table.
#include "trees.hpp"
#ifdef ROAD_PRED
#include "supply.hpp"
#endif
#include "audit-game.hpp"
#include <filesystem>
using std::filesystem::path;
struct Walk {
 Game g{};
 HandRow finish{};
 WinRow wins[3]{};
 int index=0,hand=0,redMask=0;
 int thrown[4][40]{},called[4]{};
 long long cuts=0,total=0,observed=0;
 B actions[2048];
 void show(int t){if(red(t))redMask|=1<<(t/36);}
 template<class Task>
 void replay(Task&task){
  auto &h=finish;
  int board[4];SEAT(s)board[s]=h.s[s].before;
  g={};g.rng.v=h.seed;g.rng.deck(g.deck);
  g.rd=h.round;g.dealer=h.dealer;g.honba=h.honba;g.pot=h.pot;g.streak=h.continues;
  g.head=0;g.tail=70;g.info={27+g.rd/4,g.dealer,70,dora(h.indicator),dora(h.under),true};
  g.h.indicator=h.indicator;g.h.dealer=g.dealer;g.h.from=254;
  g.publicN[h.indicator/4]++;
  redMask=0;show(h.indicator);
  memset(thrown,0,sizeof thrown);memset(called,0,sizeof called);
  SEAT(s){
   auto&x=g.p[s];x.wind=27+(s+4-g.dealer)%4;x.paod=x.paow=-1;
   g.score0[s]=board[s];g.h.s[s].before=board[s];
   LOOP(j,13)x.add(g.deck[121-13*s-j]);x.wait=waits(x);
  }
  int mode=0,from=-1,last=-1,src=1;
  U ban=0;
  for(int at=0;at<h.bytes;){
   int tag=actions[at++],s=tag>>4,kind=tag&15,t=actions[at++],k=t/4;
   auto&x=g.p[s];int draw=-1;
   if(kind>MINKAN){
    ++g.serial;
    if(mode!=1){
     draw=mode==2?g.deck[126-g.nkan]:g.deck[--g.tail];
     if(mode==2)++g.head;
     g.info.left=g.tail-g.head;x.draws++;x.temp=false;
     if(kind==8){assert(draw==t&&at==h.bytes);src=mode;break;}
     x.add(draw);
    }
   }
   if(kind==6||kind==7){
    bool dec=kind==7,immediate=(at==h.bytes&&h.nw);
    assert(x.hand[k]&(1<<(t%4)));
    if(!x.ri){cuts++;task(*this,s,draw,ban,t,dec,immediate);}
    mode=0;ban=0;from=s;last=t;
    assert(x.discards<40);
    thrown[s][x.discards]=t;
    g.noteRiver(s,t,dec);g.serial++;x.discards++;x.ip=false;x.drop(t);
    x.river|=bit(k);g.publicN[k]++;show(t);
    if(!x.ri)x.wait=waits(x);
    if(immediate){assert(h.from==s);break;}
    SEAT(j){
     auto&o=g.p[j];
     if(o.ri)g.safe[j]|=bit(k);
     if(j!=s&&(o.wait&bit(k))){if(o.ri)o.perma=true;else o.temp=true;}
    }
    if(dec){
     x.ri=true;x.ip=true;x.dr=x.discards==1&&g.info.first;g.declaredAt[s]=x.discards;
     g.score0[s]-=1000;g.pot++;
    }
    continue;
   }
   if(kind==KAKAN&&at==h.bytes){src=3;assert(h.from==s&&h.nw);break;}
   g.interrupt();
   if(kind==CHI||kind==PON||kind==MINKAN){
    assert(t==last&&from!=s);int a,b;
    if(kind==MINKAN){
     a=x.first(k);b=4*k+lsb(x.hand[k]^(1<<(a%4)));
    }else{a=actions[at++];b=actions[at++];}
    int lo=min({k,a/4,b/4});
    auto&m=x.m[x.nm++];m={lo,kind,from,t,{a,b,t,0}};
    x.open++;g.expose(s,a);g.expose(s,b);show(a);show(b);called[s]++;
    x.fixed[k]|=1<<(t%4);if((x.fixed[k]|x.hand[k])==15)x.four|=bit(k);
    ban=bit(k);
    if(kind==CHI&&lo==k&&k%9<6)ban|=bit(k+3);
    if(kind==CHI&&lo+2==k&&lo%9>0)ban|=bit(k-3);
    if(kind==MINKAN){int u=x.first(k);g.expose(s,u);show(u);m.tiles[3]=u;ban=0;}
    if(k>=27){
     int n=0;LOOP(j,x.nm)if(x.m[j].kind>=27&&((x.m[j].kind>=31)==(k>=31)))n++;
     if(k>=31&&n==3)x.paod=from;if(k<31&&n==4)x.paow=from;
    }
   }else if(kind==ANKAN){
    auto&m=x.m[x.nm++];m={k,ANKAN,-1,-1,{}};
    LOOP(j,4){m.tiles[j]=4*k+j;g.expose(s,4*k+j);show(4*k+j);}
   }else{
    assert(kind==KAKAN);int n=0;g.expose(s,t);show(t);
    LOOP(j,x.nm)if(x.m[j].type==PON&&x.m[j].kind==k){x.m[j].type=KAKAN;x.m[j].tiles[3]=t;n++;}
    assert(n==1);
   }
   if(kind>=MINKAN){g.nkan++;g.h.s[s].kan++;mode=2;x.wait=waits(x);}
   else{mode=1;x.wait=0;}
  }
  assert(h.kan==g.nkan&&h.left==g.info.left);
  SEAT(s){assert(h.s[s].disc==g.p[s].discards);assert(h.s[s].draw==g.p[s].draws);}
  LOOP(j,h.nw){
   auto&w=wins[j];int s=w.seat;
   auto sc=score(g.p[s],w.tile,src,g.info);
   assert(sc.base==w.base&&sc.y==w.y&&w.fu==sc.fu&&w.wait==sc.wait);
   g.settle(s,w.from,w.tile,sc);
  }
  if(!h.nw){
   int n=0;SEAT(j)n+=!!g.p[j].wait;
   if(n&&n<4)SEAT(j)g.score0[j]+=g.p[j].wait?3000/n:-3000/(4-n);
  }
  SEAT(j)assert(g.score0[j]-board[j]==h.s[j].delta);
  ++total;
 }
 template<class Task>
 void read(const string&dir,Task&task){
  auto p=path(dir);
  ifstream hands(p/"hands.bin",ios::binary),evt(p/"events.bin",ios::binary),won(p/"wins.bin",ios::binary);
  if(!hands||!evt||!won)throw runtime_error("missing replay shard "+dir);
  hand=0;
  while(hands.read((char*)&finish,sizeof finish)){
   assert(finish.bytes<=2048&&finish.nw<=3);
   evt.read((char*)actions,finish.bytes);assert(evt);
   won.read((char*)wins,finish.nw*sizeof(WinRow));assert(won);
   replay(task);++hand;
  }
  assert(hands.eof()&&!hands.gcount());++index;
 }
};
