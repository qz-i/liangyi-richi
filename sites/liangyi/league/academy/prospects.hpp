// A one-step search over all unseen improvements at one shanten. For each
// draw, form tenpai in every legal way, compare width, cost and furiten.
// Opponents' hidden tiles, real wall order and ura are not accessible.
double prospective(int s,const Player&x,int discard,int &live){
 Player a=x;a.drop(discard);int k0=discard/4;
 U improving=improvements(a,k0,1);live=0;double total=0.;
 Info shown=info;shown.first=false;shown.left=1;
 for(U q=improving;q;q&=q-1){
  int k=lsb(q),count=4-publicN[k]-x.cnt(k);
  if(!count)continue;
  int mask=15&~(x.hand[k]|x.fixed[k]);
  if(red(4*k)&&(mask&14))mask&=14;
  if(!mask)continue;
  int draw=4*k+lsb(mask);a.add(draw);View v;v.read(a);
  double best=0;
  for(U opt=a.kinds;opt;opt&=opt-1){
   int u=lsb(opt);U wa=v.ready(a,u,a.cnt(u)==1,v.minus(a,u));
   if(!wa)continue;
   bool fur=wa&(x.river|bit(k0)|bit(u));double outs=0,amount=0.;
   int drop=a.first(u);a.drop(drop);
   a.ri=!a.open;
   for(U hits=wa;hits;hits&=hits-1){
    int z=lsb(hits),n=4-publicN[z]-x.cnt(z)-(k==z);
    if(n<=0)continue;
    int remain=15&~(a.hand[z]|a.fixed[z]);
    if(red(4*z)&&(remain&14))remain&=14;
    int t=4*z+lsb(remain);
    shown.ura=0;while(a.hand[shown.ura]||a.fixed[shown.ura]||shown.ura==z)++shown.ura;
    auto win=score(a,t,fur?0:1,shown);
    if(!win.base)continue;
    double rate=fur?.36:z>=27?1.26:z%9==0||z%9==8?1.20:z%9==1||z%9==7?1.04:.9;
    double pay=min(18000.,win.base*(s==dealer?6.:4.)*(a.ri?1.32:1.06));
    if(a.ri)pay+=615.;
    pay+=honba*300+pot*1000;
    amount+=n*rate*(pay+1450.);outs+=n*rate;
   }
   a.ri=false;a.add(drop);
   double res=amount/(4.3+outs);
   if(res>best)best=res;
  }
  total+=count*best;live+=count;a.drop(draw);
 }
 return live?total/live:0.;
}
void projectOne(int s,const double*m,Eval*choices,int n,int least,int opposing,int gap){
 const auto&x=p[s];
 if(info.left<6||least!=1)return;
 double top=-1e8;int count=0;
 LOOP(i,n)top=max(top,choices[i].merit);
 LOOP(i,n)count+=choices[i].st==1&&choices[i].merit>=top-680.;
 if(count<2)return;
 // Center on the average route to keep folding and pushing comparable.
 double value[32]={};int used=0;double mean=0;
 LOOP(i,n){
  auto&a=choices[i];
  if(a.st!=1||a.merit<top-680.)continue;
  int live=0;double reward=prospective(s,x,a.tile,live);
  double f=live/(live+13.);
  value[i]=f*min(7500.,reward)+1.;mean+=value[i];used++;
 }
 mean/=used;
 double gain=m[VALUE]*(opposing?.55:1.)*min(1.,info.left/26.);
 LOOP(i,n)if(value[i]>0)choices[i].merit+=gain*(value[i]-mean);
}
void placement(int s,const double*m,Eval*c,int n,int least,int threats,int gap){
 auto&x=p[s];bool south=rd>=4,last=rd==7;int dealerHere=s==dealer;
 double urgency=last?1.:rd==6?.45:rd==5?.19:rd==4?.15:.075;
 double tempo=last&&gap>0?1.25:1.;
 int held=0;
 for(U q=x.kinds;q;q&=q-1){
  int k=lsb(q);
  held+=x.cnt(k)*(k==info.dor)+(red(k*4)&&!!(x.hand[k]&1));
 }
 LOOP(j,x.nm)LOOP(k,3+(x.m[j].type>=MINKAN))held+=(x.m[j].tiles[k]/4==info.dor)+red(x.m[j].tiles[k]);
 LOOP(i,n){
  auto&a=c[i];if(a.merit< -1e6)continue;
  int k=a.tile/4,bonus=(k==info.dor)+red(a.tile),expected=held-bonus;
  double aggression=m[ADVANTAGE]*urgency;
  if(gap>0){
   // Cash in when a cheap win ends the match in first place; when
   // pursuing a final dealer repeat, keep a separate tenpai incentive.
   a.merit-=aggression*a.risk*(gap>=6100?930:520)*(least>0?1.1:.72);
   a.merit-=aggression*tempo*bonus*48.;
   if(!a.st){
    if(a.ri&&a.pay>0){
     bool dama=false;
     LOOP(j,n)if(!c[j].ri&&c[j].tile==a.tile&&c[j].pay>0&&!c[j].furiten)dama=true;
     if(dama)a.merit-=aggression*(last?930.:400.);
    }
    a.merit+=aggression*(min(a.live,8)*134.+(a.pay>0?550:0.));
   }else a.merit+=aggression*((a.st==1?27.:12.)*min(40,a.live)-a.st*180.);
  }else if(south){
   int need=-gap+100;
   double current=a.pay+pot*1000+honba*300;
   if(!a.st){
    if(current>=need)a.merit+=aggression*(min(8,a.live)*116.+600.);
    else if(!dealerHere){
     if(a.ri)a.merit+=aggression*(815.+min(620.,(need-current)*.12));
     else if(current>0)a.merit+=aggression*(current*1.4>=need?215.:-480.);
    }
   }else{
    if(!dealerHere&&need>4500)a.merit+=aggression*((min(4,expected)*225.)-(x.open?145.:0.));
    if(dealerHere||need<=2200)a.merit+=aggression*((a.st==1?18.:9.)*min(40,a.live)-a.st*122.);
   }
   if(last&&threats&&gap<=-1400)a.merit+=min(1.,aggression)*a.risk*420.;
  }
  if(info.left<=6&&least==0){
   if(!a.st)a.merit+=last&&dealerHere?1940.:480.;
   if(a.ri)a.merit-=(info.left<4?470.:120.);
  }
  if(gap<=0&&rd<7&&!a.st&&!a.ri&&a.pay>=3500&&a.pay<8000&&a.live>0&&info.left>=16){
   // With a lead to recover, tilt towards larger eventual scores.
   a.merit-=m[PUSH]*(gap<=-7000?76.:26.);
  }
 }
}
