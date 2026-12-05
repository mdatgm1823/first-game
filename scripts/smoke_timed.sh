#!/bin/sh
# 限时决斗冒烟：headless-shell 经 harness（scripts/timed_smoke.html）iframe 加载
# index.html?timed=1，采样产品公开状态面（AG.Game.game / AG.View.timedHudState），
# 校验：
#   1) 产品以 mode=timed 开局（?timed=1 直达接线）；
#   2) 玩家回合计时窗口在走（0 < turnTimer < turnSeconds 观测 ≥1 次）；
#   3) 计时 HUD 观测面可见（timedHudState.visible 观测 ≥1 次）；
#   4) 告急翻转被观测（turnWarned===true 至少 1 次——15s 窗口走到底必跨阈值）；
#   5) 全程零未捕获异常、零资源缺失。
# 用法: sh scripts/smoke_timed.sh [虚拟时间毫秒]   （默认 20000）
set -u
cd "$(dirname "$0")/.." || exit 1
VT="${1:-20000}"
BIN="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell"
test -x "$BIN" || { echo "TIMED_SMOKE: 无 headless 二进制"; exit 1; }

PORT=$(python3 -I -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
DOM=/tmp/ag-timed-dom.$$.html
CON=/tmp/ag-timed-con.$$.log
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
  "http://127.0.0.1:$PORT/scripts/timed_smoke.html" > "$DOM" 2> "$CON"

grep -qi "<iframe" "$DOM" || { echo "TIMED_SMOKE: harness DOM 无 iframe"; exit 1; }

grep -q '\[timed-smoke\] product-started mode=timed' "$CON" || {
  echo "TIMED_SMOKE: 产品未以 mode=timed 开局（?timed=1 接线断裂）"
  grep '\[timed-smoke\]' "$CON" | head -5
  exit 1
}

SUMMARY=$(grep '\[timed-smoke\] summary' "$CON" | tail -1)
test -n "$SUMMARY" || { echo "TIMED_SMOKE: 缺 harness 汇总"; exit 1; }
echo "$SUMMARY"

TURN_OBS=$(echo "$SUMMARY" | sed 's/.*turnObserved=\([0-9]*\).*/\1/')
HUD_OBS=$(echo "$SUMMARY" | sed 's/.*hudVisible=\([0-9]*\).*/\1/')
WARN_OBS=$(echo "$SUMMARY" | sed 's/.*warnObserved=\([0-9]*\).*/\1/')
FLIGHT_OBS=$(echo "$SUMMARY" | sed 's/.*flightObserved=\([0-9]*\).*/\1/')

if [ "${TURN_OBS:-0}" -lt 1 ]; then
  echo "TIMED_SMOKE: 未观测到玩家回合计时窗口在走（turnObserved=${TURN_OBS}）"
  exit 1
fi
if [ "${HUD_OBS:-0}" -lt 1 ]; then
  echo "TIMED_SMOKE: 计时 HUD 观测面不可见（hudVisible=${HUD_OBS}）"
  exit 1
fi
if [ "${WARN_OBS:-0}" -lt 1 ]; then
  echo "TIMED_SMOKE: 告急翻转未被观测（warnObserved=${WARN_OBS}——15s 窗口走到底必跨阈值）"
  exit 1
fi
if [ "${FLIGHT_OBS:-0}" -lt 1 ]; then
  echo "TIMED_SMOKE: 未观测到发射（flightObserved=${FLIGHT_OBS}——超时自动发射未发生？）"
  exit 1
fi

if grep -E "Uncaught|Failed to load resource" "$CON" | grep -v "favicon" | head -n 5 | grep -q .; then
  echo "TIMED_SMOKE: 页面异常/资源缺失:"
  grep -E "Uncaught|Failed to load resource" "$CON" | grep -v favicon | head -n 5
  exit 1
fi

echo "TIMED_SMOKE_OK turn_observed=${TURN_OBS} hud_visible=${HUD_OBS} warn_observed=${WARN_OBS} flight_observed=${FLIGHT_OBS}"
