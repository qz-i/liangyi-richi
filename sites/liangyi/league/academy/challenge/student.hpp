#include "guard.hpp"
#include "after.hpp"
#ifdef READ_AFTER
#include "read-after.hpp"
#endif
#ifdef READ_RISK
#include "read-risk.hpp"
#endif
// New policies only. The controls never inspect other hands or the wall.
inline static int watched=-1;
inline static long long events[26]={};
void trialHand(){
 int s=watched;if(s<0)return;
 auto&q=h.s[s];
 events[0]++;events[1]+=q.won;events[2]+=q.dealt;events[3]+=q.open;events[4]+=!!q.ri;
 events[5]+=q.disc;events[6]+=q.delta*q.won;events[7]+=q.delta*q.dealt;events[8]+=!h.nw;
 events[9]+=!h.nw&&q.ready;events[10]+=q.won&&h.from==255;events[11]+=q.ri;events[12]+=q.decl;
 events[13]+=q.melds;events[14]+=q.furiten;events[15]+=q.deadwait;events[16]+=q.faces;events[17]+=q.unseen;events[18]+=q.live;
 events[19]+=q.won&&q.open;events[20]+=q.dealt&&q.open;events[21]+=q.won&&q.ri;events[22]+=q.dealt&&q.ri;
 events[23]+=q.won?q.disc:0;events[24]+=q.delta;events[25]+=q.won&&bool(q.kan);
}
#include "choices.hpp"
#include "melds.hpp"
#include "regret.hpp"
#ifdef ROAD_PRED
#include "route.hpp"
#endif
#ifdef ROAD_POLICY
#include "navigate.hpp"
#endif
