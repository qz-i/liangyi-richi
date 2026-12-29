#include "records.probe.hpp"
namespace fs=std::filesystem;
Weight bank[256];
istream& operator>>(istream&in,Weight&z){return in>>z.id>>z.noise>>z.pair>>z.near>>z.gap>>z.center>>z.honor>>z.dora>>z.defense>>z.call>>z.riichi>>z.kan>>z.mirror>>z.advance>>z.outs>>z.smart;}
struct Counters{
 U hands=0,wins=0,k4=0,single4=0,three=0,four=0,shape=0,shapePin=0,shapeR=0,shapeT=0,shapeRT=0,six=0,dbl=0,pin=0,ryan=0,openpin=0,draws=0,offers=0;
 double expected=0;
} t;
constexpr U parts=bit(HONITSU)|bit(CHANTA)|bit(RYAN);
constexpr U six=parts|bit(RI)|bit(TUMO)|bit(PIN);
ofstream hit,opps;FILE *rawFile;u32 seed;int first;U oldHands,oldWins;
void observeDraw(const Game&g,int s){
 auto &x=g.p[s];if(!x.codes[3]||x.n!=13)return;
 int k=lsb(x.odd);if(k>=27||!(x.wait&bit(k))||(k%9!=0&&k%9!=8))return;
 int h=lsb(x.kinds>>27)+27;if(h>30||x.cnt(h)!=2||h==x.wind||h==g.info.round)return;
 int suit=k/9;
 constexpr int lo=1+5+25,hi=15625+78125+390625;
 int a=x.codes[suit]+pow5[k%9];
 if(a!=lo*2+hi*2&&a!=4*lo&&a!=4*hi)return;
 int nlive=g.tail-g.head, rem=4-g.publicN[k];
 SEAT(v)rem-=g.p[v].cnt(k);
 assert(rem>=0&&rem<=3&&nlive>0);
 int cand=k*4+lsb(15&~x.hand[k]);
 auto sc=score(x,cand,0,g.info);if((sc.y&six)!=six)return;
 int live=0;for(int v=g.head;v<g.tail;v++)live+=g.deck[v]/4==k;
 int has=g.deck[g.tail-1]/4==k;
 t.expected+=double(rem)/(nlive+13);t.offers++;
 opps<<oldHands+t.hands+1<<' '<<g.h.match+1<<' '<<int(g.h.num)<<' '<<int(g.h.seed)<<' '<<s<<' '<<int(g.h.ids[s])<<' '<<x.wind<<' '<<g.info.round<<' '<<h<<' '<<k<<' '<<x.discards+1<<' '<<nlive<<' '<<rem<<' '<<live<<' '<<has<<' '<<(a!=lo*2+hi*2)<<' '<<x.ip<<' '<<int(g.h.s[s].ri)<<' '<<int(g.h.s[s].furiten)<<'\n';
}
void observeHand(const Game&g){
 auto &h=g.h;
 t.hands++;t.wins+=h.nw;t.draws+=!h.nw;
 if(h.kan==4){++t.k4;SEAT(s)if(h.s[s].kan==4)++t.single4;}
 if(fwrite(&h,sizeof h,1,rawFile)!=1 || (h.nw&&fwrite(g.wins,sizeof(WinRow),h.nw,rawFile)!=h.nw))throw runtime_error("raw write");
 LOOP(j,h.nw){
  auto &v=g.wins[j];U y=v.y;
  t.pin+=!!(y&bit(PIN));t.ryan+=!!(y&bit(RYAN));t.openpin+=!!(y&bit(OPENPIN));
  if(y&bit(SANKAN))++t.three;
  const char*tag=nullptr;
  if(y&bit(SUUKAN)){if(v.kans!=4||h.s[v.seat].kan!=4||v.yak<2)throw runtime_error("four");++t.four;tag="four";}
  if((y&parts)==parts){
   ++t.shape;bool ri=y&bit(RI),ts=y&bit(TUMO),pin=y&bit(PIN),dbl=y&bit(DOUBLE_RI);
   t.shapePin+=pin;t.shapeR+=ri;t.shapeT+=ts;t.shapeRT+=ri&&ts;tag="shape";
   if(ri&&ts&&pin){if(v.from!=255||v.opened||v.fu!=20||v.wait!=RYANMEN)throw runtime_error("six");++t.six;tag="six";}
   else if(dbl&&ts&&pin){++t.dbl;tag="double";}else if((ri&&ts)||pin)tag="near";
  }
  if(!tag)continue;
  hit<<tag<<' '<<oldHands+t.hands<<' '<<oldWins+t.wins<<' '<<h.match+1<<' '<<(int)h.num<<' '<<seed<<' '<<first;
  SEAT(k)hit<<' '<<(int)h.ids[k];
  hit<<' '<<h.seed<<' '<<(int)v.seat<<' '<<y<<' '<<(int)v.fu<<' '<<(int)v.han<<' '<<(int)v.yak<<' '<<v.points<<' '<<(int)v.tile<<'\n';
 }
 if(oldHands+t.hands==43809502){
  if(h.seed!=280217351u||h.match+1!=3814602||oldWins+t.wins!=33893969||int(h.num)!=3||h.nw!=1||(g.wins[0].y&six)!=six)throw runtime_error("join failed");
  cerr<<"previous endpoint verified "<<h.seed<<' '<<oldHands+t.hands<<' '<<oldWins+t.wins<<endl;
 }
}
string name(int i){ostringstream z;z<<setw(4)<<setfill('0')<<i;return z.str();}
int main(int argc,char**argv){
 if(argc<5)return 1;init();ifstream file(argv[1]);Weight z;while(file>>z)bank[z.id]=z;
 string dir=argv[2];int start=stoi(argv[3]),end=stoi(argv[4]);
 bool local=(argc>=6&&string(argv[5])=="local");
 if(local && start!=end)throw runtime_error("use one round per local job");
 oldHands=oldWins=0;
 for(int i=1;!local&&i<start;i++){
  ifstream f(dir+"/cycles/"+name(i)+".cnt");U c,n,w;if(!(f>>c>>n>>w)||c!=i)throw runtime_error("missing cycle");oldHands+=n;oldWins+=w;
 }
 RNG scheduler{24012026u+u32((start-1)*10626*14)*0x6D2B79F5u};
 Game g{};u32 count=(start-1)*106260;
 for(int cycle=start;cycle<=end;++cycle){
  string path=dir+"/cycles/"+name(cycle),base=dir+"/work/"+name(cycle);
  if(fs::exists(path+".cnt"))throw runtime_error("existing cycle");
  if(fs::space(dir).available<620000000ULL){cerr<<"storage threshold; resume at "<<cycle<<endl;return 75;}
  hit.open(path+".hits");opps.open(path+".offers");
  rawFile=fopen((base+".part").c_str(),"wb");if(!rawFile||!hit||!opps)throw runtime_error("output");
  t={};clock_t begin=clock();
  for(int a=1;a<=21;a++)for(int b=a+1;b<=22;b++)for(int c=b+1;c<=23;c++)for(int d=c+1;d<=24;d++){
   int ids[]={a,b,c,d};int offset=scheduler.next()%4;for(int k=3;k>=1;k--)swap(ids[k],ids[scheduler.next()%(k+1)]);
   LOOP(j,10){
    SEAT(s){g.w[s]=bank[ids[(s+j)%4]];if(!g.w[s].id)return 9;}
    seed=scheduler.next();first=(offset+j/4)%4;
    MatchRow m=g.play(count++,seed,first,nullptr);
    if(fwrite(&m,sizeof m,1,rawFile)!=1)throw runtime_error("match write");
   }
  }
  if(fclose(rawFile))throw runtime_error("close");hit.close();opps.close();
  oldHands+=t.hands;oldWins+=t.wins;
  ostringstream row;row<<cycle<<' '<<t.hands<<' '<<t.wins<<' '<<t.k4<<' '<<t.single4<<' '<<t.three<<' '<<t.four<<' '<<t.shape<<' '<<t.shapePin<<' '<<t.shapeR<<' '<<t.shapeT<<' '<<t.shapeRT<<' '<<t.six<<' '<<t.dbl<<' '<<t.pin<<' '<<t.ryan<<' '<<t.openpin<<' '<<t.draws<<' '<<t.offers<<' '<<setprecision(17)<<t.expected<<' '<<scheduler.v<<' '<<setprecision(7)<<double(clock()-begin)/CLOCKS_PER_SEC;
  if(local)ofstream(path+".local")<<1<<endl;
  ofstream(path+".writing")<<row.str()<<endl;
  fs::rename(path+".writing",path+".cnt");fs::rename(base+".part",base+".bin");
  cerr<<row.str()<<" H="<<oldHands<<" W="<<oldWins<<endl;
 }
}
