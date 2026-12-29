// Convert *public* score gaps into local incentives, only in the south
// round. The chance of defending a lead and the value of catching second
// are separate objectives. There is no access to other concealed tiles.
double placeMetric(int s,const int*points,double scale)const{
 int objective=(kernel[s]->revision-100)%4;
 double w[4],sum=0.,ahead=0.;int above=0,equal=0;
 SEAT(j){
  double delta=(points[j]-points[s])/max(1.,scale);
  w[j]=exp(clamp(delta,-26.,26.));sum+=w[j];
  if(j!=s){
   ahead+=1./(1.+w[j]);above+=points[j]>points[s];equal+=points[j]==points[s];
  }
 }
 // Plackett-Luce first and top-two marginals, pairwise expected rank.
 double first=1./sum,top=first;
 SEAT(j)if(s!=j)top+=w[j]/sum/max(1.,sum-w[j]);
 if(scale<=1.){first=above==0?1./(1+equal):0.;top=clamp((2.-above)/(1.+equal),0.,1.);ahead=3.-above-equal*.5;}
 double average=ahead/3.;
 if(objective==1)return .95*first+.05*average;
 if(objective==2)return average;
 if(objective==3)return .96*top+.04*average;
 return .31*first+.33*top+.36*average;
}
struct Closing {
 double neutral,unit,scale,existing;
};
Closing settleMetric(int s)const{
 const double scale=rd>=7?1.:rd==6?3670.:rd==5?5340.:rd==4?6630.:8800.;
 double base=placeMetric(s,score0,scale);
 double total=0;int n=0;
 SEAT(j)if(j!=s){
  SEAT(k)if(k!=s&&k!=j){
   int points[4];SEAT(u)points[u]=score0[u];
   int worth=(j==dealer?7550:5300)+honba*300;
   points[j]+=worth+pot*1000;points[k]-=worth;
   total+=placeMetric(s,points,j==dealer?sqrt(scale*scale+13600000.):scale);n++;
  }
  int points[4];SEAT(u)points[u]=score0[u];
  int totalPay=0;SEAT(k)if(k!=j){int cost=(j==dealer||k==dealer?3400:1700)+honba*100;points[k]-=cost;totalPay+=cost;}
  points[j]+=totalPay+1000*pot;total+=placeMetric(s,points,j==dealer?sqrt(scale*scale+13600000.):scale);n++;
 }
 int high[4],low[4];SEAT(j){high[j]=score0[j];low[j]=score0[j];}
 high[s]+=4200;low[s]-=4200;
 double d=placeMetric(s,high,scale)-placeMetric(s,low,scale);
 // Floors regularise the derivative when all likely outcomes have the
 // same rank. A tiny lead must not make the point price infinite.
 return {.15*base+.85*total/n,8400./max(.34,d),scale,base};
}
double victoryMetric(int s,const Closing&v,int paid)const{
 int b[4],amount=paid+300*honba;double sum=0;
 double next=s==dealer?sqrt(v.scale*v.scale+13600000.):v.scale;
 SEAT(j)if(j!=s){
  SEAT(r)b[r]=score0[r];
  b[j]-=amount;b[s]+=amount+pot*1000;
  sum+=placeMetric(s,b,next);
 }
 SEAT(j)b[j]=score0[j];
 int total=0;
 SEAT(j)if(j!=s){
  int z=(s==dealer?paid/3:j==dealer?paid/2:paid/4)+100*honba;
  b[j]-=z;total+=z;
 }
 b[s]+=total+pot*1000;
 return .20*sum+.40*placeMetric(s,b,next);
}
void correctPlacement(int s,Candidate*items,int n){
 auto c=kernel[s]->tweak[1];
 if(rd<4||c[12]<=0||n<2)return;
 auto z=settleMetric(s);
 double time=rd==7?1.:rd==6?.65:rd==5?.30:.15;
 const auto&me=p[s];double atRisk=0;
 int riskIndex[4],riskCount=0;
 SEAT(j)if(s!=j&&(p[j].ri||p[j].open))riskIndex[riskCount++]=j;
 double loss[4]{};
 LOOP(k,riskCount){
  int j=riskIndex[k];double v=0,avg=0;
  for(int small:{2500,5200,8000,12000}){
   int points[4];SEAT(u)points[u]=score0[u];int amount=(j==dealer?small*3/2:small)+300*honba;
   points[s]-=amount;points[j]+=amount+pot*1000;
   v+=z.unit*(z.neutral-placeMetric(s,points,j==dealer?sqrt(z.scale*z.scale+13600000.):z.scale));avg+=amount;
  }
  loss[j]=clamp(v/avg,.08,3.4);
 }
 LOOP(i,n){
  auto&a=items[i];auto&mv=a.eval;if(mv.merit<-1e6)continue;
  int k=mv.tile/4;auto f=a.state.x;
  int wait=f[64];double effective=wait+.37*(f[65]-wait);
  double chi=mv.st==0?(1.-exp(-effective*min(1.,info.left*.042)*.154)):
    mv.st==1?min(.42,info.left*.008)*min(1.1,.31+f[54]*.031):
    mv.st==2?min(.19,info.left*.0031):min(.12,info.left*.0018);
  double worth=mv.st==0?(wait?f[66]:f[67])*30.*(s==dealer?6:4):min(18000.,(me.open?1840.:3410.)+f[42]*2100.+f[22]*750.);
  if(mv.ri)worth=worth*1.22+410.;
  if(mv.st&&s==dealer)worth*=1.45;
  double winEffect=0.;
  if(worth>0&&chi>0){
   double left=0;
   for(double shift:{.80,1.,1.23})left+=victoryMetric(s,z,int(worth*shift));
   winEffect=chi*(z.unit*(left/3.-z.neutral)-worth);
  }
  double weighted=0,pay=0;
  LOOP(u,riskCount){
   int j=riskIndex[u];if((p[j].river|safe[j])&bit(k))continue;
   double cost=hazard(s,j,mv.tile,threat(j));weighted+=cost*(loss[j]-1.);pay+=cost;
  }
  double riskEffect=(pay?weighted/pay:0.)*(a.price.riRisk+a.price.openRisk);
  double value=winEffect-riskEffect*c[13];
  if(mv.ri&&z.existing>.66&&z.existing-z.neutral>-.05)value-=c[14]*240.;
  if(rd==7&&s==dealer&&mv.st==0)value+=c[15]*max(0.,.7-z.existing)*600.;
  mv.merit+=time*c[12]*clamp(value,-4200.,4200.);
 }
}
// For the last nondealer hand, compare accepting a win with keeping the
// possibility of passing the next player. The choice may not read ura.
bool acceptWin(int s,int from,int t,int src,const int*before=nullptr,int pool=0){
 if(before&&rd==7&&kernel[s]&&kernel[s]->revision>=100&&kernel[s]->tweak[1][16]>0){
  // Other simultaneous ron selections must not be known to this player.
  int saved[4],stash=pot;SEAT(i){saved[i]=score0[i];score0[i]=before[i];}pot=pool;
  bool take=acceptWin(s,from,t,src);
  SEAT(i)score0[i]=saved[i];pot=stash;return take;
 }
 if(!kernel[s]||kernel[s]->revision<100||rd!=7||dealer==s||p[s].ri||kernel[s]->tweak[1][16]<=0)return true;
 Info shown=info;shown.ura=0;
 auto &me=p[s];while(me.hand[shown.ura]||me.fixed[shown.ura]||shown.ura==t/4)++shown.ura;
 auto win=score(me,t,src,shown);int points[4];SEAT(i)points[i]=score0[i];
 int paid=0;
 if(from==255){
  SEAT(j)if(j!=s){int pay=((win.base*(j==dealer?2:1)+99)/100)*100+100*honba;
   points[j]-=pay;paid+=pay;}
 }else{paid=((win.base*4+99)/100)*100+honba*300;points[from]-=paid;}
 points[s]+=paid+pot*1000;
 int above=0,now=0;SEAT(j){above+=points[j]>points[s];now+=score0[j]>score0[s];}
 if(!above||above<now||info.left==0)return true;
 if(above==3)return false;
 int role=(kernel[s]->revision-100)%4;
 if(role==1||(role==3&&above>=2)){
  auto c=settleMetric(s);return placeMetric(s,points,1.)+0.002>=c.neutral&&info.left<7;
 }
 return true;
}
