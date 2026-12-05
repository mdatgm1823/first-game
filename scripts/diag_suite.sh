#!/bin/sh
# 既有全家 diag 机械锚连跑器（开发工具，零依赖，裸命令承载）：
# 仓库 scripts/diag_*.js 全体（diag_ai_stats 另列大样本）+ node scripts/diag_ai_stats.js 12
# + 全部 js node --check 可解析 + 自然终态树干净——任一失败即以失败项
# 打印并 exit=1 收尾；全绿打印 DIAG_SUITE_OK exit=0。
# 切片断言面的裸命令承载：可被 evidence 复跑逐字核对
# （复合重定向命令的退出码不可机械核对——stability.sh 同款纪律）。
set -u
cd "$(dirname "$0")/.." || exit 1

LOG=/tmp/ag-diag-suite-last.$$.log
for s in scripts/diag_*.js; do
  case "$s" in *diag_ai_stats*) continue;; esac
  node "$s" > "$LOG" 2>&1 || {
    echo "DIAG_SUITE: 失败 $s（输出尾段：）"
    tail -n 5 "$LOG"
    rm -f "$LOG"
    exit 1
  }
done
rm -f "$LOG"

node scripts/diag_ai_stats.js 12 >/dev/null 2>&1 || { echo "DIAG_SUITE: 失败 diag_ai_stats.js 12"; exit 1; }

for f in js/*.js; do
  node --check "$f" >/dev/null 2>&1 || { echo "DIAG_SUITE: 语法失败 $f"; exit 1; }
done

test -z "$(git status --porcelain --untracked-files=all)" || {
  echo "DIAG_SUITE: 树不干净"
  git status --porcelain --untracked-files=all | head -n 10
  exit 1
}

echo "DIAG_SUITE_OK"
