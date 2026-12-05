#!/bin/sh
# 宿敌登场冒烟（对手人格 × 台词 × 音频身份浏览器公开面）：本地回环随机端口
# + headless-shell 经 smoke_voiced.html harness（iframe 加载产品入口）校验：
#   canvas 加载挂载 + 菜单人格选择器在位 + 对局泵帧/两帧真实渲染零异常
#   + 开局问候台词横幅公开面（人格 greet 文本/驻留字段）+ 音频身份公开面
#   （MOTIF 材料五变奏 + battleTension 边界）。控制台无 Uncaught。
set -u
cd "$(dirname "$0")/.." || exit 1
BIN="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell"
test -x "$BIN" || { echo "VOICED_SMOKE: no headless binary"; exit 1; }

PORT=$(python3 -I -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
DOM=/tmp/ag-voiced-dom.$$.html
CON=/tmp/ag-voiced-con.$$.log
python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
i=0
while [ "$i" -lt 50 ]; do
  if curl -s -o /dev/null "http://127.0.0.1:$PORT/scripts/smoke_voiced.html"; then break; fi
  i=$((i+1))
  sleep 0.2
done

"$BIN" --headless --disable-gpu --window-size=1280,800 --virtual-time-budget=30000 \
  --enable-logging=stderr --v=0 \
  "http://127.0.0.1:$PORT/scripts/smoke_voiced.html" > "$DOM" 2> "$CON"

grep -q "verdict=ALL_OK" "$CON" || {
  echo "VOICED_SMOKE: harness 未全绿:"
  grep "voiced-smoke" "$CON" | tail -n 8
  exit 1
}
if grep -E "Uncaught|Failed to load resource" "$CON" | grep -v "favicon" | head -n 5 | grep -q .; then
  echo "VOICED_SMOKE: page errors / missing resources:"
  grep -E "Uncaught|Failed to load resource" "$CON" | grep -v favicon | head -n 5
  exit 1
fi
echo "VOICED_SMOKE_OK"
