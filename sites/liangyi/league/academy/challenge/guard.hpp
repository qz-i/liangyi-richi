// Only information already shown at the table. The training target, defined
// separately, is a possible immediate payment to this one other seat.
struct RiskInput {
 B x[80]{};int n=0;
 void add(int a){assert(n<80);x[n++]=B(min(255,max(0,a)));}
};
bool riskState(RiskInput&f,int s,int j,int t,const Threat&th){
 int k=t/4,r=k%9;
 int known=publicN[k]+p[s].cnt(k);
 if((th.safe&bit(k))||(k>=27&&known>=4))return false;
 auto&me=p[s];auto&o=p[j];
 int hand=me.cnt(k);
 int terminals=0,honor=0,central=0,later=0,same=0,sameEarly=0,sameLate=0;
 int openSame=0,openOther=0,openHon=0,openAll=0,canTan=1,value=0;
 LOOP(i,o.nm){
  const auto&m=o.m[i];
  if(m.kind>=27){openHon++;value+=o.value(m.kind,info.round);}
  else if(k/9==m.kind/9)openSame++;else openOther++;
  canTan&=!(outside(m.kind)||(m.type==CHI&&outside(m.kind+2)));
  openAll+=m.type==CHI;
 }
 for(U q=o.river;q;q&=q-1){
  int a=lsb(q),at=riverAt[j][a];
  terminals+=outside(a);honor+=a>=27;central+=!outside(a);
  later+=(at>5&&!outside(a));
  if(a/9==k/9){same++;sameEarly+=at<=4;sameLate+=at>5;}
 }
 f.add(th.mode);f.add(th.num);f.add(th.at);f.add(info.left);f.add(o.nm);f.add(th.kans);f.add(th.bonus);f.add(o.ip);
 f.add(o.wind==27);f.add(k>=27);f.add(k>=27?5:min(r,8-r));f.add(known);f.add(hand);f.add(publicN[k]);f.add(k==info.dor);f.add(red(t));
 f.add(o.value(k,info.round));f.add((k==info.round)+(k==o.wind));f.add(k>=31);f.add(honor);f.add(terminals);f.add(central);f.add(later);
 f.add(same);f.add(sameEarly);f.add(sameLate);f.add(openSame);f.add(openOther);f.add(openHon);f.add(openAll);f.add(value);f.add(canTan);
 f.add(countb(th.safe));f.add(countb(th.safe&ORPH));f.add((th.num+3*o.open));f.add(th.num-th.at);f.add(countb(me.kinds&th.safe));
 f.add(k<27&&info.dor/9==k/9?abs(k-info.dor):10);f.add((me.river&bit(k))!=0);
 int path=0,side=0,edges=0;
 if(k<27){
  for(int dir: {r<=4?-1:1,r<=4?1:-1}){
   int span=dir==1?8-r:r;
   auto count=[&](int b){int a=k+dir*b;return span<b?5:publicN[a]+me.cnt(a);};
   auto seen=[&](int b){return span>=b&&bool(th.safe&bit(k+dir*b));};
   auto when=[&](int b){if(span<b)return 0;int at=riverAt[j][k+dir*b];return at==th.at&&at?22:at;};
   auto pub=[&](int b){return span>=b?publicN[k+dir*b]:5;};
   int a=count(1),b=count(2),c=count(3);
   int h=span>=3&&!seen(3)&&a<4&&b<4;
   path+=h;side+=a<4;edges+=a<4&&b<4&&span==2;
   f.add(span);f.add(a);f.add(b);f.add(c);f.add(min(a,b));f.add(max(a,b));f.add(pub(1));f.add(pub(2));
   f.add(seen(1));f.add(seen(2));f.add(seen(3));f.add(when(1));f.add(when(2));f.add(when(3));f.add(h);f.add(h?(4-a)*(4-b):0);
  }
  f.add(path);f.add(side);f.add(edges);
 }
 f.x[74]=B(min(255.,hazard(s,j,t,th)*.12));
 f.x[75]=B(min(255.,hazard(s,j,t,th)*.016));
 int rivals=0,ownM=0;SEAT(l)if(l!=j){rivals+=p[l].ri;ownM+=p[l].open;}
 f.x[76]=B(rivals);f.x[77]=B(ownM);f.x[78]=B(rd);f.x[79]=B(min(255,max(0,128+lead(j)/500)));
 return true;
}
