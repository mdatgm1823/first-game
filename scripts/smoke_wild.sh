#!/bin/sh
# 活局战场冒烟：headless-shell 跑两个 URL 面：
#   A) ?wild=1 直达：canvas 挂载 + 加载零未捕获异常（玩家局不输入，观测加载面）；
#   B) ?demo=1&wild=1 活局 demo 循环：[wild] 事件观测面（事件自动发生）+
#      [demo] 局循环日志 + 全程零异常。
# 用法: sh scripts/smoke_wild.sh [虚拟时间毫秒]   （默认 1200000）
set -u
cd "$(dirname "$0")/.." || exit 1
VT="${1:-1200000}"
BIN="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell"
test -x "$BIN" || { echo "WILD_SMOKE: 无 headless 二进制"; exit 1; }

PORT=$(python3 -I -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
DOM=/tmp/ag-wild-dom.$$.html
CON=/tmp/ag-wild-con.$$.log
DOM2=/tmp/ag-wilddemo-dom.$$.html
CON2=/tmp/ag-wilddemo-con.$$.log
python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
i=0
while [ "$i" -lt 50 ]; do
  if curl -s -o /dev/null "http://127.0.0.1:$PORT/index.html"; then break; fi
  i=$((i+1))
  sleep 0.2
done

# —— A) ?wild=1 加载面 ——
"$BIN" --headless --disable-gpu --window-size=1280,800 --virtual-time-budget=20000 \
  --dump-dom --enable-logging=stderr --v=0 \
  "http://127.0.0.1:$PORT/index.html?wild=1" > "$DOM" 2> "$CON"

grep -qi "<canvas" "$DOM" || { echo "WILD_SMOKE: DOM 中无 canvas"; exit 1; }
if grep -E "Uncaught|Failed to load resource" "$CON" | grep -v "favicon" | head -n 5 | grep -q .; then
  echo "WILD_SMOKE: ?wild=1 页面异常/资源缺失:"
  grep -E "Uncaught|Failed to load resource" "$CON" | grep -v favicon | head -n 5
  exit 1
fi
echo "---- ?wild=1 加载零异常 ----"

# —— B) 活局 demo 循环（事件观测面） ——
"$BIN" --headless --disable-gpu --window-size=1280,800 --virtual-time-budget="$VT" \
  --dump-dom --enable-logging=stderr --v=0 \
  "http://127.0.0.1:$PORT/index.html?demo=1&wild=1" > "$DOM2" 2> "$CON2"

grep -qi "<canvas" "$DOM2" || { echo "WILD_SMOKE: 活局 demo DOM 中无 canvas"; exit 1; }

WILD_LINES=$(grep -c '\[wild\]' "$CON2")
DEMO_LINES=$(grep -c '\[demo\]' "$CON2")
echo "---- 活局 demo：[wild] 事件日志 ($WILD_LINES 行) / [demo] 局日志 ($DEMO_LINES 行) ----"
grep '\[wild\]' "$CON2" | head -n 6
echo "----"

if [ "$WILD_LINES" -lt 1 ]; then
  echo "WILD_SMOKE: 无 [wild] 事件观测行——事件层未生效或虚拟时间不足"
  exit 1
fi
if [ "$DEMO_LINES" -lt 2 ]; then
  echo "WILD_SMOKE: [demo] 完整局不足 2 行——活局 demo 循环未跑起来"
  exit 1
fi

if grep -E "Uncaught|Failed to load resource" "$CON2" | grep -v "favicon" | head -n 5 | grep -q .; then
  echo "WILD_SMOKE: 活局 demo 页面异常/资源缺失:"
  grep -E "Uncaught|Failed to load resource" "$CON2" | grep -v favicon | head -n 5
  exit 1
fi

echo "WILD_SMOKE_OK wild_lines=${WILD_LINES} demo_lines=${DEMO_LINES}"
