// Runs in a worker. Only the visible draw, rivers, open calls, hand and
// current legal actions enter this file. Neither the record seed nor its
// continuation are part of the interface.
#define REVIEW_CACHE
#ifdef HEADLESS_REVIEW
#include "native-web.hpp"
#else
#include "web.hpp"
#endif
#include "prior.hpp"
#ifdef HEADLESS_REVIEW
#define EXPOSE(name)
#else
#define EXPOSE(name) extern "C" __attribute__((export_name(#name)))
#endif
static Game start;
static Weight base;
static Policy teacher;
static Policy pool[8];
static int poolSize;
static void chooseLineup(Game& g,RNG& r){
 // One independent draw per seat with replacement. Copy g only after
 // drawing the complete lineup, so alternatives use the same players.
 if(poolSize)SEAT(s)g.kernel[s]=&pool[r.next()>>29];
}
static double inputWeights[6500],result[1024];
static int input[640],seat,draw,code[32],nChoices,seq[32],nLegal;
static bool visible[136];
static Eval ranked[32];
static U ban;
static int samples[16384*16];

EXPOSE(source) int* source(){return input;}
EXPOSE(weights) double* weights(){return inputWeights;}
EXPOSE(output) double* output(){return result;}
EXPOSE(outcomes) int* outcomes(){return samples;}
EXPOSE(initialize) void initialize(int id,int revision,int refs){
 static bool setup=false;if(!setup){init();setup=true;}
 double *t=inputWeights;
 base={id,t[0],t[1],t[2],t[3],t[4],t[5],t[6],t[7],t[8],t[9],t[10],t[11],t[12],t[13],t[14]};
 t+=15;teacher.revision=revision;
 LOOP(k,KNOBS)teacher.v[k]=*t++;
 LOOP(j,CONTEXTS)LOOP(k,KNOBS)teacher.tweak[j][k]=*t++;
 Game::prepareTable(base);
 poolSize=refs;
 if(refs==8)LOOP(j,8){
  auto&m=pool[j];
  m.revision=int(*t++);
  LOOP(k,KNOBS)m.v[k]=*t++;
 }
}
static int group(int tile,bool ri){return (tile>>2)+34*red(tile)+68*int(ri);}
static bool allowed(int t,bool ri){
 int g=group(t,ri);LOOP(i,nLegal)if(group(seq[i]%136,seq[i]>=136)==g)return true;return false;
}
static void readVisible(){
 start={};auto&g=start;fill(visible,visible+136,false);
 int *u=input;
 seat=*u++;g.rd=*u++;g.dealer=*u++;g.honba=*u++;g.pot=*u++;g.tail=*u++;
 int indicator=*u++;bool first=*u++;draw=*u++;
 g.info={27+g.rd/4,g.dealer,g.tail,dora(indicator),0,first};
 auto show=[&](int t){if(!visible[t]){visible[t]=true;g.publicN[t/4]++;}};
 show(indicator);
 auto&hero=g.p[seat];
 int n=*u++;LOOP(i,n){int t=*u++;hero.add(t);visible[t]=true;}
 nLegal=*u++;ban=hero.kinds;LOOP(i,nLegal){seq[i]=*u++;ban&=~bit((seq[i]%136)/4);}
 hero.perma=*u++;hero.temp=*u++;
 SEAT(s){
  g.w[s]=base;g.kernel[s]=&teacher;auto&x=g.p[s];
  x.wind=27+(s+4-g.dealer)%4;x.paod=x.paow=-1;
  g.score0[s]=*u++;x.ri=*u++;x.dr=*u++;x.ip=*u++;x.draws=*u++;
  x.nm=*u++;
  int winds=0,dragons=0;
  LOOP(k,x.nm){
   auto&m=x.m[k];m.type=*u++;m.from=*u++;m.called=*u++;
   int len=m.type>=MINKAN?4:3;
   LOOP(j,len){int t=*u++;m.tiles[j]=t;show(t);x.fixed[t/4]|=1<<(t%4);}
   m.kind=m.tiles[0]/4;
   if(m.type!=ANKAN)x.open++;
   if(m.type>=MINKAN){++g.nkan;x.four|=bit(m.kind);g.h.s[s].kan++;}
   if(m.kind>=31&&++dragons==3&&m.from>=0)x.paod=m.from;
   else if(m.kind>=27&&m.kind<31&&++winds==4&&m.from>=0)x.paow=m.from;
  }
  x.discards=*u++;LOOP(i,x.discards){int t=*u++;show(t);x.river|=bit(t/4);if(!g.riverAt[s][t/4])g.riverAt[s][t/4]=i+1;}
  if(teacher.revision>=5)g.declaredAt[s]=*u++;
  n=*u++;LOOP(k,n){int j=*u++;g.safe[s]|=bit(j);}
  g.serial+=2*x.discards+x.nm;
  for(U q=x.kinds;q;q&=q-1){int k=lsb(q);if((x.hand[k]|x.fixed[k])==15)x.four|=bit(k);}
 }
}
static int bestFor(Eval* list,int n){
 int b=-1;LOOP(i,n)if(allowed(list[i].tile,list[i].ri)&&(b<0||list[i].merit>list[b].merit))b=i;
 return b;
}
EXPOSE(evaluate) int evaluate(unsigned seed){
 readVisible();auto&g=start;auto&x=g.p[seat];
 Eval raw[32];int count=g.rateTiles(seat,draw,ban,raw);
 nChoices=0;int votes[136]={};
 LOOP(i,count){
  auto z=raw[i];
  if(!allowed(z.tile,z.ri))continue;
  if(z.st>0)z.live=g.improved(x,z.tile/4,z.st);
  ranked[nChoices++]=z;
 }
 // Discarding a red five while an identical ordinary five is available
 // is not proposed by this policy. It remains a selectable comparison.
 for(int i=0;i<nLegal;i++){
  int id=seq[i]%136;bool ri=seq[i]>=136;
  if(!red(id))continue;
  int countNow=nChoices;
  LOOP(j,countNow){
   auto a=ranked[j];if(a.tile/4!=id/4||red(a.tile)||a.ri!=ri)continue;
   a.tile=id;a.merit=-1e10;a.risk*=1.4;ranked[nChoices++]=a;break;
  }
 }
 if(!nChoices)return 0;
 for(int i=1;i<nChoices;++i){
  auto a=ranked[i];int j=i;
  while(j>0&&ranked[j-1].merit<a.merit){ranked[j]=ranked[j-1];j--;}
  ranked[j]=a;
 }
 // Sensitivity of the policy, not confidence in the eventual winner.
 RNG noise{seed^0x91fca9a3u};int c=g.context(seat);
 Policy sweep=teacher;g.kernel[seat]=&sweep;
 LOOP(iter,64){
  LOOP(k,KNOBS)sweep.tweak[c][k]=teacher.tweak[c][k]+(teacher.tweak[c][k]+teacher.v[k])*(noise.r()*.24-.12);
  Eval m[32];int n=g.rateTiles(seat,draw,ban,m);int b=bestFor(m,n);
  if(b>=0)votes[group(m[b].tile,m[b].ri)]++;
 }
 g.kernel[seat]=&teacher;
 LOOP(i,nChoices){
  auto&a=ranked[i];code[i]=a.tile+136*a.ri;
  double*out=result+10*i;
  out[0]=code[i];out[1]=a.st;out[2]=a.live;out[3]=a.faces;out[4]=a.furiten;
  out[5]=a.merit;out[6]=a.risk;out[7]=votes[group(a.tile,a.ri)];
  // Exact count of unseen tiles improving the candidate, including
  // special-hand routes that the fast policy can prune.
  Player f=x;f.drop(a.tile);U types=0;int left=0;
  LOOP(k,34){
   int n=4-g.publicN[k]-x.cnt(k);if(!n)continue;
   int tile=k*4+lsb(15&~(f.hand[k]|f.fixed[k]));
   if(a.st==0){if(!(waits(f)&bit(k)))continue;}
   else{f.add(tile);int next=shanten(f);f.drop(tile);if(next>=a.st)continue;}
   left+=n;types|=bit(k);
  }
  out[2]=left;out[3]=countb(types);out[8]=double(types);
 }
 return nChoices;
}

