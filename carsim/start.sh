#!/bin/bash
echo ""
echo "  ██╗   ██╗███████╗███████╗    ███╗   ███╗██╗    ██╗"
echo "  ███╗  ██║██╔════╝██╔════╝    ████╗ ████║██║    ██║"
echo "  ██╔██╗██║█████╗  ███████╗    ██╔████╔██║██║ █╗ ██║"
echo "  ██║╚████║██╔══╝  ╚════██║    ██║╚██╔╝██║██║███╗██║"
echo "  ██║ ╚███║██║     ███████║    ██║ ╚═╝ ██║╚███╔███╔╝"
echo "  ╚═╝  ╚══╝╚═╝     ╚══════╝    ╚═╝     ╚═╝ ╚══╝╚══╝ "
echo ""
echo "  🏎️  NFS Most Wanted — 3D Web Edition"
echo "  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
cd "$(dirname "$0")"
PORT=8080
if command -v python3 &>/dev/null; then
  echo "  ✅ Server starting at → http://localhost:$PORT"
  echo "  📂 Open your browser and go to: http://localhost:$PORT"
  echo "  🔴 Press Ctrl+C to stop"
  echo ""
  python3 -m http.server $PORT
elif command -v python &>/dev/null; then
  python -m SimpleHTTPServer $PORT
elif command -v node &>/dev/null; then
  npx serve -p $PORT .
else
  echo "  ❌ No server found. Install Python3 or Node.js"
  echo "  Or just open index.html directly in Chrome."
fi
