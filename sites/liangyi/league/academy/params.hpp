#pragma once
// Residual policy. Inference takes public information, never a seed, wall,
// concealed opponent tile, future action, match index or player identifier.
enum Knob {
 PROGRESS, ACCEPT, WAIT, VALUE, DORA, LINK, DUO, YAKU, SIMPLE, ISOLATE,
 HONOR, BACK, RISK, FOLD, VISIBLE, DECLARE, FURITEN, OPENING, CLAIM,
 ADVANTAGE, ENDGAME, DANGER, FLUSH, BADWAIT, SHAPE, PAIRS, SACRIFICE, WALL,
 LIMIT, SIDE, PUSH, LAST, KNOBS
};
constexpr int CONTEXTS=48;
struct Policy {
 int revision=0;
 double v[KNOBS];
 // Four score situations × twelve public tactical contexts, additive updates over the global weights.
 double tweak[CONTEXTS][KNOBS];
};
struct Eval {
 int tile=-1,st=9,live=0,faces=0;bool ri=false,furiten=false;
 double merit=-1e8,risk=0,pay=0;
#ifdef REVIEW_CACHE
 // Only live during one rateTiles invocation. The same hand is described
 // again for the paired estimator, after its scalar merit has changed.
 bool planned=false;U outsMask=0;
 unsigned char plan[88]{};
 double planValue=0;
#endif
};
struct CallOption {int a=0,b=0,start=0,type=0;U ban=0;double gain=-1e6;};
