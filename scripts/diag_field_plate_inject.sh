#!/bin/sh
# diag_field_plate 判别力注入检验（开发工具，零依赖，裸命令承载）：
# 全部注入型（/tmp 沙箱副本上执行，零仓库修改）各自必须使锚变红（exit=1），
# 还原基线必须绿（exit=0）——判别面的「红」预期在此固化，防锚面空转回退：
#   INJ-a FIELD_PLATE.slots 压缩为仅首槽（求解器退化为固定偏移——契约
#         禁的「任何固定偏移都落在某遮挡物域内」回退形态：常态槽1 被行动
#         方箭头/炮管域挡 → chip 同域挡 → hidden 兜底）
#         → J7（plate 计数=0）与 J10 常态对照红
#   INJ-b plateOcclusion 删炮管段行（遮挡集合缺面——同源实现漂移）
#         → J7 锚侧独立复核面红（独立面含炮管笔迹域）
#   INJ-c plateOcclusion 删键位幽灵块（同源实现漂移——幽灵条 α>0.3 面）
#         → J7 锚侧独立复核面红（幽灵全开局解出的槽与幽灵条交）
#   INJ-d plateLayout 择位混入调用序依赖项（模块级调用计数奇偶交替——
#         状态纯函数破坏的直接承载形态：同状态两次求解因调用序不同而
#         异解；原 game.time 抖动向量帧内恒定、判别力寄生在 J10 常态
#         对照的 plate 硬钉上，该判据改非全局回退语义后失效——向量化）
#         → J9 双求解逐位同解红
#   INJ-e expandRect 外扩裕量丢 6→-20（J7 安全裕量收缩——判定域小于
#         笔迹域，槽1 本体贴炮管域解出）
#         → J7 同源面/独立面红
#   INJ-f（r2 按 C1 处置增）slots[6] 改回与 slots[4] 逐位重复（死槽位
#         复发向量——上轮实发缺陷形态：9 枚声明仅 8 个不同位置，重复槽
#         永不可达或必然同败，length 断言对死重复照常绿）
#         → J7-pre2 唯一性红 + C1 死槽位消除构造档红（解回 hidden）
#   INJ-g（r2 按 C2 处置增）plateLayout 删视口入窗判据（两处循环
#         inViewport 条件删除——出屏槽位弃选面漂移：出生域右缘坦重新
#         选出完全出屏槽、报告在场/画面零呈现错位复发）
#         → C2 出屏弃选构造档红（蕴含分支 mode=plate ∧ !inViewport）
#   INJ-h（r2 按 C4 处置增）plateOcclusion 删量角器度数文本固定包络行
#         （瞬态豁免清单回退——量角器从固定包络承载退回整件豁免：瞄准
#         窗内 bg 覆盖槽 0 铭牌复发）
#         → C4 量角器让位构造档红（解回槽 0 + 包络行缺失）
#   INJ-i（r3 按 C2 处置增）plateViewport 换算漂移（相机锚 H·0.58/0.42
#         非对称拆分 → H·0.5/0.5 对称拆分——r2 Challenger 注入实验的
#         漂移形态：场景矩阵全帧 zoom≡1/ty≡0 恒等窗口下不可观测，
#         台账「注入向量全绿沉默」判例的本档闭环）
#         → VP-z 换算面逐位一致红（kill 聚焦 zoom≠1 非恒等窗档——
#         对称拆分窗差 ≈8.5px ≫ 容差 1e-6）
# 全部符合打印 DIAG_INJECT_OK exit=0；任一型注入未红或基线非绿即 exit=1。
# 用法: sh scripts/diag_field_plate_inject.sh
set -u
cd "$(dirname "$0")/.." || exit 1

