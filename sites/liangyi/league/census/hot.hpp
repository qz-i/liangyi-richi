// Included inside Game. Prepared values use the exact cost term order of
// records.hpp. No weights, legal choices, draw order or tie-breaks change.
struct TileInfo{U near,gap,mirror;int p5,rank,suit,center;};
inline static TileInfo look[34];
struct ScoreTable{bool built;double a[3][5][3][3];};
inline static ScoreTable table[256];
static void prepareTable(const Weight&z){
 auto&t=table[z.id];
 for(int k=0;k<34;k++){
   auto&l=look[k];int r=k%9;l.rank=r;l.suit=k/9;l.p5=pow5[r];l.mirror=bit(mirror(k));l.center=k<27?4-abs(r-4):0;
   l.near=k>=27?0:((r?bit(k-1):0)|(r<8?bit(k+1):0));
   l.gap=k>=27?0:((r>1?bit(k-2):0)|(r<7?bit(k+2):0));
 }
 LOOP(c,3)LOOP(m,5)LOOP(n,3)LOOP(g,3){
   double a=c==2?2.35*z.pair:c==1?z.pair:0.;
   LOOP(i,n)a+=z.near;LOOP(i,g)a+=z.gap;
   a+=z.center*m*.25;t.a[c][m][n][g]=a;
 }
 t.built=true;
}
struct View{
 const Part* parts[4];int typ,missing;bool orph,chi;
 void read(const Player&x){
  parts[0]=S+x.codes[0];parts[1]=S+x.codes[1];parts[2]=S+x.codes[2];parts[3]=H+x.codes[3];
  typ=0;missing=0;SEAT(s){typ+=parts[s]->type;missing+=parts[s]->type==9;}
  chi=!x.nm&&countb(x.odd)<=2;orph=!x.nm&&countb(x.kinds&ORPH)>=12;
 }
 inline const Part* minus(const Player &x,int k)const{
  auto&u=look[k];return (u.suit==3?H:S)+(x.codes[u.suit]-u.p5);
 }
 inline U ready(const Player &x,int k,bool single,const Part* ch)const{
  U w=0;auto suit=look[k].suit;
  int tot=typ-parts[suit]->type+ch->type;
  if(tot<=10){
   SEAT(j){auto t=suit==j?ch:parts[j];int rem=tot-t->type;
    if(rem<=1)w|=U(rem?t->plus0:t->plus1)<<(9*j);
   }
  }
  if(chi){U o=x.odd^bit(k);if(countb(o)==1)w|=o;}
  if(orph){U ki=x.kinds&~(U(single)<<k);if(!(ki&~ORPH)){
    int c=countb(ki);if(c==13)w|=ORPH;else if(c==12)w|=ORPH&~ki;
  }}
  return w&~(x.four&~bit(k));
 }
 inline int shape(const Player &x,int k,bool single,const Part* ch)const{
  int s=look[k].suit;
  int a=(s==0?ch:parts[0])->shape,b=(s==1?ch:parts[1])->shape;
  int c=(s==2?ch:parts[2])->shape,d=(s==3?ch:parts[3])->shape;
  int st=valueTab[combine(combine(a,b),combine(c,d))][x.nm];
  if(!x.nm){
   U o=x.odd^bit(k),u=x.kinds&~(U(single)<<k)&ORPH;
   st=min({st,6-(x.n-1-countb(o))/2,13-countb(u)-int(bool(u&~o))});
  }return st;
 }
};
inline int improved(const Player&x,int k,int best){
 // x is the original 14-tile player. Inspect the 13-tile shape after choosing k.
 int suit=look[k].suit;int code[4];SEAT(t)code[t]=x.codes[t];code[suit]-=look[k].p5;
 int shape[4];SEAT(t)shape[t]=(t==3?H:S)[code[t]].shape;
 U o=x.odd^bit(k),u=x.kinds&~(U(x.cnt(k)==1)<<k),orph=u&ORPH;
 bool testPair=!x.nm&&(6-(x.n-countb(o)+1)/2<best),testOrph=!x.nm&&13-countb(orph)-2<best;
 int top=0;
 SEAT(i){
  auto lo=i*9,len=i==3?7:9;
  auto tt=(i==3?H:S)+code[i];
  int partial=i<2?combine(shape[2],shape[3]):combine(shape[0],shape[1]);
  int fixed=shape[i^1];
  LOOP(j,len){
   int v=lo+j;
   int left=4-publicN[v]-x.cnt(v);if(left<=0||(i==3&&!(u&bit(v))))continue;
   if(testPair&&6-(x.n-countb(o^bit(v)))/2<best){top+=left;continue;}
   if(testOrph){U types=orph|(bit(v)&ORPH);if(13-countb(types)-int(bool(types&~(o^bit(v))))<best){top+=left;continue;}}
   int newshape=tt[pow5[j]].shape;
   int st=valueTab[combine(combine(newshape,fixed),partial)][x.nm];
   if(st<best)top+=left;
  }
 }
 return top;
}
template<bool Advanced,bool Smart>
inline int chooseCached(int s,int draw,U ban,bool&declare,Player&x,const Weight&z,bool tryri,U danger){
 auto &ct=table[z.id];if(!ct.built)prepareTable(z);
 View view;
 if(tryri||Advanced){view.read(x);if(!Advanced&&view.missing>2&&!view.chi&&!view.orph)tryri=false;}
 double best=1e9,br=1e9;int pick=-1,rt=-1;
 int minSt=8,ns=0,shortlist[14],states[14];double cst[14];
 for(U q=x.kinds&~ban;q;q&=q-1){
  int k=lsb(q),t=x.first(k),c=x.cnt(k);auto &l=look[k];
  double a=ct.a[min(2,c-1)][l.center][countb(x.kinds&l.near)][countb(x.kinds&l.gap)];
  if(k>=27)a+=((k>=31)+(k==info.round)+(k==x.wind))*z.honor;
  if(k==info.dor)a+=z.dora;if(red(t))a+=z.dora;
  if(k!=mirror(k)&&(x.kinds&l.mirror))a+=z.mirror;
  for(U other=danger;other;other&=other-1){
   int r=lsb(other);if(p[r].river&bit(k))a-=z.defense;
   else if(Advanced&&z.smart>0){
    if(k>=27)a-=z.defense*(publicN[k]>=2?.85:.18);
    else if((l.rank<3&&(p[r].river&bit(k+3)))||(l.rank>=6&&(p[r].river&bit(k-3))))a-=z.defense*.38;
    if(publicN[k]>=3)a-=z.defense*.1;
   }
  }
  double v=a+randAt(s,k)*z.noise;
  if(Advanced||(tryri&&v<br)){
   auto part=view.minus(x,k);
   U wa=view.ready(x,k,c==1,part);
   if(Advanced){
    int st=wa?0:view.shape(x,k,c==1,part);v+=st*z.advance;
    if(wa){
     int left=avail(s,wa,false);
     v-=z.outs*min(left,10);
     if(z.smart>0&&(wa&(x.river|bit(k))))v+=z.smart*2.4;
     if(!left)v+=z.smart*3.;
    }else if(z.smart>0){
     if(Smart){
      if(danger&&(st>=2||info.left<10))for(U other=danger;other;other&=other-1){
       int r=lsb(other);if(p[r].river&bit(k))v-=z.defense*(st>=2?.72:.4);
      }
      if(st<=3){shortlist[ns]=t;states[ns]=st;cst[ns++]=v;minSt=min(st,minSt);}
     }
     if((k>=27||l.rank==0||l.rank==8)&&c==1)v-=.35*z.smart;
     if(c==1&&publicN[k]>=2)v-=.18*z.smart;
    }
   }
   if(tryri&&wa&&v<br){br=v;rt=t;}
  }
  if(v<best){best=v;pick=t;}
 }
 if(rt>=0){declare=true;return rt;}
 if(Smart&&minSt<=3&&best>z.advance*.6){
   LOOP(b,ns)if(states[b]==minSt&&cst[b]<best+5.){
    int t=shortlist[b],k=t/4;
    int opportunities=improved(x,k,minSt);
    double objective=cst[b]-min(opportunities,48)*z.smart*.082;
    if(objective<best){best=objective;pick=t;}
   }
 }
 assert(pick>=0);return pick;
}
int choose(int s,int draw,U ban,bool&declare){
 auto &x=p[s];auto &z=w[s];
 if(x.ri)return draw;
 if(x.wind==27&&info.first&&x.draws==1&&countb(x.kinds&ORPH)>=9&&z.advance==0)return 4*lsb(x.kinds)+lsb(x.hand[lsb(x.kinds)]);
 bool tryri=draw>=0&&!x.open&&randAt(s,211)<z.riichi;U danger=0;SEAT(r)danger|=U(bool(p[r].ri))<<r;
 if(!z.advance&&z.smart==0)return chooseCached<false,false>(s,draw,ban,declare,x,z,tryri,danger);
 if(!z.advance)return chooseReference(s,draw,ban,declare);
 if(z.smart<1.)return chooseCached<true,false>(s,draw,ban,declare,x,z,tryri,danger);
 return chooseCached<true,true>(s,draw,ban,declare,x,z,tryri,danger);
}
