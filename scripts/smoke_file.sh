#!/bin/sh
# file:// 直开冒烟：headless-shell 以 file:// 协议直接加载 index.html，
# 校验 canvas 在 DOM、全程零未捕获异常、零资源缺失（AC1 的 file:// 路径）。
set -u
cd "$(dirname "$0")/.." || exit 1
BIN="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell"
test -x "$BIN" || { echo "FILE_SMOKE: 无 headless 二进制"; exit 1; }
URL="file://$(pwd)/index.html"
DOM=/tmp/ag-file-dom.$$.html
CON=/tmp/ag-file-con.$$.log
"$BIN" --headless --disable-gpu --window-size=1280,800 --virtual-time-budget=8000 \
  --dump-dom --enable-logging=stderr --v=0 "$URL" > "$DOM" 2> "$CON"
grep -qi "<canvas" "$DOM" || { echo "FILE_SMOKE: DOM 中无 canvas"; exit 1; }
if grep -E "Uncaught|Failed to load resource" "$CON" | grep -v "favicon" | head -n 5 | grep -q .; then
  echo "FILE_SMOKE: 页面异常/资源缺失:"
  grep -E "Uncaught|Failed to load resource" "$CON" | grep -v favicon | head -n 5
  exit 1
fi
echo "FILE_SMOKE_OK"
