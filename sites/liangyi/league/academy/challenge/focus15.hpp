#pragma once
// Training queries carry a public board only. The reference pool is drawn once
// per sampled table and all candidate actions see the exact same continuation.
#include "prior.hpp"
#include "sampler15.hpp"
void study15(){
 unsigned seed;int m,n,r,id,len;
 cin>>id>>seed>>n>>m>>len;assert(id>=8&&id<64&&len<=640&&len>=10&&m>0&&m<=32&&n>=0&&n<=131072);
 LOOP(i,len)cin>>input[i];teacher=bot[id];readVisible();
 Game::RouteMove list[32];int count=start.pathOptions(seat,draw,ban,list,true);
 auto same=[](int a,int b){return a/136==b/136&&a%136/4==b%136/4&&red(a%136)==red(b%136);};
 int actions[32],which[32];
 LOOP(j,m){
  int a;cin>>a;assert(cin&&a>=0&&a<272);
  bool legal=false;LOOP(l,nLegal)legal|=same(a,seq[l]);assert(legal);
  int k=a%136/4;int t=red(a%136)?4*k:start.p[seat].first(k);
  assert(start.p[seat].hand[k]&(1<<(t%4)));
  actions[j]=t+136*(a>=136);which[j]=-1;
  LOOP(l,count)if(same(a,list[l].eval.tile+136*list[l].eval.ri))which[j]=l;
 }
 RNG rng{seed^0xa8af32c1u};int done=0;
 long long net[32]{},pos[32]{},neg[32]{},win[32]{},deal[32]{},tie[32]{},reach[32]{},ten[32]{},decl[32]{};
 long long dif[32][32]{},sq[32][32]{},change[32][32]{},better[32][32]{};
 for(int att=0;done<n&&att<max(128,n*32);att++){
  Game g{};if(!sample(g,rng))continue;
  SEAT(b)g.kernel[b]=&bot[rng.next()>>29];
  g.tracking=-1;g.wr=nullptr;g.buffer=nullptr;g.h.from=255;
  int z[32];LOOP(j,m){
   Game trial=g;int t=actions[j]%136;
   trial.finishCounterfactual(seat,draw,t,actions[j]>=136);
   int u=trial.score0[seat]-g.score0[seat];z[j]=u;
   auto&s=trial.h.s[seat];
   net[j]+=u;pos[j]+=max(0,u);neg[j]-=min(0,u);
   win[j]+=s.won!=0;deal[j]+=s.dealt!=0;tie[j]+=!trial.h.nw;reach[j]+=!!trial.p[seat].ri;
   ten[j]+=!trial.h.nw&&trial.p[seat].wait!=0;decl[j]+=trial.p[seat].open!=0;
   LOOP(k,j){
    long long d=u-z[k];dif[j][k]+=abs(d);sq[j][k]+=d*d;change[j][k]+=d!=0;better[j][k]+=d>0;
   }
  }
  ++done;
 }
 cout<<done<<" "<<m;
 LOOP(j,m){
  int ix=which[j];cout<<" "<<actions[j]<<" "<<net[j]<<" "<<pos[j]<<" "<<neg[j]<<" "<<win[j]<<" "<<deal[j]<<" "<<tie[j]<<" "<<reach[j]<<" "<<ten[j]<<" "<<decl[j];
  if(ix<0)cout<<" -1 -1 -100000000 0 0";
  else{
   auto&v=list[ix];auto&e=v.eval;
   cout<<" "<<e.st<<" "<<e.live<<" "<<e.merit<<" "<<v.price.mean<<" "<<v.price.risk;
  }
  LOOP(k,j)cout<<" "<<dif[j][k]<<" "<<sq[j][k]<<" "<<change[j][k]<<" "<<better[j][k];
 }
 cout<<endl;
}
