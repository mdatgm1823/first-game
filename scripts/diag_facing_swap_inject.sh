#!/bin/sh
# diag_facing_swap 判别力注入检验（开发工具，零依赖，裸命令承载）：
# 全部注入型（/tmp 沙箱副本上执行，零仓库修改）各自必须使锚变红（exit=1），
# 还原基线必须绿（exit=0）——「锚面=缺陷面同域」的判别力在此固化，
# 防锚面空转回退（diag_field_plate_inject.sh 先例同构）：
#   INJ-1 swap 分支删除 facing 条件重赋值块（缺陷态回退——2026-12-06 运营者
#         实机报「换位后无法反向开炮」的机制态：facing 保持开局阵营值）
#         → S1 面向/弹道指向红 + S4 面向恢复红
#   INJ-2 条件重赋值改 >= 无条件形态（p1 设计轮 C2 初稿缺陷形态回退：
#         t.facing = opp.x >= t.x ? 1 : -1——x 严格相等极构造下双方皆置 +1、
#         原值 -1 一方被改写）
#         → S3 极构造防御红（保持原值判据）
#   INJ-3 drawAimGauge facing 快照化（view.js:2717「var f = active.facing」
#         改恒定——第 1 轮 Challenger C1 实证的「第 8 消费点回归零防线」注入
#         向量：炮口准星短线方向被快照改坏的未来重构形态）
#         → S5 消费点在位红 + S5 全集审计红（计数 19≠20）+ S5 准星短线观测面红
#   INJ-4 ghost 命中集合域偏移恒定化（view.js:997「(gh.facing || 1) * 88」
#         改恒定——集合域与绘制域错位 2·facing·88px 的漏判/误判缺陷形态）
#         → S5 消费点在位红 + S5 全集审计红 + S5 集合域同步红
#   INJ-5 准星短线端点计算改坏而源码子串在位（view.js:2718 x0 的 f 改字面
#         1——「var f = active.facing」仍在、facing 计数不变：源码锚对此向量
#         全绿〔第 1 轮 C1「注入向量全绿沉默」同族手法的预防性闭合〕，观测
#         面独立判别）→ 仅 S5 准星短线观测面红（源码 marks/计数仍 ok）
#   INJ-6 ghost 集合域几何改坏而源码子串在位（view.js:999 半宽 77 改 70——
#         偏移式字面不变、域几何破）→ 仅 S5 集合域同步红（源码 marks/计数
#         仍 ok）
# 用法: sh scripts/diag_facing_swap_inject.sh */
set -u
cd "$(dirname "$0")/.." || exit 1

SB=$(mktemp -d /tmp/ag-fs-inject.XXXXXX) || exit 1
trap 'rm -rf "$SB"' EXIT
mkdir -p "$SB/js" "$SB/scripts"
cp scripts/diag_facing_swap.js "$SB/scripts/"
cp js/*.js "$SB/js/"

fail=0

# check_red 标签 [预期FAIL断言子串] [预期仍ok断言子串]
# 注入后锚必须红；红必须落在预期断言上（红错地方=判别力错位）；
# 声明「源码锚仍 ok」时该断言必须绿（分层判别力的正反两面）
check_red() {
  if node "$SB/scripts/diag_facing_swap.js" >"$SB/inj.log" 2>&1; then
    echo "INJECT $1: 注入后锚绿（预期红）——判别力缺失"; fail=1
    return
  fi
  if [ -n "${2:-}" ] && ! grep -q "FAIL $2" "$SB/inj.log"; then
    echo "INJECT $1: 红但未落在预期断言（$2）——判别力错位"; fail=1
    return
  fi
  if [ -n "${3:-}" ] && ! grep -q "ok   $3" "$SB/inj.log"; then
    echo "INJECT $1: 预期仍绿的锚面（$3）意外转红——锚面越界"; fail=1
    return
  fi
  echo "INJECT $1: 红 ✓（落在预期断言${3:+；$3 仍 ok}）"
}

# INJ-1 删除 facing 条件重赋值块（缺陷态回退）
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/game.js').read()
old = """      if (a.x !== b.x) {
        a.facing = b.x > a.x ? 1 : -1;
        b.facing = a.x > b.x ? 1 : -1;
      }
"""
assert old in s, "INJ-1 注入未命中"
open(sys.argv[1] + '/js/game.js', 'w').write(s.replace(old, ""))
PYEOF
check_red "INJ-1 重赋值块删除（缺陷态）" "S1 面向对手"

# INJ-2 条件重赋值改 >= 无条件形态（C2 初稿缺陷形态）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/game.js').read()
old = """      if (a.x !== b.x) {
        a.facing = b.x > a.x ? 1 : -1;
        b.facing = a.x > b.x ? 1 : -1;
      }
"""
new = """      a.facing = b.x >= a.x ? 1 : -1;
      b.facing = a.x >= b.x ? 1 : -1;
"""
assert old in s, "INJ-2 注入未命中"
open(sys.argv[1] + '/js/game.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-2 >= 无条件形态（C2 初稿缺陷态）" "S3 极构造防御"

# INJ-3 drawAimGauge facing 快照化（第 1 轮 C1 注入向量——当时全绿沉默实证，
# 现在必红：marks 缺子串 + 全集计数 19 + 准星短线端点右偏不匹配对手侧）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "    var f = active.facing;"
assert old in s, "INJ-3 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, "    var f = 1;"))
PYEOF
check_red "INJ-3 drawAimGauge 快照化（C1 向量）" "S5 准星短线观测面"

# INJ-4 ghost 命中集合域偏移恒定化（集合域与绘制域错位 2·facing·88px）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "      var gx = gh.x - (gh.facing || 1) * 88;"
assert old in s, "INJ-4 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, "      var gx = gh.x - 88;"))
PYEOF
check_red "INJ-4 ghost 集合域偏移恒定化" "S5 集合域同步"

# INJ-5 准星短线端点计算改坏而源码子串在位（分层判别力：源码锚全绿、
# 观测面红——「子串在位、消费逻辑改坏」空转形态的独立防线）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "    var x0 = active.x + f * Math.cos(a) * 40;"
assert old in s, "INJ-5 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, "    var x0 = active.x + 1 * Math.cos(a) * 40;"))
PYEOF
check_red "INJ-5 端点改坏/子串在位（分层）" "S5 准星短线观测面" "S5 消费点在位"

# INJ-6 ghost 集合域几何改坏而源码子串在位（半宽 77→70：偏移式字面不变、域破）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "rects.push({ tag: 'ghost', x1: gx - 77, x2: gx + 77, y1: gy2 - 14, y2: gy2 + 14 });"
assert old in s, "INJ-6 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, "rects.push({ tag: 'ghost', x1: gx - 70, x2: gx + 70, y1: gy2 - 14, y2: gy2 + 14 });"))
PYEOF
check_red "INJ-6 集合域几何改坏/子串在位（分层）" "S5 集合域同步" "S5 消费点在位"

# 基线还原必须绿
if node scripts/diag_facing_swap.js >/dev/null 2>&1; then
  echo "INJECT 基线还原: 绿 ✓"
else
  echo "INJECT 基线还原: 锚红（预期绿）——基线被污染"; fail=1
fi

if [ "$fail" != "0" ]; then
  echo "FACING_SWAP_INJECT_FAIL"
  exit 1
fi
echo "FACING_SWAP_INJECT_OK"
