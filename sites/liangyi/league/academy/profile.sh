#!/bin/sh
set -eu
cd "$(dirname "$0")"
D="${1:-../../outputs/academy}"
python3 weave.py "$D"
sed -e '/^struct Game{/i static int hist[5][19][9];' \
 -e '/^   if(ron(s,tile,false))break;/a\   if(!x.ri\&\&!dec)hist[x.nm][min(18,x.discards)][x.wait?0:shanten(x)]++;' \
 -e '/^  int s=dealer,mode=0/i\  SEAT(j)hist[0][0][p[j].wait?0:shanten(p[j])]++;' "$D/engine.hpp" > "$D/profile-game.hpp"
g++ -std=c++17 -O3 -march=native -ffp-contract=off -I.. -I../census -I. -I"$D" profile.cpp -o "$D/profile"
"$D/profile" "$D/ancestors.dat" > prior.hpp
