set -e
D=${LEAGUE_OUT:-"$PWD/output"}
../node_modules/.bin/esbuild viewer.js --bundle --minify --outfile="$D/viewer.js"
{ cat page.html; echo '<style>'; cat ../dist/ui/tiles.css; echo '</style><script>window.DATA='; cat "$D/stats.json"; echo ';window.RECORDS='; cat "$D/replays.json"; if test -s "$D/examples.json"; then echo ';window.EXAMPLES='; cat "$D/examples.json"; fi; echo ';</script><script>'; cat "$D/viewer.js"; echo '</script></html>'; } > "$D/League.html"
