#!/bin/sh
# 既有全家 diag 机械锚连跑器（开发工具，零依赖，裸命令承载）：
# 仓库 scripts/diag_*.js 全体（diag_ai_stats 以大样本形态 node diag_ai_stats.js 12）
# + 全部 js node --check 可解析 + 自然终态树干净——任一失败即以失败项
# 打印并 exit=1 收尾；全绿打印 DIAG_SUITE_OK exit=0。
# 切片断言面的裸命令承载：可被 evidence 复跑逐字核对
# （复合重定向命令的退出码不可机械核对——stability.sh 同款纪律）。
# 第 5 轮（2026-12-05）执行方式串行改并行：30 个 diag 逐个跑 wall ~102s，
# 贴 evidence_recheck 120s 复跑上限（复验环境更慢即超时误判）——各脚本
# 互为只读、无端口/进程依赖（本轮 grep listen/createServer/spawn 零命中
# 实证），改后台并行 + 退出码落盘收集；判定语义逐条不变：每脚本独立
# 判定、任一失败仍打印失败项与输出尾段、全绿仍 DIAG_SUITE_OK。
set -u
cd "$(dirname "$0")/.." || exit 1

TMPD=$(mktemp -d /tmp/ag-diag-suite.XXXXXX) || exit 1

for s in scripts/diag_*.js; do
  b=$(basename "$s" .js)
  case "$b" in
    diag_ai_stats) ( node "$s" 12 >"$TMPD/$b.log" 2>&1; echo $? >"$TMPD/$b.code" ) & ;;
    *) ( node "$s" >"$TMPD/$b.log" 2>&1; echo $? >"$TMPD/$b.code" ) & ;;
  esac
done
wait

fails=0
for c in "$TMPD"/*.code; do
  if [ "$(cat "$c")" != "0" ]; then
    b=$(basename "$c" .code)
    fails=$((fails + 1))
    echo "DIAG_SUITE: 失败 scripts/$b.js（输出尾段：）"
    tail -n 5 "$TMPD/$b.log"
  fi
done
rm -rf "$TMPD"
[ "$fails" = "0" ] || exit 1

for f in js/*.js; do
  node --check "$f" >/dev/null 2>&1 || { echo "DIAG_SUITE: 语法失败 $f"; exit 1; }
done

test -z "$(git status --porcelain --untracked-files=all)" || {
  echo "DIAG_SUITE: 树不干净"
  git status --porcelain --untracked-files=all | head -n 10
  exit 1
}

echo "DIAG_SUITE_OK"
