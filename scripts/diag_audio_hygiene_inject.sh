#!/bin/sh
# diag_audio_hygiene 注入检验（da-r2 pending C2 处置：DA5a 真机探针接线锚，
# 零仓库修改：每向量独立 mktemp 子沙箱〔仓库文件 fresh copy〕上注入 →
# 断言锚转红；末段未注入基线沙箱 → 断言全绿）：
#   INJ1 删 js/game.js demo 探针日志行块（var ap = … AG.ConsoleDemo.log(
#        'audio ctx.state=…') 三语句）→ DA5a 红（da-r2 交付 Challenger 注入
#        实证的回退形态：删行后全家 diag 全绿沉默——README「真机验收协议」
#        节以该行 [demo] 输出为宿主探针，协议文本与实现漂移无防线；DA1/DA2/
#        DA4 行为面与该行块无耦合，红仅由 DA5a 承载）
# 任一向量未按预期红、或基线未绿，即打印失败项 exit=1；全符合打印
# INJECT_SUITE_ALL_PASS exit=0。裸命令承载：可被 evidence 复跑逐字核对。
set -u
cd "$(dirname "$0")/.." || exit 1

fails=0

vec() {
  label="$1"; want="$2"; old="$3"; new="$4"
  d=$(mktemp -d /tmp/ag-hygiene-inj.XXXXXX) || exit 1
  cp -r js "$d/js"
  cp -r scripts "$d/scripts"
  python3 -c 'import sys; p=sys.argv[1]; old=sys.argv[2]; new=sys.argv[3]; s=open(p).read(); assert old in s, "注入模式缺失"; open(p,"w").write(s.replace(old,new))' "$d/js/game.js" "$old" "$new"
  ( cd "$d" && node scripts/diag_audio_hygiene.js ) >/dev/null 2>&1
  got="$?"
  if [ "$got" != "$want" ]; then
    echo "INJECT: 失败 ${label}（期望 exit ${want} 实得 ${got} ）"
    fails=$((fails + 1))
  fi
  rm -rf "$d"
}

vec "INJ1 删 demo 探针日志行块（DA5 机械观测面宿主删除→DA5a 红）" 1 \
  "      var ap = (typeof AG.Audio.probe === 'function') ? AG.Audio.probe() : null;
      AG.ConsoleDemo.log('audio ctx.state=' + (ap ? ap.state : 'n/a')
        + ' sampleRate=' + (ap && ap.sampleRate ? ap.sampleRate : '-')
        + ' baseLatency=' + (ap && ap.baseLatency !== null ? ap.baseLatency : '-'));" \
  ";"

# —— 基线沙箱（未注入 → 全绿） ——
d=$(mktemp -d /tmp/ag-hygiene-inj.XXXXXX) || exit 1
cp -r js "$d/js"
cp -r scripts "$d/scripts"
( cd "$d" && node scripts/diag_audio_hygiene.js ) >/dev/null 2>&1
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
