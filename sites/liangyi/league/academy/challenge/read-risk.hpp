inline static FILE* riskFile=nullptr;
inline static RNG sampling{1756822297u};
inline static long long guardRows=0,guardWon=0;
void recordRisks(int s){
 if(!riskFile)return;
 auto &me=p[s];
 SEAT(j)if(j!=s){
  const auto &o=p[j];
  auto th=threat(j);
  if(sampling.next()%1000>=unsigned(o.ri?890:o.open?255:26))continue;
  for(U q=me.kinds;q;q&=q-1){
   int k=lsb(q),t=me.first(k);RiskInput row;
   if(!riskState(row,s,j,t,th))continue;
   int pay=0;
   if((o.wait&bit(k))&&!o.temp&&!o.perma&&!(o.river&o.wait)){
    Score sc=score(o,t,1,info);
    if(sc.base)pay=((sc.base*(j==dealer?6:4)+99)/100)*100;
   }
   assert(fwrite(row.x,sizeof row.x,1,riskFile)==1);
   assert(fwrite(&pay,4,1,riskFile)==1);
   guardRows++;guardWon+=pay>0;
  }
 }
}
