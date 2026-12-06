#!/bin/sh
# diag_ledger 判别力注入检验（开发工具，零依赖，裸命令承载）：
# 全部注入型（/tmp 沙箱副本上执行，零仓库修改）各自必须使锚变红（exit=1），
# 还原基线必须绿（exit=0）——「锚面=缺陷面同域」的判别力在此固化，
# 防锚面空转回退（diag_facing_swap_inject.sh 先例同构）：
#   INJ-A 横幅绘制缺失（view.js 手账区横幅 fillText 块删除——goal ③/§5.3
#         横幅行为点的「横幅缺失」缺陷形态回退）
#         → L4-3 横幅正态红 + L4-5 败局百战红；L4-2 重叙行仍 ok（分层）
#   INJ-B 达成检测缺失（ledger.js newMilestones 恒返回 []——达成判据
#         纯函数被掏空的缺陷形态）
#         → L4-3 红 + L4-5 红 + L4-6 纯函数面红
#   INJ-C 永不显形（view.js 横幅条件 ms.length>0 恒 false——「实现有、
#         永不显形」缺陷形态）
#         → L4-3 红 + L4-5 红；L4-2 重叙行仍 ok（分层）
#   INJ-D 重叙行缺失（view.js narrate 输出 slice(0,0)——重叙呈现面被掏空）
#         → L4-2 重叙文本红；L4-3 横幅仍 ok（分层——两呈现面独立防线）
#   INJ-E demo 过滤删除（ledger.js record 单入口 demo 守卫删除——demo 循环
#         局入账污染生涯的缺陷形态）
#         → L1-2 demo 不采集红
#   INJ-F gameover 挂载点删除（game.js 转换点 record 挂载块删除——采集
#         漏斗缺失缺陷形态）
#         → L4-1 挂载面红
#   INJ-G fire 计数点对散射谱位 3 失效（第 3 轮 C3 处置注入面——散射弹
#         发射数永远漏记为 0 的缺陷形态；L5-7 代表格 0/8/9 对此零判别）
#         → L5-9 红 fired[3]；L5-11 集束谱位 2 仍 ok（谱位防线独立）
#   INJ-H fire 计数点对集束谱位 2 失效（C3 注入面第 2 构造态——集束弹
#         发射数漏记）
#         → L5-11 红 fired[2]；L5-9 散射谱位 3 仍 ok（独立防线互证）
#   INJ-I ammoExhausted 恒 false（第 3 轮 C4 处置注入面——弹尽判据被掏空，
#         真实弹尽局弹尽险胜句永不显形；L2-1 matchPatch 合成锚对此零判别）
#         → L4-7 真实提取面红；L2-1 合成锚仍 ok（分层互补）
#   INJ-J matchOf winnerHp 提取失效（C4 注入面第 2 形态——残血判据提取
#         面被掏空，真实残血局残血翻盘句永不显形）
#         → L4-7 红；L2-1 comeback 合成锚仍 ok（合成绕过真实提取）
#   INJ-K timed 局不入账（第 3 轮 C5 处置注入面——applyMatch 模式分支误改，
#         限时决斗局生涯零入账）
#         → L4-8 timed 采集红；L4-1 pve 局仍 ok（模式分流不误伤）
#   INJ-L KEY 混用（第 3 轮 C6 处置注入面——ledger KEY 写成 settings KEY，
#         ledger 数据覆盖 settings 存储域、玩家设置被静默清空）
#         → diag_ledger L3-6/L3-7 红 + diag_settings L1/L2 红（双向镜像）
# 用法: sh scripts/diag_ledger_inject.sh */
set -u
cd "$(dirname "$0")/.." || exit 1

