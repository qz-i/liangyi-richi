// Training only. Generate a paired difference by forcing one alternative
// from the same pre-discard game. Store the features first. Future play
// is used solely as the target; model code cannot read it.
struct Example {Profile a,b;int change,relative;};
inline static Example samples[64];
inline static int countExamples=0;
inline static RNG studyRng{1458095236u};
void collectContrast(int s,int draw,U ban,int tile,bool ri){
 if(studyRng.next()%100>=32)return;
 Eval choices[32];int n=rateTiles(s,draw,ban,choices);
 int order[32],len=0,top=-1;
 LOOP(i,n){
  auto&a=choices[i];
  if(a.tile==tile&&a.ri==ri){top=i;continue;}
  if(a.merit< -1e6)continue;
  int j=len++;while(j>0&&choices[order[j-1]].merit<a.merit){order[j]=order[j-1];--j;}
  order[j]=i;
 }
 if(top<0||!len)return;
 int random=studyRng.next()%100;
 int selected=random<35?0:random<66?1:random<82?2:studyRng.next()%len;
 int second=order[selected%len];
 auto&a=choices[top];auto&b=choices[second];
 if(a.merit-b.merit>3200.+1000.*(a.st==0||b.st==0))return;
 assert(countExamples<64);auto &v=samples[countExamples++];
 v.a=describe(s,a);v.b=describe(s,b);
 Game copied=*this;
 copied.wr=nullptr;
 copied.finishForPair(s,draw,b.tile,b.ri);
 v.change=copied.score0[s];v.relative=copied.lead(s);
}
void closeContrast(){
 int s=0;while(s<4&&w[s].id!=37)s++;assert(s<4);
 LOOP(j,countExamples){
  auto &v=samples[j];v.change-=score0[s];v.relative-=lead(s);
  fwrite(&v,sizeof v,1,stdout);
 }
 countExamples=0;
}
