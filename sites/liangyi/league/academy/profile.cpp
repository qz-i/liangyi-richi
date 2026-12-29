// Capture pre-decision shanten priors for the unknown hands in the review
// sampler. These positions have no overlap with the archive or qualifications.
#include "profile-game.hpp"
istream& operator>>(istream&in,Weight&z){return in>>z.id>>z.noise>>z.pair>>z.near>>z.gap>>z.center>>z.honor>>z.dora>>z.defense>>z.call>>z.riichi>>z.kan>>z.mirror>>z.advance>>z.outs>>z.smart;}
int main(int argc,char**argv){
 init();Weight z,bank[25];ifstream file(argv[1]);while(file>>z)bank[z.id]=z;
 Game g{};RNG seeds{4193177353u};
 LOOP(i,4000){
  SEAT(s)g.w[s]=bank[19+(i+s)%6];
  g.play(i,seeds.next(),i%4,nullptr);
 }
 cout<<"// Undeclared hands: open/closed meld count, discard count, cumulative shanten.\n";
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
