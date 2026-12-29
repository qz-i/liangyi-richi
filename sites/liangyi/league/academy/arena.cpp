#include "engine.hpp"
Weight bank[256];Policy model[256];int ancestor[256];
istream& operator>>(istream&in,Weight&z){return in>>z.id>>z.noise>>z.pair>>z.near>>z.gap>>z.center>>z.honor>>z.dora>>z.defense>>z.call>>z.riichi>>z.kan>>z.mirror>>z.advance>>z.outs>>z.smart;}
void put(Game&g,int seat,int id){
 g.w[seat]=bank[id];g.kernel[seat]=id>24?model+id:nullptr;
}
struct FixedArena {
 vector<CachedMatch> reference,trial;
 vector<int> changed;
 Policy prev{};int lastIDs[4],lastCount=0,best=-1;double bestPT=0;
 U mask=0;u32 lastSeed=0;
 void begin(int*ids,int count,u32 prefix){
  const auto&z=model[ids[0]];
  if(lastSeed!=prefix||lastCount!=count||!equal(ids,ids+4,lastIDs)){
   copy(ids,ids+4,lastIDs);lastSeed=prefix;lastCount=count;reference.resize(count);trial.resize(count);best=-1;
  }
  changed.clear(); mask=0;
  if(best<0||memcmp(z.v,prev.v,sizeof(z.v)))mask=bit(CONTEXTS)-1;
  else LOOP(i,CONTEXTS)if(memcmp(z.tweak[i],prev.tweak[i],sizeof(z.tweak[i])))mask|=bit(i);
 }
 MatchRow play(Game&g,int j,int s,u32 seed,int dealer) {
  if(mask!=bit(CONTEXTS)-1&&g.same(s,reference[j],mask))return reference[j].result;
  auto&t=trial[j];t.clear();g.buffer=&t;g.tracking=s;
  t.result=g.play(j,seed,dealer,nullptr);changed.push_back(j);
  g.tracking=-1;g.buffer=nullptr;return t.result;
 }
 void end(int wins,double pt,int id){
  if(wins>best||(wins==best&&pt>bestPT+1e-8)){
   for(int j:changed)swap(reference[j],trial[j]);
   prev=model[id];best=wins;bestPT=pt;
  }
 }
};
int main(int argc,char**argv){
 if(argc!=2)return 1;init();Weight z;ifstream file(argv[1]);while(file>>z)bank[z.id]=z;
 if(!bank[24].id)return 2;
 Game g{};FixedArena cache;int mode;cout<<setprecision(12);
 while(cin>>mode){
  if(mode==1||mode==5){
   int id,parent;cin>>id>>parent;ancestor[id]=parent;bank[id]=bank[parent];bank[id].id=id;
   auto&m=model[id];m.revision=(id-25)/3;if(mode==5)cin>>m.revision;LOOP(i,KNOBS)cin>>m.v[i];LOOP(j,CONTEXTS)LOOP(i,KNOBS)cin>>m.tweak[j][i];
   Game::prepareTable(bank[id]);continue;
  }
  int count,ids[4];u32 prefix;
  cin>>prefix>>count>>ids[0]>>ids[1]>>ids[2]>>ids[3];
  string path;unique_ptr<Writer>wr;
  if(mode==2){cin>>path;wr=make_unique<Writer>(path);}
  long long net=0;double pt=0,rank=0;int wins=0,places[4]={},ties=0;
  int hands=0,wons=0,paid=0,draws=0,ri=0,open=0;
  RNG seeds{prefix};if(mode==4)cache.begin(ids,count,prefix);
  LOOP(j,count){
    // Balanced across the four relative starting winds. Reverse seating
    // within successive blocks. The seed stream never depends on results.
    int s=j%4;SEAT(k){int i=k?(1+(k-1+j/16)%3):0;put(g,(s+k)%4,ids[i]);}
    u32 seed=seeds.next();
    int dealer=(s+(j/4+j)%4)%4;
    auto res=mode==4?cache.play(g,j,s,seed,dealer):g.play(j,seed,dealer,wr.get());
    int above=0,tied=0;SEAT(k){above+=(res.end[k]>res.end[s]);tied+=(res.end[k]==res.end[s]);}
    if(tied==1)places[above]++;else ++ties;
    wins+=res.rank[s]==1.;rank+=res.rank[s];pt+=res.pt[s];net+=round(res.end[s]-25000);hands+=res.hands;
    if(mode==3){
      cout<<j<<","<<seed<<","<<s<<","<<dealer<<","<<int(res.hands);
      SEAT(k)cout<<","<<int(res.ids[k]);
      SEAT(k)cout<<","<<res.end[k];
      cout<<","<<res.rank[s]<<","<<res.pt[s]<<"\n";
    }
  }
  if(wr){fclose(wr->hands);fclose(wr->wins);fclose(wr->events);fclose(wr->matches);g.wr=nullptr;}
  if(mode==4)cache.end(wins,pt,ids[0]);
  cout<<wins<<" "<<rank/count<<" "<<pt/count<<" "<<net/(double)count<<" "<<hands<<" "<<ties;
  SEAT(k)cout<<" "<<places[k];cout<<endl;
 }
 return 0;
}
