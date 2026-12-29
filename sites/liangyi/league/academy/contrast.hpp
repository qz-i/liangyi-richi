// Public features of one legal cut. Derive both alternatives before the
// sandbox game is continued. There are no policy IDs or opponent hands.
struct Profile {
 static constexpr int size=128;
 B data[size];
 void put(int i,int value){data[i]=B(max(0,min(255,value)));}
};
Profile describe(int s,const Eval&a){
 auto &me=p[s];Player hand=me;hand.drop(a.tile);
 int k=a.tile/4;int rank=k%9;
 ShapeInput f;U wa;double baseline;
#ifdef REVIEW_CACHE
 if(a.planned){
  wa=a.outsMask;memcpy(f.feature,a.plan,sizeof(a.plan));baseline=a.planValue;
 }else
#endif
 {
  wa=improvements(hand,k,a.st);
  planFeatures(f,s,hand,a.tile,a.ri,a.st,wa);
  baseline=afterValue(f);
 }
 Profile q{};memcpy(q.data,f.feature,ShapeInput::size);
 q.put(88,int(63.*a.risk+.5));q.put(89,int(a.pay/100.+.5));
 q.put(90,a.ri);q.put(91,a.furiten);
 q.put(92,red(a.tile));q.put(93,k==info.dor);
 q.put(94,me.cnt(k));q.put(95,publicN[k]);
 q.put(96,outside(k));q.put(97,k>=27);
 q.put(98,me.value(k,info.round));q.put(99,k<27?min(rank,8-rank):5);
 q.put(100,countb(me.kinds&look[k].near));q.put(101,countb(me.kinds&look[k].gap));
 int near=0,gaps=0,side=0,two=0,canRun=0,flex=0;
 int useful=0,watch=0,fear=0,hot=0,far=0;
 for(int dir=-1;dir<=1;dir+=2)if(k<27){
  int span=dir==1?8-rank:rank;
  if(span<1)continue;
  int n=k+dir;
  if(me.hand[n]){
   near+=me.cnt(n);
   if(span>=2&&me.hand[n+dir])++two;
   if(span>=2)side+=4-publicN[n+dir]-me.cnt(n+dir);
  }
  if(span>=2&&me.hand[n+dir]){
   gaps+=me.cnt(n+dir);
   canRun+=4-publicN[n]-me.cnt(n);
  }
  if(span>=3&&me.hand[n+2*dir])flex++;
 }
 for(U mask=wa;mask;mask&=mask-1){
  int z=lsb(mask),left=4-publicN[z]-me.cnt(z);
  if(left<=0)continue;
  if(!outside(z))useful+=left;
  if(me.cnt(z)>=2)watch+=left;
  if(z<27&&z%9>=2&&z%9<=6)hot+=left;
  if(z<27&&z/9==info.dor/9&&abs(info.dor-z)<=1)far+=left;
 }
 q.put(102,near);q.put(103,gaps);q.put(104,side);q.put(105,two);
 q.put(106,canRun);q.put(107,flex);q.put(108,useful);q.put(109,watch);q.put(110,hot);q.put(111,far);
 int danger=0,visible=0,allowed=0,off=0,ended=0;
 SEAT(j)if(s!=j){
  auto&o=p[j];
  bool safeNow=(o.river|safe[j])&bit(k);
  if(o.ri){danger+=!safeNow;allowed+=safeNow;fear+=!safeNow&&(j==dealer);}
  if(o.open){visible+=!safeNow;off+=o.open*int(!safeNow);}
  if(o.value(k,info.round)&&!safeNow)ended++;
 }
 q.put(112,danger);q.put(113,allowed);q.put(114,visible);q.put(115,off);q.put(116,fear);
 q.put(117,ended);q.put(118,rd);q.put(119,128+lead(s)/500);
 q.put(120,128+int(a.merit/35.));q.put(121,128+int(baseline/35.));
 q.put(122,128+int(attackingValue(f)/35.));
 q.put(123,int(4*a.risk*700./max(1.,a.pay+700.)));
 q.put(124,me.cnt(mirror(k)));q.put(125,(me.river&bit(k))!=0);
 q.put(126,me.cnt(k)==1&&me.kinds&bit(info.dor)&&k<27&&k/9==info.dor/9&&abs(k-info.dor)==1);
 q.put(127,info.left==0);
 return q;
}
