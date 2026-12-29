double improve15(int s,const RouteFrame&ctx,const RouteMove&v,int best)const{
 auto c=kernel[s]->tweak[3];auto f=v.state.f;auto&e=v.eval;
 double t=clamp(info.left/24.,.0,1.),last=clamp((17.-info.left)/12.,0.,1.);
 if(!e.st){
  double accept=std::min(10.,f[104]*.10),draw=std::min(10.,f[105]*.10);
  double more=c[19]*t*(accept+.42*draw-4.)+c[20]*(f[109]*50.-3200.)*t;
  if(e.ri){
   more-=last*(c[21]+c[22]*(draw<3.7)+c[23]*!!ctx.visible.declared);
   more+=t*c[24]*(accept>5.);
  }
  return more;
 }
 double score=t*(c[25]*(f[25]>=3)+c[26]*f[159]+c[27]*f[45]+c[28]*f[42]+c[29]*f[155]);
 if(e.st==1)score+=c[30]*t*f[126]*.01;
 if(e.st>best)score-=c[31];
 return score;
}
CallOption select15(int s,int t,bool chi){
 auto c=kernel[s]->tweak[3];
 if(c[12]<=0.)return pathCall(s,t,chi);
 auto&x=p[s];if(x.ri||!info.left||x.nm>=4)return {};
 auto batch=proposals15(s,t,chi);
 CallOption selected{};double high=0;
 LOOP(i,batch.n){
  auto&m=batch.list[i];auto f=m.state.x;
  auto o=open15.apply(f);
  double prior=(int(f[319])-128)*18.;
  double gain=(o.z[14]*.52+o.z[15]*.48)*8000.+prior*.48;
  double win=0,paid=0;
  LOOP(j,2){
   double a[7],sum=0.;LOOP(k,7){a[k]=exp(clamp(double(o.z[j*7+k]),-20.,20.));sum+=a[k];}
   double sign=j?1.:-1.;win+=sign*(a[0]+a[1])/sum;paid+=sign*a[2]/sum;
  }
  auto ctx=motive(s);
  double value=c[12]*gain+(1.-c[12])*prior+c[13]+c[14]*(!x.open)+c[15]*(m.st==0);
  value+=(c[16]+ctx.protect*c[17]-ctx.chase*1600.)*win-c[18]*paid;
  if(value>high){selected=m.op;high=value;selected.gain=value;}
 }
 return selected;
}
