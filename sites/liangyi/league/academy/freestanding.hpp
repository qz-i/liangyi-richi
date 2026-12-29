// The web engine needs no virtual file system, imports or C++ runtime.
// Fixed storage is sufficient for the exact same shanten table as common.hpp.
using uint64_t=unsigned long long;
using uint32_t=unsigned;
using int32_t=int;
using uint16_t=unsigned short;
using uint8_t=unsigned char;
using word=__SIZE_TYPE__;
#define assert(cond) do { if(!(cond)) __builtin_trap(); } while(0)
extern "C" void* memset(void *p,int v,word n){auto a=(unsigned char*)p;while(n--)*a++=v;return p;}
extern "C" void* memcpy(void *p,const void* q,word n){auto a=(unsigned char*)p;auto b=(const unsigned char*)q;while(n--)*a++=*b++;return p;}
extern "C" void* memmove(void* p,const void* q,word n){auto a=(unsigned char*)p;auto b=(const unsigned char*)q;if(a<b)return memcpy(p,q,n);while(n--){a[n]=b[n];}return p;}
template<typename T>T min(T a,T b){return a<b?a:b;}
template<typename T>T max(T a,T b){return a>b?a:b;}
template<typename T>void swap(T&a,T&b){auto tmp=a;a=b;b=tmp;}
int abs(int a){return a<0?-a:a;}
double fabs(double a){return a<0?-a:a;}
template<typename T,typename V>void fill(T*a,T*b,V v){while(a!=b)*a++=v;}
template<typename T>void iota(T*a,T*b,T v){while(a!=b)*a++=v++;}
template<typename T>T* find(T*a,T*b,T v){while(a!=b&&*a!=v)++a;return a;}
template<typename T>T* max_element(T*a,T*b){T *best=a;while(++a!=b)if(*a>*best)best=a;return best;}
struct triple{int a,b,c;};
int min(triple t){return min(t.a,min(t.b,t.c));}
struct tuple4{
 int a,b,c,d;
 bool operator>(const tuple4&t)const{return a!=t.a?a>t.a:b!=t.b?b>t.b:c!=t.c?c>t.c:d>t.d;}
};
tuple4 make_tuple(int a,int b,int c,int d){return {a,b,c,d};}
struct Form{
 signed char data[10];
 void fill(int v){for(auto& x:data)x=v;}
 signed char&operator[](int i){return data[i];}
 signed char operator[](int i)const{return data[i];}
};
struct FormPool{
 int n=0;Form list[2048];
 Form&operator[](int i){return list[i];}
 int size()const{return n;}
 void push_back(const Form&f){list[n++]=f;}
}forms;
struct FormMap{
 struct Node{int second;Form value;bool occupied;} slots[4096];
 struct Pair{Node*node;bool added;};
 Pair emplace(const Form&f,int i){
  unsigned h=2166136261u;
  for(auto v:f.data)h=(h^unsigned(v))*16777619u;
  for(;;++h){auto &s=slots[h&4095];
   if(!s.occupied){s={i,f,true};return {&s,true};}
   bool same=true;for(int j=0;j<10;j++)if(f[j]!=s.value[j]){same=false;break;}
   if(same)return {&s,false};
  }
 }
}dicts;
