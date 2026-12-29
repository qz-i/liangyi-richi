#include "records.hpp"
Weight bank[256];
istream& operator>>(istream&in,Weight&z){return in>>z.id>>z.noise>>z.pair>>z.near>>z.gap>>z.center>>z.honor>>z.dora>>z.defense>>z.call>>z.riichi>>z.kan>>z.mirror>>z.advance>>z.outs>>z.smart;}
int main(int argc,char**argv){
 if(argc<3)return 1;init();Weight z;ifstream file(argv[1]);while(file>>z)bank[z.id]=z;
 Game g{};int mode=atoi(argv[2]);
 if(mode==0){
  int count;u32 prefix;int ids[4];
  while(cin>>prefix>>count>>ids[0]>>ids[1]>>ids[2]>>ids[3]){
   double pts=0,pt=0,sq=0,r=0;int first=0;
   LOOP(j,count){
    int s=j%4;SEAT(k)g.w[(s+k)%4]=bank[ids[k]];
    auto m=g.play(j,prefix+j*0x9e3779b9u,j/4%4,nullptr);
    pts+=m.end[s]-25000;pt+=m.pt[s];sq+=pow(m.end[s]-25000,2);r+=m.rank[s];first+=m.rank[s]==1;
   }
   cout<<setprecision(12)<<pts<<" "<<pt<<" "<<r/count<<" "<<first<<" "<<sq<<endl;
  }return 0;
 }
 Writer wr(argv[3]);int count=0,combo=0;RNG scheduler{24012026u};
 for(int a=1;a<=21;a++)for(int b=a+1;b<=22;b++)for(int c=b+1;c<=23;c++)for(int d=c+1;d<=24;d++){
   int ids[]={a,b,c,d};combo++;int offset=scheduler.next()%4;
   for(int k=3;k>=1;k--)swap(ids[k],ids[scheduler.next()%(k+1)]);
   LOOP(j,10){
    if(count>=mode)goto done;
    SEAT(s){g.w[s]=bank[ids[(s+j)%4]];if(!g.w[s].id)return 9;}
    g.play(count++,scheduler.next(),(offset+j/4)%4,&wr);
   }
   if(combo%250==0)cerr<<combo<<" "<<count<<" "<<wr.index<<" "<<(clock()*1./CLOCKS_PER_SEC)<<"s"<<endl;
 }
 done:cerr<<"done "<<combo<<" "<<count<<" "<<wr.index<<" "<<clock()*1./CLOCKS_PER_SEC<<"s"<<endl;
}
