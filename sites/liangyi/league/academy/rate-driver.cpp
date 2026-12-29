// Optional CPU backend for the browser's long continuation simulations.
// Its output is cross-checked against the WASM engine for each run.
#define HEADLESS_REVIEW
#if defined(__AVX512F__) && !defined(REVIEW_SCALAR)
#define REVIEW_VECTOR
#include "forest.hpp"
#endif
#include "review.cpp"
int main(){
 ios_base::sync_with_stdio(false);cin.tie(nullptr);
 int id,revision,other,n,numbers,chosen,rounds;
 unsigned seed;
 if(!(cin>>id>>revision>>other>>numbers))return 1;
 if(other!=8||numbers!=1583+33*other)return 2;
 LOOP(i,numbers)cin>>inputWeights[i];
 initialize(id,revision,other);
 while(cin>>seed>>rounds>>chosen>>n){
  if(n>640||n<10||rounds>16384)return 3;
  LOOP(i,n)cin>>input[i];
  if(chosen==-1){
   int size;cin>>size;if(size<12||size>68)return 6;
   LOOP(i,size)cin>>branchMenu[i];
   if(size!=4+branchMenu[3]*4)return 7;
   int valid=branches(rounds,seed);
   cout<<valid;
   LOOP(i,valid*branchMenu[3])cout<<" "<<samples[i];
   cout<<'\n'<<flush;
   continue;
  }
  int count=evaluate(seed);
  if(chosen<0||chosen>=count)return 4;
  int valid=compare(chosen,rounds,seed);
  if(valid<0)return 5;
  cout<<count<<" "<<code[0]<<" "<<code[1]<<" "<<code[chosen]<<" "<<valid;
  LOOP(i,valid*3)cout<<" "<<samples[i];
  cout<<'\n'<<flush;
 }
}
