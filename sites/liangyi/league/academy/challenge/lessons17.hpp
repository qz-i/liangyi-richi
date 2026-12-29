// Transfer the audit feedback through shared public features. No snapshot
// identifier, physical tile index, opponent identity or shuffle is encoded.
struct Lesson17{
 double x[64]{};int n=0;
 void push(double y){assert(n<64);x[n++]=clamp(y,-4.,4.);}
};
Lesson17 concepts17(const RouteMove&v)const{
 Lesson17 z;auto f=v.state.f;auto&e=v.eval;auto&pr=v.price;
 double early=clamp((info.left-22.)/32.,0.,1.),last=clamp((19.-info.left)/14.,0.,1.);
 double ready=e.st==0,one=e.st==1,two=e.st==2,far=e.st>=3;
 double single=!!f[45],strong=f[42]-.57*f[45]+f[22]*.64;
 auto push=[&](double a){z.push(a);};
 push(e.ri);push(ready);push(one);push(two);push(e.st*.5);push(e.furiten);
 push(!f[64]&&ready);push(f[64]*.21);push(f[65]*.18);push(f[104]*.018);
 push(f[105]*.016);push(f[108]*.018);push(f[109]*.016);push(f[110]*.011);
 push(e.ri*last);push(last*ready);push(last*f[64]*.18);push(last*f[109]*.017);
 push(e.ri*!!f[6]);push(last*!!f[6]*ready);push(e.ri*(f[64]<=3));push(e.ri*(f[65]>=6));
 push(f[54]*.04);push(f[55]*.095);push(one*f[54]*.065);push(two*f[54]*.04);
 push(f[88]*.014);push(f[89]*.012);push(f[92]*.025);push(f[99]*.022);push(f[103]);
 push(f[42]);push(f[45]);push(f[46]);push(f[48]*.52);push(f[22]);push(f[24]*.48);
 push(f[25]*.45);push(f[25]>=3);push(f[26]);push(f[29]);push(f[34]*.4);
 push(f[19]*.25);push(f[157]*.55);push(f[159]);push(f[161]*.65);push(f[163]*.34);
 push(f[170]*.115);push(f[121]*.012);push(f[126]*.008);push(f[133]*.005);push(f[140]*.013);
 push(f[141]*.012);push(f[142]*.012);push(early*(f[25]>=3));push(early*(one||two)*strong*.60);
 push(early*single);push(early*f[54]*.046);push(pr.risk*.001);push(pr.prob*8.);
 push(pr.riRisk*.001);push(pr.openRisk*.0016);push(v.outcome.win()*4.);push(v.outcome.p[2]*5.);
 assert(z.n==64);
 return z;
}
double correct17(int s,const RouteMove&v,const RouteMove&r)const{
 auto&brain=*kernel[s];double strength=brain.tweak[5][16];if(!strength)return 0.;
 auto a=concepts17(v),b=concepts17(r);double sum=0.;
 LOOP(j,64)sum+=(a.x[j]-b.x[j])*brain.tweak[6+j/32][j%32];
 return strength*clamp(sum,-brain.tweak[5][17],brain.tweak[5][17]);
}
