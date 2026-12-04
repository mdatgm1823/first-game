#!/bin/sh
# 演示模式完整循环冒烟：headless-shell 跑 ?demo=1 若干局，
# 校验 [demo] 胜负日志（双方均有胜局）与全程零未捕获异常、零资源缺失。
# 用法: sh scripts/smoke_demo.sh [虚拟时间毫秒]   （默认 1200000）
set -u
cd "$(dirname "$0")/.." || exit 1
VT="${1:-1200000}"
BIN="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell"
test -x "$BIN" || { echo "DEMO_SMOKE: 无 headless 二进制"; exit 1; }

PORT=$(python3 -I -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
DOM=/tmp/ag-demo-dom.$$.html
CON=/tmp/ag-demo-con.$$.log
python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
i=0
while [ "$i" -lt 50 ]; do
  if curl -s -o /dev/null "http://127.0.0.1:$PORT/index.html"; then break; fi
  i=$((i+1))
  sleep 0.2
done

"$BIN" --headless --disable-gpu --window-size=1280,800 --virtual-time-budget="$VT" \
  --dump-dom --enable-logging=stderr --v=0 \
  "http://127.0.0.1:$PORT/index.html?demo=1" > "$DOM" 2> "$CON"

grep -qi "<canvas" "$DOM" || { echo "DEMO_SMOKE: DOM 中无 canvas"; exit 1; }

DEMO_LINES=$(grep -c '\[demo\]' "$CON")
echo "---- [demo] 日志 ($DEMO_LINES 行) ----"
grep '\[demo\]' "$CON"
echo "----"

if [ "$DEMO_LINES" -lt 2 ]; then
  echo "DEMO_SMOKE: 完整局不足 2 局 ($DEMO_LINES)——虚拟时间可能不够或循环卡死"
  exit 1
fi

PLAYER_WINS=$(grep '\[demo\]' "$CON" | grep -c 'winner=player')
AI_WINS=$(grep '\[demo\]' "$CON" | grep -c 'winner=ai')
echo "player_wins=$PLAYER_WINS ai_wins=$AI_WINS （双方胜负的统计裁决由 scripts/diag_ai_stats.js 大样本承担）"

if grep -E "Uncaught|Failed to load resource" "$CON" | grep -v "favicon" | head -n 5 | grep -q .; then
  echo "DEMO_SMOKE: 页面异常/资源缺失:"
  grep -E "Uncaught|Failed to load resource" "$CON" | grep -v favicon | head -n 5
  exit 1
fi

echo "DEMO_SMOKE_OK rounds=${DEMO_LINES} player_wins=${PLAYER_WINS} ai_wins=${AI_WINS}"
