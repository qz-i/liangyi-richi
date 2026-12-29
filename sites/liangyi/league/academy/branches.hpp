// Additional decision paths for the review engine. The front end supplies
// only actions from the viewer's legal menu and the currently visible offer.
// The same sampled table is copied for every action before continuing play.
static int branchMenu[4+4*16];
EXPOSE(menu) int* menu(){return branchMenu;}
enum ReviewMove { SKIP=0, CUT=6, REVIEW_RI=7, TAKE_DRAW=8, TAKE_RON=9, REDEAL=10 };

static void afterKan(Game&g,int s){
 auto &x=g.p[s];
 g.interrupt();++g.nkan;++g.h.s[s].kan;x.wait=waits(x);
 g.finish(s,-1,-1,false,2);
}
static bool upgrade(Game&g,int s,int t,bool inHand){
 auto &x=g.p[s];
 LOOP(j,x.nm){
  auto&m=x.m[j];
  if(m.type!=PON||m.kind!=t/4)continue;
  if(inHand)g.expose(s,t);
  else{x.fixed[t/4]|=1<<(t%4);x.four|=bit(t/4);++g.publicN[t/4];}
  m.type=KAKAN;m.tiles[3]=t;afterKan(g,s);return true;
 }
 return false;
}
static bool branch(Game&g,const int*move){
 const int from=branchMenu[0],offered=branchMenu[1],flags=branchMenu[2];
 const int type=move[0],tile=move[1];
 auto&x=g.p[seat];
 if(from<0){
  if(type==REDEAL)return true;
  if(type==TAKE_DRAW){
   x.drop(draw);
   auto sc=score(x,draw,(flags&1)?2:0,g.info);
   if(!sc.base)return false;
   g.settle(seat,255,draw,sc);return true;
  }
  if(type==CUT||type==REVIEW_RI){
   if(x.ri){Player before=x;before.drop(draw);x.wait=waits(before);}
   g.finish(seat,draw,tile,type==REVIEW_RI);return true;
  }
  if(type==ANKAN){
   int k=tile/4;if(x.cnt(k)!=4)return false;
   auto&m=x.m[x.nm++];m={k,ANKAN,-1,-1,{}};
   LOOP(j,4){m.tiles[j]=4*k+j;g.expose(seat,4*k+j);}
   afterKan(g,seat);return true;
  }
  if(type==KAKAN){
   if(g.ron(seat,tile,true))return true;
   return upgrade(g,seat,tile,true);
  }
  return false;
 }
 bool rob=flags&2;
 x.wait=waits(x);
 if(g.ron(from,offered,rob,type==TAKE_RON?-1:seat))
  return type!=TAKE_RON||g.h.s[seat].won;
 if(type==TAKE_RON)return false;
 if(rob)return upgrade(g,from,offered,false);
 SEAT(s)if(g.p[s].ri)g.safe[s]|=bit(offered/4);
 if(flags&4){
  auto&owner=g.p[from];owner.ri=true;owner.ip=true;
  owner.dr=g.info.first&&owner.discards==1;
  g.declaredAt[from]=owner.discards;g.score0[from]-=1000;++g.pot;
 }
 if(!g.info.left){
  int n=0;SEAT(j)n+=!!g.p[j].wait;
  if(n&&n<4)SEAT(j)g.score0[j]+=g.p[j].wait?3000/n:-3000/(4-n);
  return true;
 }
 U forbidden=0;
 int next=g.call(from,offered,forbidden,seat,type,move[2],move[3]);
 if(next<0)g.finish((from+1)%4,-1,-1,false,0);
 else {
  auto &caller=g.p[next];
  g.finish(next,-1,-1,false,caller.m[caller.nm-1].type==MINKAN?2:1,forbidden);
 }
 return true;
}
EXPOSE(branches) int branches(int rounds,unsigned seed){
 int width=branchMenu[3];
 if(width<2||width>16||rounds<1||rounds>16384)return -1;
 readVisible();
 if(branchMenu[2]&2)visible[branchMenu[1]]=true;
 // The announcement is public. Condition the declarer's hidden hand on
 // tenpai, but collect the stick only if the discard survives all rons.
 if(branchMenu[2]&4)start.p[branchMenu[0]].ri=true;
 RNG r{seed^0x701ae279u};int n=0;
 for(int att=0;n<rounds&&att<max(128,rounds*32);++att){
  Game g{};if(!sample(g,r))continue;
  if(branchMenu[2]&4)g.p[branchMenu[0]].ri=false;
  chooseLineup(g,r);
  LOOP(k,width){
   Game trial=g;
   if(!branch(trial,branchMenu+4+k*4))return -2;
   samples[n*width+k]=trial.score0[seat]-g.score0[seat];
  }
  ++n;
 }
 tailSeed=r.v^0x701ae279u;return n;
}

// Skip the expensive continuations but consume the exact same random draws.
// Independent workers can therefore process contiguous parts of a trial
// without changing its participants, hidden hands or sample order.
EXPOSE(advance) int advance(int rounds,unsigned seed,int isMenu){
 if(rounds<1||rounds>16384)return -1;
 if(isMenu){
  readVisible();
  if(branchMenu[2]&2)visible[branchMenu[1]]=true;
  if(branchMenu[2]&4)start.p[branchMenu[0]].ri=true;
 }
 const unsigned salt=isMenu?0x701ae279u:0xa8af32c1u;
 RNG r{seed^salt};int n=0;
 for(int att=0;n<rounds&&att<max(128,rounds*32);++att){
  Game g{};if(!sample(g,r))continue;
  chooseLineup(g,r);++n;
 }
 tailSeed=r.v^salt;return n;
}
