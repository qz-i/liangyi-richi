// These features precede the cut; only the target is set after settlement.
// Payoffs include our declaration deposit. A direct ron on the cut is
// priced by the danger model, so such hands have no survival target here.
struct PostLabel{B x[After::dim];int y; B won,deal,draw,ready;};
inline static PostLabel examples[108]{};
inline static B owners[108],discs[108];
inline static int used=0;
inline static FILE* trainFile=nullptr;
inline static RNG trainingRng{38176165};
inline static long long totals[10]{};
void observeCut(int s,int tile,bool ri){
 Player x=p[s];x.drop(tile);
 int st=shanten(x);
 if(trainingRng.next()%1000>=unsigned(st==0?980:st==1?318:st==2?185:135))return;
 auto live=improvements(x,tile/4,st);
 auto f=stateAfter(s,x,tile,ri,st,live);
 assert(used<108);auto&r=examples[used];memcpy(r.x,f.x,sizeof(r.x));owners[used]=s;discs[used]=x.discards;used++;
}
void flushCuts(){
 LOOP(i,used){
  int j=owners[i];auto &r=examples[i];auto&q=h.s[j];
  if(q.dealt&&q.disc==discs[i]+1)continue;
  r.y=q.delta;r.won=q.won;r.deal=q.dealt;r.draw=!h.nw;r.ready=q.ready;
  assert(fwrite(&r,sizeof(r),1,trainFile)==1);totals[r.x[0]]++;
 }
 used=0;
}
