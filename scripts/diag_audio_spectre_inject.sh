#!/bin/sh
# diag_audio_spectre 注入检验（da 白噪音第二次修复 DA3 材料锚，零仓库修改：
# 每向量独立 mktemp 子沙箱〔仓库文件 fresh copy〕上注入 → 断言锚转红；
# 末段未注入基线沙箱 → 断言全绿）。向量与档案 §八 DA3 判据对应
# （artillery-8b-acceptance-defects.md §五 W3 修复面三轴）+ da-r2 pending
# C1 处置（材料绝对电平面）：
#   INJ1 删积分行（单极积分粉化退化为直通白噪）→ S2 谱平直度红
#        （材料 SFM≈同长白噪对照 > ×0.6——W3 现状形态的机械复现面）
#   INJ2 删阵风行（幅度包络烘焙移除）→ S3 包络深度红（随机起伏本底
#        ~0.016 << 0.1）+ S4 周期结构红（r<0.3）
#   INJ3 平直化注入（粉化系数 α→0.98 近直通）→ S2 红（与 INJ1 不同
#        机理：改系数而非删行——系数漂移形态的判别面）
#   INJ4 周期破坏（阵风周期 4s→3.3s 不整除 buffer 8s）→ S4 红（自相关
#        主周期不再整除 buffer 长 + 首末窗 RMS 环回相位断裂>0.05——
#        「周期性咔嗒」接缝缺陷面的注入复现）
#   INJ5 峰值归一漂移（makeAmbBuffer scale 常量 0.5→0.05=材料绝对响度
#        −20dB）→ S5 红（S2 形状/S3 相对深度/S1/S4 周期量与幅度无关
#        全绿沉默——C1 注入实证形态的机械复现面，da-r2 pending C1）
# 任一向量未按预期红、或基线未绿，即打印失败项 exit=1；全符合打印
# INJECT_SUITE_ALL_PASS exit=0。裸命令承载：可被 evidence 复跑逐字核对。
set -u
cd "$(dirname "$0")/.." || exit 1

fails=0

vec() {
  label="$1"; want="$2"; old="$3"; new="$4"
  d=$(mktemp -d /tmp/ag-spectre-inj.XXXXXX) || exit 1
  cp -r js "$d/js"
  cp -r scripts "$d/scripts"
  python3 -c 'import sys; p=sys.argv[1]; old=sys.argv[2]; new=sys.argv[3]; s=open(p).read(); assert old in s, "注入模式缺失: "+old; open(p,"w").write(s.replace(old,new))' "$d/js/audio.js" "$old" "$new"
  ( cd "$d" && node scripts/diag_audio_spectre.js ) >/dev/null 2>&1
  got="$?"
  if [ "$got" != "$want" ]; then
    echo "INJECT: 失败 ${label}（期望 exit ${want} 实得 ${got} ）"
    fails=$((fails + 1))
  fi
  rm -rf "$d"
}

vec "INJ1 删积分行（粉化退化为直通白噪→S2 红）" 1 \
  'y += WIND_PINK * (w - y);' \
  'y = w;'

vec "INJ2 删阵风行（包络烘焙移除→S3/S4 红）" 1 \
  'data[i] = y * env;' \
  'data[i] = y;'

vec "INJ3 平直化注入（粉化系数 α→0.98 近直通→S2 红）" 1 \
  'var WIND_PINK = 0.025;' \
  'var WIND_PINK = 0.98;'

vec "INJ4 周期破坏（阵风周期 4s→3.3s 不整除 8s buffer→S4 红）" 1 \
  'var WIND_GUST = 4;' \
  'var WIND_GUST = 3.3;'

vec "INJ5 峰值归一漂移（scale 常量 0.5→0.05=−20dB→S5 红，S1-S4 形状/周期量沉默）" 1 \
  'var scale = 0.5 / peak;' \
  'var scale = 0.05 / peak;'

# —— 基线沙箱（未注入 → 全绿） ——
d=$(mktemp -d /tmp/ag-spectre-inj.XXXXXX) || exit 1
cp -r js "$d/js"
cp -r scripts "$d/scripts"
( cd "$d" && node scripts/diag_audio_spectre.js ) >/dev/null 2>&1
got="$?"
if [ "$got" != "0" ]; then
  echo "INJECT: 失败 BASELINE（期望 exit 0 实得 ${got} ）"
  fails=$((fails + 1))
fi
rm -rf "$d"

if [ "$fails" != "0" ]; then
  echo "INJECT_SUITE: ${fails} 项失败"
  exit 1
fi
echo "INJECT_SUITE_ALL_PASS"
