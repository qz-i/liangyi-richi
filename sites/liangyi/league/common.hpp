#pragma once
#include <bits/stdc++.h>
using namespace std;
using U=uint64_t;using u32=uint32_t;using I=int32_t;using B=uint8_t;
#define LOOP(k,n) for(int k=0;k<int(n);++k)
#define SEAT(s) LOOP(s,4)
constexpr U bit(int k){return U(1)<<k;}
int countb(U v){return __builtin_popcountll(v);}
int lsb(U v){return __builtin_ctzll(v);}
constexpr bool outside(int k){return k>=27||k%9==0||k%9==8;}
constexpr bool red(int t){return t==16||t==52||t==88;}
int dora(int t){int k=t/4;return k<27?(k%9==8?k-8:k+1):k==30?27:k==33?31:k+1;}
int mirror(int k){static int h[]={29,30,27,28,31,33,32};return k<27?k+8-2*(k%9):h[k-27];}
constexpr int pow5[]={1,5,25,125,625,3125,15625,78125,390625,1953125};
constexpr int orphs[]={0,8,9,17,18,26,27,28,29,30,31,32,33};
U ORPH=0, GREEN=bit(19)|bit(20)|bit(21)|bit(23)|bit(25)|bit(32);
struct RNG {
 u32 v;
 u32 next(){u32 w=(v+=0x6D2B79F5u);w=(w^(w>>15))*(w|1u);w^=w+(w^(w>>7))*(w|61u);return w^(w>>14);}
 double r(){return next()*(1./4294967296.);}
 void deck(int *a){iota(a,a+136,0);for(int i=135;i>0;--i){u32 n=i+1,lim=(uint64_t(1)<<32)%n,w=next();while(lim&&w>=0u-lim)w=next();swap(a[i],a[w%n]);}}
};
struct Weight{int id;double noise,pair,near,gap,center,honor,dora,defense,call,riichi,kan,mirror,advance=0,outs=0,smart=0;};
enum Y {RI,DOUBLE_RI,IP,TUMO,RIN,LASTDRAW,ROBKAN,LASTRON,LY,TAN,HONROU,HONITSU,CHINITSU,PIN,IPPEI,RYAN,SELF,ROUND,HAKU,HATSU,CHUN,TOI,SANAN,SHOSAN,THREESEQ,THREETRIP,STRAIGHT,CHANTA,JUNCHAN,CHIITOI,TENHOU,CHIIHOU,TSUISO,CHINROU,RYUISO,CHUUREN,PURE9,SUAN,SUANTANKI,SANKAN,SUUKAN,DAISAN,SHOSHI,DAISHI,KOKU,KOKU13,OMOTE,AKA,URA,OPENPIN,OPENIP,PLUS1,PLUS2,KAZOE,FOURPAIR};
struct Score{U y=0;int han=0,fu=0,raw=0,plus=0,base=0,yak=0,wait=0,om=0,ak=0,ur=0;};
enum W{TANKI,SHANPON,RYANMEN,KANCHAN,PENCHAN,KOKUW,KOKU13W};
enum M{CHI=1,PON=2,MINKAN=3,ANKAN=4,KAKAN=5};
struct Meld{int kind,type,from,called;int tiles[4];};
struct Player{
 int id,wind,n,discards,draws,nm,open,paod,paow;
 bool ri,dr,ip,temp,perma;
 B hand[34],fixed[34];int codes[4];
 U kinds,odd,four,river,wait;
 Meld m[4];
 bool value(int k,int round){return k>=31||k==wind||k==round;}
 void add(int t){
  int k=t>>2;B b=1<<(t&3);assert(!(hand[k]&b));hand[k]|=b;++n;
  codes[k/9]+=pow5[k%9];kinds|=bit(k);odd^=bit(k);
  if((hand[k]|fixed[k])==15)four|=bit(k);
 }
 void drop(int t,bool fix=false){
  int k=t>>2;B b=1<<(t&3);assert(hand[k]&b);hand[k]^=b;--n;
  if(fix)fixed[k]|=b;else four&=~bit(k);
  codes[k/9]-=pow5[k%9];if(!hand[k])kinds&=~bit(k);odd^=bit(k);
 }
 int first(int k)const{int mask=hand[k];if(red(4*k)&&(mask&14))mask&=14;return k*4+lsb(mask);}
 int cnt(int k)const{return __builtin_popcount(hand[k]);}
};
struct Part{uint16_t plus0,plus1; B type;short shape;};
Part S[1953125],H[78125]; // type 0: only sets, 1: sets plus pair, 9: incomplete
// Shape DP records, for each number of sets and head flag, the largest
// achievable number of nonoverlapping unfinished groups, including pairs.
using Form=array<signed char,10>;
vector<Form> forms;
map<Form,int> dicts;
int mergeTab[2048][2048],valueTab[2048][5];
int intern(const Form &f){auto [it,inserted]=dicts.emplace(f,forms.size());if(inserted){assert(forms.size()<2048);forms.push_back(f);LOOP(m,5){int best=-1;LOOP(j,10)if(f[j]>=0 && j/2+m<=4) best=max(best,2*(m+j/2)+(j%2)+min(int(f[j]),4-m-j/2));valueTab[it->second][m]=8-best;}}return it->second;}
int combine(int a,int b){
 if(!a)return b;if(!b)return a;int &res=mergeTab[a][b];if(res)return res;
 auto A=forms[a],D=forms[b];Form C;C.fill(-1);
 LOOP(i,10)if(A[i]>=0)LOOP(j,10-i)if(D[j]>=0&&!(i&j&1))
 C[i+j]=max<int>(C[i+j],min(4-(i+j)/2,A[i]+D[j]));
 return res=mergeTab[b][a]=intern(C);
}
void prepare(Part *T,int n){
 LOOP(u,pow5[n]){
  int v=u,k=0,sum=0,c[9]={};LOOP(i,n){c[i]=v%5;v/=5;sum+=c[i];}
  Part &x=T[u];x.type=9;
  if(!u){x.type=0;Form f;f.fill(-1);f[0]=0;x.shape=intern(f);continue;}
  if(sum>14)continue;while(!c[k])k++;
  int a=pow5[k];Form f=forms[T[u-a].shape];
  auto join=[&](int prev,int off){
   auto &g=forms[T[prev].shape];
   for(int j=0;j+off<10;j++)if(g[j]>=0){
    if(off==1&&(j&1))continue;
    f[j+off]=max<int>(f[j+off],min(4-(j+off)/2,g[j]+(off==0)));
   }
   if(off==1&&T[prev].type==0)x.type=1;
   if(off==2&&T[prev].type<9)x.type=T[prev].type;
  };
  if(c[k]>=2){join(u-2*a,0);join(u-2*a,1);}
  if(c[k]>=3)join(u-3*a,2);
  if(n==9){
   if(k<8&&c[k+1])join(u-6*a,0);
   if(k<7&&c[k+2]){join(u-26*a,0);if(c[k+1])join(u-31*a,2);}
  }
  x.shape=intern(f);
  if(x.type<9)LOOP(i,n)if(c[i]){
    Part &s=T[u-pow5[i]];if(x.type==0)s.plus0|=1<<i;else s.plus1|=1<<i;
  }
 }
}
void init(){for(int k:orphs)ORPH|=bit(k);prepare(S,9);prepare(H,7);}
inline U waits(const Player &p){
 const Part* a[4]={S+p.codes[0],S+p.codes[1],S+p.codes[2],H+p.codes[3]};
 int total=a[0]->type+a[1]->type+a[2]->type+a[3]->type;U w=0;
 if(total<=10)SEAT(i){int rem=total-a[i]->type;if(rem<=1)w|=U(rem?a[i]->plus0:a[i]->plus1)<<(9*i);}
 if(!p.nm){
  if(countb(p.odd)==1)w|=p.odd;
  if(!(p.kinds&~ORPH)){
   int c=countb(p.kinds);if(c==13)w|=ORPH;
   if(c==12)w|=ORPH&~p.kinds;
  }
 }
 return w&~p.four;
}
inline int shanten(const Player &p){
 int x=combine(combine(S[p.codes[0]].shape,S[p.codes[1]].shape),combine(S[p.codes[2]].shape,H[p.codes[3]].shape));
 int st=valueTab[x][p.nm];
 if(!p.nm){int c=countb(p.kinds&ORPH);st=min({st,6-(p.n-countb(p.odd))/2,13-c-int(bool(p.kinds&ORPH&~p.odd))});}
 return st;
}
template<class F> bool visit(int* c,int pair,int* groups,int n,int st,F &func){
 while(st<34&&!c[st])++st;
 if(st==34)return func(pair,groups,n);
 if(c[st]>=3){
  c[st]-=3;groups[n]=st+34;bool stop=visit(c,pair,groups,n+1,st,func);c[st]+=3;if(stop)return true;
 }
 if(st<27&&st%9<=6&&c[st+1]&&c[st+2]){
  --c[st];--c[st+1];--c[st+2];groups[n]=st;
  bool stop=visit(c,pair,groups,n+1,st,func);++c[st];++c[st+1];++c[st+2];if(stop)return true;
 }
 return false;
}
template<class F>bool split(int*c,F func){
 int g[4];LOOP(k,34)if(c[k]>=2){c[k]-=2;bool done=visit(c,k,g,0,0,func);c[k]+=2;if(done)return true;}return false;
}
