// Independent read-only event walk: no play decisions, no additional matches.
// For a corrected archive it must reproduce every win. For an old archive it
// emits changed settlements, checking each is attributable to a guest pair.
#include "records.hpp"
int main(int argc,char**argv){
 if(argc!=3)return 1;
 const string dir=argv[1];ifstream hands(dir+"/hands.bin",ios::binary),wins(dir+"/wins.bin",ios::binary),ev(dir+"/events.bin",ios::binary);
 ofstream out(argv[2]); if(!hands||!wins||!ev||!out)return 2;
 out<<"hand,match,ordinal,player,seat,round,guest,tsumo,open,old_y,new_y,old_raw,new_raw,old_fu,new_fu,old_han,new_han,old_plus,new_plus,old_points,new_points\n";
 int nh=0,nw=0,changed=0;HandRow h;B acts[2048];int deck[136];init();
 while(hands.read((char*)&h,sizeof h)){
  ++nh;
  if(!h.nw)continue;
  ev.seekg(h.offset);ev.read((char*)acts,h.bytes);assert(ev&&h.bytes<=2048);
  RNG r{h.seed};r.deck(deck);
  Player p[4]{};SEAT(s){p[s].wind=27+(s+4-h.dealer)%4;LOOP(j,13)p[s].add(deck[121-s*13-j]);}
  int mode=0,tail=70,nkan=0,src=1;bool uninterrupted=true;
  for(int j=0;j<h.bytes;){
   int tag=acts[j++],s=tag>>4,t=tag&15,id=acts[j++],k=id/4;
   auto &x=p[s];
   if(t>=4&&mode!=1){
    int draw=mode==2?deck[126-nkan]:deck[--tail];x.draws++;
    if(t==8){assert(draw==id&&j==h.bytes);src=mode;break;}
    x.add(draw);
   }
   if(t==6||t==7){
    x.drop(id);++x.discards;mode=0;
    x.ip=t==7;if(x.ip){x.ri=true;x.dr=uninterrupted&&x.discards==1;}
    continue;
   }
   if(t==KAKAN&&j==h.bytes){src=3;break;}
   uninterrupted=false;SEAT(a)p[a].ip=false;
   if(t<=MINKAN){
    int l=k;
    if(t<=PON){int a=acts[j++],b=acts[j++];x.drop(a,true);x.drop(b,true);l=min({k,a/4,b/4});}
    else{LOOP(i,4)if(i!=id%4)x.drop(k*4+i,true);}
    x.fixed[k]|=1<<(id%4);if((x.hand[k]|x.fixed[k])==15)x.four|=bit(k);
    x.m[x.nm++]={l,t,-1,id,{}};++x.open;
   }else if(t==ANKAN){
    LOOP(a,4)x.drop(k*4+a,true);
    x.m[x.nm++]={k,t,-1,-1,{}};
   }else{
    assert(t==KAKAN);x.drop(id,true);
    int n=0;LOOP(a,x.nm)if(x.m[a].kind==k&&x.m[a].type==PON){x.m[a].type=KAKAN;++n;}assert(n==1);
   }
   if(t>=MINKAN){mode=2;++nkan;}else mode=1;
  }
  assert(nkan==h.kan);
  Info info{27+h.round/4,h.dealer,h.left,dora(h.indicator),dora(h.under),uninterrupted};
  LOOP(j,h.nw){
   WinRow w;if(!wins.read((char*)&w,sizeof w))return 3;
   ++nw;int s=w.seat;auto &x=p[s];assert(w.hand==nh-1);
   assert((src%2==0)==(w.from==255));
   Score a=score(x,w.tile,src,info);
   assert(a.base&&a.yak==w.yak&&a.om==w.om&&a.ak==w.ak&&a.ur==w.ur);
   if(a.y==w.y&&a.raw==w.raw&&a.fu==w.fu&&a.han==w.han&&a.plus==w.plus&&a.base==w.base)continue;
   int guest=-1;for(int k=27;k<=30;k++)if(x.cnt(k)+(k==w.tile/4)==2&&k!=x.wind&&k!=info.round)guest=k;
   if(guest<0){
    cerr<<"unexplained discrepancy at "<<nh<<" y:"<<w.y<<" to "<<a.y<<" fu:"<<(int)w.fu<<" to "<<a.fu<<" han:"<<(int)w.han<<" to "<<a.han<<endl;return 4;
   }
   int b=a.base;auto ceil100=[](int n){return (n+99)/100*100;};
   int point=w.from==255?(s==h.dealer?3*ceil100(2*b):ceil100(2*b)+2*ceil100(b)):ceil100((s==h.dealer?6:4)*b);
   ++changed;
   out<<nh<<','<<h.match+1<<','<<(int)h.num<<','<<(int)h.ids[s]<<','<<x.wind-26<<','<<info.round-26<<','<<guest-26<<','<<(w.from==255)<<','<<(int)w.opened<<','<<w.y<<','<<a.y<<','<<(int)w.raw<<','<<a.raw<<','<<(int)w.fu<<','<<a.fu<<','<<(int)w.han<<','<<a.han<<','<<(int)w.plus<<','<<a.plus<<','<<w.points<<','<<point<<'\n';
  }
 }
 cout<<nh<<" hands, "<<nw<<" winners, "<<changed<<" changed."<<endl;
}
