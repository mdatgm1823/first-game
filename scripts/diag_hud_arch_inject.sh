#!/bin/sh
# diag_hud_architecture 注入检验（d1 第 2 轮按 C1/C2/C3 处置固化；第 3 轮
# 按 C1 复审追加 INJ5–INJ8，零仓库修改：每向量独立 mktemp 子沙箱〔仓库
# 文件 fresh copy〕上注入 → 断言锚转红；末段未注入基线沙箱 → 断言全绿）。
# 向量与处置记录对应（档案 §十四 注入汇总表）：
#   INJ1 删注册行+调用点换同值字面量（C3 缩水向量）→ HA1 条数钉 17 红
#   INJ2 删 urgentColor 字段（C2 回退）→ HA2b 告急子判据红（0 条告急注册）
#   INJ3 衬底 α 回退 0.62（C1 回退，单变量）→ HA2d α 纪律红（第 3 轮链
#        忠实化后 0.62 在顶栏三层暗化托底下 J2 数值仍过——回退判别面
#        迁至交付余量档纪律 HA2d）
#   INJ4 钉数放宽 + 死注册（HA3c 独立判别力）→ HA3c 消费点 0 红
#   INJ5 删 brief.name 描边（第 3 轮新修复回退；链声明与绘制行为脱钩）
#        → HA2c 描边链行为面红（strokeText 操作缺失）
#   INJ6 删 wheel.ammo 描边（同上；段色底缺陷复现，预实验最坏 1.15）
#        → HA2c 红
#   INJ7 plate.name 阵亡态回退 textLo（第 3 轮新修复回退；真实 dead 收集
#        点判定，修正前最坏 2.45）→ HA2 红
#   INJ8 诊断通道切断（hudSpec 不写 AG.__diagHudId → 收集面全盲归 null
#        → 全滤除 ops=0）→ HA2-pre 覆盖断言红——防「诊断通道静默失效
#        → 锚空转误绿」（NaN 静默空转家族的机制版）
# 任一向量未按预期红、或基线未绿，即打印失败项 exit=1；全符合打印
# INJECT_SUITE_ALL_PASS exit=0。裸命令承载：可被 evidence 复跑逐字核对。
set -u
cd "$(dirname "$0")/.." || exit 1

fails=0

# —— 每向量：fresh 子沙箱 + sed 注入 + 断言 ——
vec() {
  label="$1"; want="$2"; sedexpr="$3"; sedfile="$4"
  d=$(mktemp -d /tmp/ag-hud-inj.XXXXXX) || exit 1
  cp -r js "$d/js"
  cp -r scripts "$d/scripts"
  sed -e "$sedexpr" "$d/$sedfile" > "$d/sed.new" && mv "$d/sed.new" "$d/$sedfile"
  ( cd "$d" && node scripts/diag_hud_architecture.js ) >/dev/null 2>&1
  got="$?"
  if [ "$got" != "$want" ]; then
    echo "INJECT: 失败 ${label}（期望 exit ${want} 实得 ${got} ）"
    fails=$((fails + 1))
  fi
  rm -rf "$d"
}

# INJ1a：删 brief.wind 注册行（C3 向量·步 1）
vec "INJ1a 删注册行" 1 \
  "/'brief.wind':   { layer: 'panel', tier: 'reading',   fontPx: 22, text: 'textHi',  bg: 'rgba(8, 12, 20, 0.82)' },/d" \
  "js/view.js"

# INJ1b：删注册行 + 两处调用点换同值字面量（C3 向量·完整形态）
d=$(mktemp -d /tmp/ag-hud-inj.XXXXXX) || exit 1
cp -r js "$d/js"
cp -r scripts "$d/scripts"
sed -e "/'brief.wind':   { layer: 'panel', tier: 'reading',   fontPx: 22, text: 'textHi',  bg: 'rgba(8, 12, 20, 0.82)' },/d" \
    -e "s/ctx.fillStyle = hudSpec('brief.wind').bg;/ctx.fillStyle = 'rgba(8, 12, 20, 0.82)';/" \
    -e "s/ctx.font = hudFont('brief.wind', 700);/ctx.font = '700 22px ' + FONT;/" \
    "$d/js/view.js" > "$d/view.new" && mv "$d/view.new" "$d/js/view.js"
