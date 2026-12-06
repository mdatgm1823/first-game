#!/bin/sh
# diag_field_plate 判别力注入检验（开发工具，零依赖，裸命令承载）：
# 全部注入型（/tmp 沙箱副本上执行，零仓库修改）各自必须使锚变红（exit=1），
# 还原基线必须绿（exit=0）——判别面的「红」预期在此固化，防锚面空转回退：
#   INJ-a FIELD_PLATE.slots 压缩为仅首槽（求解器退化为固定偏移——契约
#         禁的「任何固定偏移都落在某遮挡物域内」回退形态：常态槽1 被行动
#         方箭头/炮管域挡 → chip 同域挡 → hidden 兜底）
#         → J7（plate 计数=0）与 J10′ 常态对照红
#   INJ-b plateOcclusion 删炮管段行（遮挡集合缺面——同源实现漂移）
#         → J7′a 锚侧独立复核面红（独立面含炮管笔迹域）
#   INJ-c plateOcclusion 删键位幽灵块（同源实现漂移——幽灵条 α>0 面）
#         → J7′a 锚侧独立复核面红（幽灵全开局解出的槽与幽灵条交）
#   INJ-d plateLayout 择位混入调用序依赖项（模块级调用计数奇偶交替——
#         状态纯函数破坏的直接承载形态：同状态两次求解因调用序不同而
#         异解；原 game.time 抖动向量帧内恒定、判别力寄生在 J10′ 常态
#         对照的 plate 硬钉上，该判据改非全局回退语义后失效——向量化）
#         → J9′ 双求解逐位同解红
#   INJ-e expandRect 外扩裕量丢 6→-20（J7′ 安全裕量收缩——判定域小于
#         笔迹域，槽1 本体贴炮管域解出）
#         → J7′a 同源面/独立面红
#   INJ-f slots[6] 改回与 slots[4] 逐位重复（死槽位复发向量——上轮实发
#         缺陷形态：9 枚声明仅 8 个不同位置，重复槽永不可达或必然同败，
#         length 断言对死重复照常绿）
#         → J7-pre2 唯一性红 + C1 死槽位消除构造档红（解回 hidden）
#   INJ-g plateLayout 删视口入窗判据（两处循环 inViewport 条件删除——
#         出屏槽位弃选面漂移：出生域右缘坦重新选出完全出屏槽、报告在场/
#         画面零呈现错位复发）
#         → C2 出屏弃选构造档红（蕴含分支 mode=plate ∧ !inViewport）
#   INJ-h plateOcclusion 删量角器度数文本固定包络行（瞬态豁免清单回退——
#         量角器从固定包络承载退回整件豁免：瞄准窗内 bg 覆盖槽 0 铭牌复发）
#         → C4 量角器让位构造档红（解回槽 0 + 包络行缺失）
#   INJ-i plateViewport 换算漂移（相机锚 H·0.58/0.42 非对称拆分 → H·0.5/0.5
#         对称拆分——r2 Challenger 注入实验的漂移形态：场景矩阵全帧
#         zoom≡1/ty≡0 恒等窗口下不可观测，台账「注入向量全绿沉默」判例
#         的本档闭环）
#         → VP-z 换算面逐位一致红（kill 聚焦 zoom≠1 非恒等窗档——
#         对称拆分窗差 ≈8.5px ≫ 容差 1e-6）
# —— da 注入扩展（J7′a/J7′c/J7′b/J12/J13 回退向量——锚面重导的判别面）——
#   INJ-j screenOcclusion 删控制面域条目（META_BAR 命中+视觉体两循环删除
#         ——域清单缺失回退）
#         → J7′s 结构同构红（r2 C4 注释随迁更正：行为面交空判据对
#         ctrl/topbar 冗余——bandHit 带判据覆盖其 y 域，独立注入实验
#         实测 J7′a 矩阵 scrViol 零违约、唯一红判据=J7′s 域清单结构
#         同构——独立观测面逐域条目数承载；注释曾指向行为面，若 J7′s
#         判据被移除而注释仍指向行为面，注入静默转绿的排查路径会被带偏）
#   INJ-k plateLayout 删屏幕域约束（bandHit + rectHitsAny(rs,occS) 两处
#         条件删除——「铭牌压暂停按钮」修复回退：低洼站位重新解出按钮带
#         上方槽）
#         → J7′d live-fire 三联档红（bandHitN>0——屏幕投影落 META_BAR 带）
#   INJ-l plateOcclusion 幽灵阈回退（α>0 → α>0.3——F3 不连续缺陷复发：
#         渐出窗 (0,0.3] 内求解器视为不存在而画面仍在显形）
#         → J7′b 幽灵真实衬底复核红 + J7′a 矩阵红（渐出窗档 α=0.15）
#   INJ-m screenOcclusion 删模态面板域条目（modal 行删除——模态语汇在
#         场时现场铭牌重新与面板互压）
#         → J7′a 模态四态档红（四态铭牌不再全 hidden）
#   INJ-n drawTankLabels 删引导线段（J12 归属锚定回退——偏离槽位铭牌
#         归属映射重新需要视线搜索）
#         → J12 偏离槽位档红（plate.lead op 缺失）+ 矩阵 J12 红
#   INJ-o J13 满血降权回退（dimmed 恒 false——满血信息量零值面重新全亮，
#         显形时机变量丢失）
#         → J13 满血降权档红（满血 fillStyle 回 textHi）
# —— da r2 注入扩展（四条 P2 pending 处置的判别闭环——C1/C2/C3）——
#   INJ-p worldToScreenRect 锚点拆分漂移（实现面 H·0.58→H·0.5、
#         applyCameraTransform 不动——「第二份换算表」漂移的投影面形态；
#         矩阵全帧 zoom≡1 恒等窗下锚点项不生效、全绿沉默——r2 C1 实证）
#         → WSR-z 投影面逐位一致红（kill 聚焦 zoom≠1 非恒等窗档）
#   INJ-q drawTankLabels chip 分支 dim 漂移（(tank.dead || dimmed) →
#         tank.dead 两处——J13 dim 在 plate/chip 两分支独立副本，chip
#         形态的满血降权漂移；r2 C3 实证旧锚全绿沉默）
#         → J13 chip 形态档红（chip 解满血态 fillStyle 回 textHi）
#   INJ-r bandHit shake 外扩回退（SHAKE_PEAK 消费删——判据域退回 camera
#         基准带——求解域与绘制域的瞬态缝隙复发：低洼站位解回危险窗）
#         → shake 包络档红（危险窗槽重新解出、gap < SHAKE_PEAK）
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
s2 = re.sub(r"    slots: \[[\s\S]*?leadThreshold: 26\n  \};", "    slots: [ { dx: 0, dy: -68 } ],\n    leadThreshold: 26\n  };", s, count=1)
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

