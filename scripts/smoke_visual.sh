#!/bin/sh
# 视觉面冒烟（暮光战线新增面）：本地回环随机端口 + headless-shell 经
# visual_smoke.html harness（iframe 加载产品入口）校验：
#   canvas 加载后非空挂载 + 设计令牌/缓动库/渲染管线公开面在位
#   + 世界主题联动就绪 + 连续两帧真实渲染零异常 + 控制台无 Uncaught。
set -u
cd "$(dirname "$0")/.." || exit 1
BIN="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell"
test -x "$BIN" || { echo "VISUAL_SMOKE: no headless binary"; exit 1; }

PORT=$(python3 -I -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
DOM=/tmp/ag-visual-dom.$$.html
CON=/tmp/ag-visual-con.$$.log
python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
i=0
while [ "$i" -lt 50 ]; do
  if curl -s -o /dev/null "http://127.0.0.1:$PORT/scripts/visual_smoke.html"; then break; fi
  i=$((i+1))
  sleep 0.2
done

"$BIN" --headless --disable-gpu --window-size=1280,800 --virtual-time-budget=30000 \
  --enable-logging=stderr --v=0 \
  "http://127.0.0.1:$PORT/scripts/visual_smoke.html" > "$DOM" 2> "$CON"

grep -q "verdict=ALL_OK" "$CON" || {
  echo "VISUAL_SMOKE: harness 未全绿:"
  grep "visual-smoke" "$CON" | tail -n 8
  exit 1
}
if grep -E "Uncaught|Failed to load resource" "$CON" | grep -v "favicon" | head -n 5 | grep -q .; then
  echo "VISUAL_SMOKE: page errors / missing resources:"
  grep -E "Uncaught|Failed to load resource" "$CON" | grep -v favicon | head -n 5
  exit 1
fi
echo "VISUAL_SMOKE_OK"
