#define FIT_GUARD
#define main ordinary_main
#include "arena.cpp"
#undef main
Game::Solver Game::solver{};
bool Game::trainGuard;
RNG Game::subsample{278074533U};
int main(int argc,char**argv){
 if(argc!=3)return 1;
 init();Weight z;ifstream file(argv[1]);while(file>>z)bank[z.id]=z;
 int n=atoi(argv[2]);
 int id,parent,mode;
 while(cin>>mode>>id>>parent){
  bank[id]=bank[parent];bank[id].id=id;auto&m=model[id];m.revision=(id-25)/3;
  LOOP(i,KNOBS)cin>>m.v[i];LOOP(j,CONTEXTS)LOOP(i,KNOBS)cin>>m.tweak[j][i];
  Game::prepareTable(bank[id]);
 }
 Game g{};int ids[]={34,35,36,37};RNG r{2187080617u};
 Game::solver.init();
 LOOP(i,n+6000){
  if(i==n)r.v=1932059213u;
  SEAT(j)put(g,(j+i/4)%4,ids[j]);
  Game::trainGuard=i<n;
  g.play(i,r.next(),i%4,nullptr);
  if((i+1)%10000==0)fprintf(stderr,"%d matches, %lld labels\n",i+1,Game::solver.visits);
 }
 Game::solver.save();return 0;
}
