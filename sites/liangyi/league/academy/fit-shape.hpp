// CPU only. Features are frozen before the candidate leaves the hand.
// The selected seat's future outcome is attached only AFTER settlement.
struct FormExample { B x[ShapeInput::size]; int y; B win,deal,draw,tenpai; };
static constexpr int capacity=128;
FormExample examples[capacity];int who[capacity],used=0;
inline static RNG formRng{108281099u};
void recordChoice(int s,int tile,bool dec){
 Player copy=p[s];copy.drop(tile);
 int st=shanten(copy);
 if(formRng.next()%100>=unsigned(st==0?85:st==1?28:st==2?16:11))return;
 auto wa=improvements(copy,tile/4,st);
 ShapeInput f;planFeatures(f,s,copy,tile,dec,st,wa);
 assert(used<capacity);
 memcpy(examples[used].x,f.feature,ShapeInput::size);who[used++]=s;
}
void recordResults(){
 LOOP(j,used){
  auto&ex=examples[j];auto&p=h.s[who[j]];
  // The immediate risk of the current discard is priced separately.
  if(j==used-1 && p.dealt && ex.x[12]==p.disc-1)continue;
  ex.y=p.delta;ex.win=p.won;ex.deal=p.dealt;ex.draw=!h.nw;ex.tenpai=p.ready;
  fwrite(&ex,sizeof ex,1,stdout);
 }
 used=0;
}
