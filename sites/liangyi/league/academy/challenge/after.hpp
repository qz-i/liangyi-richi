// These quantities are calculated before revealing opponents' hands. In
// particular, trial scoring replaces the ura indicator with an absent kind.
struct After {
 static constexpr int dim=204;
 B x[dim]{};int n=0;
 void add(int v){assert(n<dim);x[n++]=B(max(0,min(255,v)));}
};
struct Future {
 double live=0,good=0,weak=0,value=0,outs=0,ron=0,peak=0,expected=0;
 int valid=0,noBonus=0,pair=0,orphan=0,edge=0;
};
inline void paths(After&f,int s,const Player&init,U live,int cut,int st){
 auto g=f.x;
 auto remaining=[&](int k){return 4-init.cnt(k)-publicN[k]-(cut==k);};
 U river=init.river|(cut<0?0:bit(cut));
 int redrawn=0,side=0,edge=0,corpse=0,fresh=0,keeph=0,hon=0,open=0,clean=0,push=0,suji=0;
 int easy=0,small=0,all=0,rush=0,pon=0;
 for(U q=live;q;q&=q-1){
  int k=lsb(q),n=remaining(k);if(n<=0)continue;
  if(k>=27)hon+=n;
  if(init.cnt(k)>=2)pon+=n;
  if(n==1)corpse++;if(n==4)fresh++;
  if(outside(k)||k%9==1||k%9==7)edge+=n;
  if(!outside(k)&&init.cnt(k)<2)clean+=n;
  if(k>=27||outside(k))easy+=n;
  if(k>=27&&(k==info.round||k==init.wind||k>=31))keeph+=n;
  if(k<27&&k%9>=2&&k%9<=6)small+=n;
  if(init.cnt(k)==0)redrawn+=n;
  if(k==info.dor)rush+=n;
  if(k<27&&k%9>=2&&init.hand[k-1]&&init.hand[k-2])side+=n;
  if(k<27&&k%9<=6&&init.hand[k+1]&&init.hand[k+2])side+=n;
  if(k<27&&k%9>0&&k%9<8&&init.hand[k-1]&&init.hand[k+1])open+=n;
  all+=n;
  SEAT(j)if(j!=s){push+=n*!!(p[j].river&bit(k));suji+=n*!!(safe[j]&bit(k));}
 }
 f.add(all);f.add(side);f.add(edge);f.add(corpse);f.add(fresh);f.add(keeph);f.add(hon);f.add(open);f.add(clean);f.add(push);f.add(suji);
 f.add(redrawn);f.add(easy);f.add(small);f.add(pon);f.add(rush);
 int base=f.n;f.n+=20;
 if(!all||st!=1)return;
 // For every possible improving draw, enumerate all resulting waits.
 // Compare cost *and* width. On open hands a dead or yaku-less wait is
 // distinguished from a real one; don't count the two discarded tiles.
 Future r;Player a=init;Info pub=info;pub.first=false;pub.left=1;
 int possible=0,decl=0;double valueNo=0,wide=0;
 for(U q=live;q;q&=q-1){
  int k=lsb(q),n=remaining(k);if(n<=0)continue;
  int mask=15&~(a.hand[k]|a.fixed[k]);if(!mask)continue;
  if(red(k*4)&&mask&14)mask&=14;
  int draw=k*4+lsb(mask);a.add(draw);View view;view.read(a);
  double best=-1,opt=0,peak=0,quality=0,cash=0,quick=0;int good=0,w=0,redraw=0,normal=0,nodp=0;
  for(U e=a.kinds;e;e&=e-1){
   int u=lsb(e);auto waits0=view.ready(a,u,a.cnt(u)==1,view.minus(a,u));
   if(!waits0)continue;
   bool fur=(river|bit(u))&waits0;
   int drop=a.first(u);a.drop(drop);a.ri=!a.open;
   double eng=0,outs=0,top=0,raw=0;int free=0,natural=0;
   for(U t=waits0;t;t&=t-1){
    int b=lsb(t),avail=remaining(b)-(k==b);if(avail<=0)continue;
    int v=15&~(a.hand[b]|a.fixed[b]);if(!v)continue;
    if(red(b*4)&&(v&14))v&=14;
    int pick=b*4+lsb(v);pub.ura=0;
    while(a.hand[pub.ura]||a.fixed[pub.ura]||pub.ura==b)++pub.ura;
    auto win=score(a,pick,fur?0:1,pub);
    if(!win.base)continue;
    double cost=win.base*(s==dealer?6.:4.);
    double payout=min(20000.,cost*(a.ri?1.31:1.06));
    double rate=(fur?.34:b>=27?1.28:outside(b)?1.21:b%9==1||b%9==7?1.05:.90);
    eng+=avail*rate*(payout+pot*1000+honba*300+1350);
    outs+=avail*rate;raw+=avail*payout;
    free+=avail;top=max(top,payout);
    if(!fur&&(win.han-win.om-win.ak>int(a.ri)))natural+=avail;
   }
   a.ri=false;a.add(drop);
   if(free)redraw++;
   double val=eng/(outs+4.7);
   quick=max(quick,outs);
   if(val>best){
    best=val;opt=outs;peak=top;good=free;quality=eng;normal=natural;
    cash=free?raw/free:0;nodp=init.cnt(u)==1&&!init.cnt(k);
   }
  }
  a.drop(draw);if(best<0)continue;
  possible+=n;if(good)r.valid+=n;
  if(opt>5.4)r.good+=n;
  if(opt<2)r.weak+=n;
  r.noBonus+=normal?n:0;
  if(init.cnt(k)>=2)r.pair+=n;
  r.orphan+=n*outside(k);
  r.edge+=n*nodp;
  decl+=n*(redraw>1);
  r.live+=n*opt;r.outs+=n*good;r.value+=n*best;r.expected+=n*quality;
  r.peak=max(r.peak,peak);r.ron+=n*cash;
  valueNo+=best*n*(normal?1.:0.);wide+=quick*n;
 }
 f.n=base;f.add(possible);f.add(r.valid);f.add(r.good);f.add(r.weak);f.add(r.noBonus);f.add(r.edge);
 f.add(r.live/all*16);f.add(r.outs/all*16);f.add(r.value/all/40);f.add(r.ron/all/100);
 f.add(r.value/530);f.add(r.expected/6000);f.add(r.peak/100);
 f.add(255*r.good/all);f.add(255*r.valid/all);f.add(255*r.noBonus/all);
 f.add(decl);f.add(valueNo/all/40);f.add(wide/all*16);f.add(wide/2);
}
After stateAfter(int s,Player&hand,int tile,bool ri,int st,U live){
 After f;ShapeInput shape;planFeatures(shape,s,hand,tile,ri,st,live);
 memcpy(f.x,shape.feature,ShapeInput::size);f.n=ShapeInput::size;
 const int k=tile>=0?tile/4:-1;
 paths(f,s,hand,live,k,st);
 // Connectivity, viable blocks, free red/ordinary dora, and tiles
 // protecting future pushes. Physical copy numbers are never features.
 int runs=0,open=0,mid=0,outer=0,strong=0,weak=0,pairFlex=0,pet=0,crimp=0,lonely=0,three=0;
 int delayed=0,simple=0,lean=0,sides=0,odd=0,five=0,cross=0,twins=0,wide=0,free=0,clash=0,flush=0;
 int nearBonus=0,liveHonor=0,deadHon=0,door=0,alive=0,liveOut=0,guard=0,belt=0;
 int rich[3]={},hon=0,blanks=0,possess=0,scarce=0,dead=0;
 int valuePair=0,valueTrip=0,meldOpen=0,reach=0,pairFloat=0;
 auto remain=[&](int v){return 4-publicN[v]-hand.cnt(v)-(v==k);};
 for(U mask=hand.kinds;mask;mask&=mask-1){
  int j=lsb(mask),n=hand.cnt(j),r=j%9,avail=remain(j);
  bool y=hand.value(j,info.round),anc=(info.dor==j)||(red(j*4)&&(hand.hand[j]&1));
  if(y&&n>=3)valueTrip+=1+(j==info.round&&j==hand.wind);
  if(y&&n==2&&avail)valuePair+=avail;
  int safeCount=0;
  SEAT(a)if(a!=s){
   bool safeNow=(p[a].river|safe[a])&bit(j);
   safeCount+=safeNow;
   guard+=safeNow*p[a].ri*n;
   belt+=(p[a].ri&&!safeNow&&anc);
  }
  free+=safeCount>=2;clash+=safeCount==0;
  if(!avail)dead++;
  if(j>=27){
   hon+=n;liveHonor+=avail*(n==1&&y);deadHon+=n*(avail<=1&&n==1);
   blanks+=n==1&&!y;
   if(n>=2&&avail)possess++;
   if(anc&&n==1)lonely++;
   continue;
  }
  rich[j/9]+=n;
  auto a=[&](int d){return r+d>=0&&r+d<9?hand.cnt(j+d):0;};
  int rel=a(-1)+a(1),gap=a(-2)+a(2);
  if(anc){nearBonus+=rel+gap;delayed+=(n==1&&!rel);if(!rel&&!gap&&n==1)lonely++;}
  if(info.dor/9==j/9&&abs(j-info.dor)==1)door+=n;
  if(r==4)five+=n;
  int count=a(-1)*a(1)+a(1)*a(2)+a(-1)*a(-2);
  if(count)strong+=n;
  if(count>=2)cross+=n;
  if(!rel&&!gap&&n==1){weak++;if(r==0||r==8)outer++;else mid+=r>=2&&r<=6?2:1;}
  if(!rel&&gap&&n==1)crimp++;
  if(n==2){
   pairFlex+=!!rel;pairFloat+=!rel&&!gap;
   if(!rel&&!gap&&!avail)scarce++;
  }
  if(!outside(j))simple+=n;
  if(n>1&&a(1)>1&&a(2)>1)twins++;
  if(a(1)&&a(2)){runs++;three+=r>=1&&r<=5;}
  if(a(1)){
   int l=r?remain(j-1):0,b=r<7?remain(j+2):0;
   int w=l+b;open+=l&&b;lean+=w;sides+=r>0&&r<7;
   if(l&&b&&n==1&&a(1)==1&&!a(2)&&!a(-1))wide++;
   if(!(a(2)||a(-1)))reach+=w;
   if((r==0||r==7)&&(!a(2)&&!a(-1)))pet++;
  }
  if(a(2)&&!a(1)){odd++;alive+=remain(j+1);}
  if(!rel&&!gap&&r>0&&r<8)liveOut+=remain(j-1)+remain(j+1);
 }
 LOOP(a,hand.nm){
  auto&m=hand.m[a];if(m.kind<27)rich[m.kind/9]+=3;else hon+=3;
  if(m.type!=CHI&&hand.value(m.kind,info.round))valueTrip+=1+(m.kind==info.round&&m.kind==hand.wind);
  meldOpen+=m.type==CHI;
 }
 flush=max(rich[0],max(rich[1],rich[2]));
 for(int v:{runs,open,mid,outer,strong,weak,pairFlex,pet,crimp,lonely,three,delayed,simple,lean,sides,odd,five,cross,twins,wide,free,clash,flush,nearBonus,liveHonor,deadHon,door,alive,liveOut,guard,belt,hon,blanks,possess,scarce,dead,valuePair,valueTrip,meldOpen,reach,pairFloat})f.add(v);
 int most=0,openDora=0,last=0,pressure=0,push=0,openD=0,rush=0,yaku=0,cost=0,others=0,spread=0;
 SEAT(j)if(j!=s){
  auto th=threat(j);auto&o=p[j];
  most=max(most,3*o.open+o.discards);
  openDora+=th.bonus;
  if(th.ri){last+=th.at;pressure+=o.ip;push+=o.discards-th.at;}
  if(o.open){openD+=j==dealer;rush+=o.open>=2;yaku+=th.bonus>0;others++;}
  if(o.ri||o.open)cost=max(cost,th.bonus+o.open+(o.ri?3:0)+(j==dealer));
  spread+=countb(o.river&ORPH);
 }
 f.add(most);f.add(openDora);f.add(last);f.add(pressure);f.add(push);f.add(openD);f.add(rush);f.add(yaku);f.add(cost);f.add(others);f.add(spread);
 auto g=f.x;int ear=g[54];
 f.add(ri&&info.first&&hand.discards==0);f.add(rd);f.add((info.left+3)/4);f.add(info.left<4);f.add(info.left==0);
 f.add(g[22]+g[42]);f.add(g[64]*g[66]/4);f.add(g[65]*g[67]/4);
 f.add(g[64]+g[65]);f.add(g[69]+g[68]);f.add(g[65]?255*g[64]/g[65]:0);f.add(g[70]);
 f.add(ear*(g[22]+g[42]+1));f.add(g[85]+ri);f.add(g[54]+g[56]+g[61]);f.add(g[49]+g[20]);
 f.add(g[24]*2+g[22]*10+g[42]);f.add(g[19]-outer-blanks-deadHon);
 f.add(s==dealer?2:0);f.add(ri||hand.open?1:0);
 return f;
}