( cd "$d" && node scripts/diag_hud_architecture.js ) >/dev/null 2>&1
got="$?"
if [ "$got" != "1" ]; then
  echo "INJECT: 失败 INJ1b 删注册+字面量替换（期望 exit 1 实得 ${got} ）"
  fails=$((fails + 1))
fi
rm -rf "$d"

# INJ2：删 urgentColor 字段（C2 回退）
vec "INJ2 删 urgentColor" 1 \
  "s/, urgentColor: '#ff9a8a' }/ }/g" \
  "js/view.js"

# INJ3：衬底 α 回退 0.62（C1 回退，单变量→HA2d α 纪律面）
vec "INJ3 衬底回退 0.62" 1 \
  "s/rgba(8, 12, 20, 0.82)/rgba(8, 12, 20, 0.62)/g;s/rgba(10, 14, 22, 0.82)/rgba(10, 14, 22, 0.62)/g;s/rgba(0, 0, 0, 0.82)/rgba(0, 0, 0, 0.62)/g" \
  "js/view.js"

# INJ5：删 brief.name 描边（第 3 轮新修复回退→HA2c 行为面）
vec "INJ5 删brief.name描边" 1 \
  "s/ctx.strokeText(side.name, nameX, by + 20);/;/" \
  "js/view.js"

# INJ6：删 wheel.ammo 描边（同上）
vec "INJ6 删wheel.ammo描边" 1 \
  "s/ctx.strokeText(ammoText, ammoX, ammoY);/;/" \
  "js/view.js"

# INJ7：plate.name 阵亡态回退 textLo（第 3 轮新修复回退→HA2 真实 dead 点）
vec "INJ7 dead回退textLo" 1 \
  "s/tank.dead ? th.ui.textMid : th.ui.textHi/tank.dead ? th.ui.textLo : th.ui.textHi/" \
  "js/view.js"

# INJ8：诊断通道切断（HA2-pre 覆盖 fail-closed 判别力）
vec "INJ8 诊断通道切断" 1 \
  "s/AG.__diagHudId = id;//" \
  "js/view.js"

# INJ4：钉数放宽 18 + 死注册 fake.x（HA3c 独立判别力）
d=$(mktemp -d /tmp/ag-hud-inj.XXXXXX) || exit 1
cp -r js "$d/js"
cp -r scripts "$d/scripts"
sed -e "s/bad.length === 0 && ids.length === 17/bad.length === 0 \&\& ids.length === 18/" \
    "$d/scripts/diag_hud_architecture.js" > "$d/anchor.new" && mv "$d/anchor.new" "$d/scripts/diag_hud_architecture.js"
sed -e "s/    'wheel.ammo':   { layer: 'latent', tier: 'reading',   fontPx: 22, text: 'textHi',  bg: 'rgba(8, 12, 20, 0.82)' }/    'wheel.ammo':   { layer: 'latent', tier: 'reading',   fontPx: 22, text: 'textHi',  bg: 'rgba(8, 12, 20, 0.82)' },\n    'fake.x':      { layer: 'latent', tier: 'secondary', fontPx: 18, text: 'textMid', bg: 'rgba(8, 12, 20, 0.82)' }/" \
    "$d/js/view.js" > "$d/view.new" && mv "$d/view.new" "$d/js/view.js"
( cd "$d" && node scripts/diag_hud_architecture.js ) >/dev/null 2>&1
got="$?"
if [ "$got" != "1" ]; then
  echo "INJECT: 失败 INJ4 死注册+钉数放宽（期望 exit 1 实得 ${got} ）"
  fails=$((fails + 1))
fi
rm -rf "$d"

# 基线：未注入 fresh 子沙箱（与仓库一致）全绿
d=$(mktemp -d /tmp/ag-hud-inj.XXXXXX) || exit 1
cp -r js "$d/js"
cp -r scripts "$d/scripts"
( cd "$d" && node scripts/diag_hud_architecture.js ) >/dev/null 2>&1
got="$?"
if [ "$got" != "0" ]; then
  echo "INJECT: 失败 基线（期望 exit 0 实得 ${got} ）"
  fails=$((fails + 1))
fi
rm -rf "$d"

[ "$fails" = "0" ] || exit 1
echo "INJECT_SUITE_ALL_PASS"
