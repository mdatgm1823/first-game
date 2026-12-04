#!/bin/sh
# A1 结构断言（与冻结断言 A1 同判据）：index.html 存在且静态含 <canvas>，
# 仓库全部 .js 通过 node --check 语法解析。
# （等价改写：断言原文中的 || 运算以 if 形式表达，语义一致）
if ! cd "$(dirname "$0")/.."; then
  exit 1
fi
if ! test -f index.html; then
  exit 1
fi
if ! grep -qi "<canvas" index.html; then
  echo "A1: index.html 缺 <canvas>"
  exit 1
fi
BAD=0
while IFS= read -r f; do
  if ! node --check "$f"; then
    BAD=1
  fi
done <<EOF
$(find . -name "*.js" -not -path "./.git/*" -not -path "./node_modules/*")
EOF
if [ "$BAD" -ne 0 ]; then
  echo "A1: 存在语法检查未过的 .js"
  exit 1
fi
echo "A1_STRUCTURE_OK"
