#!/bin/sh
# 双人热座冒烟：headless-shell 经 harness（scripts/two_smoke.html）iframe 加载
# index.html?two=1，合成键盘事件驱动 P1/P2 轮流发射，校验：
#   1) [two] 观测面日志（局开始/逐回合操作者切换）≥3 行；
#   2) [two-smoke] harness 汇总存在且观测到回合切换（≥2 次）；
#   3) 全程零未捕获异常、零资源缺失。
# 用法: sh scripts/smoke_two_player.sh [虚拟时间毫秒]   （默认 30000）
set -u
cd "$(dirname "$0")/.." || exit 1
VT="${1:-30000}"
BIN="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell"
test -x "$BIN" || { echo "TWO_SMOKE: 无 headless 二进制"; exit 1; }

PORT=$(python3 -I -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
DOM=/tmp/ag-two-dom.$$.html
CON=/tmp/ag-two-con.$$.log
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
  "http://127.0.0.1:$PORT/scripts/two_smoke.html" > "$DOM" 2> "$CON"

grep -qi "<iframe" "$DOM" || { echo "TWO_SMOKE: harness DOM 无 iframe"; exit 1; }

TWO_LINES=$(grep -c '\[two\]' "$CON")
echo "---- [two] 日志 ($TWO_LINES 行) ----"
grep '\[two\]' "$CON" | head -20
echo "----"
grep '\[two-smoke\]' "$CON" | tail -5

if [ "$TWO_LINES" -lt 3 ]; then
  echo "TWO_SMOKE: [two] 日志不足 3 行 ($TWO_LINES)——双人局未按约定输出"
  exit 1
fi

grep -q '\[two\] 局开始' "$CON" || { echo "TWO_SMOKE: 缺 [two] 局开始日志"; exit 1; }
TURN_LOGS=$(grep -c '\[two\] 回合 .*操作者=P' "$CON")
if [ "$TURN_LOGS" -lt 2 ]; then
  echo "TWO_SMOKE: 逐回合操作者日志不足 2 行 ($TURN_LOGS)"
  exit 1
fi
grep -q '\[two-smoke\] summary' "$CON" || { echo "TWO_SMOKE: 缺 harness 汇总"; exit 1; }
SWITCHES=$(grep '\[two-smoke\] summary' "$CON" | sed 's/.*turnSwitches=\([0-9]*\).*/\1/' | tail -1)
if [ "${SWITCHES:-0}" -lt 2 ]; then
  echo "TWO_SMOKE: harness 仅观测到 $SWITCHES 次回合切换（需 ≥2：P1↔P2 各至少一次）"
  exit 1
fi
grep -q '\[two-smoke\] product-started mode=two' "$CON" || { echo "TWO_SMOKE: 产品未以 mode=two 开局"; exit 1; }

if grep -E "Uncaught|Failed to load resource" "$CON" | grep -v "favicon" | head -n 5 | grep -q .; then
  echo "TWO_SMOKE: 页面异常/资源缺失:"
  grep -E "Uncaught|Failed to load resource" "$CON" | grep -v favicon | head -n 5
  exit 1
fi

echo "TWO_SMOKE_OK two_lines=${TWO_LINES} turn_logs=${TURN_LOGS} switches=${SWITCHES} presses=$(grep '\[two-smoke\] summary' "$CON" | sed 's/.*presses=\([0-9]*\).*/\1/' | tail -1)"
