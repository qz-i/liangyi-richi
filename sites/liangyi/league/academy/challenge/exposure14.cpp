#include "walk14.hpp"
struct RiskLabel {
 B x[112];  // public-only field
 unsigned short paid, expected;
 B hold,wait,ready,distance,seen,first,follow,live,count,alert,kind,terminal;
};
static_assert(sizeof(RiskLabel)==128);
struct Reader {
 RNG selector; FILE*out=nullptr;
 long long n=0,hits=0,agg[3]={},pay[3]={},est[3]={};
 void operator()(Walk&vw,int s,int draw,U ban,int tile,bool ri,bool immediate){
  const auto&g=vw.g;
  const auto&x=g.p[s];
  int wall[34]{};
  bool ready=false;
  SEAT(j)if(j!=s){
   const auto&z=g.p[j];auto th=g.threat(j);
   // Sampling is stratified entirely on visible risk. The model can recover
   // conditional hazards without observing the label distribution at sampling.
   int rate=z.ri?620:z.open?354:z.discards>=7?82:28;
   if(x.ri)rate/=2;
   if(selector.next()%1000>=unsigned(rate))continue;
   if(!ready){
    for(int l=g.head;l<g.tail;l++)wall[g.deck[l]/4]++;
    ready=true;
   }
   int future[4],len=0;
   for(int at=vw.after;at<vw.finish.bytes&&len<4;){
    int tag=vw.actions[at++],seat=tag>>4,type=tag&15,cut=vw.actions[at++];
    if(type==CHI||type==PON)at+=2;
    if(seat==j&&(type==6||type==7))future[len++]=cut/4;
   }
   int dist=z.ri?0:shanten(z);
   int next=0;
   if(vw.finish.s[j].won)next=1;
   else if(vw.finish.s[j].dealt)next=2;
   else if(!vw.finish.nw&&vw.finish.s[j].ready)next=3;
   else if(!vw.finish.nw)next=4;
   bool fur=z.perma||z.temp||(z.wait&z.river);
   LOOP(k,34){
    bool own=x.hand[k];
    // In-hand hazards plus a smaller unbiased sample of acquisition signals.
    if(selector.next()%1000>=unsigned(own?(z.ri?720:630):120))continue;
    int unknown=4-g.publicN[k]-x.cnt(k);
    if(!own&&!unknown)continue;
    int t=own?x.first(k):k*4+1;
    bool wa=z.wait&bit(k);
    int paid=0;
    if(own&&wa&&!fur){
     Score sc=score(z,t,1,g.info);
     if(sc.base)paid=min(65535,((sc.base*(j==g.dealer?6:4)+99)/100)*100);
    }
    RiskLabel l{};
    auto st=g.field14(s,j,t,th,ri);
    memcpy(l.x,st.x,112);
    l.paid=paid;l.expected=clamp(int(g.hazard(s,j,t,th)+.5),0,65535);
    l.hold=z.cnt(k);l.wait=wa;l.ready=!!z.wait;l.distance=clamp(dist,0,6);
    l.seen=len;l.first=bool(len&&future[0]==k);
    LOOP(v,len)l.follow+=future[v]==k;
    l.live=wall[k];l.count=unknown;l.alert=ri;l.kind=k;l.terminal=next;
    if(fwrite(&l,sizeof l,1,out)!=1)throw runtime_error("write");
    ++n;hits+=paid>0;
    if(own){agg[th.mode]++;pay[th.mode]+=paid;est[th.mode]+=l.expected;}
   }
  }
 }
};
int main(){
 init();Weight w{};w.id=37;Game::prepareTable(w);
 string dir,file;uint32_t seed;
 while(cin>>dir>>file>>seed){
  Walk scan;Reader r;r.selector.v=seed;
  r.out=fopen(file.c_str(),"wb");
  if(!r.out)throw runtime_error("open output");
  scan.read(dir,r);
  if(fclose(r.out))throw runtime_error("close failed");
  cout<<r.n<<" "<<r.hits<<" "<<scan.total;
  LOOP(i,3)cout<<" "<<r.agg[i]<<" "<<r.pay[i]<<" "<<r.est[i];
  cout<<endl;
 }
}
