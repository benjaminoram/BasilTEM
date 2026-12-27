#!/bin/sh
# Joins src/ into the single file that GitHub Pages serves: index.html
# The version label goes up by itself: when src/ differs from the last commit's VERSION, the number is one higher and the
# date is today.
set -e
cd "$(dirname "$0")/src"
OUT=../index.html

# The files listed in a folder's parts.txt, joined in that order inside one function, so that their names stay private
parts() { sed "s|^|$1/|" "$1/parts.txt"; }
joined() {
  echo "$2"
  echo "'use strict';"
  parts "$1" | xargs cat
  echo "$3"
}

SOURCES="head.html app.css body.html logo.svg data.js weather.js $(parts engine) $(parts app)"
SUM=$(cat $SOURCES engine/parts.txt app/parts.txt | cksum | tr ' ' '-')
LAST=$(git show HEAD:VERSION 2>/dev/null || cat ../VERSION)
read -r NUMBER DAY LAST_SUM <<EOF
$LAST
EOF
if [ "$LAST_SUM" != "$SUM" ]; then
  NUMBER=$((NUMBER + 1))
  DAY=$(date +%Y-%m-%d)
fi
echo "$NUMBER $DAY $SUM" > ../VERSION
SHOWN_DAY=$(LC_ALL=C date -d "$DAY" '+%-d %b %Y' 2>/dev/null || LC_ALL=C date -j -f %Y-%m-%d "$DAY" '+%-d %b %Y')
LOGO="data:image/svg+xml;base64,$(base64 < logo.svg | tr -d '\n')"

{
  cat head.html
  echo '<style>'
  cat app.css
  echo '</style></head><body>'
  sed "s|LOGO_DATA|$LOGO|;s|VER_NUM|$NUMBER|g;s|VER_DATE|$SHOWN_DAY|g" body.html
  echo '<script id="engine">' # the page also reads the text of this script to start its workers
  joined engine 'const HX = (() => {' 'return HX;
})();'
  echo '</script><script>'
  cat data.js
  echo '</script><script>'
  cat weather.js
  echo '</script><script>'
  joined app '(() => {' '})();'
  echo '</script></body></html>'
} > "$OUT"
echo "version $NUMBER, $SHOWN_DAY, $(wc -c < "$OUT") bytes"
