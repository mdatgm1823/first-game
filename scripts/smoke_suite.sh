#!/bin/sh
# 仓库 scripts/smoke_*.sh 全体冒烟连跑器（开发工具，零依赖，裸命令承载）：
# smoke_*.sh 全体（smoke_demo 另列尾跑 900000 虚拟时间）——任一失败即以
# 失败项打印并 exit=1 收尾；全绿打印 SMOKE_SUITE_OK exit=0。
# 切片断言面的裸命令承载：可被 evidence 复跑逐字核对
# （复合重定向命令的退出码不可机械核对——stability.sh 同款纪律）。
set -u
cd "$(dirname "$0")/.." || exit 1

for s in scripts/smoke_*.sh; do
  case "$s" in *smoke_demo*|*smoke_suite*) continue;; esac
  sh "$s" >/dev/null 2>&1 || { echo "SMOKE_SUITE: 失败 $s"; exit 1; }
done

sh scripts/smoke_demo.sh 900000 >/dev/null 2>&1 || { echo "SMOKE_SUITE: 失败 smoke_demo.sh 900000"; exit 1; }

echo "SMOKE_SUITE_OK"
