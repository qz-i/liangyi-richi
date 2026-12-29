// One sequential pass over a completed round of 10,626 groups. Everything
// reported is additive, except streak.max and the sparse percentile histograms.
#include "records.hpp"
#include <zlib.h>
using L=long long;
#define METRICS(name,...) struct name { L __VA_ARGS__; static constexpr auto titles=#__VA_ARGS__; };
METRICS(Overview,hands,wins,exhaustive,single,duo,triple,ron,tsumo,natural,kazoe,points,turn,omote,aka,ura,plus,kan,table4,own4,own3,own3won,own4won,kan2,kan3,kan4,oneplus,twoplus,riDecl,ri,open,starts,repeat,anyRi,allRi,rareSeats,seenThree,seenThreePin,seenSix,seenFour)
METRICS(Profile,hands,won,dealt,paid,points,tsumo,turn,exhaustive,open,ri,decl,rin,rix,exReady,openWon,openDeal,openEx,callturn,didKan,riDeal,riEx,riTsumo,riIppatsu,riUraHit,riUra,riTurn,lead,chased,leadChased,furiten,faces,unseen,live,wallri,deadwait,riWon,riPoints,riIncome,riCost,miss,missri,noYaku,openAtDeal,delta,inc,cost,starts,dealer,repeat,dealerWon,dealerNet,hitDealer,hitLoss,natural,kazoe,six,four,wturnSq,riCountOther,ronOther)
METRICS(MatchAgg,matches,pt120,end120,rank12,first12,second12,third12,fourth12,neg,groups,champ12)
METRICS(Role,n,points,tsumo,open,ri,turn,fu,han,raw,plus,loss,payChanged,oneLess,uniqueRole,onlyRole,akHits,omHits,urHits,dealers,low,mangan,kazoe)
METRICS(Cross,n,points,open,tsumo,turn)
METRICS(Dist,n,points,tsumo,open,ri,turn,plus,fu,han)
METRICS(Bonus,n,increased,delta,points,toMangan,toKazoe)
METRICS(Combo,net0,net1,net2,net3,pt0,pt1,pt2,pt3,champ0,champ1,champ2,champ3)
METRICS(Hist,id,mode,value,n)
METRICS(Curve,hand,counts)
METRICS(Drop,loss,payChanged)
METRICS(Join,turn,points,cnt,raw,closed,tsumo)
#pragma pack(push,1)
struct Rare{u32 hand,match,numWins,seed,handseed;U mask;int points;B num,seat,id0,id1,id2,id3,first,fu,han,yak,tile;};
#pragma pack(pop)
static_assert(sizeof(Rare)==43);
constexpr int C=55;
constexpr U sixMask=bit(RI)|bit(TUMO)|bit(HONITSU)|bit(PIN)|bit(CHANTA)|bit(RYAN),triple=bit(HONITSU)|bit(CHANTA)|bit(RYAN);
Overview total[1]{};
Profile player[24]{};
MatchAgg results[24]{};
Role roles[C]{},specific[C*24]{},opponents[C*4]{};
Dist rivals[4]{};
Cross pairings[C*C]{},withFu[C*20]{};
Dist fu[200]{},raw[200]{},han[100]{},allHan[100]{},turns[80]{},waitType[7]{},doras[64]{},limits[12]{},style[3]{},kans[5]{},fuHan[20*64]{},discard[80]{},payment[4096]{},dealerLimit[24]{},multiplier[12]{},selfKan[5]{},seatWinds[4]{},callRound[4]{},riTurn[80]{},bonusHits[6]{},riChoice[6]{},ura_byri[16]{},singleWait[8]{};
Dist offered[8]{},wonByOpp[8*4]{},byRound[8]{},riWhole[6]{},winsAfterRi[80]{};
Bonus extra[7]{};
Combo groups[10626]{};
Curve streak[24]{};
Join handPairs[36]{};
unordered_map<long long,L> bankHist;
string root,stem;
gzFile rare;
L oldHands=0,oldWins=0;
int roundIndex=0;
array<HandRow,181> buf;
array<array<WinRow,3>,181> victories;
const int baseHan[30]={1,2,1,1,1,1,1,1,4,1,3,3,6,1,1,4,1,1,1,1,1,2,2,2,2,3,2,2,3,2};
const int reduction[30]={0,0,0,0,0,0,0,0,1,0,0,1,1,0,0,1,0,0,0,0,0,0,0,0,1,0,1,1,1,0};
inline int base(int h,int f,bool bonus=true){
 int p=bonus&&h>=4?int(f>=70)+int(f>=100):0;
 int x=h+2+p;return x>=15?8000:x>=13?6000:x>=10?4000:x>=8?3000:x==7?2000:min(2000,f<<x);
}
inline int money(int b,bool d,bool self){
 auto up=[](int k){return (k+99)/100*100;};
 return self?(d?up(2*b)*3:up(2*b)+up(b)*2):up((d?6:4)*b);
}
inline int limit(const WinRow&w){return w.yak>=2?7:w.yak==1?6:w.base>=8000?5:w.base>=6000?4:w.base>=4000?3:w.base>=3000?2:w.base>=2000?1:0;}
inline void put(Dist &d,const WinRow &w,bool ri){
 d.n++;d.points+=w.points;d.tsumo+=w.from==255;d.open+=w.opened;d.ri+=ri;d.turn+=w.turn;d.plus+=w.plus;d.fu+=w.fu;d.han+=w.han;
}
inline void together(Cross &a,const WinRow&w){a.n++;a.points+=w.points;a.tsumo+=w.from==255;a.open+=w.opened;a.turn+=w.turn;}
inline int minusRole(int j,const WinRow&w,bool dealer,bool self,bool one=false){
 int h=w.han,f=w.fu,b=0;
 if(j<30){
  int take=one?1:baseHan[j]-w.opened*reduction[j];
  if(j==PIN&&self)f=(w.raw+2+9)/10*10;
  b=base(h-take,f);
  if((w.y&((U(1)<<30)-1))==bit(j)&&h-take<=w.om+w.ak+w.ur)b=0;
 }else if(j<46)b=(w.yak-((j==SUUKAN||j==DAISHI)?2:1))*8000;
 else if(j<49)b=base(h-(j==OMOTE?w.om:j==AKA?w.ak:w.ur),f);
 else if(j==OPENPIN||j==OPENIP)b=base(h,f-10);
 else if(j==PLUS1||j==PLUS2)b=base(h,f,false);
 else if(j==KAZOE)b=6000;
 return w.points-money(b,dealer,self);
}
inline void addRole(Role&a,const WinRow&w,int j,bool ri,bool d,int loss,int one,int lim){
 a.n++;a.points+=w.points;a.tsumo+=w.from==255;a.open+=w.opened;a.ri+=ri;a.turn+=w.turn;a.fu+=w.fu;a.raw+=w.raw;
 a.han+=w.han;a.plus+=w.plus;a.loss+=loss;a.payChanged+=loss>0;a.oneLess+=one;
 if(j<30)a.onlyRole+=(w.y&((U(1)<<30)-1))==bit(j);
 if(j>=30&&j<46)a.onlyRole+=w.yak==(j==SUUKAN||j==DAISHI?2:1);
 a.uniqueRole+=(w.y==bit(j));a.akHits+=w.ak>0;a.omHits+=w.om>0;a.urHits+=w.ur>0;
 a.dealers+=d;a.low+=lim==0;a.mangan+=lim>=1;a.kazoe+=lim==5;
}
inline void bonus(int i,const WinRow&w,int b,bool d,bool s){
 auto &a=extra[i];int l=w.points-money(b,d,s);a.n++;a.points+=w.points;a.delta+=l;a.increased+=l>0;a.toMangan+=w.base>=2000&&b<2000;a.toKazoe+=w.base>=8000&&b<8000;
}
inline void processHand(const HandRow&h,const WinRow*ws,const MatchRow&m){
 auto &o=total[0];o.hands++;o.exhaustive+=!h.nw;o.single+=h.nw==1;o.duo+=h.nw==2;o.triple+=h.nw==3;
 o.kan+=h.kan;o.table4+=h.kan==4;o.kan2+=h.kan==2;o.kan3+=h.kan==3;o.kan4+=h.kan==4;
 o.starts+=!h.continues;o.repeat+=h.repeat;
 int nrich=0,sv=0;
 SEAT(s){
  auto &r=h.s[s];auto id=h.ids[s]-1;auto &a=player[id];
  a.hands++;a.won+=r.won;a.dealt+=r.dealt;a.exhaustive+=!h.nw;a.open+=r.open;a.ri+=!!r.ri;a.decl+=r.decl;
  o.riDecl+=r.decl;o.ri+=!!r.ri;o.open+=r.open;
  nrich+=!!r.ri;sv+=id/3+1;
  a.exReady+=!h.nw&&r.ready;a.didKan+=r.kan>0;a.callturn+=r.firstcall;
  if(r.open){a.openWon+=r.won;a.openDeal+=r.dealt;a.openEx+=!h.nw;a.openAtDeal+=r.dealt;}
  if(r.ri){
   a.riDeal+=r.dealt;a.riEx+=!h.nw;a.riTurn+=r.ri;a.lead+=r.order==1;a.chased+=r.chased;a.leadChased+=r.order==1&&r.chased;
   a.furiten+=r.furiten;a.faces+=r.faces;a.unseen+=r.unseen;a.live+=r.live;a.wallri+=r.wallri;a.deadwait+=r.deadwait;
   a.riIncome+=max(r.delta,0);a.riCost+=max(-r.delta,0);a.riWon+=r.won;
   auto &b=riTurn[r.ri];++b.n;b.points+=r.delta;b.tsumo+=r.won&&h.from==255;b.open+=r.dealt;b.ri+=r.won;b.turn+=r.wallri;b.fu+=r.live;b.han+=r.unseen;b.plus+=!h.nw;
  }
  a.delta+=r.delta;a.inc+=max(r.delta,0);a.cost+=max(-r.delta,0);
  a.miss+=r.miss;a.missri+=r.missri;a.noYaku+=r.noYaku;
  if(s==h.dealer){
   a.starts+=!h.continues;a.dealer++;a.repeat+=h.repeat;a.dealerWon+=r.won;a.dealerNet+=r.delta;
   if(h.from==255&&!r.won){a.hitDealer++;a.hitLoss-=r.delta;}
   streak[id].hand=max(streak[id].hand,L(h.continues));
  }
  o.own3+=r.kan==3;o.own4+=r.kan==4;o.own3won+=r.kan==3&&r.won;o.own4won+=r.kan==4&&r.won;
  auto &k=selfKan[r.kan];k.n++;k.ri+=r.won;k.open+=r.open;k.points+=r.delta;k.tsumo+=h.from==255&&r.won;k.turn+=r.dealt;k.plus+=!h.nw;
 }
 o.anyRi+=nrich>0;o.allRi+=nrich==4;
 auto &rr=riWhole[nrich];rr.n++;rr.ri+=h.nw;rr.tsumo+=h.from==255;rr.open+=!h.nw;rr.fu+=h.left;rr.plus+=h.nw>=2;
 LOOP(q,h.nw){
  auto &w=ws[q];auto &r=h.s[w.seat];bool draw=w.from==255,d=w.seat==h.dealer,ri=!!r.ri;
  int id=h.ids[w.seat]-1,tier=id/3,other=sv-(tier+1),env=(other<9?0:other<15?1:other<21?2:3);
  auto &a=player[id];int value=w.points,l=limit(w);
  o.wins++;o.ron+=!draw;o.tsumo+=draw;o.natural+=w.yak>0;o.kazoe+=!!(w.y&bit(KAZOE));o.points+=value;o.turn+=w.turn;
  o.omote+=w.om;o.aka+=w.ak;o.ura+=w.ur;o.plus+=w.plus;o.oneplus+=!!(w.y&bit(PLUS1));o.twoplus+=!!(w.y&bit(PLUS2));
  o.seenThree+=(w.y&triple)==triple;o.seenThreePin+=(w.y&(triple|bit(PIN)))==(triple|bit(PIN));
  if((w.y&sixMask)==sixMask){o.seenSix++;a.six++;}
  if(w.y&bit(SUUKAN)){a.four++;o.seenFour++;}
  a.points+=value;a.tsumo+=draw;a.turn+=w.turn;a.wturnSq+=int(w.turn)*int(w.turn);a.natural+=!!w.yak;a.kazoe+=l==5;
  if(!draw)player[h.ids[w.from]-1].paid+=value;
  if(ri){
   a.riTsumo+=draw;a.riIppatsu+=!!(w.y&bit(IP));a.riUraHit+=w.ur>0;a.riUra+=w.ur;a.riPoints+=value;
   put(ura_byri[w.ur],w,ri);
   put(winsAfterRi[max(0,int(w.turn)-int(r.ri))],w,ri);
  }
  assert(w.turn<80&&w.points==money(w.base,d,draw)&&w.points%100==0&&w.points<409600&&w.han<64&&w.fu<200&&w.raw<200&&w.ur<16);
  put(rivals[env],w,ri);put(wonByOpp[tier*4+env],w,ri);put(offered[tier],w,ri);put(byRound[h.round],w,ri);
  put(payment[value/100],w,ri);put(turns[w.turn],w,ri);put(limits[l],w,ri);put(kans[w.kans],w,ri);
  put(waitType[w.wait],w,ri);put(style[ri?0:w.opened?2:1],w,ri);
  put(dealerLimit[int(d)*12+l],w,ri);put(multiplier[w.yak],w,ri);put(seatWinds[(w.seat-h.dealer+4)%4],w,ri);
  put(riChoice[nrich],w,ri);
  if(!w.yak){
   put(fu[w.fu],w,ri);put(raw[w.raw],w,ri);put(han[w.han],w,ri);put(allHan[w.han+2+w.plus],w,ri);
   put(fuHan[(w.fu==25?1:w.fu/10)*64+w.han],w,ri);put(doras[w.om+w.ak+w.ur],w,ri);
  }
  for(U m=w.y;m;m&=m-1){
   int j=lsb(m);int lost=minusRole(j,w,d,draw),once=j==LY||j==HONROU||j==RYAN||j==THREETRIP?minusRole(j,w,d,draw,true):0;
   addRole(roles[j],w,j,ri,d,lost,once,l);addRole(specific[j*24+id],w,j,ri,d,lost,once,l);addRole(opponents[j*4+env],w,j,ri,d,lost,once,l);
   for(U y=m;y;y&=y-1)together(pairings[j*C+lsb(y)],w);
   if(!w.yak)together(withFu[j*20+(w.fu==25?1:w.fu/10)],w);
  }
  bool pin=w.y&bit(OPENPIN),ip=w.y&bit(OPENIP);
  if(pin||ip){
   int b=base(w.han,w.fu-10);if(pin)bonus(0,w,b,d,draw);if(ip)bonus(1,w,b,d,draw);
   int all=base(w.han,w.fu-(pin+ip)*10);if(pin&&ip)bonus(2,w,all,d,draw);bonus(3,w,all,d,draw);
  }
  if(w.y&(bit(PLUS1)|bit(PLUS2))){int b=base(w.han,w.fu,false);bonus(w.plus==1?4:5,w,b,d,draw);bonus(6,w,b,d,draw);}
  if(w.yak||(w.y&(bit(KAZOE)|bit(LY)))||(w.y&triple)==triple){
   Rare rareWin={u32(oldHands+o.hands),m.match+1,u32(oldWins+o.wins),m.seed,h.seed,w.y,w.points,h.num,w.seat,m.ids[0],m.ids[1],m.ids[2],m.ids[3],m.first,w.fu,w.han,w.yak,w.tile};
   if(gzwrite(rare,&rareWin,sizeof rareWin)!=sizeof rareWin)throw runtime_error("rare index");o.rareSeats++;
  }
 }
}
void processMatch(const MatchRow&m){
 int id[4];SEAT(s)id[s]=m.ids[s]-1;
 int ordered[4]={0,1,2,3};sort(ordered,ordered+4,[&](int s,int t){return id[s]<id[t];});
 int g=(m.match%106260)/10;static L block[4]={};auto &a=groups[g];
 L *net[4]={&a.net0,&a.net1,&a.net2,&a.net3},*pts[4]={&a.pt0,&a.pt1,&a.pt2,&a.pt3};
 L *ch[4]={&a.champ0,&a.champ1,&a.champ2,&a.champ3};L bank=0,pt=0;
 SEAT(j){
  int s=ordered[j],i=id[s];auto &r=results[i];int higher=0,tie=0;
  SEAT(q){higher+=m.end[q]>m.end[s];tie+=m.end[q]==m.end[s];}
  L end120=llround((m.end[s]-25000)*120),p120=llround(m.pt[s]*120);
  bank+=end120;pt+=p120;r.matches++;r.pt120+=p120;r.end120+=end120;r.rank12+=llround(m.rank[s]*12);r.neg+=m.end[s]<0;
  L *place[4]={&r.first12,&r.second12,&r.third12,&r.fourth12};
  for(int k=higher;k<higher+tie;k++)*place[k]+=12/tie;
  *net[j]+=end120;*pts[j]+=p120;block[j]+=end120;
  bankHist[(L(i)<<32)|u32(p120)]++;
  bankHist[(L(i+24)<<32)|u32(end120)]++;
 }
 if(bank||pt)throw runtime_error("nonzero ledger");
 if(m.match%10==9){
  L top=*max_element(block,block+4),n=count(block,block+4,top);
  SEAT(j){auto &r=results[id[ordered[j]]];r.groups++;if(block[j]==top){r.champ12+=12/n;*ch[j]+=12/n;}block[j]=0;}
 }
}
template<class T>void writeArray(gzFile f,string tab,T *data,size_t count){
 string cols=T::titles;cols.erase(remove(cols.begin(),cols.end(),' '),cols.end());
 if(std::count(cols.begin(),cols.end(),',')+1!=int(sizeof(T)/sizeof(L)))throw runtime_error("column mismatch");
 string header=tab+" "+to_string(count)+" "+cols+"\n";auto length=count*sizeof(T);
 if(gzwrite(f,header.data(),header.size())!=int(header.size())||gzwrite(f,data,length)!=int(length))throw runtime_error("summary write");
}
#define SAVE(v) writeArray(pack,#v,v,sizeof(v)/sizeof(*v))
int main(int argc,char**argv){
 if(argc!=6)return 1;
 auto file=fopen(argv[1],"rb");if(!file)throw runtime_error("missing cycle file");
 stem=argv[2];oldHands=stoull(argv[3]);oldWins=stoull(argv[4]);roundIndex=stoi(argv[5]);
 rare=gzopen((stem+".rare.tmp").c_str(),"wb3");if(!rare)throw runtime_error("rare file");
 int mcount=0;
 while(true){
  int n=0;
  while(true){
   auto &h=buf[n];size_t sz=fread(&h,1,sizeof h,file);
   if(sz==0&&!n)goto endCycle;
   if(sz!=sizeof h||h.nw>3||h.match!=(roundIndex-1)*106260u+mcount||h.num!=n+1||h.round>7)throw runtime_error("invalid hand "+to_string(mcount));
   if(fread(victories[n].data(),sizeof(WinRow),h.nw,file)!=h.nw)throw runtime_error("wins");
   n++;if(h.round==7&&!h.repeat)break;if(n>=181)throw runtime_error("overflow");
  }
  MatchRow m;
  if(fread(&m,sizeof m,1,file)!=1||m.hands!=n||m.match!=buf[0].match||m.seed!=buf[0].seed)throw runtime_error("match");
  LOOP(j,n)processHand(buf[j],victories[j].data(),m);processMatch(m);mcount++;
 }
 endCycle:
 fclose(file);
 if(mcount!=106260||total[0].starts!=mcount*8LL)throw runtime_error("incomplete round");
 vector<Hist> hist;hist.reserve(bankHist.size());for(auto &q:bankHist)hist.push_back({(q.first>>32)%24,(q.first>>32)/24,int32_t(q.first),q.second});
 sort(hist.begin(),hist.end(),[](auto &a,auto &b){return tie(a.id,a.mode,a.value)<tie(b.id,b.mode,b.value);});
 gzFile pack=gzopen((stem+".agg.tmp").c_str(),"wb3");
 if(!pack)throw runtime_error("aggregate file");
 SAVE(total);SAVE(player);SAVE(results);SAVE(roles);SAVE(specific);SAVE(opponents);SAVE(rivals);SAVE(pairings);SAVE(withFu);SAVE(fu);SAVE(raw);SAVE(han);SAVE(allHan);SAVE(turns);SAVE(waitType);SAVE(doras);SAVE(limits);SAVE(style);SAVE(kans);SAVE(fuHan);SAVE(payment);SAVE(dealerLimit);SAVE(multiplier);SAVE(selfKan);SAVE(seatWinds);SAVE(riTurn);SAVE(ura_byri);SAVE(offered);SAVE(wonByOpp);SAVE(byRound);SAVE(riWhole);SAVE(winsAfterRi);SAVE(riChoice);SAVE(extra);SAVE(groups);SAVE(streak);writeArray(pack,"hist",hist.data(),hist.size());
 if(gzclose(pack)!=Z_OK||gzclose(rare)!=Z_OK)throw runtime_error("write close");
 std::filesystem::rename(stem+".rare.tmp",stem+".rare.gz");std::filesystem::rename(stem+".agg.tmp",stem+".agg.gz");
 auto&o=total[0];cout<<mcount<<" "<<o.hands<<" "<<o.wins<<" "<<o.seenSix<<" "<<o.seenFour<<" "<<o.rareSeats<<" "<<hist.size()<<" "<<double(clock())/CLOCKS_PER_SEC<<"s"<<endl;
}
