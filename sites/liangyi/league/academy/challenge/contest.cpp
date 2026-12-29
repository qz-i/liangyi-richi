// Four seats, one complete hanchan per row. No shortcuts or early exits.
// All matches use the original core. The driver supplies a frozen schedule.
#if defined(__AVX512F__) && !defined(REVIEW_SCALAR)
#define REVIEW_VECTOR
#include "forest.hpp"
#endif
#define REVIEW_CACHE
#include "trees.hpp"
#ifdef ROAD_POLICY
#include "network.hpp"
#include "supply.hpp"
#include "utility.hpp"
#include "equity.hpp"
#endif
#include "audit-game.hpp"
Weight shared; Policy bot[64];
static Game start;
static Weight& base=shared;
static Policy teacher;
#ifdef ROAD_ROLL
#include "alternative.hpp"
#endif
static int input[640],seat,draw,seq[32],nLegal;
static bool visible[136];static U ban;
#include "visible.hpp"
void reviewMoves(bool detail){
 int id,len;cin>>id>>len;assert(len<=640&&id>=8&&id<64);
 LOOP(i,len)cin>>input[i];teacher=bot[id];readVisible();
#ifdef ROAD_POLICY
 if(teacher.revision>=200){
  Game::RouteMove list[32];int n=start.pathOptions(seat,draw,ban,list,true);
  cout<<n;
  LOOP(i,n){
   auto&m=list[i];auto&v=m.eval;
   cout<<" "<<v.tile+(v.ri?136:0)<<" "<<v.st<<" "<<v.live<<" "<<v.merit<<" "<<m.price.mean<<" "<<m.price.risk;
   for(auto a:m.adj)cout<<" "<<a;
   if(detail)LOOP(z,32)cout<<" "<<m.outcome.p[z];
  }
  cout<<endl;return;
 }
#endif
 Game::Candidate items[32];
 int n=start.studentOptions(seat,draw,ban,items,true);
 start.pairedRevision(seat,items,n);start.integrateReference(seat,draw,ban,items,n);start.correctPlacement(seat,items,n);start.applyLessons(seat,items,n);
 cout<<n;
 LOOP(i,n){
  auto &m=items[i];auto&v=m.eval;
  cout<<" "<<v.tile+(v.ri?136:0)<<" "<<v.st<<" "<<v.live<<" "<<v.merit<<" "<<m.price.mean<<" "<<m.price.risk;
  if(detail){double v[64];start.lessonFeatures(v,seat,m);for(auto a:v)cout<<" "<<a;}
  else for(auto a:m.adj)cout<<" "<<a;
 }
 cout<<endl;
}
void readModel(int i) {
 auto&m=bot[i];cin>>m.revision;
 LOOP(k,KNOBS)cin>>m.v[k];
 if(m.revision>=100)LOOP(k,KNOBS*4)cin>>m.tweak[k/KNOBS][k%KNOBS];
}
int main(int argc,char**argv){
#ifdef READ_RISK
 assert(argc==2);Game::riskFile=fopen(argv[1],"wb");assert(Game::riskFile);
#elif defined(CALL_SAMPLES)
 assert(argc==3);Game::openFile=fopen(argv[1],"wb");assert(Game::openFile);Game::experiments.v=stoul(argv[2]);Game::explorer=&bot[12];
 static_assert(sizeof(Game::OpenInput)==256);
#elif defined(PAIR_SAMPLES)
 assert(argc==3);Game::pairedLog=fopen(argv[1],"wb");assert(Game::pairedLog);Game::mutations.v=stoul(argv[2]);Game::reference=&bot[0];
 static_assert(sizeof(Game::Diff)==260);
#elif defined(READ_AFTER)
 assert(argc==2);Game::trainFile=fopen(argv[1],"wb");assert(Game::trainFile);
 static_assert(sizeof(Game::PostLabel)==212);
#endif
 ios::sync_with_stdio(false);cin.tie(nullptr);
 init();
 auto&z=shared;z.id=37;
 if(!(cin>>z.noise>>z.pair>>z.near>>z.gap>>z.center>>z.honor>>z.dora>>z.defense>>z.call>>z.riichi>>z.kan>>z.mirror>>z.advance>>z.outs>>z.smart))return 2;
 Game::mentor=bot;Game::prepareTable(z);cout<<setprecision(13);
 int op;
 while(cin>>op){
#ifdef ROAD_ROLL
  if(op==7){generatePairs();continue;}
#endif
  if(op==3||op==6){reviewMoves(op==6);continue;}
  if(op==5){string name;cin>>name;research::risk.read(name+"/risk.tree",80);research::value.read(name+"/value.tree",204);
#ifdef ROAD_POLICY
   shelf::load(name+"/supply-v1.supply");
   horizon::net.read(name+"/policy.net");
   paired::model.read(name+"/judge.linear");
   tables::scores.read(name+"/south.eq");
#endif
   if(ifstream(name+"/opening.tree"))research::opening.read(name+"/opening.tree",248);
   if(ifstream(name+"/paired.tree"))research::paired.read(name+"/paired.tree",252);continue;}
  if(op==1){int i;cin>>i;assert(i>=0&&i<64);readModel(i);continue;}
  if(op!=2)return 3;
  int n;string path;cin>>n>>path;
  bool record=path!="-";ofstream trace;
  if(record){
   trace.open(path);assert(trace);
   trace<<"n,seed,seat,dealer,a,b,c,d,points0,points1,points2,points3,rank,pt,hands\n";
   trace<<setprecision(13);
  }
  Game g{};
#ifdef LOG_TRAJECTORIES
  if(!record)throw runtime_error("recording path required");
  Writer recordGame(path+".raw");
#endif
  int pos[8]={},first=0,pair=0,ties=0;double pts=0,net=0,rank=0;
  fill(begin(Game::events),end(Game::events),0LL);
  LOOP(j,n){
   u32 seed;int d,s,id[4];cin>>seed>>s>>d;assert(cin&&s>=0&&s<4&&d>=0&&d<4);
   SEAT(k){
    cin>>id[k];assert(id[k]>=0&&id[k]<64&&bot[id[k]].revision>0);
    g.w[k]=shared;g.kernel[k]=&bot[id[k]];
   }
   Game::watched=s;
#ifdef LOG_TRAJECTORIES
   MatchRow a=g.play(j,seed,d,&recordGame);
#else
   MatchRow a=g.play(j,seed,d,nullptr);
#endif
   double r=a.rank[s];int count=0;SEAT(k)count+=g.score0[k]==g.score0[s];
   ties+=count>1;pos[int(2*r)-2]++;
   first+=r==1.;pair+=r<=2.;
   pts+=a.pt[s];rank+=r;net+=a.end[s]-25000.;
   if(record){
    trace<<j<<','<<seed<<','<<s<<','<<d;
    SEAT(k)trace<<','<<id[k];SEAT(k)trace<<','<<a.end[k];
    trace<<','<<r<<','<<a.pt[s]<<','<<int(a.hands)<<'\n';
   }
  }
  if(record)trace.close();
#ifdef LOG_TRAJECTORIES
  for(FILE*f:{recordGame.matches,recordGame.hands,recordGame.events,recordGame.wins})
   if(fclose(f))throw runtime_error("failed to close trajectory");
#endif
  cout<<first<<" "<<pair<<" "<<rank/n<<" "<<pts/n<<" "<<net/n<<" "<<ties;
  LOOP(j,7)cout<<" "<<pos[j];
  for(auto v:Game::events)cout<<" "<<v;
  cout<<endl;
#ifdef READ_RISK
  cerr<<Game::guardRows<<" training opportunities, "<<Game::guardWon<<" positive\n";
#elif defined(CALL_SAMPLES)
  cerr<<Game::callTotal<<" opening outcomes\n";
#elif defined(PAIR_SAMPLES)
  cerr<<Game::pairTotal<<" paired outcomes\n";
#elif defined(READ_AFTER)
  cerr<<accumulate(begin(Game::totals),end(Game::totals),0LL)<<" survivor targets. ";for(auto r:Game::totals)cerr<<r<<" ";cerr<<"\n";
#endif
 }
}
