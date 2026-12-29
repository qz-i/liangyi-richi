#include "walk.hpp"
#include "supply.hpp"
struct Count{
 long long n=0,win=0,deal=0,tsumo=0,draw=0,ready=0,ri=0,success=0;double net=0,cash=0,lost=0;
 void push(const HandRow&h,int s,bool immediate,bool direct) {
  auto&r=h.s[s];n++;win+=r.won;tsumo+=r.won&&h.from==255;deal+=r.dealt;draw+=!h.nw;
  ready+=(!h.nw)&&r.ready;ri+=!!r.ri;success+=immediate;net+=r.delta;cash+=r.delta*r.won;lost-=r.delta*r.dealt;
 }
 void store(ostream&f,const string&label){
  if(!n)return;
  f<<label<<","<<n<<","<<win<<","<<tsumo<<","<<deal<<","<<draw<<","<<ready<<","<<ri<<","<<success<<","<<net<<","<<cash<<","<<lost<<"\n";
 }
};
struct Collect{
 struct Mass {double total=0,hit=0,rows=0;};
 Mass tab[shelf::bins]{};
 RNG chooser{632797};
 Count spot[2][3][2][4][7]{},cost[2][5][4]{},overall;
 static constexpr int nb=16;
 long long nHigh=0;
 void operator()(Walk&vw,int s,int draw,U ban,int t,bool dec,bool immediate){
  auto&g=vw.g;auto&me=g.p[s];auto&h=vw.finish;
  if(g.info.left>0&&(chooser.next()%7)==0){
   int all=0,c[34]{};
   for(int i=g.head;i<g.tail;i++)c[g.deck[i]/4]++;
   LOOP(k,34)all+=4-g.publicN[k]-me.cnt(k);
   assert(all>=g.info.left);
   LOOP(k,34){
    int n=4-g.publicN[k]-me.cnt(k);if(!n)continue;
    auto&q=tab[shelf::slot(g.info.left,k,g.info.dor,me.wind,g.info.round,g.publicN[k],me.cnt(k))];
    q.rows++;q.hit+=c[k];q.total+=double(n)*g.info.left/all;
   }
  }
  int ri=0,opened=0;
  SEAT(j)if(j!=s){ri+=g.p[j].ri;opened+=g.p[j].open;}
  Player m=me;m.drop(t);int st=shanten(m);U wa=waits(m);
  int exposure=ri?2:opened?1:0;
  if(!wa)st=max(1,st);
  int stage=min(3,(70-g.info.left)/18);
  if(!st){
   int outs=0;for(U e=wa;e;e&=e-1){int u=lsb(e);outs+=4-g.publicN[u]-me.cnt(u);}
   bool fur=wa&(me.river|bit(t/4));
   int width=!outs?0:fur?1:outs<=2?2:outs<=4?3:outs<=6?4:outs<=9?5:6;
   spot[!!me.open][exposure][dec][stage][width].push(h,s,immediate,dec);
  }
  cost[!!ri][min(4,st)][stage].push(h,s,immediate,dec);
  overall.push(h,s,immediate,dec);
 }
 void finish(const string&pref){
  ofstream a(pref+".supply"),b(pref+".turns"),c(pref+".ratios");
  b<<"key,n,won,tsumo,dealt,draw,ready,ri,immediate,net,cash,lost\n"<<setprecision(15);
  overall.store(b,"all");
  LOOP(q,2)LOOP(e,3)LOOP(d,2)LOOP(t,4)LOOP(w,7)
   spot[q][e][d][t][w].store(b,"wait-"+to_string(q)+to_string(e)+to_string(d)+to_string(t)+to_string(w));
  LOOP(q,2)LOOP(e,5)LOOP(t,4)cost[q][e][t].store(b,"st-"+to_string(q)+to_string(e)+to_string(t));
  c<<setprecision(12)<<"b,d,k,pub,own,count,uniform,observed,estimate\n";a<<setprecision(9);
  LOOP(phase,8)LOOP(dr,2)LOOP(type,9)LOOP(p,4)LOOP(own,4){
   int key=((((phase*2+dr)*9+type)*4+p)*4+own);
   auto r=tab[key],q=r;
   // Adjacent stages supply a weak prior. For rare four-visible classes
   // and early draws with little information shrink back to one.
   for(int l:{-1,1})if(phase+l>=0&&phase+l<8){
    auto&prev=tab[key+l*288];q.hit+=prev.hit*.20;q.total+=prev.total*.20;
   }
   double v=clamp((q.hit+18.)/(q.total+18.),.18,1.90);
   c<<phase<<","<<dr<<","<<type<<","<<p<<","<<own<<","<<r.rows<<","<<r.total<<","<<r.hit<<","<<v<<"\n";
   a<<v<<"\n";
  }
 }
};
int main(int argc,char**argv){
 if(argc<3)return 1;
 init();Walk g;Collect task;
 for(int i=2;i<argc;i++){
  g.read(argv[i],task);
  if(i%10==0)cerr<<g.total<<" hands, "<<g.cuts<<" decisions\n";
 }
 task.finish(argv[1]);
 cout<<g.total<<" complete hands, "<<g.cuts<<" decisions\n";
}
