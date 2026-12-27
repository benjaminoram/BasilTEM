#!/bin/sh
# Joins src/ into the single file that GitHub Pages serves: index.html
# The version label goes up by itself: when src/ differs from the last commit's VERSION, the number is one higher and the date is today.
cd "$(dirname "$0")/src" || exit 1
O=../index.html
LOGO="data:image/svg+xml;base64,$(base64 < logo.svg | tr -d '\n')"
SUM=$(cat head.html app.css body.html logo.svg engine.js data.js weather.js app.js | cksum | tr ' ' '-')
OLD=$(git show HEAD:VERSION 2>/dev/null || cat ../VERSION 2>/dev/null || echo "5 none none")
read -r NUM ODAY OSUM <<EOF
$OLD
EOF
[ "$OSUM" = "$SUM" ] || { NUM=$((NUM + 1)); ODAY=$(date +%Y-%m-%d); }
echo "$NUM $ODAY $SUM" > ../VERSION
SHOW=$(python3 -c "import datetime,sys;d=datetime.date.fromisoformat(sys.argv[1]);print(d.day,d.strftime('%b %Y'))" "$ODAY")
{ cat head.html; echo '<style>'; cat app.css; echo '</style></head><body>'; sed "s|LOGO_DATA|$LOGO|;s|VER_NUM|$NUM|g;s|VER_DATE|$SHOW|g" body.html; echo '<script id="engine">'; sed '/^if (typeof module/d' engine.js; echo '</script><script>'; cat data.js; echo '</script><script>'; cat weather.js; echo '</script><script>'; cat app.js; echo '</script></body></html>'; } > "$O"
echo "version $NUM, $SHOW"; wc -c "$O"
