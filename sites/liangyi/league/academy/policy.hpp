// Included inside Game. Only this seat's private tiles are read here.
const Policy *kernel[4]{};
U safe[4]{};
#include "defense.hpp"
#include "play-features.hpp"
#include "value.hpp"
#include "prospects.hpp"
#include "tactics.hpp"
#if __has_include("delta-table.hpp")
#include "contrast-rank.hpp"
#endif
// Paired reranking may sit on top of different frozen tactical bases.
int tacticsFor(int s)const{
 int rev=kernel[s]->revision;
 if(rev>=20&&rev<=25)return (rev-20)%3==0?9:(rev-20)%3==1?10:13;
 return rev==16?9:rev==17?10:rev==18?13:rev==19?14:rev;
}
#ifdef FIT_SHAPE
#include "fit-shape.hpp"
#endif
#ifdef FIT_GUARD
#include "fit-guard.hpp"
#endif
int context(int s) const {
 const Player &x=p[s];
 int pressing=0; SEAT(j)if(s!=j&&p[j].ri)pressing=1;
 // The original 12 blocks are tied until training unlocks position
 // contexts. Later models may adapt to defending a lead, chasing or
 // playing dealer separately; all four are observable table states.
 int gap=lead(s);
 int role=(rd>=4&&gap>0)?2:(rd>=4&&gap<=-8000)?3:(s==dealer);
 return role*12+pressing*6+bool(x.open)*3+(x.discards>=5)+(x.discards>=10);
}
void adapt(int s,double *m)const{
 auto&b=*kernel[s];auto&t=b.tweak[context(s)];
 LOOP(i,KNOBS)m[i]=b.v[i]+t[i];
 if(tacticsFor(s)>=13)tunePosition(s,m);
}
bool tryKan(int s){
 auto &x=p[s];
 int threat=0;SEAT(j)if(j!=s)threat+=p[j].ri;
 if(threat&&!x.ri&&shanten(x)>0)return false;
 return !x.open||x.nm>=2||!threat;
}
int lead(int s)const{
 int other=-100000000;SEAT(j)if(s!=j)other=max(other,score0[j]);return score0[s]-other;
}
double dangerOf(int s,int k,const Player &x,const double*m){
 // Approximate pressure in units of one ordinary unsuji against riichi.
 double danger=0;
 int n=publicN[k]+x.cnt(k);
 int r=k%9;bool honor=k>=27;
 SEAT(j)if(j!=s){
  auto &enemy=p[j];
  const U river=enemy.river|safe[j];
  if(river&bit(k))continue;
  double power=1;
  if(!enemy.ri){
   if(!enemy.open)continue;
   double d=max(0,enemy.discards+3*enemy.open-7)*.045;
   power=min(.7,d)*m[VISIBLE];
   if(power<=0)continue;
  }
  if(enemy.wind==27)power*=1.22;
  double relative=1;
  if(honor){
    relative=n>=4?0:publicN[k]>=2?.065:publicN[k]?.28:.59;
    if(k>=31||k==enemy.wind||k==info.round)relative*=1.16;
  }else{
    int paths=0,total=0;
    if(r>=3){
      ++total;
      if(!(river&bit(k-3))&&publicN[k-1]+x.cnt(k-1)<4&&publicN[k-2]+x.cnt(k-2)<4)paths++;
    }
    if(r<=5){
      ++total;
      if(!(river&bit(k+3))&&publicN[k+1]+x.cnt(k+1)<4&&publicN[k+2]+x.cnt(k+2)<4)paths++;
    }
    relative=(r==0||r==8?.14:r==1||r==7?.29:.4)+paths*.54;
    if(n==4)relative*=.79;
    else if(publicN[k]>=2)relative*=.9;
    if(!paths)relative*=m[WALL];
  }
  if(k==info.dor)relative*=1.48;
  danger+=power*relative;
 }
 return danger;
}
int liveFor(int s,U wa){int n=0;for(;wa;wa&=wa-1){int k=lsb(wa);n+=4-publicN[k]-p[s].cnt(k);}return n;}
double valueOfWait(Player &x,int removed,U wa,bool ri,bool fur,double &valid){
 // No ura or future dora are supplied to the policy. The ordinary yaku
 // check uses exactly the league scorer and values ron and tsumo separately.
 Info shown=info;shown.ura=0;shown.first=false;shown.left=1;
 x.ri=ri;double points=0;valid=0;int total=0;
 for(;wa;wa&=wa-1){
  int k=lsb(wa),n=4-publicN[k]-x.cnt(k)-(removed/4==k);
  if(n<=0)continue;
  int mask=~(x.hand[k]|x.fixed[k])&15;
  if(red(4*k)&&(mask&14))mask&=14;
  int tile=k*4+lsb(mask);
  // score() also supports a sentinel ura index via a masked copy of Info.
  Score ronScore=score(x,tile,1,shown);
  if(ri&&ronScore.ur) {
    // Replace the dummy ura by a kind absent from the candidate's hand.
    int u=0;while(x.hand[u]||x.fixed[u]||u==k)++u;
    shown.ura=u;ronScore=score(x,tile,1,shown);
  }
  double amount=ronScore.base;
  if(!amount||fur) {
    auto selfScore=score(x,tile,0,shown); amount=selfScore.base;
  }
  total+=n;
  double weight=fur?.41:(ronScore.base?1.:.4);
  if(amount>0)valid+=n*weight;
  points+=n*amount*weight;
 }
 x.ri=false;
 return valid?points/valid*(x.wind==27?6:4):0;
}
#include "refinements.hpp"
int rateTiles(int s,int draw,U ban,Eval *choices,bool report=false) {
 auto &x=p[s];auto&z=w[s];
 if(!table[z.id].built)prepareTable(z);
 double m[KNOBS];adapt(s,m);
 bool canRi=draw>=0&&!x.open&&!x.ri;
 View view;view.read(x);
 int least=9,idx=0,opponents=0;
 const int revision=tacticsFor(s);
 Threat enemy[4];
 if(revision>=5)SEAT(j)if(s!=j)enemy[j]=threat(j);
 SEAT(j)if(j!=s&&p[j].ri)++opponents;
 int gap=lead(s);double late=rd>=7?1.:rd>=6?.58:rd>=4?.24:0;
 double position=late*(gap>0?min(1.,gap/8000.):max(-1.,gap/14000.));
 int pure[3]={},hasHonors=0,bonuses=0;
 for(U q=x.kinds;q;q&=q-1){
  int k=lsb(q);
  if(k<27)pure[k/9]+=x.cnt(k);else hasHonors+=x.cnt(k);
  if(k==info.dor)bonuses+=x.cnt(k);
  if(red(k*4)&&x.hand[k]&1)bonuses++;
 }
 LOOP(j,x.nm){
  auto&b=x.m[j];
  if(b.kind<27)pure[b.kind/9]+=3;else hasHonors+=3;
  LOOP(t,3+(b.type>=MINKAN))bonuses+=(b.tiles[t]/4==info.dor)+red(b.tiles[t]);
 }
 int heavy=max_element(pure,pure+3)-pure;
 int off=14-pure[heavy]-hasHonors;
 int pairCount=(x.n-countb(x.odd))/2;
 for(U q=x.kinds&~ban;q;q&=q-1){
   int k=lsb(q),t=x.first(k);bool single=x.cnt(k)==1;auto part=view.minus(x,k);
   U wa=view.ready(x,k,single,part);
   auto &a=choices[idx++];a.tile=t;a.st=wa?0:view.shape(x,k,single,part);
   least=min(least,a.st);
   if(wa){
     a.live=liveFor(s,wa);a.faces=countb(wa);
     a.furiten=!!(wa&(x.river|bit(k)));
   }
 }
 int n=idx;
 LOOP(i,n){
  Eval &a=choices[i];int t=a.tile,k=t/4,r=k%9,c=x.cnt(k);
  if(!report&&a.st>least&&!opponents&&a.st>=least+2)continue;
  auto&l=look[k];
  double tilt=1.+m[ADVANTAGE]*position;
  int bonus=(k==info.dor)+red(t);
  if(revision>=5){
   SEAT(j)if(j!=s){
    if(!enemy[j].ri&&!enemy[j].mode&&enemy[j].num<5)continue;
    double e=hazard(s,j,t,enemy[j]);
    if(!enemy[j].ri)e*=m[VISIBLE];
    a.risk+=e/700.;
   }
  }else a.risk=dangerOf(s,k,x,m)*(red(t)?1.4:1.);
  double pressure=(a.st==0?.42:a.st==1?1.:1.75)*(1.+.34*(info.left<18));
  if((rd>=7&&gap<0)&&x.wind!=27)pressure*=.5;
  pressure*=max(.37,1.-max(0,bonuses-bonus)*.16);
  double risk=tilt*(m[RISK]*pressure + m[FOLD]*(least>1||info.left<10))*a.risk;
  double shape=0;
  if(k<27){
   shape=z.near*countb(x.kinds&l.near)+z.gap*countb(x.kinds&l.gap)+z.center*l.center*.25;
   if(c==1&&!((l.near|l.gap)&x.kinds))shape-=m[ISOLATE];
   if(c==1&&(r==0||r==8))shape-=m[SIMPLE];
   if(c>=2)shape*=.56;
   if(c==1&&r>0&&r<8&&x.hand[k-1]&&x.hand[k+1])shape+=m[SHAPE];
  }
  shape*=m[LINK];
  if(c>=2)shape+=m[DUO]*z.pair*(c==2?1.:1.7);
  if(!x.nm&&pairCount>=5&&c%2==0)shape+=m[PAIRS];
  if(c==1&&publicN[k]>=2)shape-=m[BACK];
  if(k>=27){
    if(c==1)shape-=m[HONOR]*(1+.65*publicN[k]);
    if(x.value(k,info.round)&&publicN[k]<2)shape+=m[YAKU]*(c>=2?1.7:1.)*(1+.5*(k==info.round&&k==x.wind));
  }
  if(off<=3&&k<27&&pure[heavy]>=7&&heavy!=k/9)shape-=m[FLUSH]*(4-off);
  shape+=m[DORA]*(1.1+.47*z.dora)*bonus;
  if(k!=mirror(k)&&(x.kinds&l.mirror))shape+=z.mirror*.28;
  double general=-risk-m[PROGRESS]*a.st;
  if(a.st>0){
    if(a.st<=least+int(report)&&a.st<=4)a.live=improved(x,k,a.st);
    double acceptance=m[ACCEPT]*(a.st==1?1.35:a.st==2?1.:.62);
    a.merit=general-shape+acceptance*min(a.live,60);
    if(least==0)a.merit-=m[SACRIFICE];
  }else{
    U wa=view.ready(x,k,c==1,view.minus(x,k));
    x.drop(t);
    auto value=[&](Eval &choice,bool ri){
      choice.ri=ri;double valid=0;
      choice.pay=valueOfWait(x,t,wa,ri,choice.furiten,valid);
      double v=general+min(valid,10.)*m[WAIT]+m[VALUE]*min(18.,choice.pay*.001);
      if(choice.furiten)v-=m[FURITEN];
      if(valid<.1)v-=m[BADWAIT];else if(valid<=1.1)v-=m[SIDE];
      if(ri)v+=m[DECLARE]-m[ENDGAME]*(position>.1)-m[LAST]*(info.left<=4)-m[DANGER]*opponents;
      if(ri&&(!valid||info.left==0))v-=20.;
      if(rd>=7&&gap>0&&choice.pay>0&&!ri)v+=m[LIMIT];
      if(rd>=7&&gap<0&&choice.pay>=-gap)v+=m[PUSH];
      choice.merit=v;
    };
    value(a,false);
    if(canRi){Eval&b=choices[idx++];b=a;value(b,true);}
    x.add(t);
  }
 }
 refine(s,m,choices,idx,least,opponents,bonuses,gap);
 if(revision>=6)forecast(s,m,choices,idx,least,opponents,gap);
 if(revision>=9)projectOne(s,m,choices,idx,least,opponents,gap);
 if(revision>=10)placement(s,m,choices,idx,least,opponents,gap);
 if(revision>=13)matchTilt(s,m,choices,idx,least,opponents,gap);
 int family=kernel[s]->revision;
 if((family>=16&&family<20)||family>=23){
#ifdef CONTRAST_PUBLIC
  rerank(s,m,choices,idx);
#else
  assert(false);
#endif
 }
 return idx;
}
int pickTile(int s,int draw,U ban,bool&declare){
 if(p[s].ri)return draw;
 Eval choices[32];int n=rateTiles(s,draw,ban,choices);
 int best=0;for(int j=1;j<n;j++)if(choices[j].merit>choices[best].merit)best=j;
 declare=choices[best].ri;return choices[best].tile;
}
#include "claim.hpp"
#if __has_include("call-table.hpp")
#include "call-rank.hpp"
#endif
CallOption considerCalls(int s,int t,bool chi) {
 if(kernel[s]->revision>=20){
#ifdef PUBLIC_CALL_MODEL
  return decideCall(s,t,chi);
#else
  assert(false);
#endif
 }
 if(kernel[s]->revision>=8)return claimPlan(s,t,chi);
 const int k=t/4;auto &x=p[s];
 CallOption best;double m[KNOBS];adapt(s,m);
 int before=shanten(x);if(!before)return best;
 bool honor=x.value(k,info.round);bool hasYaku=honor;
 bool simple=!outside(k);int bonuses=red(t)+(k==info.dor);
 LOOP(j,x.nm){
   const auto&md=x.m[j];hasYaku|=md.type!=CHI&&x.value(md.kind,info.round);
   if(outside(md.kind)||(md.type==CHI&&outside(md.kind+2)))simple=false;
 }
 for(U q=x.kinds;q;q&=q-1){
  int u=lsb(q);
  if(u==info.dor)bonuses+=x.cnt(u);
  if(red(4*u)&&x.hand[u]&1)bonuses++;
 }
 bool danger=false;SEAT(j)if(j!=s)danger|=p[j].ri;
 if(!hasYaku&&(!simple||countb(x.kinds&ORPH)>1))return best;
 if(!hasYaku&&x.nm&&x.kinds&ORPH)return best;
 if(!hasYaku&&x.nm==0&&(x.kinds&ORPH)&&x.cnt(lsb(x.kinds&ORPH))>1)return best;
 auto test=[&](int r,int a,int b,U forbidden,int type){
  auto copy=x;copy.drop(a,true);copy.drop(b,true);copy.nm++;
  if(!(copy.kinds&~forbidden))return;
  int after=shanten(copy);
  double gain=m[CLAIM]*(before-after)+(x.open?.78:0.)+(honor?.63:0.)+min(bonuses,3)*.22+(info.left<25?.45:0.)
       -m[OPENING]-(before>2?.54:0.)-(danger&&after>0?1.35:0.);
  if(!(after<before)&&!honor)gain-=1.5;
  if(!hasYaku&&(x.kinds&ORPH))gain-=.39;
  if(rd>=7&&lead(s)>0)gain+=.66;
  if(rd>=7&&lead(s)<-7000&&!x.open&&bonuses<2)gain-=.8;
  if(gain>best.gain&&gain>0)best={a,b,r,type,forbidden,gain};
 };
 if(!chi){
  if(x.cnt(k)==3){
    if(nkan<4&&before<=2&&!danger&&hasYaku)best={x.first(k),0,k,MINKAN,0,1.};
    if(best.type){int mask=x.hand[k]^(1<<(best.a&3));best.b=k*4+lsb(mask);}
    return best;
  }
  int a=x.first(k),b=k*4+lsb(x.hand[k]^(1<<(a&3)));
  if(a>b)swap(a,b);test(k,a,b,bit(k),PON);
 }else{
  for(int r=max(k-k%9,k-2);r<=min(k-k%9+6,k);r++){
   int i=r+(r==k),j=r+2-(r+2==k);if(!x.hand[i]||!x.hand[j])continue;
   U ban=bit(k);if(r==k&&r%9<6)ban|=bit(k+3);if(r+2==k&&r%9>0)ban|=bit(k-3);
   if(!hasYaku&&(outside(r)||outside(r+2)))continue;
   test(r,i*4+lsb(x.hand[i]),j*4+lsb(x.hand[j]),ban,CHI);
  }
 }
 return best;
}
