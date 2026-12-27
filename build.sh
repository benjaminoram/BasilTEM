#!/bin/sh
# Joins src/ into the single file that GitHub Pages serves: index.html
cd "$(dirname "$0")/src" || exit 1
O=../index.html
{ cat head.html; echo '<style>'; cat app.css; echo '</style></head><body>'; cat body.html; echo '<script id="engine">'; sed '/^if (typeof module/d' engine.js; echo '</script><script>'; cat data.js; echo '</script><script>'; cat app.js; echo '</script></body></html>'; } > "$O"
wc -c "$O"
