"""Trainable ensemble, uncertainty damping, and blinded feature extraction."""
from speed17 import *
def consensus(out,cmd):
 engine(out,cmd)
 q=out/'driver.cpp';f=q.read_text()
 f=edit(f,'trained14::MLP<640,96,64> atWait16,during16;','''trained14::MLP<640,96,64> atWait16,during16;
trained14::MLP<640,96,64> atWait18[2],during18[2],open18;
trained14::MLP<112,96,64> shield18;''')
 f=edit(f,'opening17.read(name+"/claim.net");','''opening17.read(name+"/claim.net");
   for(int j=0;j<2;j++){
    atWait18[j].read(name+"/wait"+to_string(j+2)+".net");
    during18[j].read(name+"/advance"+to_string(j+2)+".net");
   }
   open18.read(name+"/claim2.net");
   shield18.read(name+"/sentinel.net");''')
 f=edit(f,'  if(op==14||op==12){','''  if(op==16){
   int id,len,phase;cin>>id>>len>>phase;assert(id>=8&&id<64&&len<=640);
   LOOP(i,len)cin>>input[i];teacher=bot[id];readVisible();
   Game::RouteMove moves[32];int n=start.pathOptions(seat,draw,ban,moves,true);
   auto ctx=start.frame(seat);
   Game::Public16 c{};
   cout<<n;
   LOOP(i,n){
    auto&v=moves[i];auto&e=v.eval;
    auto z=start.compute16(seat,v,c,ctx);
    if(e.st&&phase){
     Player a=start.p[seat];a.drop(e.tile);
     start.flow17(seat,a,v,start.improvements(a,e.tile/4,e.st),c,ctx,z.f.x);
    }
    cout<<" "<<e.tile+136*e.ri<<" "<<z.preferred<<" "<<z.risk<<" "<<e.merit;
    for(auto b:z.f.x)cout<<" "<<int(b);
   }
   cout<<endl;continue;
  }
  if(op==14||op==12){''')
 q.write_text(f)
 q=out/'turn16.hpp';f=q.read_text()
 f=edit(f,'const Route16&after,bool ready,double shrink)const{','const Route16&after,bool ready,double shrink,const double*coeff)const{')
 f=edit(f,'   q=compare16(origin,u,wait,rank[wait?13:14]);','   q=compare16(origin,u,wait,rank[wait?13:14],kernel[s]->tweak[9]);')
 f=edit(f,'double amount=0.,impact=0.,change=0.,','double amount=0.,impact=0.,change=0.,spread=0.,')
 f=edit(f,' PairInference16 r;',''' PairInference16 r;
 double netcost=after.risk-before.risk;
 auto lead=[&](const float*v){
  return (v[0]*.34+v[2]*.30+(v[8]+v[9])*.17+v[14]*.19)*8000.+.30*estimate-.19*netcost;
 };
 double sum=1.,avg=lead(z),sq=avg*avg;
 LOOP(j,2){
  auto&extra=ready?atWait18[j]:during18[j];
  double weight=coeff[j+(ready?0:2)];
  if(!extra.active||weight<=0.)continue;
  auto more=extra.apply(input);auto v=lead(more.z);
  sum+=weight;avg+=weight*v;sq+=weight*v*v;
  LOOP(k,16)z[k]+=weight*more.z[k];
 }
 if(sum>1.){
  LOOP(k,16)z[k]/=sum;
  r.spread=sqrt(max(.0,sq/sum-(avg/sum)*(avg/sum)));
 }''')
 f=edit(f,'   if(strong)threshold*=config[22];','''   if(strong)threshold*=config[22];
   auto cfg18=kernel[s]->tweak[9];
   threshold+=cfg18[wait?4:5]*min(650.,q.spread);
   threshold+=cfg18[wait?6:7]*q.impact*clamp((350.-abs(q.amount))/260.,0.,1.);
   if(e.ri!=old.ri&&e.tile==old.tile){
    bool dama=int(e.ri)==0;
    double value=cfg18[9]+cfg18[10]*(v.state.f[64]&&ref.state.f[64]);
    if(info.left<=7)value+=cfg18[11];else if(info.left<=12)value+=cfg18[12];
    if(strong)value+=cfg18[13];
    score+=(dama?value:-value);
   }
   if(e.st>old.st&&old.st>0&&e.live>=old.live+9&&info.left>=14){
    threshold+=cfg18[14]+cfg18[15]*max(0,old.live-10);
   }''')
 q.write_text(f)
 q=out/'select15.hpp';f=q.read_text()
 f=edit(f,'   double price=8000.*','''   if(open18.active&&weights[17]>0.){
    auto more=open18.apply(v.x);double amount=weights[17];
    LOOP(k,16)z[k]+=(more.z[k]-z[k])*amount;
   }
   double price=8000.*''')
 q.write_text(f)
 # Use the larger risk estimator on genuinely dangerous discards only.
 # Prices for the trained comparison model are still made by the original.
 q=out/'agenda14.hpp';f=(here/q.name).read_text()
 f=edit(f,'  double pp=trained14::prob(z[0]);','''  if(shield18.active&&b.revision>=700){
   auto w=b.tweak[9];double use=w[th.ri?16:th.mode?17:18];
   if(use>0.){
    auto pred=shield18.apply(u.x);
    for(int k:{0,1,2,4})z[k]+=(pred.z[k]-z[k])*use;
   }
  }
  double pp=trained14::prob(z[0]);''')
 q.write_text(f)
if __name__=='__main__':make('pathroll','study18',['-DTREE_LANES=1'],consensus)
