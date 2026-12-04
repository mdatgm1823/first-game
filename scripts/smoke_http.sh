#!/bin/sh
# http 静态服务冒烟（与冻结断言 A2 同判据）：本地回环随机端口 + headless-shell
# 加载 index.html，校验 DOM 有 canvas、控制台无 Uncaught、无资源缺失。
set -u
cd "$(dirname "$0")/.." || exit 1
BIN="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell"
test -x "$BIN" || { echo "HTTP_SMOKE: no headless binary"; exit 1; }

PORT=$(python3 -I -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
DOM=/tmp/ag-http-dom.$$.html
CON=/tmp/ag-http-con.$$.log
python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
i=0
while [ "$i" -lt 50 ]; do
  if curl -s -o /dev/null "http://127.0.0.1:$PORT/index.html"; then break; fi
  i=$((i+1))
  sleep 0.2
done

"$BIN" --headless --disable-gpu --window-size=1280,800 --virtual-time-budget=8000 \
  --dump-dom --enable-logging=stderr --v=0 \
  "http://127.0.0.1:$PORT/index.html" > "$DOM" 2> "$CON"

grep -qi "<canvas" "$DOM" || { echo "HTTP_SMOKE: no canvas in DOM"; exit 1; }
if grep -E "Uncaught|Failed to load resource" "$CON" | grep -v "favicon" | head -n 5 | grep -q .; then
  echo "HTTP_SMOKE: page errors / missing resources:"
  grep -E "Uncaught|Failed to load resource" "$CON" | grep -v favicon | head -n 5
  exit 1
fi
echo "HTTP_SMOKE_OK"
