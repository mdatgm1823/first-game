#!/bin/sh
# 键盘面冒烟：headless-shell 经 harness（scripts/keys_smoke.html）iframe 加载
# index.html（菜单态），合成 DOM 键盘事件逐键驱动产品 Input 层，校验：
#   1) 菜单态回车开局（键盘面 startGame 接线）；
#   2) 对局键 4 切三连散射、q 用修复包（新增条目键位接线）；
#   3) 对局键 R 重开一局（键盘面重开接线）；
#   4) 全程零未捕获异常、零资源缺失。
# 用法: sh scripts/smoke_keys.sh [虚拟时间毫秒]   （默认 30000）
set -u
cd "$(dirname "$0")/.." || exit 1
VT="${1:-30000}"
BIN="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell"
test -x "$BIN" || { echo "KEYS_SMOKE: 无 headless 二进制"; exit 1; }

PORT=$(python3 -I -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
DOM=/tmp/ag-keys-dom.$$.html
CON=/tmp/ag-keys-con.$$.log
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
  "http://127.0.0.1:$PORT/scripts/keys_smoke.html" > "$DOM" 2> "$CON"

grep -qi "<iframe" "$DOM" || { echo "KEYS_SMOKE: harness DOM 无 iframe"; exit 1; }

grep -q '\[keys-smoke\] summary' "$CON" || {
  echo "KEYS_SMOKE: 缺 harness 汇总"
  grep '\[keys-smoke\]' "$CON" | tail -5
  exit 1
}
grep '\[keys-smoke\]' "$CON"

grep -q 'verdict=ALL_OK' "$CON" || { echo "KEYS_SMOKE: 键位断言存在 bad/超时"; exit 1; }
grep -q '\[keys-smoke\] s1 menu-enter ok' "$CON" || { echo "KEYS_SMOKE: 菜单回车开局未观测"; exit 1; }
grep -q '\[keys-smoke\] s2 weapon-key-4 ok' "$CON" || { echo "KEYS_SMOKE: 弹种键 4 未观测"; exit 1; }
grep -q '\[keys-smoke\] s3 item-key-q ok' "$CON" || { echo "KEYS_SMOKE: 道具键 q 未观测"; exit 1; }
grep -q '\[keys-smoke\] s4 restart-key-r ok' "$CON" || { echo "KEYS_SMOKE: 重开键 R 未观测"; exit 1; }

if grep -E "Uncaught|Failed to load resource" "$CON" | grep -v "favicon" | head -n 5 | grep -q .; then
  echo "KEYS_SMOKE: 页面异常/资源缺失:"
  grep -E "Uncaught|Failed to load resource" "$CON" | grep -v favicon | head -n 5
  exit 1
fi

echo "KEYS_SMOKE_OK（菜单回车开局/弹种键4/道具键q/重开键R 全部经真实键事件生效，零异常）"
