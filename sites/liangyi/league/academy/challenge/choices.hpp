// A student compares public afterstates. The continuation target includes
// riichi sticks and all later payments, never a ron on this exact discard.
struct Price {
 double mean=0,risk=0,riRisk=0,openRisk=0,damaRisk=0,prob=0;
};
struct Candidate {
 Eval eval;After state;Price price;
 double adj[32]{};
};
struct Intention {
 double lead=0,protect=0,chase=0,late=0,lock=0;
 int place=0,behind=0,rivals=0,open=0;
};
Intention motive(int s)const{
 const auto& model=*kernel[s];int style=(model.revision-100)%4;
 int board[3],n=0;Intention t;
 SEAT(j)if(j!=s){board[n++]=score0[j];t.rivals+=p[j].ri;t.open+=p[j].open;t.place+=score0[j]>score0[s];}
 if(board[1]>board[0])swap(board[0],board[1]);if(board[2]>board[1])swap(board[1],board[2]);if(board[1]>board[0])swap(board[0],board[1]);
 int gap=score0[s]-board[style==3?1:style==1?0:t.place<=1?0:t.place>=3?2:1];
 if((style==0||style==2)&&t.place>0&&t.place<3){
  if(board[t.place-1]-score0[s]>score0[s]-board[t.place])gap=score0[s]-board[t.place];
  else gap=score0[s]-board[t.place-1];
 }
 t.lead=gap;t.behind=max(0,-gap+100);
 double later=rd>=7?1.:rd==6?.52:rd==5?.29:rd>=3?.15:.065;
 if(style==0||style==2)later*=.76;
 t.late=later;t.protect=gap>0?later:0;
 t.chase=gap<=0?min(1.,(1200.-gap)/(rd==7?6500.:11400.))*later:0.;
 t.lock=t.protect*min(1.,(gap+1000.)/7500.);
 return t;
}
Price immediate(int s,int t,const Intention&intent,const Threat* threats){
 Price v;
 SEAT(j)if(j!=s){
  auto&th=threats[j];if(!th.mode&&th.num<5)continue;
  if(th.safe&bit(t/4))continue;
  double raw=hazard(s,j,t,th);
  if(!raw)continue;
  double risk=raw;auto m=kernel[s]->v;
  if(m[21]>0&&(th.mode||th.num>=9)){
   RiskInput f;
   if(riskState(f,s,j,t,th)){
    double learnt=exp(research::risk(f.x))*6000.;
    risk=raw+(learnt-raw)*m[21];
   }
  }
  if(th.ri)v.riRisk+=risk;else if(th.mode)v.openRisk+=risk;else v.damaRisk+=risk;
  double spend=th.ri?7500.:th.mode?4200.:5800.;
  v.prob+=min(.60,risk/(spend*(th.dealer?1.46:1.)));
 }
 auto m=kernel[s]->v;
 v.risk=(v.riRisk*m[0]+v.openRisk*m[1]+v.damaRisk*m[2]+honba*300*v.prob)
     *max(.28,1.+m[8]*intent.lock-m[9]*intent.chase);
 return v;
}
double afterValueStudent(const After&f){
 return 1000.*research::value(f.x);
}
double priceStudent(int s,Candidate&a,const Intention&z,int least,bool opening){
 auto&v=a.eval;auto&x=p[s];auto&c=a.price;auto g=a.state.x;auto&m=kernel[s]->v;
 double future=afterValueStudent(a.state);c.mean=future;
 double live=g[54],outs=g[64]+.39*(g[65]-g[64]);
 double width=live*min(1.,max(0.,info.left/18.));
 bool y=g[22]||(!g[19]&&!g[40])||g[50]>=12;
 double price=future*(1.-min(.6,c.prob))-c.risk;
 double importance=clamp(info.left*.07,.10,1.);
 double p=1.+z.protect*m[8]-.65*z.chase;
 if(!v.st){
  price+=m[4]*v.ri+m[5]*(outs-3.)*importance;
  if(v.ri&&(v.furiten||!g[64]))price-=m[16];
  if(v.ri&&info.left<13)price-=m[17]*(13-info.left)/10.;
  if(v.ri&&z.rivals)price-=m[18]*(outs<=4?1.:.4);
  if(v.ri&&info.left<4)price-=950.;
  if(!g[65]&&info.left>5)price-=m[16];
  if(g[64]&&v.ri)price-=m[15]*z.protect;
  price+=m[10]*z.protect*(min(10.,outs)/6.+(g[64]?1.:0.));
  if(z.chase&&g[65]&&s!=dealer){
   double score=(g[64]?g[66]:g[67])*30.*(s==dealer?6:4)*(v.ri?1.24:1.)+honba*300+pot*1000;
   if(score>=z.behind)price+=z.chase*m[10];else if(v.ri)price+=z.chase*m[15];
   else if(g[64]&&z.behind>score*1.5)price-=z.chase*m[15];
  }
 }else{
  price+=m[3]*min(50.,width)*(v.st==1?1.5:v.st==2?1.:.52)*p;
  price-=m[6]*v.st*max(.3,importance)*p;
  price+=m[7]*(g[42]-.71*g[45])*importance*(1.+z.chase-z.protect*.6);
  if(g[22]||!g[19])price+=m[11]*importance;
  if(g[24])price+=m[12]*min(4,int(g[24]))*importance;
  if(v.st==1){
   price+=m[13]*(int(g[134])-14)*importance;
   price+=m[14]*(int(g[130])-62)*importance;
  }
  if(x.open&&!y&&g[40]&&!g[24]&&g[50]<11)price-=m[16]*.8;
  if(v.st>least)price-=m[19]*max(.2,importance);
  if(z.rivals)price+=m[20]*min(3,int(g[14]));
 }
 if(info.left<=3&&!v.st)price+=m[22];
 if(info.left<=3&&v.st>0&&least==0)price-=m[22]*.54;
 // Per-group public correction learnt from high-cost paired alternatives.
 auto h=a.adj;
 h[0]=v.ri;h[1]=v.st;h[2]=min(52.,live)*.05;h[3]=g[42];h[4]=g[45];h[5]=g[22];h[6]=g[24];
 h[7]=int(g[19])*.33;h[8]=width*.035;h[9]=c.riRisk*.002;h[10]=c.openRisk*.002;h[11]=c.damaRisk*.004;
 h[12]=v.st==0;h[13]=v.st==1;h[14]=g[64]*.18;h[15]=g[65]*.18;h[16]=v.ri*max(0,14-info.left)*.1;
 h[17]=g[130]*.012;h[18]=g[134]*.012;h[19]=g[126]*.1;h[20]=g[133]*.01;
 h[21]=g[144]*.25;h[22]=g[145]*.25;h[23]=g[146]*.25;h[24]=g[149]*.5;h[25]=g[150]*.5;
 h[26]=g[152]*.5;h[27]=g[163]*.5;h[28]=g[14]*.5;h[29]=g[61]*.1;h[30]=g[51]*.3;h[31]=g[54]*v.ri*.1;
 double learned=0.;LOOP(i,32)learned+=kernel[s]->tweak[0][i]*h[i];
 price+=m[23]*clamp(learned,-420.,420.);
 return price;
}
int studentOptions(int s,int draw,U ban,Candidate*list,bool all=false,bool opening=false){
 auto&x=p[s];View view;view.read(x);
 Intention z=motive(s);
 int least=9,n=0;Threat th[4];SEAT(j)if(j!=s)th[j]=threat(j);
 for(U q=x.kinds&~ban;q;q&=q-1){
  int k=lsb(q),t=x.first(k);auto part=view.minus(x,k);
  U waits0=view.ready(x,k,x.cnt(k)==1,part);
  auto&v=list[n++].eval;v.tile=t;
  v.st=waits0?0:max(0,view.shape(x,k,x.cnt(k)==1,part));
  if(!v.st&&!waits0)v.st=1;
  v.furiten=!!(waits0&(x.river|bit(k)));
  v.faces=countb(waits0);least=min(least,v.st);
 }
 if(n==0)return 0;
 int m=n;
 LOOP(i,m){
  auto&a=list[i];auto&v=a.eval;int k=v.tile/4;
  if(!all&&v.st>least+1&&!z.rivals&&z.open<2)continue;
  a.price=immediate(s,v.tile,z,th);
  Player h=x;h.drop(v.tile);
  U live=improvements(h,k,v.st);
  auto price=[&](Candidate&t){
   t.state=stateAfter(s,h,t.eval.tile,t.eval.ri,t.eval.st,live);
   t.eval.live=t.state.x[54];t.eval.pay=t.state.x[66]*30.*(s==dealer?6:4);
   t.eval.risk=t.price.risk/700.;
   t.eval.merit=priceStudent(s,t,z,least,opening);
  };
  price(a);
  if(!v.st&&live&&draw>=0&&!x.open&&!x.ri){
   auto&b=list[n++];b.eval=v;b.eval.ri=true;b.price=a.price;price(b);
  }
 }
 return n;
}
#include "mentor.hpp"
#include "late.hpp"
#include "lesson.hpp"
int studentPick(int s,int draw,U ban,bool&declare){
 Candidate list[32];int n=studentOptions(s,draw,ban,list);assert(n);
 pairedRevision(s,list,n);
 integrateReference(s,draw,ban,list,n);
 correctPlacement(s,list,n);
 applyLessons(s,list,n);
 int b=0;for(int i=1;i<n;++i)if(list[i].eval.merit>list[b].eval.merit)b=i;
#ifdef PAIR_SAMPLES
 alternative(s,draw,ban,list,n,b);
#endif
 auto&v=list[b].eval;declare=v.ri;
 return v.tile;
}
