// Estimate undeclared hand shapes under the same lineup distribution
// as the review. Draw four independent pool members per hanchan.
#if defined(__AVX512F__) && !defined(REVIEW_SCALAR)
#define REVIEW_VECTOR
#include "forest.hpp"
#endif
#define REVIEW_CACHE
#include "profile-game.hpp"
#include <iostream>
using namespace std;
int main(){
 init();
 Weight z;Policy model[8]{};
 z.id=37;
 if(!(cin>>z.noise>>z.pair>>z.near>>z.gap>>z.center>>z.honor>>z.dora>>z.defense>>z.call>>z.riichi>>z.kan>>z.mirror>>z.advance>>z.outs>>z.smart))return 2;
 Game::prepareTable(z);
 for(auto&m:model){
  if(!(cin>>m.revision))return 3;
  LOOP(i,KNOBS)if(!(cin>>m.v[i]))return 4;
 }
 Game g{};RNG seeds{1798746153u},lineup{3618217313u};int used[8]={};int repeats=0;
 LOOP(i,8000){
  unsigned active=0;
  SEAT(s){
   int u=lineup.next()>>29;
   g.w[s]=z;g.kernel[s]=&model[u];used[u]++;active|=1u<<u;
  }
  repeats+=__builtin_popcount(active)<4;
  g.play(i,seeds.next(),i%4,nullptr);
  if((i+1)%1000==0)cerr<<i+1<<" complete\n";
 }
 cerr<<"Repeated candidates in "<<repeats<<" lineups. Seat counts";
 for(int n:used)cerr<<" "<<n;
 cerr<<"\n";
 cout<<"// 8,000 stage-seven pool matches. Undeclared hands by meld count, discard count and cumulative shanten.\n";
 cout<<"static const unsigned short dist[5][19][9]={\n";
 LOOP(m,5){
  cout<<"{";LOOP(d,19){int n=0;LOOP(i,9)n+=hist[m][d][i];
   int j=d;if(!n){while(j<18&&!hist[m][j][0]&&!hist[m][j][1]&&!hist[m][j][2])j++;LOOP(i,9)n+=hist[m][j][i];}
   cout<<"{";long long t=0;
   LOOP(i,9){t+=hist[m][j][i];cout<<(n?65535LL*t/n:(i>=max(0,3-m)?65535:0))<<",";}
   cout<<"},";
  }cout<<"},\n";
 }
 cout<<"};\n";
}
