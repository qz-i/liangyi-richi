#!/usr/bin/env bash
# Work from an extracted Source.zip. This script never trains or modifies a policy.
set -euo pipefail
cd "$(dirname "$0")"
export OPENBLAS_NUM_THREADS=1
export LEAGUE_OUT="${LEAGUE_OUT:-$PWD/output}"
SEARCH_OUT="${SEARCH_OUT:-$PWD/search}"
mkdir -p "$LEAGUE_OUT/raw" "$SEARCH_OUT"
BUILD="$(mktemp -d "$PWD/.replay-XXXXXXXX")"
trap 'rm -rf -- "$BUILD"' EXIT
case "${1:-records}" in
 records)
  # Rebuild the saved scores and the interactive target replays from the saved manifest.
  cp -f fixtures/{models.dat,run.log,state.txt,hits.tsv} "$SEARCH_OUT/"
  ;;
 full)
  # Exactly one foreground simulation job at a time.
  cp -f fixtures/models.dat "$LEAGUE_OUT/"
  g++ -O3 -march=native -std=c++17 main.cpp -o "$BUILD/league"
  "$BUILD/league" "$LEAGUE_OUT/models.dat" 106260 "$LEAGUE_OUT/raw" 2>"$LEAGUE_OUT/run.log"
  python3 extract.py
  python3 analysis.py
  node verify.mjs
  g++ -O3 -march=native -std=c++17 recount.cpp -o "$BUILD/recount"
  "$BUILD/recount" "$LEAGUE_OUT/raw" "$BUILD/control.csv"
  test "$(wc -l < "$BUILD/control.csv")" -eq 1
  if [ -n "${ORIGINAL_LEAGUE:-}" ]; then
    "$BUILD/recount" "$ORIGINAL_LEAGUE/raw" "$LEAGUE_OUT/changes.csv"
    python3 corrections.py "$ORIGINAL_LEAGUE"
  else
    python3 - <<'PY'
from defs import *
p=OUT/'stats.json'
result=json.loads(p.read_text())
saved=json.loads((ROOT/'fixtures/comparison.json').read_text())
result['tables'].update(saved['tables'])
result['info']['missed']=saved['missed']
p.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')))
(OUT/'examples.json').write_bytes((ROOT/'fixtures/examples.json').read_bytes())
PY
  fi
  bash render.sh
  g++ -O3 -march=native -std=c++17 chase.cpp -o "$BUILD/chase"
  "$BUILD/chase" "$LEAGUE_OUT" "$SEARCH_OUT" 2>"$SEARCH_OUT/run.log"
  cp -f "$LEAGUE_OUT/models.dat" "$SEARCH_OUT/"
  ;;
 *) echo "Choose records or full" >&2; exit 2;;
esac
mkdir -p "$BUILD/raw"
g++ -O3 -march=native -std=c++17 capture.cpp -o "$BUILD/capture"
"$BUILD/capture" "$SEARCH_OUT/models.dat" "$SEARCH_OUT/hits.tsv" "$BUILD/raw" >"$SEARCH_OUT/hands.json"
node package-chase.mjs "$SEARCH_OUT"
