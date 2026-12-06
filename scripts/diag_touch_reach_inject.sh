#!/bin/sh
# diag_touch_reach 判别力注入检验（开发工具，零依赖，裸命令承载）：
# 全部注入型（沙箱副本上执行，零仓库修改，分型清单见下）各自必须使锚变红（exit=1），
# 还原基线必须绿（exit=0）——判别面的「红」预期在此固化，防锚面
# 空转回退（注入型清单=本轮新增判别面的注入检验记录）：
#   INJ-a 删除 render 的 drawMetaBar 调用（C1 绘制面回退）→ T9.1 红
#   INJ-b 弧带绘制搬回相机变换内（C1 坐标系回退）→ T9.3 红
#   INJ-c RADIAL_BAND.cx 640→120（C2 画面外注入，上轮 Challenger 同款
#         向量——修复前 T5 全绿误判）→ T5.3 红
#   INJ-d buttonAt 命中返回字面新建对象（C3 零新建回退，上轮 Challenger
#         同款向量——修复前 T7.6 全绿误判）→ T7.6 红
# 第 3 轮新增判别面的注入型：
#   INJ-e META_BAR 标签字号漂移（第 3 轮 C3 向量；8b-db 载体面迁移：
#         原 drawButton opt.fontPx 直绘退役——标签经 hudFont('meta.label')
#         注册面消费，注入目标随迁为 HUD_SPECS 'meta.label' fontPx 26→18）
#         → T9.1c 红
#   INJ-f btnCache 签名删 radial 三位（第 3 轮 C2 同款向量——修复前
#         展开态缓存命中返回 label 停旧值实例）→ T7.7 红
#   INJ-g pointerdown 删展开态同款钮拦截（第 3 轮 C1 修复回退——还原
#         「先 closeRadial 再 buttonClick」顺序，label=收起语义重新脱钩）
#         → T3.17 红（wheel/item 收起两面 false，异款切换对照仍绿）
# 第 4 轮新增判别面的注入型：
#   INJ-h drawButton 衬底渐变起点色漂移 '#2b3a55'→'#ff2255'（第 4 轮 C1
#         原始同款向量——修复前 T9 全绿误判：渐变经 ctx 方法调用面而非
#         属性写面，makeRecordingCtx 的渐变工厂丢弃 addColorStop 参数）
#         → T9.1d 红
#   INJ-i drawButton 描边端点色漂移 '#4a5d80'→'#ff2255'（第 4 轮 C1 同族
#         向量——描边色是属性写、set 拦截此前不记录 fillStyle/strokeStyle）
#         → T9.1e 红
# 全部符合打印 DIAG_INJECT_OK exit=0；任一型注入未红或基线非绿即 exit=1。
# 用法: sh scripts/diag_touch_reach_inject.sh
set -u
cd "$(dirname "$0")/.." || exit 1

