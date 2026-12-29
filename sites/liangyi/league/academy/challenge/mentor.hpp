// Start from the validated reference and spend the residual model only
// where the public alternatives justify an intervention. The reference
// model has no access to the intervening scores, seeds or other hands.
inline static const Policy* mentor=nullptr;
struct RefMoves{
 Eval ev[32]{};int length=0,best=-1;double value=-1e12;
};
RefMoves fixedChoices(int s,int draw,U ban){
 RefMoves out;auto keep=kernel[s];kernel[s]=mentor;
 out.length=rateTiles(s,draw,ban,out.ev);kernel[s]=keep;
 LOOP(i,out.length)if(out.ev[i].merit>out.value){out.best=i;out.value=out.ev[i].merit;}
 assert(out.best>=0);return out;
}
CallOption fixedCall(int s,int t,bool chi){
 auto keep=kernel[s];kernel[s]=mentor;
 auto opt=considerCalls(s,t,chi);kernel[s]=keep;
 return opt;
}
void integrateReference(int s,int draw,U ban,Candidate*list,int n){
 auto c=kernel[s]->tweak[1];
 if(!mentor||!c[3])return;
 auto ref=fixedChoices(s,draw,ban);
 int st=ref.ev[ref.best].st;auto z=motive(s);
 double factor=st==0?c[5]:st==1?c[6]:c[7];
 if(z.rivals)factor*=c[8];
 for(int i=0;i<n;++i){
  auto&a=list[i];int j=0;while(j<ref.length&&(a.eval.tile!=ref.ev[j].tile||a.eval.ri!=ref.ev[j].ri))++j;
  if(j==ref.best){a.eval.merit+=c[3]*factor;continue;}
  if(j==ref.length)continue;
  double diff=ref.value-ref.ev[j].merit;
  double danger=z.rivals?max(0.,(ref.ev[ref.best].risk-ref.ev[j].risk)*350.):0.;
  a.eval.merit-=c[4]*min(1900.,max(0.,diff-danger))*factor;
  if(a.eval.st>st&&!z.rivals&&z.open<2)a.eval.merit-=c[9];
  if(ref.ev[ref.best].ri&&!a.eval.ri&&info.left>11)a.eval.merit-=c[10];
 }
}
