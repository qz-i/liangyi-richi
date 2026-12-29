// Compare a call to letting the same tile go, with the same wall and
// opponents. The future discard is imposed by the ordinary policy.
struct CallReport{
 CallOption move;
 After closed,opened;
 double prior=0,projected=0,risk=0,lost=0;
};
struct OpenInput{B x[248];int gain;int diff;};
OpenInput momentum(int s,int t,const CallReport&q,bool accepted){
 auto a=q.closed.x,b=q.opened.x;
 OpenInput o{};int n=0;
 auto add=[&](double z){assert(n<248);o.x[n++]=B(clamp(int(z+.5),0,255));};
 static constexpr int keys[]={
  0,1,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,28,29,30,31,32,34,35,36,37,38,
  39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,
  76,77,78,79,80,81,88,89,94,99,101,105,106,108,110,111,112,113,114,115,117,119,122,125,126,130,133,134,
  144,145,146,149,152,160,164,165,166,169,172,173,174
 };
 for(int k:keys){add(a[k]);add(b[k]);}
 add(rd);add(128+lead(s)/500.);add(q.move.type);add(outside(t/4));add(t/4>=27);add(p[s].value(t/4,info.round));
 add(t/4==info.dor);add(red(t));add(q.move.start%9);add(publicN[t/4]);
 add(128+q.prior/34);add(128+q.projected/34);add(128+(q.projected-q.prior)/14);
 add(q.risk*.25);add(q.risk*.06);add(128+q.move.gain/24);
 add(accepted);add(a[0]-b[0]+5);add(128.+int(b[54])-int(a[54]));
 add(q.move.start/9);add(a[12]>12);add(a[22]+a[42]);add(b[22]+b[42]);
 return o;
}
#ifdef CALL_SAMPLES
struct CallObservation{OpenInput row;int who,orientation;};
inline static CallObservation openData[128];
inline static int openSize=0;
inline static long long callTotal=0;
inline static FILE* openFile=nullptr;
inline static const Policy* explorer=nullptr;
inline static RNG experiments{921003941u};
inline static int actor=-1;
inline static bool isChi=false,pending=false;
inline static CallOption imposed;
CallOption offerExperiment(int from,int s,int t,bool chi){
 if(pending&&actor==s&&isChi==chi){pending=false;return imposed;}
 auto old=considerCalls(s,t,chi);
 if(actor>=0||p[s].nm>=4||old.type==MINKAN||experiments.r()>.83)return old;
 // Restrict features to the visible proposal. No result, chosen tile,
 // seat/player id or private counterfactual is passed to the estimator.
 CallReport obs;auto before=kernel[s];kernel[s]=explorer;
 suggestCall(s,t,chi,&obs);kernel[s]=before;
 if(!obs.move.type||obs.move.type==MINKAN)return old;
 if(old.type&&(old.start!=obs.move.start||old.type!=obs.move.type))return old;
 assert(openSize<128);
 auto &entry=openData[openSize++];
 entry.row=momentum(s,t,obs,old.type!=0);entry.who=s;
 entry.orientation=old.type?-1:1;
 Game alt=*this;alt.wr=nullptr;alt.buffer=nullptr;alt.tracking=-1;
 actor=s;pending=true;isChi=chi;imposed=old.type?CallOption{}:obs.move;
 // Use the same table code for the entire alternative branch.
 alt.afterOffer(from,t);
 assert(!pending);actor=-1;
 entry.row.gain=alt.score0[s];entry.row.diff=alt.lead(s);
 return old;
}
void closeOpenings(){
 LOOP(i,openSize){
  auto&r=openData[i];r.row.gain=(r.row.gain-score0[r.who])*r.orientation;
  r.row.diff=(r.row.diff-lead(r.who))*r.orientation;
  assert(fwrite(&r.row,sizeof(OpenInput),1,openFile)==1);callTotal++;
 }
 openSize=0;
}
#endif
