// Numeric features of the visible position AFTER the proposed discard.
// No player identity, seat index, unrevealed tile or match identifier enters.
// All data are integer-binned so web inference equals native inference.
struct ShapeInput {
 static constexpr int size=88;
 B feature[size]{};
 int at=0;
 void add(int n){assert(at<size);feature[at++]=B(max(0,min(255,n)));}
 void put(int i,int n){feature[i]=B(max(0,min(255,n)));}
};
inline U improvements(const Player&x,int spent,int st)const{
 // Exactly the tiles which decrease shanten (including 4-of-a-kind
 // seven pairs and thirteen orphans); x has 13 - 3m concealed tiles.
 if(st==0)return waits(x);
 int sh[4];SEAT(i)sh[i]=(i==3?H:S)[x.codes[i]].shape;
 U res=0;
 bool testCh=!x.nm&&6-(x.n-countb(x.odd))/2<=st;
 bool testTh=!x.nm&&13-countb(x.kinds&ORPH)-1<=st;
 SEAT(i){
  int off=9*i,len=i==3?7:9;auto base=(i==3?H:S)+x.codes[i];
  int block=i<2?combine(sh[2],sh[3]):combine(sh[0],sh[1]);
  int fixed=sh[i^1];
  LOOP(j,len){
   int k=off+j;
   if(x.cnt(k)+publicN[k]+(spent==k)>=4)continue;
   if(testCh&&(x.odd&bit(k))){res|=bit(k);continue;}
   if(testTh){
    auto o=(x.kinds|bit(k))&ORPH;
    if(13-countb(o)-int(bool(o&~(x.odd^bit(k))))<st){res|=bit(k);continue;}
   }
   if(i==3&&!x.hand[k])continue;
   int state=combine(combine(base[pow5[j]].shape,fixed),block);
   if(valueTab[state][x.nm]<st)res|=bit(k);
  }
 }
 return res;
}
void planFeatures(ShapeInput&f,int s,Player &x,int tile,bool ri,int st,U wa)const{
 const int cut=tile/4;
 auto left=[&](int k){return 4-publicN[k]-x.cnt(k)-(k==cut);};
 int rivals=0,dealerr=0,opens=0,bully=0;
 U weak=0,common=~U(0);
 SEAT(j)if(j!=s){
  const Player &o=p[j];
  if(o.ri){
   rivals++;dealerr+=dealer==j;weak|=o.river|safe[j];common&=o.river|safe[j];
  }
  opens+=o.open;bully=max(bully,o.open);
 }
 int round=info.round;
 f.add(st);f.add(x.wind==27);f.add(ri);f.add(info.left);f.add(pot);f.add(honba);
 f.add(rivals);f.add(dealerr);f.add(opens);f.add(bully);
 f.add(x.open);f.add(x.nm);f.add(x.discards);f.add(x.discards==0&&info.first);
 f.add(countb(weak&x.kinds));f.add(rivals?countb(common&x.kinds):0);
 int suit[4]={},hon=0,orph=0,isolated=0,yaku=0,yakuPair=0,yakuFree=0,pairs=0,livePairs=0,quad=0,trip=0,lonely=0;
 int outerPair=0,outerTrip=0,looseEdge=0,pairHan=0,rel=0,bridge=0,fixedY=0,fixedOutside=0,kans=0;
 int doras=0,aka=0,isolatedBonus=0,duoBonus=0,fixedBonus=0,good5=0,head=0,covered=0;
 int floaters=0,mirrorGap=0,best=0,adj=0;
 for(U mask=x.kinds;mask;mask&=mask-1){
  int k=lsb(mask),n=x.cnt(k),pub=publicN[k]+(k==cut),l=4-n-pub;
  bool value=x.value(k,round),end=outside(k),alone=!(x.kinds&(look[k].near|look[k].gap));
  int bonus=(k==info.dor)*n,red5=red(k*4)&&(x.hand[k]&1);
  suit[k/9]+=n;orph+=end*n;hon+=n*(k>=27);
  doras+=bonus;aka+=red5;
  if(k<27&&k%9==4)good5+=red5;
  if(k<27&&k/9==info.dor/9&&abs(k-info.dor)==1)adj+=n;
  if(n==1){
   if(alone){isolated++;isolatedBonus+=bonus+red5;lonely+=(k>=27&&!value);looseEdge+=end;}
   if(k>=27)floaters+=value&&l>=2;
   if(k<27){
    rel+=countb(x.kinds&look[k].near);
    bridge+=countb(x.kinds&look[k].gap);
    if(x.kinds&look[k].near)covered+=end;
   }
  }else{
   pairs+=n==2;quad+=n==4;trip+=n>=3;duoBonus+=bonus+red5;
   if(n==2){outerPair+=end;head+=!value;livePairs+=l;pairHan+=value;yakuPair+=(value&&l>0);yakuFree+=value*l;}
   else{outerTrip+=end;yaku+=value+(k==x.wind&&k==round);}
  }
  mirrorGap+=max(0,n-x.cnt(mirror(k)));
 }
 LOOP(i,x.nm){
  const auto &m=x.m[i];kans+=m.type>=MINKAN;
  int t=m.kind;int o=outside(t)||(m.type==CHI&&outside(t+2));
  suit[t/9]+=3;fixedOutside+=o;orph+=(m.type==CHI?1:3)*o;hon+=3*(t>=27);
  if(m.type!=CHI)fixedY+=x.value(t,round)+(t==x.wind&&t==round);
  LOOP(r,3+(m.type>=MINKAN))fixedBonus+=red(m.tiles[r])+(m.tiles[r]/4==info.dor);
 }
 best=max(suit[0],max(suit[1],suit[2]));
 int reg=valueTab[combine(combine(S[x.codes[0]].shape,S[x.codes[1]].shape),combine(S[x.codes[2]].shape,H[x.codes[3]].shape))][x.nm];
 f.add(reg);f.add(!x.nm?6-(x.n-countb(x.odd))/2:8);f.add(!x.nm?13-countb(x.kinds&ORPH):15);
 f.add(orph);f.add(hon);f.add(orph-hon);f.add(yaku+fixedY);f.add(yakuPair);f.add(yakuFree);f.add(pairs);
 f.add(trip);f.add(quad);f.add(livePairs);f.add(outerPair);f.add(outerTrip);f.add(looseEdge);f.add(pairHan);f.add(head);
 f.add(isolated);f.add(lonely);f.add(rel);f.add(bridge);f.add(covered);
 f.add(fixedY);f.add(fixedOutside);f.add(kans);
 f.add(doras+aka+fixedBonus);f.add(doras);f.add(aka);f.add(isolatedBonus);f.add(duoBonus);f.add(fixedBonus);f.add(adj);
 f.add(best);f.add(best+hon);f.add(min(suit[0],min(suit[1],suit[2])));f.add(floaters);f.add(mirrorGap);
 int outs=0,types=0,val=0,edge=0,honor=0,ret=0,pair=0,split=0,bonus=0;
 int rself=0,ron=0,nron=0,ntsumo=0,strong=0,safeDraw=0,residual=0,mixed=0;
 // A pass on a call leaves no discarded tile.
 U river=x.river|(cut>=0?bit(cut):U(0));
 bool fur=wa&river;
 if(!st)x.ri=ri;
 for(U q=wa;q;q&=q-1){
  int k=lsb(q),n=left(k);if(n<=0)continue;
  outs+=n;types++;edge+=outside(k)*n;honor+=(k>=27)*n;val+=x.value(k,round)*n;
  ret+=!!(river&bit(k))*n;pair+=n*int(x.cnt(k)>0);split+=n*(x.cnt(k)==2);
  bonus+=(info.dor==k)*n;
  if(red(k*4)&&!((x.hand[k]|x.fixed[k])&1)&&k*4!=tile)bonus++;
  safeDraw+=n*bool(weak&bit(k));
  if(st)continue;
  auto shown=info;shown.ura=0;shown.left=1;shown.first=false;
  while(x.hand[shown.ura]||x.fixed[shown.ura]||shown.ura==k)shown.ura++;
  int mask=15&~(x.hand[k]|x.fixed[k]);
  if(red(4*k)&&(mask&14))mask&=14;
  int target=4*k+lsb(mask);
  auto a=score(x,target,1,shown);auto b=score(x,target,0,shown);
  if(a.base&&!fur){nron+=n;ron+=n*a.base;}
  if(b.base){ntsumo+=n;rself+=n*b.base;}
  strong+=n*(k>=27||k%9==0||k%9==8);mixed+=n*(a.wait==RYANMEN);
  residual+=n*int(k<27&&k%9>1&&k%9<7);
 }
 if(!st)x.ri=false;
 f.add(outs);f.add(types);f.add(val);f.add(edge);f.add(honor);f.add(ret);f.add(pair);f.add(split);f.add(bonus);f.add(safeDraw);
 f.add(nron);f.add(ntsumo);f.add(nron?ron/nron/30:0);f.add(ntsumo?rself/ntsumo/30:0);
 f.add(strong);f.add(mixed);f.add(residual);f.add(!st&&fur);f.add(!st&&nron);
 f.add(outs?25*ret/outs:0);f.add(outs?25*edge/outs:0);f.add(outs?25*split/outs:0);
 f.add(x.nm==0&&st>=1&&(6-(x.n-countb(x.odd))/2)==st);
 f.add((doras+aka+fixedBonus)-isolatedBonus);
 f.add(orph-looseEdge);f.add(orph-2*outerPair-3*outerTrip);f.add(orph+(fixedOutside>0)*5-2*outerPair);
 f.add(orph-2*outerPair-3*outerTrip-looseEdge);
 f.add(info.left<4&&s!=dealer);
 f.add(countb(x.kinds&~ORPH));f.add((x.kinds&bit(info.dor))!=0);
 f.add(yaku+fixedY+doras+aka+fixedBonus);
 assert(f.at<=ShapeInput::size);
}
