#!/bin/sh
set -eu
cd "$(dirname "$0")"
D="${1:-../../outputs/academy}"
mkdir -p "$D"
python3 webcore.py "$D"
g++ -std=c++17 -O3 -march=native -fno-fast-math -ffp-contract=off -I.. -I../census -I. -I"$D" rate-driver.cpp -o "$D/rate-driver"
