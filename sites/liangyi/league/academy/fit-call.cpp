#define main original_arena
#include "arena.cpp"
#undef main
Game::SampleCall Game::callObservations[96];
CallOption Game::forcedClaim;
int main(int argc,char**argv){
 if(argc!=3)return 1;
 init();Weight z;ifstream file(argv[1]);while(file>>z)bank[z.id]=z;
 int n=atoi(argv[2]);int id,parent,mode;
 while(cin>>mode>>id>>parent){
  bank[id]=bank[parent];bank[id].id=id;auto&m=model[id];m.revision=(id-25)/3;if(mode==5)cin>>m.revision;
  LOOP(i,KNOBS)cin>>m.v[i];LOOP(j,CONTEXTS)LOOP(i,KNOBS)cin>>m.tweak[j][i];
  Game::prepareTable(bank[id]);
 }
 Game g{};int ids[]={37,34,35,36};RNG r{0x7c10ae89u};
 fprintf(stderr,"row size: %zu\n",sizeof(Game::SampleCall));
 LOOP(i,n){
  SEAT(j)put(g,(i+j)%4,ids[j?(1+(i/16+j-1)%3):0]);
  g.play(i,r.next(),(i/4+2*i)%4,nullptr);
  if((i+1)%2000==0)fprintf(stderr,"%d matches, %lld offered calls\n",i+1,(long long)ftell(stdout)/sizeof(Game::SampleCall));
 }
 return 0;
}
