// Included inside Game when building the training arena on the CPU only.
int tracking=-1;
CachedMatch*buffer=nullptr;
void snapshot(int s,int draw,U ban,int tile,int type,bool isCall=false,bool chi=false,int a=0,int b=0){
 if(tracking!=s||!buffer)return;
 auto&c=buffer->choices[context(s)].emplace_back();
 c.x=p[s];c.info=info;c.info.ura=0;c.ban=ban;
 c.rd=rd;c.nkan=nkan;c.pot=pot;c.redraw=draw;c.tile=tile;c.type=type;c.a=a;c.b=b;c.isCall=isCall;c.chi=chi;
 SEAT(t){c.score[t]=score0[t];c.safe[t]=safe[t];c.rivers[t]=p[t].river;
 c.ri[t]=p[t].ri;c.open[t]=p[t].open;c.discards[t]=p[t].discards;c.wind[t]=p[t].wind;}
 LOOP(i,34)c.pub[i]=publicN[i];
}
bool same(int s,const CachedMatch&row,U contexts){
 tracking=-1;buffer=nullptr;
 if(kernel[s]->revision>=5)return false;
 for(U q=contexts;q;q&=q-1){
  for(const auto&c:row.choices[lsb(q)]){
   p[s]=c.x;info=c.info;dealer=c.info.dealer;rd=c.rd;nkan=c.nkan;pot=c.pot;
   SEAT(t){score0[t]=c.score[t];safe[t]=c.safe[t];p[t].river=c.rivers[t];p[t].ri=c.ri[t];
     p[t].open=c.open[t];p[t].discards=c.discards[t];p[t].wind=c.wind[t];}
   LOOP(i,34)publicN[i]=c.pub[i];
   assert(context(s)==lsb(q));
   if(c.isCall){
    auto v=considerCalls(s,c.tile,c.chi);
    if(v.type!=c.type||v.a!=c.a||v.b!=c.b)return false;
   }else{
    bool ri=false;int tile=pickTile(s,c.redraw,c.ban,ri);
    if(tile!=c.tile||ri!=bool(c.type))return false;
   }
  }
 }
 return true;
}
