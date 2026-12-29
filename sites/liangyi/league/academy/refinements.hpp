// Added in successive generations. No signal here depends on the other
// players' private tiles or on a particular challenge seed.
double futureWait(const Player&x,int k,int st) {
 // For each improvement at one shanten, find the widest tenpai discard.
 // The red/black distinction is already present in rateTiles.
 if(st!=1)return 0;
 Player a=x;a.drop(x.first(k));double total=0;int outs=0;
 for(int t=0;t<34;t++){
  int n=4-publicN[t]-x.cnt(t);
  if(n<=0||(t>=27&&!a.hand[t]))continue;
  int tile=t*4+lsb(~(a.hand[t]|a.fixed[t])&15);
  a.add(tile);
  if(shanten(a)==0){
   View v;v.read(a);double best=0;
   for(U q=a.kinds;q;q&=q-1){
    int z=lsb(q);auto wait=v.ready(a,z,a.cnt(z)==1,v.minus(a,z));if(!wait)continue;
    int available=0;
    for(U u=wait;u;u&=u-1){
     int b=lsb(u);available+=4-publicN[b]-a.cnt(b)-(b==k);
    }
    bool bad=wait&(a.river|bit(k)|bit(z));
    double value=min(10,available)*(bad?.38:1.)*(z==info.dor?.8:1.);
    if(value>best)best=value;
   }
   total+=n*best;outs+=n;
  }
  a.drop(tile);
 }
 return outs?total/outs:0;
}
void refine(int s,const double*m,Eval*choices,int n,int least,int threats,int bonuses,int gap) {
 const auto rev=kernel[s]->revision;
 if(!rev)return;
 const auto&x=p[s];
 // G2: compare the waits reachable on the next improvement; preserve
 // three-sided shapes and avoid a fragile single wait with no yaku.
 if(least==1&&!threats&&info.left>5){
   double best=-1e40;LOOP(i,n)if(choices[i].st==1)best=max(best,choices[i].merit);
   int near=0; LOOP(i,n)near+=choices[i].st==1&&choices[i].merit>best-3.5;
   if(near>1)LOOP(i,n){
    auto &a=choices[i];if(a.st!=1||a.merit<=best-3.5)continue;
    double strength=futureWait(x,a.tile/4,1);
    a.merit+=.62*m[WAIT]*(strength-4.);
   }
 }
 // G3: adjust push/fold for competitors' declared hands and the
 // opportunity cost of sacrificing a useful hand.
 if(rev>=2)LOOP(i,n){
  auto &a=choices[i];int k=a.tile/4;
  if(threats){
   bool weak=least>=2||(least==1&&info.left<20&&bonuses<2);
   if(weak)a.merit-=a.risk*m[FOLD]*(least>=2?1.8:.8);
   if(a.st==0&&a.live>=4&&a.pay>3500)a.merit+=min(a.risk,1.)*m[PUSH]*.6;
   if(a.ri&&a.furiten)a.merit-=m[FURITEN];
  }else if(a.st>0&&!x.open&&x.discards>=4&&info.left>11){
   int safeCount=0;SEAT(t)if(t!=s&&(p[t].river&bit(k)))safeCount++;
   if(k>=27&&publicN[k])safeCount=max(2,safeCount);
   a.merit-=safeCount*.23*m[BACK];
  }
 }
 // G4: placement-aware late-round decisions; account for declaring a
 // low-value hand while already ahead in the last hand.
 if(rev>=3 && rd>=6)LOOP(i,n){
  auto &a=choices[i]; double late=rd==7?1.:.44;
  if(gap>0){
   if(a.st==0&&!a.ri&&a.pay>0&&!a.furiten)a.merit+=late*m[LIMIT];
   if(least>0)a.merit-=late*m[RISK]*a.risk*(gap>=6500?2.:.7);
  }else if(a.st==0){
   if(a.pay+1000*pot+300*honba>=-gap)a.merit+=m[PUSH]*late;
   if(a.ri&&-gap>3200&&a.pay<=-gap)a.merit+=.75*m[DECLARE]*late;
  }
 }
 // G5: preserve a scoring route to the two special families when the
 // hand already has enough pairs or mirror matches. No concealed info.
 if(rev>=4&&!x.open&&!threats&&least>=1){
  int diff=0;
  for(U q=x.kinds;q;q&=q-1){int k=lsb(q);diff+=max(0,x.cnt(k)-x.cnt(mirror(k)));}
  LOOP(i,n){
   auto &a=choices[i];int k=a.tile/4;
   if(diff<=3&&x.cnt(k)>x.cnt(mirror(k)))a.merit+=m[FLUSH]*(4-diff);
   if((x.n-countb(x.odd))/2>=4&&x.cnt(k)==2)a.merit-=.31*m[PAIRS];
   if(a.st>0&&k<27&&a.live>0&&k!=info.dor&&abs(k-info.dor)<=1&&k/9==info.dor/9)a.merit-=m[DORA]*.26;
  }
 }
}