SB=$(mktemp -d /tmp/ag-fp-inject.XXXXXX) || exit 1
trap 'rm -rf "$SB"' EXIT
mkdir -p "$SB/js" "$SB/scripts"
cp scripts/diag_field_plate.js "$SB/scripts/"
cp js/*.js "$SB/js/"

fail=0

check_red() {
  if node "$SB/scripts/diag_field_plate.js" >"$SB/inj.log" 2>&1; then
    echo "INJECT $1: 注入后锚绿（预期红）——判别力缺失"; fail=1
  else
    echo "INJECT $1: 红 ✓"
  fi
}

# INJ-a 槽清单压缩为仅首槽（固定偏移回退形态）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys, re
s = open(sys.argv[1] + '/js/view.js').read()
s2 = re.sub(r"    slots: \[[\s\S]*?\]\n  \};", "    slots: [ { dx: 0, dy: -68 } ]\n  };", s, count=1)
assert s2 != s, "INJ-a 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s2)
PYEOF
check_red "INJ-a"

# INJ-b 删炮管段行（同源遮挡集合缺面）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "    rects.push({ tag: 'barrel', x1: Math.min(x, bx) - 4, x2: Math.max(x, bx) + 4,\n      y1: Math.min(gy - 14, by) - 4, y2: Math.max(gy - 14, by) + 4 });"
assert old in s, "INJ-b 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, ""))
PYEOF
check_red "INJ-b"

# INJ-c 删键位幽灵块（同源实现漂移）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "      var gx = gh.x - (gh.facing || 1) * 88;\n      var gy2 = gh.y - 132 + gi * 26;\n      rects.push({ tag: 'ghost', x1: gx - 77, x2: gx + 77, y1: gy2 - 14, y2: gy2 + 14 });"
assert old in s, "INJ-c 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, ""))
PYEOF
check_red "INJ-c"

# INJ-d 择位混入调用序依赖（状态纯函数破坏——J9 直接违例形态）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = """  function plateLayout(game) {
    var out = [];
    if (!game || !game.tanks) return out;
    var taken = [];"""
new = """  var INJ_SEQ = 0;
  function plateLayout(game) {
    var out = [];
    if (!game || !game.tanks) return out;
    var taken = [];
    INJ_SEQ++;
    var INJ_ODD = (INJ_SEQ % 2) === 1;"""
assert old in s, "INJ-d 注入未命中(1)"
s = s.replace(old, new)
old2 = """        if (inViewport(r, vp) && !rectHitsAny(re, occ) && !terrainHits(re, game.terrain)
          && !rectHitsAny(re, taken)) {
          sol = { mode: 'plate', rect: r, w: FIELD_PLATE.w, h: FIELD_PLATE.h, tankIdx: ti };
          break;
        }
      }"""
new2 = """        if (inViewport(r, vp) && !rectHitsAny(re, occ) && !terrainHits(re, game.terrain)
          && !rectHitsAny(re, taken) && INJ_ODD) {
          sol = { mode: 'plate', rect: r, w: FIELD_PLATE.w, h: FIELD_PLATE.h, tankIdx: ti };
          break;
        }
      }"""
assert old2 in s, "INJ-d 注入未命中(2)"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old2, new2))
PYEOF
check_red "INJ-d"

# INJ-e 外扩裕量丢 6→-20（J7 安全裕量收缩）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "  function expandRect(r, m) {"
new = "  function expandRect(r, m) {\n    m = -20;"
assert old in s, "INJ-e 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-e"

# INJ-f slots[6] 改回与 slots[4] 逐位重复（死槽位复发——C1 处置回退向量）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "      { dx: 148, dy: -112 },\n      { dx: -216, dy: -68 },"
new = "      { dx: 148, dy: -58 },\n      { dx: -216, dy: -68 },"
assert old in s, "INJ-f 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-f"

# INJ-g plateLayout 删视口入窗判据（出屏槽位弃选面漂移——C2 处置回退向量；
# r3 本体域判据同形——删条件后出屏槽重新入选）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
o1 = "        if (inViewport(r, vp) && !rectHitsAny(re, occ) && !terrainHits(re, game.terrain)\n          && !rectHitsAny(re, taken)) {"
n1 = "        if (!rectHitsAny(re, occ) && !terrainHits(re, game.terrain)\n          && !rectHitsAny(re, taken)) {"
assert o1 in s, "INJ-g 注入未命中(1)"
s = s.replace(o1, n1)
o2 = "          if (inViewport(r, vp) && !rectHitsAny(rc, occ) && !terrainHits(rc, game.terrain)\n            && !rectHitsAny(rc, taken)) {"
n2 = "          if (!rectHitsAny(rc, occ) && !terrainHits(rc, game.terrain)\n            && !rectHitsAny(rc, taken)) {"
assert o2 in s, "INJ-g 注入未命中(2)"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(o2, n2))
PYEOF
check_red "INJ-g"

# INJ-h plateOcclusion 删量角器度数文本固定包络行（C4 处置回退向量）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = """    if (s.gauge && s.gauge.visible && s.gauge.alpha > 0.01) {
      var gcx = s.gauge.x, gcy = s.gauge.y - 14;
      rects.push({ tag: 'gauge', x1: gcx - 84, x2: gcx + 84, y1: gcy - 70, y2: gcy + 10 });
    }"""
assert old in s, "INJ-h 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, ""))
PYEOF
check_red "INJ-h"

# INJ-i plateViewport 换算漂移（H·0.58/0.42 非对称拆分 → H·0.5/0.5 对称
# 拆分——r2 Challenger 注入向量，台账「注入向量全绿沉默」本档闭环；
# 场景矩阵恒等窗口对它零判别，唯一红判据=VP-z 非恒等窗档）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = """    var cx = W / 2 + tx, cy = H * 0.58 + ty;
    return {
      x1: cx - (W / 2) / zoom, x2: cx + (W / 2) / zoom,
      y1: cy - (H * 0.58) / zoom, y2: cy + (H * 0.42) / zoom
    };"""
new = """    var cx = W / 2 + tx, cy = H * 0.5 + ty;
    return {
      x1: cx - (W / 2) / zoom, x2: cx + (W / 2) / zoom,
      y1: cy - (H * 0.5) / zoom, y2: cy + (H * 0.5) / zoom
    };"""
assert old in s, "INJ-i 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-i"

# 还原基线必须绿
cp js/*.js "$SB/js/"
if node "$SB/scripts/diag_field_plate.js" >"$SB/base.log" 2>&1; then
  echo "BASELINE: 绿 ✓"
else
  echo "BASELINE: 非（预期绿）——沙箱环境异常"
  tail -n 5 "$SB/base.log"
  fail=1
fi

if [ "$fail" != "0" ]; then exit 1; fi
echo "DIAG_INJECT_OK"
