#!/bin/sh
# 原生分辨率渲染冒烟（artillery-9-s1 演进——原「像素世界层冒烟」的
# quantizePass 真实执行断言随管线退役；文件名保留防 suite glob 断链，
# 注释声明演进）：本地回环随机端口 + headless-shell 经 pixel_smoke.html
# harness（iframe 加载产品入口）校验：
#   canvas 非空挂载 + 画布适配面（computeCanvasMetrics 1:1 域/例外域逐档）
#   + 原生分辨率公开面在位（量化面退役不在公开面）+ pve 局徽标可见与
#   幽灵标签五项在场 + 菜单/对局两帧真实渲染零异常 + 渲染路径零读回
#   （getImageData/putImageData 运行时差分）+ 1:1 域 style 与内部分辨率
#   同源 + 控制台无 Uncaught。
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
