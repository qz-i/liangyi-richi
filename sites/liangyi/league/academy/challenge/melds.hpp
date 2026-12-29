// Call comparisons include the compulsory legal post-call discard. The
// pass branch retains the current shape, value, ability to declare and
// flexibility to defend. Only the caller's own hand is edited and restored.
bool studentKan(int s){
 auto&x=p[s];
 if(x.ri)return true;
 int risk=0;SEAT(j)if(s!=j)risk+=p[j].ri;
 for(U q=x.four;q;q&=q-1){
  int k=lsb(q);
  if(x.cnt(k)==4){
   Player a=x;LOOP(r,4)a.drop(k*4+r,true);
   a.nm++;if(shanten(a)>max(0,shanten(x)))return false;
   if(risk&&shanten(a)>0)return false;
  }
 }
 if(risk&&shanten(x)>0)return false;
 return true;
}
#include "call-learning.hpp"
CallOption suggestCall(int s,int t,bool chi,CallReport* report=nullptr){
 CallOption result;
 const auto&blend=kernel[s]->tweak[1];
 if(!report&&mentor&&blend[11]>=1.)return fixedCall(s,t,chi);
 auto &x=p[s];auto&m=kernel[s]->v;
 int k=t/4;
 if(x.ri||x.nm>=4||(chi&&k>=27))return result;
 if(chi){
  int r=k%9;
  bool possible=(r>=2&&x.cnt(k-2)&&x.cnt(k-1))||(r>=1&&r<=7&&x.cnt(k-1)&&x.cnt(k+1))||(r<=6&&x.cnt(k+1)&&x.cnt(k+2));
  if(!possible)return result;
 }
 int before=shanten(x);
 if(before<=0)return result;
 bool own=x.value(k,info.round);Intention motiveNow=motive(s);
 int suit[4]={},outer=0,gon=0,fixedY=0,blocked=0,pairs=0;
 LOOP(j,x.nm){
  auto &b=x.m[j];
  fixedY+=b.type!=CHI&&x.value(b.kind,info.round);
  blocked+=outside(b.kind)||(b.type==CHI&&outside(b.kind+2));
  suit[b.kind/9]+=3;gon+=b.type>=MINKAN;
 }
 for(U mask=x.kinds;mask;mask&=mask-1){
  int u=lsb(mask),n=x.cnt(u);suit[u/9]+=n;
  outer+=n*outside(u);
  if(x.value(u,info.round)){fixedY+=n>=3;pairs+=n==2&&publicN[u]<2;}
 }
 bool scoring=own||fixedY;
 int bestSuit=max(suit[0],max(suit[1],suit[2]));
 bool flush=bestSuit+suit[3]>=10&&(k>=27||suit[k/9]==bestSuit);
 bool tan=!blocked&&!outside(k)&&outer<=2;
 if(!scoring&&!flush&&!tan&&!pairs&&before>=2)return result;
 if(before>=4&&!own&&!flush&&!x.open)return result;
 if(!chi&&x.cnt(k)==3&&nkan<4&&!motiveNow.rivals&&scoring&&(x.open||gon>0)&&before<=2){
  int a=x.first(k);int b=k*4+lsb(x.hand[k]^(1<<(a&3)));
  return {a,b,k,MINKAN,0,1.};
 }
 bool seen=false;double base=0;Player orig=x;
 auto test=[&](int idx,int a,int b,U forbidden,int type){
  if(!scoring&&!flush&&!pairs&&before>1&&(!tan||(type==CHI&&(outside(idx)||outside(idx+2)))))return;
  Player opened=orig;opened.drop(a,true);opened.drop(b,true);
  opened.fixed[k]|=1<<(t%4);if((opened.fixed[k]|opened.hand[k])==15)opened.four|=bit(k);
  opened.m[opened.nm++]={idx,type,(s+3)%4,t,{a,b,t,0}};opened.open++;
  if(!(opened.kinds&~forbidden))return;
  int st=shanten(opened);
  if(st>=before&&!(own&&!fixedY&&before>=2&&st==before))return;
  if(motiveNow.rivals&&st>1&&!scoring)return;
  if(!seen){
   seen=true;Player copy=orig;
   auto f=stateAfter(s,copy,-4,false,before,improvements(copy,-1,before));
   base=afterValueStudent(f);if(report)report->closed=f;
  }
  ++publicN[a/4];++publicN[b/4];x=opened;
  Candidate alts[32];int n=studentOptions(s,-1,forbidden,alts,false,true);
  --publicN[a/4];--publicN[b/4];x=orig;
  int best=-1;
  LOOP(i,n)if(best<0||alts[i].eval.merit>alts[best].eval.merit)best=i;
  if(best<0)return;
  auto&opt=alts[best];auto g=opt.state.x;
  if(!opt.eval.st&&!g[65]&&info.left>6)return;
  if(opt.eval.st&&!scoring&&!flush&&(!tan||g[40])&&!g[24]&&!g[22]&&info.left>9)return;
  double e=opt.eval.merit-base;
  double risk=opt.price.risk;
  e+=m[24]+(orig.open?m[25]:0.)+(own&&!fixedY?m[26]:0.)+m[27]*(opt.eval.st==0);
  e+=m[28]*(min(4,int(g[42]))-1)+(m[29]*motiveNow.protect-m[30]*motiveNow.chase);
  if(!orig.open&&opt.eval.st>=2&&!own)e-=m[31];
  if(info.left<=15&&opt.eval.st==0)e+=max(0.,(15-info.left)*22.);
  if(info.left<=7&&opt.eval.st>0&&motiveNow.rivals)e-=190.;
  if(report&&e>report->move.gain){
   report->move={a,b,idx,type,forbidden,e};
   report->opened=opt.state;report->prior=base;report->risk=risk;report->projected=opt.price.mean;
  }
  if(e>0&&e>result.gain)result={a,b,idx,type,forbidden,e};
 };
 if(chi){
  for(int r=max(k-k%9,k-2);r<=min(k-k%9+6,k);r++){
   int u=r+(r==k),v=r+2-(r+2==k);if(!x.cnt(u)||!x.cnt(v))continue;
   U forbid=bit(k);if(k==r&&r%9<6)forbid|=bit(k+3);if(k==r+2&&r%9>0)forbid|=bit(k-3);
   test(r,x.first(u),x.first(v),forbid,CHI);
  }
 }else if(x.cnt(k)>=2){
  int a=x.first(k),b=k*4+lsb(x.hand[k]^(1<<(a&3)));
  test(k,a,b,bit(k),PON);
 }
 if(!report&&mentor&&blend[11]>0.&&blend[11]<1.){
  auto old=fixedCall(s,t,chi);
  if(old.type&&!result.type&&blend[11]>=.5)return old;
  if(result.type&&!old.type&&result.gain<blend[11]*1200.)return old;
 }
 return result;
}

CallOption studentCall(int s,int t,bool chi){
 auto blend=kernel[s]->tweak[1];
 if(!research::opening.roots||blend[17]<=0.)return suggestCall(s,t,chi);
 auto old=fixedCall(s,t,chi);if(old.type==MINKAN)return old;
 CallReport q;auto suggested=suggestCall(s,t,chi,&q);
 if(suggested.type==MINKAN)return suggested;
 if(!q.move.type)return old;
 if(old.type&&(old.start!=q.move.start||old.type!=q.move.type))return old;
 auto f=momentum(s,t,q,old.type!=0);
 double v=1000.*research::opening(f.x);
 double gain=blend[17]*v+(1.-blend[17])*q.move.gain+(old.type?blend[18]:-blend[18]);
 auto pos=motive(s);
 gain+=blend[19]+(pos.protect*blend[20]-pos.chase*blend[21]);
 if(q.opened.x[0]==0)gain+=blend[22];
 return gain>0?q.move:CallOption{};
}
