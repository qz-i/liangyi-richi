#!/bin/sh
set -eu
cd "$(dirname "$0")"
D="${1:-../../outputs/academy}"
ZIG="${ZIG:-zig}"
mkdir -p "$D"
python3 webcore.py "$D"
"$ZIG" c++ -target wasm32-freestanding -std=c++17 -O3 -fno-exceptions -fno-rtti -fno-fast-math -ffp-contract=off -fno-builtin -mbulk-memory -nostdlib -Wl,--no-entry -Wl,--strip-all -Wl,--export-memory -Wl,-z,stack-size=524288 -I../census -I. -I"$D" review.cpp -o "$D/engine.wasm"