SB=$(mktemp -d /tmp/ag-ledger-inject.XXXXXX) || exit 1
trap 'rm -rf "$SB"' EXIT
mkdir -p "$SB/js" "$SB/scripts"
cp scripts/diag_ledger.js scripts/diag_settings.js "$SB/scripts/"
cp js/*.js "$SB/js/"

fail=0

# check_red 标签 [预期FAIL断言子串] [预期仍ok断言子串]
# 注入后锚必须红；红必须落在预期断言上（红错地方=判别力错位）；
# 声明「某锚面仍 ok」时该断言必须绿（分层判别力的正反两面）
check_red() {
  if node "$SB/scripts/diag_ledger.js" >"$SB/inj.log" 2>&1; then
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

# INJ-A 横幅绘制缺失
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = """            ctx.fillText('★ 生涯里程碑：' + labels.join(' · '),
              W / 2, ledgerY + 26 + lines.length * 22 + 16);
"""
assert old in s, "INJ-A 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, ""))
PYEOF
check_red "INJ-A 横幅绘制缺失" "L4-3 生涯里程碑横幅显形正态" "L4-2 消费面读到重叙文本"

# INJ-B 达成检测缺失（newMilestones 恒空）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/ledger.js').read()
old = """  function newMilestones(prev, curr) {
    var out = [];
"""
new = """  function newMilestones(prev, curr) {
    return []; /* 注入：达成检测缺失 */
    var out = [];
