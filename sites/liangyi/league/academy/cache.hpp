// Lossless acceleration for repeated evaluation on fixed deals. An outcome
// can only be reused if every action that could have changed is identical.
// Any divergence replays that entire match from its original shuffled wall.
// The final check and all held-out games always bypass this optimization.
struct ChoiceMemory {
 Player x;Info info;U safe[4],rivers[4],ban;
 int score[4];int rd,nkan,pot,redraw,tile,type,a,b;
 B pub[34],open[4],discards[4],ri[4],wind[4];bool isCall,chi;
};
struct CachedMatch {
 vector<ChoiceMemory> choices[CONTEXTS];MatchRow result;
 void clear(){for(auto&x:choices)x.clear();}
};