# INJ-d 择位混入调用序依赖（状态纯函数破坏——J9′ 直接违例形态）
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
          && !rectHitsAny(re, taken)
          && !bandHit(rs) && !rectHitsAny(rs, occS)) {"""
new2 = """        if (inViewport(r, vp) && !rectHitsAny(re, occ) && !terrainHits(re, game.terrain)
          && !rectHitsAny(re, taken)
          && !bandHit(rs) && !rectHitsAny(rs, occS) && INJ_ODD) {"""
assert old2 in s, "INJ-d 注入未命中(2)"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old2, new2))
PYEOF
check_red "INJ-d"

# INJ-e 外扩裕量丢 6→-20（J7′ 安全裕量收缩）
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
o1 = "        if (inViewport(r, vp) && !rectHitsAny(re, occ) && !terrainHits(re, game.terrain)\n          && !rectHitsAny(re, taken)\n          && !bandHit(rs) && !rectHitsAny(rs, occS)) {"
n1 = "        if (!rectHitsAny(re, occ) && !terrainHits(re, game.terrain)\n          && !rectHitsAny(re, taken)\n          && !bandHit(rs) && !rectHitsAny(rs, occS)) {"
assert o1 in s, "INJ-g 注入未命中(1)"
s = s.replace(o1, n1)
o2 = "          if (inViewport(r, vp) && !rectHitsAny(rc, occ) && !terrainHits(rc, game.terrain)\n            && !rectHitsAny(rc, taken)\n            && !bandHit(rsc) && !rectHitsAny(rsc, occS)) {"
n2 = "          if (!rectHitsAny(rc, occ) && !terrainHits(rc, game.terrain)\n            && !rectHitsAny(rc, taken)\n            && !bandHit(rsc) && !rectHitsAny(rsc, occS)) {"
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

# INJ-j screenOcclusion 删控制面域条目（META_BAR 命中+视觉体——跨坐标系
# 遮挡建模回退；独立实例化面 i.ctrl.* 双向覆盖拦截）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = """    if (play && !game.paused) {
      var btns = metaBarButtons(game);
      for (var i = 0; i < btns.length; i++) {
        rects.push({ tag: 'ctrl.hit', x1: btns[i].x, x2: btns[i].x + btns[i].w,
          y1: btns[i].y, y2: btns[i].y + btns[i].h });
      }
      for (i = 0; i < btns.length; i++) {
        var hx = btns[i].x + (btns[i].w - META_HULL.w) / 2;
        var hy = btns[i].y + META_HULL.topInset;
        rects.push({ tag: 'ctrl.hull', x1: hx, x2: hx + META_HULL.w,
          y1: hy, y2: hy + META_HULL.h });
      }
      rects.push({ tag: 'topbar', x1: 0, x2: W, y1: 0, y2: BRIEF_GEO.h });
    }"""
new = """    if (play && !game.paused) {
      rects.push({ tag: 'topbar', x1: 0, x2: W, y1: 0, y2: BRIEF_GEO.h });
    }"""
assert old in s, "INJ-j 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-j"

# INJ-k plateLayout 删屏幕域约束（bandHit+screenOcclusion 交空两处条件
# 删除——「铭牌压暂停按钮」修复回退：低洼站位重新解出按钮带上方槽）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
o1 = "          && !bandHit(rs) && !rectHitsAny(rs, occS)) {"
n1 = ") {"
o1b = "          && !rectHitsAny(re, taken)\n          && !bandHit(rs) && !rectHitsAny(rs, occS)) {"
n1b = "          && !rectHitsAny(re, taken)) {"
assert o1b in s, "INJ-k 注入未命中(1)"
s = s.replace(o1b, n1b)
o2 = "            && !rectHitsAny(rc, taken)\n            && !bandHit(rsc) && !rectHitsAny(rsc, occS)) {"
n2 = "            && !rectHitsAny(rc, taken)) {"
assert o2 in s, "INJ-k 注入未命中(2)"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(o2, n2))
PYEOF
check_red "INJ-k"

# INJ-l plateOcclusion 幽灵阈回退（α>0 → α>0.3——F3 不连续缺陷复发）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "      if (!gh.visible || gh.alpha <= 0) continue;"
new = "      if (!gh.visible || gh.alpha <= 0.3) continue;"
assert old in s, "INJ-l 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-l"

# INJ-m screenOcclusion 删模态面板域条目（modal 行删除——模态语汇在场时
# 现场铭牌重新与面板互压）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = """    var modal = game.help || game.state === 'gameover' || game.settingsOpen
      || (play && game.paused);
    if (modal) rects.push({ tag: 'modal', x1: 0, x2: W, y1: 0, y2: H });"""
assert old in s, "INJ-m 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, ""))
PYEOF
check_red "INJ-m"

# INJ-n drawTankLabels 删引导线段（J12 归属锚定回退——偏离槽位归属映射
# 重新需要视线搜索；锚定串随 globalAlpha save/restore 修复形态）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = """      if (L.lead) {
        var gyL = tankGroundY(tank, game.terrain);
        ctx.save();
        AG.__diagHudId = 'plate.lead';
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = th.ui.accent;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(r.cx >= tank.x ? r.x1 : r.x2, cy);
        ctx.lineTo(tank.x, gyL - 30);
        ctx.stroke();
        ctx.setLineDash([]);
        AG.__diagHudId = null;
        ctx.restore();
      }"""
assert old in s, "INJ-n 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, ""))
PYEOF
check_red "INJ-n"

# INJ-o J13 满血降权回退（dimmed 恒 false——满血零信息量面重新全亮）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "      var dimmed = !tank.dead && tank.hp >= tank.maxHp;"
new = "      var dimmed = false;"
assert old in s, "INJ-o 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-o"

# INJ-p worldToScreenRect 锚点拆分漂移（实现面 H·0.58→H·0.5——applyCameraTransform
# 不动；r2 C1 处置：恒等窗全绿沉默的投影面形态，唯一红判据=WSR-z 非恒等窗档）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "    var ax = W / 2, ay = H * 0.58;"
new = "    var ax = W / 2, ay = H * 0.5;"
assert old in s, "INJ-p 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-p"

# INJ-q drawTankLabels chip 分支 dim 漂移（(tank.dead || dimmed) → tank.dead
# 两处——chip 态满血恒全亮；r2 C3 处置：锚定串以 r.x1+8/r.x2-8 chip 特征
# 上下文区分 plate 分支同形三元式）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
o1 = "        ctx.fillStyle = (tank.dead || dimmed) ? th.ui.textMid : th.ui.textHi;\n        ctx.fillText(tank.name, r.x1 + 8, cy);"
n1 = "        ctx.fillStyle = tank.dead ? th.ui.textMid : th.ui.textHi;\n        ctx.fillText(tank.name, r.x1 + 8, cy);"
assert o1 in s, "INJ-q 注入未命中(1)"
s = s.replace(o1, n1)
o2 = "        ctx.fillStyle = (tank.dead || dimmed) ? th.ui.textMid : th.ui.textHi;\n        ctx.fillText(Math.max(0, Math.ceil(tank.hp)) + '', r.x2 - 8, cy);"
n2 = "        ctx.fillStyle = tank.dead ? th.ui.textMid : th.ui.textHi;\n        ctx.fillText(Math.max(0, Math.ceil(tank.hp)) + '', r.x2 - 8, cy);"
assert o2 in s, "INJ-q 注入未命中(2)"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(o2, n2))
PYEOF
check_red "INJ-q"

# INJ-r bandHit shake 外扩回退（SHAKE_PEAK 消费删——判据域退回 camera 基准带；
# r2 C2 处置：求解域与绘制域瞬态缝隙复发，低洼站位解回危险窗）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "    var shake = (typeof AG.Game !== 'undefined' && AG.Game && AG.Game.SHAKE_PEAK) || 0;"
new = "    var shake = 0;"
assert old in s, "INJ-r 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-r"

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
