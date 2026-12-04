#!/bin/sh
# 机械锚稳定性连跑工具（开发工具，零依赖）：sh scripts/stability.sh <node 脚本名> <次数>
# 连跑 N 次 node scripts/<脚本名>：任一非零退出即打印 RUN 行与输出尾段并以
# STABILITY_FAIL exit=1 收尾；全绿打印 STABILITY_OK exit=0。
# 稳定性声明（竞速假红治理的机械判据）经本工具以裸命令承载，
# 可被 evidence 复跑逐字核对（复合重定向命令的退出码不可机械核对）。
set -u
cd "$(dirname "$0")/.." || exit 1

if [ $# -ne 2 ]; then
  echo "STABILITY: 用法 sh scripts/stability.sh <node 脚本名> <次数>"
  exit 2
fi
FILE="$1"
RUNS="$2"
case "$FILE" in
  */*|*.sh|'') echo "STABILITY: 只接受 scripts/ 下的 node 脚本名（不含路径与 .sh）"; exit 2 ;;
esac
case "$RUNS" in
  ''|*[!0-9]*) echo "STABILITY: 次数须为正整数"; exit 2 ;;
esac
test -f "scripts/$FILE" || { echo "STABILITY: scripts/$FILE 不存在"; exit 2; }

LOG=/tmp/ag-stability-last.$$.log
fails=0
i=1
while [ "$i" -le "$RUNS" ]; do
  node "scripts/$FILE" > "$LOG" 2>&1
  rc=$?
  if [ "$rc" -ne 0 ]; then
    fails=$((fails + 1))
    echo "RUN $i exit=$rc"
    tail -n 3 "$LOG"
  fi
  i=$((i + 1))
done
rm -f "$LOG"

if [ "$fails" -ne 0 ]; then
  echo "STABILITY_FAIL: $fails/$RUNS 次失败 → $FILE"
  exit 1
fi
echo "STABILITY_OK $RUNS 连跑全绿: $FILE"