"""
assert old in s, "INJ-B 注入未命中"
open(sys.argv[1] + '/js/ledger.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-B 达成检测缺失（恒空列表）" "L4-3 生涯里程碑横幅显形正态" "L4-2 消费面读到重叙文本"

# INJ-C 永不显形（横幅条件恒假）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "        if (ms.length > 0) {"
new = "        if (false && ms.length > 0) { /* 注入：永不显形 */"
assert old in s, "INJ-C 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-C 永不显形（条件恒假）" "L4-3 生涯里程碑横幅显形正态" "L4-2 消费面读到重叙文本"

# INJ-D 重叙行缺失（重叙呈现面掏空——横幅面独立防线仍绿）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/view.js').read()
old = "var lines = AG.Ledger.narrate(lr.curr, lr.match).slice(0, 3);"
new = "var lines = AG.Ledger.narrate(lr.curr, lr.match).slice(0, 0); /* 注入：重叙缺失 */"
assert old in s, "INJ-D 注入未命中"
open(sys.argv[1] + '/js/view.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-D 重叙行缺失（slice 0）" "L4-2 消费面读到重叙文本" "L4-3 生涯里程碑横幅显形正态"

# INJ-E demo 过滤删除（record 单入口守卫掏空）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/ledger.js').read()
old = """  function record(game) {
    if (!game || game.demo) return null;
"""
new = """  function record(game) {
    if (!game) return null; /* 注入：demo 过滤删除 */
"""
assert old in s, "INJ-E 注入未命中"
open(sys.argv[1] + '/js/ledger.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-E demo 过滤删除" "L1-2 demo 局不采集"

# INJ-F gameover 挂载点删除（采集漏斗缺失）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/game.js').read()
old = """        if (AG.Ledger && !game.demo) {
          game.ledgerResult = AG.Ledger.record(game);
        }
"""
assert old in s, "INJ-F 注入未命中"
open(sys.argv[1] + '/js/game.js', 'w').write(s.replace(old, ""))
PYEOF
check_red "INJ-F gameover 挂载点删除" "L4-1 gameover 转换点挂载"

# INJ-G fire 计数点对散射谱位 3 失效（第 3 轮 C3 处置注入面）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/game.js').read()
old = "      game.weaponUse[tank.weaponIdx].fired += 1;"
new = "      if (tank.weaponIdx !== 3) game.weaponUse[tank.weaponIdx].fired += 1; /* 注入：谱位 3 失效 */"
assert old in s, "INJ-G 注入未命中"
open(sys.argv[1] + '/js/game.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-G 散射谱位发射计数失效（谱位 3）" "L5-9 真实散射局跨局一致" "L5-11 集束谱位发射计数"

# INJ-H fire 计数点对集束谱位 2 失效（C3 注入面第 2 构造态）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/game.js').read()
old = "      game.weaponUse[tank.weaponIdx].fired += 1;"
new = "      if (tank.weaponIdx !== 2) game.weaponUse[tank.weaponIdx].fired += 1; /* 注入：谱位 2 失效 */"
assert old in s, "INJ-H 注入未命中"
open(sys.argv[1] + '/js/game.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-H 集束谱位发射计数失效（谱位 2）" "L5-11 集束谱位发射计数" "L5-9 真实散射局跨局一致"

# INJ-I ammoExhausted 恒 false（第 3 轮 C4 处置注入面——弹尽判据掏空）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/ledger.js').read()
old = """  function ammoExhausted(tank) {
    var n = weaponDomainCount();"""
new = """  function ammoExhausted(tank) {
    return false; /* 注入：弹尽判据掏空 */
    var n = weaponDomainCount();"""
assert old in s, "INJ-I 注入未命中"
open(sys.argv[1] + '/js/ledger.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-I ammoExhausted 恒 false" "L4-7 弹尽/残血真实判据提取" "L2-1 逐模板逐字断言"

# INJ-J matchOf winnerHp 提取失效（C4 注入面第 2 形态——残血判据掏空）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/ledger.js').read()
old = "      winnerHp: wt ? num(wt.hp, 0) : 0,"
new = "      winnerHp: 0, /* 注入：残血判据提取失效 */"
assert old in s, "INJ-J 注入未命中"
open(sys.argv[1] + '/js/ledger.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-J matchOf winnerHp 提取失效" "L4-7 弹尽/残血真实判据提取" "L2-1 逐模板逐字断言"

# INJ-K timed 局不入账（第 3 轮 C5 处置注入面——模式分支误改）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/ledger.js').read()
old = """  function applyMatch(prev, game) {
    var curr = normalizeLedger(defaultLedger(), prev);
    var g = game || {};"""
new = """  function applyMatch(prev, game) {
    var curr = normalizeLedger(defaultLedger(), prev);
    var g = game || {};
    if (g.mode === 'timed') return curr; /* 注入：timed 局不入账 */"""
assert old in s, "INJ-K 注入未命中"
open(sys.argv[1] + '/js/ledger.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-K timed 局不入账" "L4-8 timed 局采集入 pve 分册" "L4-1 gameover 转换点挂载"

# INJ-L KEY 混用（第 3 轮 C6 处置注入面——ledger KEY 写成 settings KEY）
cp js/*.js "$SB/js/"
python3 - "$SB" <<'PYEOF'
import sys
s = open(sys.argv[1] + '/js/ledger.js').read()
old = "  var KEY = 'artillery-duel-ledger-v1';"
new = "  var KEY = 'artillery-duel-settings-v1'; /* 注入：KEY 混用——覆盖 settings 存储域 */"
assert old in s, "INJ-L 注入未命中"
open(sys.argv[1] + '/js/ledger.js', 'w').write(s.replace(old, new))
PYEOF
check_red "INJ-L KEY 混用" "L3-6 KEY 域分立" "L4-1 gameover 转换点挂载"
# INJ-L 双向镜像：diag_settings L 组同域复核也必须红（settings 侧判别力）
if node "$SB/scripts/diag_settings.js" >"$SB/inj_set.log" 2>&1; then
  echo "INJECT INJ-L diag_settings: 注入后锚绿（预期红）——settings 侧隔离复核判别力缺失"; fail=1
else
  if grep -q "FAIL L1 KEY" "$SB/inj_set.log"; then
    echo "INJECT INJ-L diag_settings: 红 ✓（落在 L1 KEY 域分立——双向镜像闭合）"
  else
    echo "INJECT INJ-L diag_settings: 红但未落在预期断言（L1 KEY）——判别力错位"; fail=1
  fi
fi

# 基线还原必须绿
if node scripts/diag_ledger.js >/dev/null 2>&1; then
  echo "INJECT 基线还原: 绿 ✓"
else
  echo "INJECT 基线还原: 锚红（预期绿）——基线被污染"; fail=1
fi

if [ "$fail" != "0" ]; then
  echo "LEDGER_INJECT_FAIL"
  exit 1
fi
echo "LEDGER_INJECT_OK"
