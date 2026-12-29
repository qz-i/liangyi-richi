// Read the corrected first round, then extend exactly the same serial schedule.
// Only the schedule, roll-up counters and stopping rule live here. No policy changes.
#include "records.hpp"
Weight bank[256];
istream& operator>>(istream&in,Weight&z){return in>>z.id>>z.noise>>z.pair>>z.near>>z.gap>>z.center>>z.honor>>z.dora>>z.defense>>z.call>>z.riichi>>z.kan>>z.mirror>>z.advance>>z.outs>>z.smart;}
struct Totals{
 U matches=0,hands=0,wins=0,k4=0,k4one=0,three=0,four=0,shape=0,shapePin=0,shapeR=0,shapeT=0,both=0,six=0,dbl=0,pin=0,ryan=0,openpin=0;
} t;
constexpr U target=bit(HONITSU)|bit(CHANTA)|bit(RYAN);
ofstream watch;
void status(const string &dir,const string &phase){
 ostringstream out;
 out<<phase<<' '<<t.matches<<' '<<t.hands<<' '<<t.wins<<' '<<t.k4<<' '<<t.k4one<<' '<<t.three<<' '<<t.four<<' '<<t.shape<<' '<<t.shapePin<<' '<<t.shapeR<<' '<<t.shapeT<<' '<<t.both<<' '<<t.six<<' '<<t.dbl<<' '<<t.pin<<' '<<t.ryan<<' '<<t.openpin<<' '<<clock()*1./CLOCKS_PER_SEC;
 cerr<<out.str()<<endl;
 ofstream(dir+"/state.tmp")<<out.str()<<endl;
 if(rename((dir+"/state.tmp").c_str(),(dir+"/state.txt").c_str()))throw runtime_error("checkpoint");
}
void observe(const HandRow&h,const WinRow *w,u32 seed,int first){
 t.hands++;t.wins+=h.nw;
 if(h.kan==4){++t.k4;SEAT(s)if(h.s[s].kan==4)++t.k4one;}
 LOOP(j,h.nw){
  auto &v=w[j];U y=v.y;
  t.pin+=!!(y&bit(PIN));t.ryan+=!!(y&bit(RYAN));t.openpin+=!!(y&bit(OPENPIN));
  if(y&bit(SANKAN))++t.three;
  auto note=[&](const string &kind){
   watch<<kind<<' '<<t.hands<<' '<<t.wins<<' '<<h.match+1<<' '<<(int)h.num<<' '<<seed<<' '<<first;
   SEAT(k)watch<<' '<<(int)h.ids[k];
   watch<<' '<<h.seed<<' '<<(int)v.seat<<' '<<y<<' '<<(int)v.fu<<' '<<(int)v.han<<' '<<(int)v.yak<<' '<<v.points<<' '<<(int)v.tile<<endl;
  };
  if(y&bit(SUUKAN)){
   if(v.kans!=4||h.s[v.seat].kan!=4||v.yak<2)throw runtime_error("wrong 4 kan");
   ++t.four;note("four");
  }
  if((y&target)==target){
   ++t.shape;bool ri=y&bit(RI),ts=y&bit(TUMO),pin=y&bit(PIN),dbl=y&bit(DOUBLE_RI);
   t.shapePin+=pin;t.shapeR+=ri;t.shapeT+=ts;t.both+=ri&&ts;
   if(ri&&ts&&pin){
    if(v.from!=255||v.opened||v.fu!=20||v.wait!=RYANMEN)throw runtime_error("wrong six");
    ++t.six;note("six");
   }else if(dbl&&ts&&pin){++t.dbl;note("double");}
   else if((ri&&ts)||pin||t.shape<=3)note("near");
  }
 }
}
int main(int argc,char**argv){
 if(argc!=3)return 1;string start=argv[1],dir=argv[2];init();
 ifstream file(start+"/models.dat");Weight z;while(file>>z)bank[z.id]=z;
 watch.open(dir+"/hits.tsv");if(!watch)throw runtime_error("cannot log");
 watch<<"type hand winners match num seed first id0 id1 id2 id3 handSeed seat mask fu han yak points tile"<<endl;
 cerr<<"phase matches hands wins all4 single4 three four shape shapePin shapeR shapeT shapeRT six dbl pin ryan openPin cpuSec"<<endl;
 ifstream fm(start+"/raw/matches.bin",ios::binary),fh(start+"/raw/hands.bin",ios::binary),fw(start+"/raw/wins.bin",ios::binary);
 MatchRow m;HandRow h;WinRow w[3];while(fm.read((char*)&m,sizeof m)){
  ++t.matches;
  LOOP(j,m.hands){if(!fh.read((char*)&h,sizeof h)||h.match!=m.match||h.nw>3||!fw.read((char*)w,h.nw*sizeof(WinRow)))throw runtime_error("incomplete");
   observe(h,w,m.seed,m.first);}
 }
 if(t.matches!=106260)throw runtime_error("missing primary");
 status(dir,"initial");if(t.six&&t.four)return 0;
 RNG scheduler{24012026u};LOOP(skip,10626*14)scheduler.next();
 Game g{};g.wr=nullptr;
 while(true){
  for(int a=1;a<=21;a++)for(int b=a+1;b<=22;b++)for(int c=b+1;c<=23;c++)for(int d=c+1;d<=24;d++){
   int ids[]={a,b,c,d};int offset=scheduler.next()%4;
   for(int k=3;k>=1;k--)swap(ids[k],ids[scheduler.next()%(k+1)]);
   LOOP(j,10){
    SEAT(s){g.w[s]=bank[ids[(s+j)%4]];if(!g.w[s].id)return 9;}
    u32 seed=scheduler.next(),idx=t.matches++;int first=(offset+j/4)%4;
    g.rng.v=seed;g.dealer=first;g.pot=g.honba=g.rd=g.streak=g.serial=0;
    fill(g.score0,g.score0+4,25000);
    bool more=true;int num=0;
    while(more){
     more=g.runHand(idx,++num);if(num>180)throw runtime_error("limit");
     auto rare=t.six+t.four;
     observe(g.h,g.wins,seed,first);
     if(t.six&&t.four){status(dir,more?"stop_in_match":"stop_end_match");return 0;}
     if(t.six+t.four!=rare)status(dir,"hit");
    }
   }
   if(t.matches%20000==0)status(dir,"running");
  }
  status(dir,"cycle");
 }
}
