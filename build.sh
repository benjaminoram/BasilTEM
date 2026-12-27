#!/bin/sh
# Joins src/ into the single file that GitHub Pages serves: index.html
cd "$(dirname "$0")/src" || exit 1
O=../index.html
LOGO="data:image/svg+xml;base64,$(base64 < logo.svg | tr -d '\n')"
{ cat head.html; echo '<style>'; cat app.css; echo '</style></head><body>'; sed "s|LOGO_DATA|$LOGO|" body.html; echo '<script id="engine">'; sed '/^if (typeof module/d' engine.js; echo '</script><script>'; cat data.js; echo '</script><script>'; cat app.js; echo '</script></body></html>'; } > "$O"
wc -c "$O"
