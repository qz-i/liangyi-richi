#pragma once
#include "scoring.hpp"
#pragma pack(push,1)
struct SeatRow{
 int before,delta;
 B disc,draw,open,melds,kan,ready,decl,ri,order,chased,furiten,faces,unseen,live,won,dealt,firstcall,deadwait,wallri,miss,missri,noYaku;
};
struct HandRow{
 u32 match,seed,offset;uint16_t bytes;
 B ids[4],num,round,dealer,honba,pot,left,nw,from,repeat,kan,continues,indicator,under;
 SeatRow s[4];
};
struct WinRow{
 U y;u32 hand;int points,base;
 B seat,from,tile,turn,fu,raw,han,plus,yak,wait,om,ak,ur,opened,kans,liable;
};
struct MatchRow{
 u32 match,seed;B ids[4],hands,first;
 double end[4],pt[4],rank[4];
};
#pragma pack(pop)
struct Writer{
 FILE *hands,*wins,*matches,*events;
 u32 index=0,offset=0;
 Writer(string path){
  auto fp=[&](string f){auto file=fopen((path+"/"+f+".bin").c_str(),"wb");if(!file)throw runtime_error(f);return file;};
  hands=fp("hands");wins=fp("wins");matches=fp("matches");events=fp("events");
  cerr<<"sizes "<<sizeof(HandRow)<<" "<<sizeof(SeatRow)<<" "<<sizeof(WinRow)<<" "<<sizeof(MatchRow)<<endl;
 }
};
struct Game{
 Weight w[4];Player p[4];int score0[4];Info info;
 RNG rng;int deck[136],tail,head,nkan,pot,honba,rd,dealer,streak,serial;
 HandRow h;WinRow wins[3];Writer *wr;B ev[2048];int ne,publicN[34];
 void event(int s,int type,int t,int a=0,int b=0){
  if(!wr)return;ev[ne++]=s*16+type;ev[ne++]=t;
  if(type==CHI||type==PON){ev[ne++]=a;ev[ne++]=b;}
 }
 double randAt(int s,int salt){
  u32 x=u32(serial)*0x9e3779b1u^(s*0x85ebca6bu)^salt;x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return x/4294967296.;
 }
 int avail(int s,U wait,bool exact){
   int n=0;if(exact){for(int ix=head;ix<tail;ix++)if(wait&bit(deck[ix]/4))n++;}
   else for(;wait;wait&=wait-1){int k=lsb(wait);n+=4-publicN[k]-p[s].cnt(k);}
   return n;
 }
 void interrupt(){info.first=false;for(auto &x:p)x.ip=false;}
 void expose(int s,int t){publicN[t/4]++;p[s].drop(t,true);}
 bool legalRiKan(int s,int k){
  Player a=p[s];if(a.cnt(k)!=4||!a.wait)return false;
  LOOP(j,4)a.drop(k*4+j,true);a.nm++;
  if(waits(a)!=a.wait)return false;
  int c[34];LOOP(t,34)c[t]=p[s].cnt(t);--c[k];
  for(U q=a.wait;q;q&=q-1){
    int t=lsb(q);++c[t];if(!p[s].nm&&(p[s].odd^bit(k)^bit(t))==0)return false;
    if(split(c,[&](int,int *g,int n){return find(g,g+n,34+k)==g+n;}))return false;--c[t];
  }return true;
 }
 void settle(int s,int from,int t,const Score&sc){
   int idx=h.nw++;auto &x=p[s];int pay=0;
   int liable=(sc.y&bit(DAISAN))?x.paod:(sc.y&bit(DAISHI))?x.paow:-1;
   int base=liable<0?0:((sc.y&bit(DAISHI))?16000:8000),ordinary=sc.base-base;
   auto transfer=[&](int f,int n){score0[f]-=n;score0[s]+=n;pay+=n;};
   int mult=s==dealer?6:4;
   if(from==255){
    if(liable>=0)transfer(liable,base*mult);
    SEAT(r)if(r!=s)transfer(r,((ordinary*((s==dealer||r==dealer)?2:1)+99)/100)*100+100*honba);
   }else{
    if(liable>=0){int pao=base*mult/(liable==from?1:2);transfer(liable,pao);transfer(from,base*mult-pao);}
    transfer(from,(ordinary*mult+99)/100*100+honba*300);h.s[from].dealt=1;
   }
   if(!idx){score0[s]+=pot*1000;pot=0;}
   h.s[s].won=1;h.from=from;
   wins[idx]={sc.y,wr?wr->index:0,pay-honba*300,sc.base,B(s),B(from),B(t),B(max(1,x.discards+(from==255))),B(sc.fu),B(sc.raw),B(sc.han),B(sc.plus),B(sc.yak),B(sc.wait),B(sc.om),B(sc.ak),B(sc.ur),B(bool(x.open)),B(h.s[s].kan),B(liable)};
 }
 bool ron(int from,int tile,bool rob){
   for(int i=1;i<=3;i++){
    int s=(from+i)%4;auto &x=p[s];if(!(x.wait&bit(tile/4)))continue;
    if(!x.temp&&!x.perma&&!(x.river&x.wait)){
      Score sc=score(x,tile,rob?3:1,info);
      if(sc.base){settle(s,from,tile,sc);continue;}
      h.s[s].noYaku++;
    }
    if(x.ri)x.perma=true;else x.temp=true;
   }
   return h.nw;
 }
 bool canCall(int s,int k){
  auto &x=p[s];
  if(x.value(k,info.round))return true;bool all=!outside(k)&&!(ORPH&x.kinds);
  LOOP(j,x.nm){int t=x.m[j].kind;if(x.value(t,info.round))return true;if(outside(t)||(x.m[j].type==CHI&&outside(t+2)))all=false;}
  return all;
 }
 int call(int f,int t,U&ban){
   if(head==tail)return -1;
   int k=t/4;
   for(int n=1;n<=4;n++){
    bool chi=n==4;int s=(f+(chi?1:n))%4;auto &x=p[s];auto &z=w[s];
    if(x.ri||(!chi&&x.cnt(k)<2)||(chi&&k>=27)||randAt(s,117)>=z.call||!canCall(s,k))continue;
    int a=0,b=0,r=k,type=0;
    if(!chi){
      if(!(x.kinds&~bit(k)))continue;
      a=x.first(k);{int rem=x.hand[k]^(1<<(a%4));if(red(4*k)&&(rem&14))rem&=14;b=k*4+lsb(rem);}if(a>b)swap(a,b);
      type=PON;ban=bit(k);
      if(z.smart>0&&x.cnt(k)==3&&nkan<4&&randAt(s,431)<z.kan)type=MINKAN;
      if(type==PON&&z.smart>0&&x.cnt(k)==3)continue;
    }else{
     for(int l=max(k-k%9,k-2);l<=min(k-k%9+6,k);l++){
      int j=l+(k==l),v=l+2-(k==l+2);if(!x.hand[j]||!x.hand[v])continue;
      U forbidden=bit(k);if(l==k&&k%9<6)forbidden|=bit(k+3);if(l+2==k&&k%9>2)forbidden|=bit(k-3);
      U after=x.kinds;if(x.cnt(j)==1)after^=bit(j);if(x.cnt(v)==1)after^=bit(v);
      if(!(after&~forbidden))continue;
      r=l;a=x.first(j);b=x.first(v);ban=forbidden;type=CHI;break;
     }
    }
    if(!type)continue;
    if(z.smart>.5&&!x.value(k,info.round)&&type!=MINKAN){
      Player copy=x;int before=shanten(x);copy.drop(a,true);copy.drop(b,true);copy.nm++;
      if(shanten(copy)>=before || (x.open==0&&before>=3&&z.smart>=1.2))continue;
    }
    interrupt();event(s,type,t,a,b);
    auto &m=x.m[x.nm++];m={r,type,f,t,{a,b,t,0}};
    x.open++;if(!h.s[s].firstcall)h.s[s].firstcall=x.discards+1;
    expose(s,a);expose(s,b);x.fixed[k]|=1<<(t%4);if((x.fixed[k]|x.hand[k])==15)x.four|=bit(k);
    if(type==MINKAN){int d=x.first(k);expose(s,d);m.tiles[3]=d;++nkan;h.s[s].kan++;ban=0;}
    if(k>=27){int g=0;LOOP(j,x.nm)if(x.m[j].kind>=27&&((x.m[j].kind>=31)==(k>=31)))++g;
     if(k>=31&&g==3)x.paod=f;if(k<31&&g==4)x.paow=f;}
    x.wait=type==MINKAN?waits(x):0;
    return s;
   }
   ban=0;return -1;
 }
 double cost(int s,int k,int tile){
   auto &x=p[s];auto &z=w[s];int c=x.cnt(k);double a=c>=3?2.35*z.pair:c==2?z.pair:0.;
   if(k<27){
    int r=k%9;
    if(r>0&&x.hand[k-1])a+=z.near;if(r<8&&x.hand[k+1])a+=z.near;
    if(r>1&&x.hand[k-2])a+=z.gap;if(r<7&&x.hand[k+2])a+=z.gap;
    a+=z.center*(4-abs(r-4))*.25;
   }
   a+=((k>=31)+(k==info.round)+(k==x.wind))*z.honor;
   if(k==info.dor)a+=z.dora;if(red(tile))a+=z.dora;
   int mk=mirror(k);if(mk!=k&&x.hand[mk])a+=z.mirror;
   SEAT(r)if(s!=r&&p[r].ri){
    if(p[r].river&bit(k))a-=z.defense;
    else if(z.smart>0){
     int j=k%9;
     if(k>=27)a-=z.defense*(publicN[k]>=2?.85:.18);
     else if((j<3&&(p[r].river&bit(k+3)))||(j>=6&&(p[r].river&bit(k-3))))a-=z.defense*.38;
     if(publicN[k]>=3)a-=z.defense*.1;
    }
   }
   return a+randAt(s,k)*z.noise;
 }
 int choose(int s,int draw,U ban,bool& declare){
   auto &x=p[s];auto &z=w[s];
   if(x.ri)return draw;
   if(x.wind==27&&info.first&&x.draws==1&&countb(x.kinds&ORPH)>=9&&z.advance==0)return 4*lsb(x.kinds)+lsb(x.hand[lsb(x.kinds)]);
   bool tryri=draw>=0&&!x.open&&randAt(s,211)<z.riichi;
   double best=1e9,br=1e9;int pick=-1,rt=-1;
   int minSt=8,ns=0,shortlist[14],states[14];double cst[14];bool danger=false;
   SEAT(r)danger|=p[r].ri;
   for(U q=x.kinds&~ban;q;q&=q-1){
     int k=lsb(q),t=x.first(k);double v=cost(s,k,t);
     if(tryri||z.advance){
       x.drop(t);U wa=waits(x);
       if(z.advance){
         int st=wa?0:shanten(x);v+=st*z.advance;
         if(wa){
          int left=avail(s,wa,false)-bool(wa&bit(k));
          v-=z.outs*min(left,10);
          if(z.smart>0&&(wa&(x.river|bit(k))))v+=z.smart*2.4;
          if(!left)v+=z.smart*3.;
         }else if(z.smart>0){
          if(z.smart>=1.0){
           if(danger&&(st>=2||info.left<10)){
            SEAT(r)if(p[r].ri&&(p[r].river&bit(k)))v-=z.defense*(st>=2?.72:.4);
           }
           if(st<=3){
            shortlist[ns]=t;states[ns]=st;
            cst[ns++]=v;minSt=min(st,minSt);
           }
          }
          if((k>=27||k%9==0||k%9==8)&&!x.hand[k])v-=.35*z.smart;
          if(!x.hand[k]&&publicN[k]>=2)v-=.18*z.smart;
         }
       }
       if(tryri&&wa&&v<br){br=v;rt=t;}
       x.add(t);
     }
     if(v<best){best=v;pick=t;}
   }
   if(rt>=0){declare=true;return rt;}
   if(z.smart>=1&&minSt<=3&&best>z.advance*.6){
    LOOP(b,ns)if(states[b]==minSt&&cst[b]<best+5.){
     int t=shortlist[b],k=t/4;
     x.drop(t);int opportunities=0;
     LOOP(v,34){
      int left=4-publicN[v]-x.cnt(v)-(k==v);if(left<=0)continue;
      if(v>=27&&!x.hand[v])continue;
      int id=v*4+lsb(15&~(x.hand[v]|x.fixed[v]));
      x.add(id);if(shanten(x)<minSt)opportunities+=left;x.drop(id);
     }
     x.add(t);double objective=cst[b]-min(opportunities,48)*z.smart*.082;
     if(objective<best){best=objective;pick=t;}
    }
   }
   assert(pick>=0);return pick;
 }
 bool runHand(u32 match,int num){
  h={};h.match=match;h.seed=rng.v;h.offset=wr?wr->offset:0;h.num=num;h.round=rd;h.dealer=dealer;h.honba=honba;h.pot=pot;h.continues=streak;
  h.from=254;head=0;tail=70;ne=0;nkan=0;rng.deck(deck);
  info={27+rd/4,dealer,70,dora(deck[126]),dora(deck[127]),true};
  h.indicator=deck[126];h.under=deck[127];memset(publicN,0,sizeof publicN);publicN[deck[126]/4]++;
  SEAT(s){
   h.ids[s]=w[s].id;h.s[s].before=score0[s];auto &x=p[s];x={};x.wind=27+((s-dealer+4)%4);x.paod=x.paow=-1;
   LOOP(j,13)x.add(deck[121-s*13-j]);x.wait=waits(x);
  }
  int s=dealer,mode=0,nRi=0;U forbidden=0;
  while(true){
   serial++;auto &x=p[s];auto &r=h.s[s];int draw=-1;
   if(mode!=1){
    draw=mode==2?deck[126-nkan]:deck[--tail];if(mode==2)++head;
    info.left=tail-head;++x.draws;x.temp=false;
    if(x.wait&bit(draw/4)){
     auto sc=score(x,draw,mode,info);if(sc.base){settle(s,255,draw,sc);event(s,8,draw);break;}
     r.noYaku++;
    }
    x.add(draw);
   }
   bool dec=false;int tile=choose(s,draw,forbidden,dec);forbidden=0;
   if(!dec&&mode!=1&&nkan<4&&info.left&&randAt(s,307)<w[s].kan){
    int a=-1,b=-1;
    for(U q=x.four;q;q&=q-1){int k=lsb(q);if(x.cnt(k)==4&&(!x.ri||(draw/4==k&&legalRiKan(s,k)))){a=k;break;}}
    if(a<0&&!x.ri)LOOP(j,x.nm)if(x.m[j].type==PON&&x.hand[x.m[j].kind]){b=j;break;}
    if(a>=0||b>=0){
     if(a>=0){event(s,ANKAN,4*a);Meld &m=x.m[x.nm++];m={a,ANKAN,-1,-1,{}};LOOP(j,4){m.tiles[j]=4*a+j;expose(s,4*a+j);}}
     else{auto &m=x.m[b];int u=x.first(m.kind);event(s,KAKAN,u);serial++;if(ron(s,u,true))break;m.type=KAKAN;m.tiles[3]=u;expose(s,u);}
     interrupt();++nkan;++r.kan;mode=2;x.wait=waits(x);continue;
    }
   }
   event(s,dec?7:6,tile);++serial;++x.discards;x.ip=false;x.drop(tile);x.river|=bit(tile/4);++publicN[tile/4];
   if(!x.ri)x.wait=waits(x);
   if(dec){r.decl=1;r.faces=countb(x.wait);r.unseen=avail(s,x.wait,false);r.live=avail(s,x.wait,true);r.furiten=!!(x.wait&x.river);r.wallri=info.left;r.deadwait=r.live==0;}
   if(ron(s,tile,false))break;
   if(dec){
    x.ri=true;x.dr=info.first&&x.discards==1;x.ip=true;r.ri=x.discards;r.order=++nRi;
    SEAT(u)if(u!=s&&p[u].ri)h.s[u].chased=1;
    score0[s]-=1000;pot++;
   }
   if(!info.left){
    ++serial;int n=0;SEAT(j)n+=!!p[j].wait;if(n&&n<4)SEAT(j)score0[j]+=p[j].wait?3000/n:-3000/(4-n);
    break;
   }
   int next=call(s,tile,forbidden);
   if(next<0){s=(s+1)%4;mode=0;}else{s=next;mode=p[s].m[p[s].nm-1].type==MINKAN?2:1;}
  }
  ++serial;h.kan=nkan;h.left=info.left;h.bytes=ne;int bank=pot*1000;
  SEAT(j){
   auto &v=h.s[j];auto &q=p[j];bank+=score0[j];
   v.delta=score0[j]-v.before;v.disc=q.discards;v.draw=q.draws;v.open=!!q.open;v.melds=q.nm;v.ready=!!q.wait;
  }
  if(bank!=100000)throw runtime_error("bank");
  h.repeat=h.nw?h.s[dealer].won:h.s[dealer].ready;
  if(wr){
   fwrite(&h,sizeof h,1,wr->hands);fwrite(wins,sizeof(WinRow),h.nw,wr->wins);fwrite(ev,ne,1,wr->events);wr->index++;wr->offset+=ne;
  }
  honba=h.repeat||!h.nw?honba+1:0;
  if(!h.repeat){rd++;dealer=(dealer+1)%4;streak=0;}else ++streak;
  return rd<8;
 }
 MatchRow play(u32 idx,u32 seed,int first,Writer *writer){
  wr=writer;rng.v=seed;dealer=first;pot=0;honba=0;rd=0;streak=0;serial=0;
  fill(score0,score0+4,25000);int n=0;
  while(runHand(idx,++n)){if(n>180)throw runtime_error("limit");}
  MatchRow m{};m.match=idx;m.seed=seed;m.hands=n;m.first=first;double check=0;
  int bonus[]={20,10,-10,-20};
  SEAT(s){
   int above=0,tied=0;SEAT(r){above+=score0[r]>score0[s];tied+=score0[r]==score0[s];}
   double a=above?0:20;for(int i=above;i<above+tied;i++)a+=bonus[i];
   m.ids[s]=w[s].id;m.end[s]=score0[s]+(above?0:pot*1000./tied);
   m.rank[s]=1+above+(tied-1)*.5;m.pt[s]=(m.end[s]-30000)/1000.+a/tied;check+=m.pt[s];
  }
  if(fabs(check)>1e-6)throw runtime_error("PT");
  if(wr)fwrite(&m,sizeof m,1,wr->matches);return m;
 }
};
