// Learned from paired rollouts on synthetic training deals only.
// Keep the same feature contract as fit-delta.py.
#define CONTRAST_PUBLIC 1
#include "contrast.hpp"
#include "delta-table.hpp"
static double difference(const Profile&from,const Profile&to) {
 B x[256];
 LOOP(k,128)x[k]=B(max(0,min(255,int(to.data[k])-from.data[k]+128)));
 constexpr int width=sizeof(deltaVisible)/sizeof(deltaVisible[0]);
 static_assert(128+2*width<255,"Feature number must fit in one byte");
 LOOP(i,width){int k=deltaVisible[i];x[128+i]=from.data[k];x[128+width+i]=to.data[k];}
#ifdef REVIEW_VECTOR
 static const Compact forest(deltaNodes,deltaRoots);
 int value=forest.eval(x);
#else
 int value=0;
 for(int root:deltaRoots){
  const auto *p=deltaNodes+root;
  while(p->k!=255)p=deltaNodes+(x[p->k]<=p->b?p->l:p->r);
  value+=p->leaf;
 }
#endif
 return value*.01;
}
void rerank(int s,const double*m,Eval*options,int n){
 int order[32],count=0;
 LOOP(i,n){
  if(options[i].merit< -1e6)continue;
  int j=count++;
  while(j>0&&options[order[j-1]].merit<options[i].merit){order[j]=order[j-1];--j;}
  order[j]=i;
 }
 if(count<2)return;
 // The paired estimates predict differences in points. Scale the original
 // ordering to a similar range and keep it as a regularizer on rare moves.
 auto&top=options[order[0]];auto first=describe(s,top);
 double blend=max(.02,min(.995,m[WALL]));
 double safety=m[ISOLATE]*90.;
 for(int j=1;j<min(5,count);j++){
   auto&candidate=options[order[j]];
   double gap=top.merit-candidate.merit;
   // No extrapolation beyond the largest distance in training.
   if(gap>3200.+1000.*(!top.st||!candidate.st))continue;
   auto other=describe(s,candidate);
   double gain=(difference(first,other)-difference(other,first))*.5;
   candidate.merit=top.merit-.23*(1.-blend)*gap+blend*(gain-safety);
 }
}
