#!/bin/sh
# diag_control_surface 判别力注入检验（开发工具，零依赖，裸命令承载）：
# 全部注入型（/tmp 沙箱副本上执行，零仓库修改）各自必须使锚变红（exit=1），
# 还原基线必须绿（exit=0）——判别面的「红」预期在此固化，防锚面空转回退：
#   INJ-a META_HULL.h 52→64（footprint 超上界——J11b 每件 ≤64×52 回退）
#         → CS-b 红
#   INJ-b 删 render 中 drawMetaBarHulls 调用（舱体屏幕坐标通道回退——
#         视觉体消失的载体面回退；artillery-9-s1 载体串随主 ctx 迁移更新）
#         → CS-e 红（dim 帧舱体 op=0）
#   INJ-c 舱体图标色漂移 '#ff2255'（令牌派生集合外语汇——J11c 舱面色
#         回退；artillery-9-s1 判据从「量化闭包」迁移为「令牌派生集合」）
#         → CS-c 红（舱面色违约）
#   INJ-d dim 态整体淡出（drawMetaBarHulls 无交互帧直接 return——d2-C1
#         可发现性回退：渲染面不在场）
#         → CS-e 红
#   INJ-e META_BAR.y 640→600（命中注册面漂移——J11a/J3 几何回退）
#         → CS-a 红
#   INJ-f（r2 按 C3 处置增）drawMetaBar 注入 legacy 同款大色块路径填充
#         （roundRect+fillStyle+fill 三行——6122c07 旧 drawButton 形态；
#         上轮 CS-c 只数 fillRect op 对路径填充零判别力，注入后全绿沉默
#         实证）→ CS-c fill 族大色块审计红（bbox 经路径构建 op 追踪）
# 全部符合打印 DIAG_INJECT_OK exit=0；任一型注入未红或基线非绿即 exit=1。
# 用法: sh scripts/diag_control_surface_inject.sh
set -u
cd "$(dirname "$0")/.." || exit 1

SB=$(mktemp -d /tmp/ag-cs-inject.XXXXXX) || exit 1
trap 'rm -rf "$SB"' EXIT
mkdir -p "$SB/js" "$SB/scripts"
cp scripts/diag_control_surface.js "$SB/scripts/"
cp js/*.js "$SB/js/"

fail=0

check_red() {
  if node "$SB/scripts/diag_control_surface.js" >"$SB/inj.log" 2>&1; then
    echo "INJECT $1: 注入后锚绿（预期红）——判别力缺失"; fail=1
  else
    echo "INJECT $1: 红 ✓"
  fi
}

# INJ-a footprint 超上界
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "    w: 64, h: 52,   /* 视觉体尺寸（画布px；J11 footprint 上界） */"
new = "    w: 64, h: 64,   /* 视觉体尺寸（画布px；J11 footprint 上界） */"
assert old in s, "INJ-a 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-a"

# INJ-b 删舱体绘制调用（像素层通道回退）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "    drawMetaBarHulls(ctx, game, th);"
assert old in s, "INJ-b 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, ""))
PYEOF
check_red "INJ-b"

# INJ-c 图标色漂移（色板外语汇）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "      var iconC = on ? rgbStyle(accentBase) : scaledStyle(dimBase, 0.85);"
new = "      var iconC = on ? '#ff2255' : '#00ff88';"
assert old in s, "INJ-c 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-c"

# INJ-d dim 态整体淡出（无交互帧不画舱体）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = """    var lit = fx ? Math.max(motion.clamp01(fx.hoverT), motion.clamp01(fx.pressT)) : 0;
      var on = lit > 0.02;"""
new = """    var lit = fx ? Math.max(motion.clamp01(fx.hoverT), motion.clamp01(fx.pressT)) : 0;
      var on = lit > 0.02;
      if (!on) continue;"""
assert old in s, "INJ-d 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-d"

# INJ-e 命中注册面漂移
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "  var META_BAR = {\n    y: 640, size: 98, gap: 27,"
new = "  var META_BAR = {\n    y: 600, size: 98, gap: 27,"
assert old in s, "INJ-e 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-e"

# INJ-f legacy 大色块路径填充注入 drawMetaBar（C3 处置回退向量——
# roundRect+fill 路径形态，与 6122c07 旧 drawButton 同款 op 形态）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = """  function drawMetaBar(ctx, game, th) {
    if (game.state !== 'play' || game.paused) return;
    var list = metaBarButtons(game);"""
new = """  function drawMetaBar(ctx, game, th) {
    if (game.state !== 'play' || game.paused) return;
    var list = metaBarButtons(game);
    roundRect(ctx, list[0].x, list[0].y, list[0].w, list[0].h, 10); ctx.fillStyle = 'rgb(43, 58, 85)'; ctx.fill();"""
assert old in s, "INJ-f 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-f"

# 还原基线必须绿
cp js/*.js "$SB/js/"
if node "$SB/scripts/diag_control_surface.js" >"$SB/base.log" 2>&1; then
  echo "BASELINE: 绿 ✓"
else
  echo "BASELINE: 非（预期绿）——沙箱环境异常"
  cat "$SB/base.log"
  fail=1
fi

if [ "$fail" != "0" ]; then exit 1; fi
echo "DIAG_INJECT_OK"
