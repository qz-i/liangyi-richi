// Build a compact replay archive from Rare rows. Scoring and decisions come
// directly from the same Game implementation used by capture.cpp.
#include "../records.hpp"
#include <filesystem>
using namespace std;
using namespace std::filesystem;

Weight bank[256];
istream& operator>>(istream& in, Weight& z) {
 return in>>z.id>>z.noise>>z.pair>>z.near>>z.gap>>z.center>>z.honor>>z.dora>>z.defense>>z.call>>z.riichi>>z.kan>>z.mirror>>z.advance>>z.outs>>z.smart;
}

static void put8(ostream& o, uint8_t v) { o.put(char(v)); }
static void put16(ostream& o, uint16_t v) { put8(o,v); put8(o,v>>8); }
static void put32(ostream& o, uint32_t v) { for(int i=0;i<4;i++)put8(o,v>>(8*i)); }
static void put64(ostream& o, uint64_t v) { for(int i=0;i<8;i++)put8(o,v>>(8*i)); }
static void puti32(ostream& o, int32_t v) { put32(o,uint32_t(v)); }

struct Hit {
 string type;
 uint32_t hand,winners,match,num,seed,handSeed;
 int first,ids[4],seat,fu,han,yak,points,tile;
 U mask;
};
static bool nextHit(istream& in, Hit& h) {
 return bool(in>>h.type>>h.hand>>h.winners>>h.match>>h.num>>h.seed>>h.first
  >>h.ids[0]>>h.ids[1]>>h.ids[2]>>h.ids[3]>>h.handSeed>>h.seat>>h.mask
  >>h.fu>>h.han>>h.yak>>h.points>>h.tile);
}
static void resetMatch(Game& g, Writer& wr, const Hit& h) {
 g.wr=nullptr; g.rng.v=h.seed; g.dealer=h.first; g.pot=g.honba=g.rd=g.streak=g.serial=0;
 fill(g.score0,g.score0+4,25000);
 SEAT(s) { if(h.ids[s]<=0 || h.ids[s]>=256 || !bank[h.ids[s]].id)throw runtime_error("missing model id"); g.w[s]=bank[h.ids[s]]; }
 (void)wr;
}
static const WinRow* verifyHit(const Game& g, const Hit& h) {
 if(g.h.seed!=h.handSeed || g.h.num!=h.num)throw runtime_error("hand seed or ordinal mismatch");
 const WinRow* found=nullptr;
 LOOP(j,g.h.nw) {
  const auto& v=g.wins[j];
  if(v.seat==h.seat && v.tile==h.tile && v.y==h.mask && v.points==h.points && v.fu==h.fu && v.han==h.han && v.yak==h.yak) found=&v;
 }
 if(!found)throw runtime_error("target settlement mismatch");
 return found;
}
static void writeRecord(ostream& out, const Hit& h, const Game& g, const WinRow& found) {
 auto lengthPos=out.tellp(); put32(out,0); auto payloadStart=out.tellp();
 if(h.type.size()>255)throw runtime_error("type too long");
 put8(out,uint8_t(h.type.size())); out.write(h.type.data(),streamsize(h.type.size()));
 put32(out,h.hand-1); put32(out,h.match-1); put32(out,h.num); put32(out,h.seed); put8(out,uint8_t(h.first)); put32(out,g.h.seed);
 put8(out,g.h.dealer); put8(out,g.h.round); put8(out,g.h.honba); put8(out,g.h.pot);
 put8(out,uint8_t(found.seat)); put8(out,found.turn); put8(out,found.from); put8(out,g.h.left); put8(out,g.h.under);
 put64(out,found.y); puti32(out,found.points);
 SEAT(s)puti32(out,g.h.s[s].before);
 SEAT(s)put8(out,g.h.ids[s]);
 SEAT(s)puti32(out,g.h.s[s].delta);
 put32(out,uint32_t(g.ne)); for(int i=0;i<g.ne;i++)put8(out,g.ev[i]);
 put8(out,g.h.nw);
 LOOP(j,g.h.nw) { const auto& v=g.wins[j]; put8(out,v.seat);put8(out,v.fu);put8(out,v.han);put8(out,v.plus);puti32(out,v.base);put8(out,v.yak);put8(out,v.tile); }
 auto end=out.tellp(); auto bytes=uint32_t(end-payloadStart);
 out.seekp(lengthPos);put32(out,bytes);out.seekp(end);
}
int main(int argc,char** argv) {
 if(argc!=5) { cerr<<"usage: reel MODELS MANIFEST OUTPUT WRITER_DIR\n"; return 2; }
 init();
 ifstream models(argv[1]); Weight z; while(models>>z)bank[z.id]=z;
 if(!models.eof())throw runtime_error("bad models file");
 ifstream manifest(argv[2]); string header; getline(manifest,header);
 ofstream out(argv[3],ios::binary); if(!out)throw runtime_error("cannot open archive stream");
 out.write("LYR1",4);put16(out,1);put16(out,0);auto countPos=out.tellp();put32(out,0);
 Writer wr(argv[4]);
 // Keep records.hpp's event gate enabled while discarding its auxiliary raw files.
 fclose(wr.hands);fclose(wr.wins);fclose(wr.matches);fclose(wr.events);
 wr.hands=fopen("/dev/null","wb");wr.wins=fopen("/dev/null","wb");wr.matches=fopen("/dev/null","wb");wr.events=fopen("/dev/null","wb");
 if(!wr.hands||!wr.wins||!wr.matches||!wr.events)throw runtime_error("null sink");
 Game g{}; Hit h{}; bool haveMatch=false; uint32_t currentMatch=0,currentNum=0,currentSeed=0; int currentFirst=0; uint32_t lastHand=0,count=0;
 while(nextHit(manifest,h)) {
  if(h.hand==0||h.match==0||h.num==0||h.seat<0||h.seat>3||h.hand<lastHand)throw runtime_error("bad manifest indices");
  lastHand=h.hand;
  if(!haveMatch||h.match!=currentMatch) {
   if(haveMatch && h.match<=currentMatch)throw runtime_error("manifest match order");
   resetMatch(g,wr,h);currentMatch=h.match;currentNum=0;currentSeed=h.seed;currentFirst=h.first;haveMatch=true;
  } else {
   if(h.seed!=currentSeed||h.first!=currentFirst)throw runtime_error("match seed or dealer mismatch");
   SEAT(s)if(h.ids[s]!=g.w[s].id)throw runtime_error("match ids mismatch");
  }
  if(h.num<currentNum)throw runtime_error("manifest hand order");
  if(h.num>currentNum) {
   for(uint32_t n=currentNum+1;n<=h.num;n++) {
    bool target=n==h.num;g.wr=target?&wr:nullptr;
    bool more=g.runHand(h.match-1,int(n));
    if(!more && n!=h.num)throw runtime_error("match ended before target");
   }
   g.wr=nullptr;currentNum=h.num;
  }
  const WinRow* found=verifyHit(g,h);
  writeRecord(out,h,g,*found);++count;
  if(!out)throw runtime_error("archive write failed");
 }
 if(!manifest.eof())throw runtime_error("manifest parse error");
 out.seekp(countPos);put32(out,count);out.close();
 if(!out)throw runtime_error("archive close failed");
 cerr<<"verified and packed "<<count<<" rare-winner records\n";
 return 0;
}
