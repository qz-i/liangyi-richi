// Reconstitute exactly the saved match prefix. Never deal a hand after a
// selected hit. No change to the league counters, the policies or the wall.
#include "records.hpp"
Weight bank[256];
istream& operator>>(istream&in,Weight&z){return in>>z.id>>z.noise>>z.pair>>z.near>>z.gap>>z.center>>z.honor>>z.dora>>z.defense>>z.call>>z.riichi>>z.kan>>z.mirror>>z.advance>>z.outs>>z.smart;}
int main(int argc,char**argv){
 if(argc!=4)return 1;
 init();ifstream file(argv[1]);Weight z;while(file>>z)bank[z.id]=z;
 ifstream manifest(argv[2]);string header;getline(manifest,header);
 string type;U global,winners,mask;u32 idx,seed,handSeed;int num,first,ids[4],seat,fu,han,yak,points,tile;
 Game g{}; Writer wr(argv[3]);bool initial=true;cout<<"[";
 while(manifest>>type>>global>>winners>>idx>>num>>seed>>first>>ids[0]>>ids[1]>>ids[2]>>ids[3]>>handSeed>>seat>>mask>>fu>>han>>yak>>points>>tile){
  SEAT(s){g.w[s]=bank[ids[s]];if(!g.w[s].id)return 9;}
  g.rng.v=seed;g.dealer=first;g.pot=g.honba=g.rd=g.streak=g.serial=0;fill(g.score0,g.score0+4,25000);
  for(int n=1;n<=num;n++){
   g.wr=n==num?&wr:nullptr;
   bool more=g.runHand(idx-1,n);if(!more&&n!=num)throw runtime_error("match ended early");
  }
  auto &a=g.h;
  if(a.seed!=handSeed||a.num!=num)throw runtime_error("seed mismatch");
  const WinRow *found=nullptr;
  LOOP(j,a.nw){auto &v=g.wins[j];if(v.seat==seat&&v.tile==tile&&v.y==mask&&v.points==points&&v.fu==fu&&v.han==han&&v.yak==yak)found=&v;}
  if(!found)throw runtime_error("settlement mismatch");
  if(!initial)cout<<',';initial=false;
  cout<<"{\"type\":\""<<type<<"\",\"idx\":"<<global-1<<",\"match\":"<<idx-1<<",\"ordinal\":"<<num<<",\"matchSeed\":"<<seed<<",\"first\":"<<first<<",\"seed\":"<<a.seed<<",\"d\":"<<int(a.dealer)<<",\"rd\":"<<int(a.round)<<",\"h\":"<<int(a.honba)<<",\"pot\":"<<int(a.pot)<<",\"seat\":"<<seat<<",\"turn\":"<<int(found->turn)<<",\"from\":"<<int(found->from)<<",\"mask\":\""<<mask<<"\",\"high\":"<<points<<",\"left\":"<<int(a.left)<<",\"under\":"<<int(a.under)<<",\"before\":[";
  SEAT(j)cout<<(j?",":"")<<a.s[j].before;
  cout<<"],\"ids\":[";SEAT(j)cout<<(j?",":"")<<ids[j];
  cout<<"],\"delta\":[";SEAT(j)cout<<(j?",":"")<<a.s[j].delta;
  cout<<"],\"actions\":[";LOOP(j,g.ne)cout<<(j?",":"")<<int(g.ev[j]);
  cout<<"],\"awarded\":[";LOOP(j,a.nw){auto &v=g.wins[j];cout<<(j?",":"")<<"["<<int(v.seat)<<","<<int(v.fu)<<","<<int(v.han)<<","<<int(v.plus)<<","<<v.base<<","<<int(v.yak)<<","<<int(v.tile)<<"]";}
  cout<<"]}\n";
 }
 if(!manifest.eof()||initial)throw runtime_error("bad manifest");
 cout<<"]"<<endl;
}