REPO=$(pwd)
SB=$(mktemp -d /tmp/ag-touch-inject.XXXXXX) || exit 1
trap 'rm -rf "$SB"' EXIT
mkdir -p "$SB/js" "$SB/scripts"
cp js/*.js "$SB/js/"
cp scripts/diag_touch_reach.js "$SB/scripts/"

fail=0
run_inject() {
  name=$1
  expect_fail=$2
  node "$SB/scripts/diag_touch_reach.js" >"$SB/$name.log" 2>&1
  code=$?
  if [ "$expect_fail" = "red" ]; then
    if [ "$code" = "0" ]; then
      echo "INJECT $name: 预期红实绿（判别面失效）"
      fail=$((fail + 1))
    else
      echo "INJECT $name: red（exit=${code}）"
    fi
  else
    if [ "$code" != "0" ]; then
      echo "INJECT $name: 预期绿实红"
      fail=$((fail + 1))
    else
      echo "INJECT $name: green"
    fi
  fi
  cp "$REPO/js/view.js" "$SB/js/view.js"
}

echo "—— 基线（未注入）——"
node "$SB/scripts/diag_touch_reach.js" >/dev/null 2>&1 && run_inject baseline green || run_inject baseline red

echo "—— INJ-a 删除 drawMetaBar 调用（C1 绘制面回退）——"
python3 - "$SB" <<'EOF'
import sys
sb = sys.argv[1]
p = sb + '/js/view.js'
s = open(p, encoding='utf-8').read()
old = """      drawMetaBar(ctx, game, th);
      drawRadialBand(ctx, game, th, fhS);"""
new = """      drawRadialBand(ctx, game, th, fhS);"""
assert s.count(old) == 1
open(p, 'w', encoding='utf-8').write(s.replace(old, new))
EOF
[ $? = 0 ] || { echo "INJ-a 构造失败"; exit 1; }
run_inject inj-a red

echo "—— INJ-b 弧带搬回相机变换内（C1 坐标系回退）——"
python3 - "$SB" <<'EOF'
import sys
sb = sys.argv[1]
p = sb + '/js/view.js'
s = open(p, encoding='utf-8').read()
old = """      drawTankLabels(ctx, game, th);
      drawFieldHud(ctx, game, th, fhS);
      ctx.restore();"""
new = """      drawTankLabels(ctx, game, th);
      drawFieldHud(ctx, game, th, fhS);
      drawRadialBand(ctx, game, th, fhS);
      ctx.restore();"""
assert s.count(old) == 1
s2 = s.replace(old, new)
old2 = """      drawMetaBar(ctx, game, th);
      drawRadialBand(ctx, game, th, fhS);"""
new2 = """      drawMetaBar(ctx, game, th);"""
assert s2.count(old2) == 1
open(p, 'w', encoding='utf-8').write(s2.replace(old2, new2))
EOF
[ $? = 0 ] || { echo "INJ-b 构造失败"; exit 1; }
run_inject inj-b red

echo "—— INJ-c RADIAL_BAND.cx 640→120（C2 画面外注入）——"
sed 's/cx: 640, cy: 1600,/cx: 120, cy: 1600,/' "$SB/js/view.js" > "$SB/js/view.js.new" && mv "$SB/js/view.js.new" "$SB/js/view.js"
run_inject inj-c red

echo "—— INJ-d buttonAt 命中返回字面新建对象（C3 零新建回退）——"
python3 - "$SB" <<'EOF'
import sys
sb = sys.argv[1]
p = sb + '/js/view.js'
s = open(p, encoding='utf-8').read()
old = """      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return b;"""
new = """      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return { id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, label: b.label };"""
assert s.count(old) == 1
open(p, 'w', encoding='utf-8').write(s.replace(old, new))
EOF
[ $? = 0 ] || { echo "INJ-d 构造失败"; exit 1; }
run_inject inj-d red

echo "—— INJ-e META_BAR 标签字号漂移 26→18（第 3 轮 C3 向量；8b-db 载体面随 hudFont('meta.label') 注册面迁移）——"
python3 - "$SB" <<'PYEOF'
import sys
sb = sys.argv[1]
p = sb + '/js/view.js'
s = open(p, encoding='utf-8').read()
old = "'meta.label':   { layer: 'panel', tier: 'critical',  fontPx: 26, text: 'textMid', bg: 'rgba(8, 12, 20, 0.82)' }"
new = "'meta.label':   { layer: 'panel', tier: 'critical',  fontPx: 18, text: 'textMid', bg: 'rgba(8, 12, 20, 0.82)' }"
assert s.count(old) == 1, "INJ-e 注入未命中"
open(p, 'w', encoding='utf-8').write(s.replace(old, new))
PYEOF
run_inject inj-e red

echo "—— INJ-f btnCache 签名删 radial 三位（第 3 轮 C2 向量）——"
python3 - "$SB" <<'EOF'
import sys
sb = sys.argv[1]
p = sb + '/js/view.js'
s = open(p, encoding='utf-8').read()
old = """      | (game.fieldHud && game.fieldHud.radial && game.fieldHud.radial.open ? 8 : 0)
      | (game.fieldHud && game.fieldHud.radial && game.fieldHud.radial.kind === 'weapon' ? 16 : 0)
      | (game.fieldHud && game.fieldHud.radial && game.fieldHud.radial.kind === 'item' ? 32 : 0);"""
assert s.count(old) == 1
open(p, 'w', encoding='utf-8').write(s.replace(old, ";"))
EOF
[ $? = 0 ] || { echo "INJ-f 构造失败"; exit 1; }
run_inject inj-f red

echo "—— INJ-g pointerdown 删同款钮拦截（第 3 轮 C1 修复回退）——"
python3 - "$SB" <<'EOF'
import sys
sb = sys.argv[1]
p = sb + '/js/input.js'
s = open(p, encoding='utf-8').read()
old = """        openBtn = view.buttonAt(game, p.x, p.y);
        if (openBtn && ((openBtn.id === 'meta.wheel' && fh.radial.kind === 'weapon')
          || (openBtn.id === 'meta.item' && fh.radial.kind === 'item'))) {
          game.closeRadial();
          return;
        }
        game.closeRadial();"""
assert s.count(old) == 1
open(p, 'w', encoding='utf-8').write(s.replace(old, "        game.closeRadial();"))
EOF
[ $? = 0 ] || { echo "INJ-g 构造失败"; exit 1; }
run_inject inj-g red

echo "—— INJ-h 衬底渐变起点色漂移 #2b3a55→#ff2255（第 4 轮 C1 原始向量）——"
python3 - "$SB" <<'EOF'
import sys
sb = sys.argv[1]
p = sb + '/js/view.js'
s = open(p, encoding='utf-8').read()
old = """    grad.addColorStop(0, motion.mixHex('#2b3a55', '#3d5a80', h));"""
new = """    grad.addColorStop(0, motion.mixHex('#ff2255', '#3d5a80', h));"""
assert s.count(old) == 1
open(p, 'w', encoding='utf-8').write(s.replace(old, new))
EOF
[ $? = 0 ] || { echo "INJ-h 构造失败"; exit 1; }
run_inject inj-h red

echo "—— INJ-i 描边端点色漂移 #4a5d80→#ff2255（第 4 轮 C1 同族向量）——"
python3 - "$SB" <<'EOF'
import sys
sb = sys.argv[1]
p = sb + '/js/view.js'
s = open(p, encoding='utf-8').read()
old = """    ctx.strokeStyle = motion.mixHex('#4a5d80', accent, glow);"""
new = """    ctx.strokeStyle = motion.mixHex('#ff2255', accent, glow);"""
assert s.count(old) == 1
open(p, 'w', encoding='utf-8').write(s.replace(old, new))
EOF
[ $? = 0 ] || { echo "INJ-i 构造失败"; exit 1; }
run_inject inj-i red

[ "$fail" = "0" ] || { echo "DIAG_INJECT_FAIL: $fail 型不符"; exit 1; }
echo "DIAG_INJECT_OK"
