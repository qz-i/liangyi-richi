#define FIT_SHAPE
#define main ordinary_main
#include "arena.cpp"
#undef main
int main(int argc,char**argv){
 if(argc!=3)return 1;
 init();Weight z;ifstream file(argv[1]);while(file>>z)bank[z.id]=z;
 int n=atoi(argv[2]);int id,parent,mode;
 while(cin>>mode>>id>>parent){
  bank[id]=bank[parent];bank[id].id=id;auto&m=model[id];m.revision=(id-25)/3;
  LOOP(i,KNOBS)cin>>m.v[i];LOOP(j,CONTEXTS)LOOP(i,KNOBS)cin>>m.tweak[j][i];
  Game::prepareTable(bank[id]);
 }
 Game g{};int ids[]={34,35,36,37};RNG r{4032895502u};
 fprintf(stderr,"row size: %zu\n",sizeof(Game::FormExample));
 LOOP(i,n){
  SEAT(j)put(g,(j+i/4)%4,ids[j]);
  g.play(i,r.next(),i%4,nullptr);
  if((i+1)%5000==0)fprintf(stderr,"%d matches, %lld rows\n",i+1,(long long)ftell(stdout)/sizeof(Game::FormExample));
 }
 return 0;
}
