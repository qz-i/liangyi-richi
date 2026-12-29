// Four families of critical mistakes, represented by public, continuous
// features. The model contains no key for a hand, deal seed, or tile id.
void lessonFeatures(double *v,int s,const Candidate&m){
 auto g=m.state.x;auto&e=m.eval;
 const int k=e.tile/4;auto &me=p[s];
 int count=me.cnt(k),threat=0,total=0;
 SEAT(j)if(j!=s){threat+=p[j].ri;total+=p[j].open;}
 double late=clamp((21.-info.left)/16.,0.,1.);
 double closed=!me.open,bonus=g[42],press=!!threat;
 double outs=m.state.x[54]*.10,live=g[64]*.17,valid=g[65]*.17;
 double cheap=g[66]<29;
 auto add=[&](double y){*v++=y;};
 // Waits and declarations.
 add(e.ri);add(e.ri*late);add(e.ri*press);add(e.ri*cheap);
 add(e.ri*min(1.,live));add(e.ri*min(1.,g[66]/70.));add(e.furiten);
 add(!e.st);add(live);add(valid);add(live*press);add(live*!closed);add(live*cheap);
 add(g[68]*.20);add(g[69]*.20);add((g[66]*live+g[67]*valid)*.008);
 // Shape after this cut, never the opponent's hand.
 add(e.st==1);add(e.st>=2);add(outs);add(outs*press);
 add(g[125]*.1);add(g[126]*.10);add(g[127]*.16);
 add(g[130]*.012);add(g[134]*.009);add(g[138]*.006);add(g[136]*.008);
 add(g[145]*.5);add(g[149]*.67);add(g[150]*.67);add(g[152]*.5);add(g[159]*.1);
 // Whether going for the hand or folding is worthwhile.
 add(m.price.riRisk*.001);add(m.price.openRisk*.002);add(m.price.damaRisk*.004);
 add(m.price.risk*.001*(e.st==0));add(press*(e.st==0));add(press*(e.st==1));
 add(press*me.open*(e.st==0));add(press*live);add(press*valid);add(g[14]*.5);
 add(g[15]*.5);add(m.price.prob*10.);add(g[5]*.25);add(g[19]*.2);
 add((g[24]+g[22])*.5);add(g[40]*.5);
 // Loss of flexibility, bonus isolation and shape of the released tile.
 add(bonus*.5);add(g[45]);add(g[46]*.5);add(g[50]*.19);
 add(k>=27);add(outside(k));add(k==info.dor||red(e.tile));
 add(count>=2);add(count==2&&!!(me.kinds&look[k].near));add(count==2&&e.st==1);
 add((count==1)&&!(me.kinds&(look[k].near|look[k].gap)));add(me.value(k,info.round));
 add((k<27&&k%9>=2&&k%9<=6)&&count==1);
 add((publicN[k]>=1)&&count==1);add((e.st==1)*g[25]*.5);
 add(countb(me.kinds&look[k].near)*.5);
}
void applyLessons(int s,Candidate*list,int n){
 auto &m=*kernel[s];auto c=m.tweak[1];
 if(!c[23])return;
 double top=-1e15;LOOP(i,n)top=max(top,list[i].eval.merit);
 LOOP(i,n){
  auto&a=list[i];if(a.eval.merit<top-2400.)continue;
  double v[64],score=0.;lessonFeatures(v,s,a);
  LOOP(k,64)score+=v[k]*m.tweak[2+k/32][k%32];
  a.eval.merit+=clamp(score,-660.,660.)*c[23];
 }
}