// Concealed hands are approximated, not reconstructed. The pool contains
// physical tile IDs, so no tile can be used twice. A sampled ready hand
// must have a real wait and must respect public post-riichi discards.
struct Pool{
 B ids[136],mask[34],loc[136];int n;
 void init(){
  n=0;fill(mask,mask+34,0);
  LOOP(t,136)if(!visible[t]){loc[t]=n;ids[n++]=t;mask[t>>2]|=1<<(t%4);}
 }
 void remove(int id){
  int i=loc[id];ids[i]=ids[--n];loc[ids[i]]=i;mask[id>>2]^=1<<(id&3);
 }
 int pick(RNG&r,int k)const{
  int bits=mask[k],skip=r.next()%__builtin_popcount(bits);while(skip--)bits&=bits-1;
  return k*4+lsb(bits);
 }
 void put(Player&x,int id){remove(id);x.add(id);}
 bool pair(Player&x,RNG&r){
  LOOP(i,16){int k=ids[r.next()%n]/4;if(__builtin_popcount(mask[k])<2)continue;
   put(x,pick(r,k));put(x,pick(r,k));return true;}
  return false;
 }
 bool group3(Player&x,RNG&r){
  LOOP(i,20){
   int k=ids[r.next()%n]/4;
   if((k>=27||r.next()%5==0)&&__builtin_popcount(mask[k])>=3){
    LOOP(v,3)put(x,pick(r,k));return true;
   }
   if(k>=27)continue;
   int low=max(k-k%9,k-2),high=min(k,k-k%9+6),a=low+r.next()%(high-low+1);
   if(!mask[a]||!mask[a+1]||!mask[a+2])continue;
   LOOP(v,3)put(x,pick(r,a+v));return true;
  }return false;
 }
 bool link(Player&x,RNG&r){
  if(r.next()%6==0&&pair(x,r))return true;
  LOOP(i,14){
   int k=ids[r.next()%n]/4;
   int j=k+(r.next()%4==0?2:1)*(r.next()%2?1:-1);
   if(k>=27||j<0||j/9!=k/9||!mask[j])continue;
   put(x,pick(r,k));put(x,pick(r,j));return true;
  }return false;
 }
};
bool predictHand(Game&g,Pool&pool,RNG&r,int s){
 auto&owner=g.p[s];int m=owner.nm,need=13-3*m;int target=0;
 if(!owner.ri){
  auto&cdf=dist[m][min(owner.discards,18)];int v=r.next()%65535;
  while(target<8&&v>=cdf[target])++target;
 }
 int best=100;Pool bestPool{};Player bestHand{};
 int trials=owner.ri?48:target==0?7:4;
 LOOP(j,trials){
  Player x=owner;Pool b=pool;
  int sets=max(0,4-m-target);
  if(sets>0&&(target==0?r.next()%5!=0:r.next()%3!=0))--sets;
  LOOP(i,sets)if(!b.group3(x,r))break;
  if(need-x.n>=4&&(!target||r.next()%4!=0))b.pair(x,r);
  int links=target==0?1:target<=2?2:1;
  LOOP(i,links)if(need-x.n>=2)b.link(x,r);
  while(x.n<need)b.put(x,b.ids[r.next()%b.n]);
  x.wait=waits(x);
  if(x.ri&&!x.wait)continue;
  if(x.ri&&(x.wait&(g.safe[s]|x.river))&&j<36)continue;
  if(x.ri&&(x.wait&g.safe[s]))x.perma=true;
  int cost=abs(target-(x.wait?0:shanten(x)));
  if(cost<best){best=cost;bestPool=b;bestHand=x;}
  if(!cost)break;
 }
 if(best==100)return false;
 owner=bestHand;pool=bestPool;return true;
}
bool sample(Game&g,RNG&r){
 g=start;Pool pool;pool.init();
 int order[3]={(seat+1)%4,(seat+2)%4,(seat+3)%4};
 swap(order[2],order[r.next()%3]);swap(order[1],order[r.next()%2]);
 for(int ri=1;ri>=0;--ri)for(int s:order)if(g.p[s].ri==ri&&!predictHand(g,pool,r,s))return false;
 if(pool.n!=g.tail+13)return false;
 for(int i=pool.n-1;i>0;--i)swap(pool.ids[i],pool.ids[r.next()%(i+1)]);
 LOOP(i,g.tail)g.deck[i]=pool.ids[i];
 for(int i=g.nkan+1;i<=4;i++)g.deck[126-i]=pool.ids[g.tail+i-g.nkan-1];
 g.info.ura=dora(pool.ids[pool.n-1]);return true;
}
static unsigned tailSeed;
EXPOSE(stream) unsigned stream(){return tailSeed;}
EXPOSE(compare) int compare(int actual,int rounds,unsigned seed){
 if(actual<0||actual>=nChoices||nChoices<2||rounds>16384||rounds<1)return -1;
 RNG r{seed^0xa8af32c1u};int n=0;
 for(int att=0;n<rounds&&att<max(128,rounds*32);att++){
  Game g{};if(!sample(g,r))continue;
  chooseLineup(g,r);
  int which[]={0,1,actual};
  LOOP(k,3){
   int i=which[k];
   if(k==2&&actual<2){samples[3*n+2]=samples[3*n+actual];continue;}
   Game trial=g;int before=trial.score0[seat];
   trial.finish(seat,draw,ranked[i].tile,ranked[i].ri);
   samples[3*n+k]=trial.score0[seat]-before;
  }
  ++n;
 }
 tailSeed=r.v^0xa8af32c1u;
 return n;
}
#include "branches.hpp"
