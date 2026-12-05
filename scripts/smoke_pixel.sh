#!/bin/sh
# 像素世界层冒烟（拟真现场 HUD 同批新增面）：本地回环随机端口 + headless-shell
# 经 pixel_smoke.html harness（iframe 加载产品入口）校验：
#   canvas 非空挂载 + PIXEL 令牌组（色板派生尺寸/三主题互异）+ 像素/现场 HUD
#   公开面在位 + pve 局徽标可见与幽灵标签五项在场 + 菜单/对局两帧真实渲染
#   零异常 + quantizePass 真实执行（真 2d 数据面量化 ∈ 色板）+ 控制台无 Uncaught。
set -u
cd "$(dirname "$0")/.." || exit 1
BIN="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell"
test -x "$BIN" || { echo "PIXEL_SMOKE: no headless binary"; exit 1; }

PORT=$(python3 -I -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')
DOM=/tmp/ag-pixel-dom.$$.html
CON=/tmp/ag-pixel-con.$$.log
python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SRV=$!
trap 'kill $SRV 2>/dev/null' EXIT
i=0
while [ "$i" -lt 50 ]; do
  if curl -s -o /dev/null "http://127.0.0.1:$PORT/scripts/pixel_smoke.html"; then break; fi
  i=$((i+1))
  sleep 0.2
done

"$BIN" --headless --disable-gpu --window-size=1280,800 --virtual-time-budget=30000 \
  --enable-logging=stderr --v=0 \
  "http://127.0.0.1:$PORT/scripts/pixel_smoke.html" > "$DOM" 2> "$CON"

grep -q "verdict=ALL_OK" "$CON" || {
  echo "PIXEL_SMOKE: harness 未全绿:"
  grep "pixel-smoke" "$CON" | tail -n 10
  exit 1
}
if grep -E "Uncaught|Failed to load resource" "$CON" | grep -v "favicon" | head -n 5 | grep -q .; then
  echo "PIXEL_SMOKE: page errors / missing resources:"
  grep -E "Uncaught|Failed to load resource" "$CON" | grep -v favicon | head -n 5
  exit 1
fi
echo "PIXEL_SMOKE_OK"
