/* 张力音色通道在场静态锚（开发工具，node 运行，无 DOM 依赖）：
 * 机械判别 js/audio.js updateWind 滤波频率公式的张力（mood）分量在场——
 * 档案 §十 B2 修复锚面「叙事走音色不走响度」的音色半边静态存在面
 * （设计轮 #7-p1 第 3 轮按 Challenger C4 处置入库：替换上一轮证据脚本中
 * 的恒真断言；响度半边与连续性/服务窗面由 da 修后 diag_audio_hygiene
 * DA1/DA2 动态锚承载，本锚只锚「公式分量在场」）。
 * 【da 调度面迁移更新（结构性锚合法更新显式声明，档案 §八 DA1 受牵动锚
 * ①；p1-r2 按质疑 C1 修正原文「不受牵动」失实声明）】da 白噪音第二次修
 * 复把 amb 全参数面迁到 setTargetAtTime 连续调度（W1 修复：跳变修复在调
 * 度面不在目标面）——T1 的观测面从「.value 赋值行恰一条」随迁为
 * 「setTargetAtTime 调用行恰一条」，T2/T3/T4 公式语义面不变（迁移行上正
 * 则逐项命中亲测：320+strength×780 / m×140 子串在场、行内无响度常量、
 * τ 字面 0.5 不落 T4 禁用集）。注入实测：公式不动仅迁写法时本锚旧版
 * T1/T2/T3 全红 exit 1（p1-r2 复现记录，档案 §十一-6）——故本锚随迁移
 * 合法更新，更新后复绿为门禁。
 * 判别面（任一被篡改即红——注入检验已做，含 #7 第 4 轮按 C16 追加的常量
 * 值漂移两型、第 5 轮按 C18 追加的前缀数字漂移型）：
 *   T1 频率公式行在场（迁移面）：amb.filter.frequency.setTargetAtTime 调
 *      用行恰一条（单源连续调度面，无双源漂移面）+ 旧 .value 直接写模式
 *      （amb.filter.frequency.value / amb.gain.gain.value 赋值）全文件零
 *      命中——堵死「旧模式藏尾注释使锚退化钉注释文本」的唯一不更新锚存
 *      活路径（C1 判例）。
 *   T2 strength 音色主项 320 + strength×780 系数面在场——首数 320 带左
 *      边界（前随数字/小数点均不匹配：前缀漂移 1320/4320/3.20 必红
 *      〔第 5 轮按 C18 加边界，前版正则以 320 起头、1320 前缀漂移沉默
 *      误绿〕）；尾数 780 带右边界（后随数字/小数点/乘号均不匹配）：
 *      常量值漂移（780→7800、780.5）与倍率漂移（780*2）注入必红〔第 4
 *      轮按 C16 加边界，初版正则无右边界、7800 漂移沉默误绿〕；
 *   T3 张力分量 m×140 系数面在场（叙事存活通道——da 迁移不动此公式）——
 *      同右边界纪律：140→1400/140.5/140*2 注入必红〔C16〕；
 *   T4 张力分量与增益面解耦的静态事实：频率行不引用响度增益常量
 *      （0.015/0.085/0.05 均不在频率行内——音色面独立于响度面；τ 字面
 *      0.5 不落禁用集亲测）。
 * 变量名耦合声明：T2/T3 以公式行字面（strength / m）为锚对象；若后续
 * 迭代重命名公式局部变量，须按「结构性锚合法更新显式声明」纪律同步本锚。 */
'use strict';
const fs = require('fs');
const path = require('path');

const fails = [];
function check(name, ok, detail) {
  console.log((ok ? 'PASS' : 'FAIL') + ' | ' + name + (detail ? ' | ' + detail : ''));
  if (!ok) fails.push(name);
}

const srcPath = path.join(__dirname, '..', 'js', 'audio.js');
const src = fs.readFileSync(srcPath, 'utf8');
const lines = src.split('\n');
const freqLines = lines.filter((l) => l.includes('amb.filter.frequency.setTargetAtTime'));

check('T1 频率公式 setTargetAtTime 调用行恰一条（da 调度面迁移：单源连续调度面，无双源漂移面）',
  freqLines.length === 1, '命中 ' + freqLines.length + ' 行');
const line = (freqLines[0] || '').trim();

/* 旧 .value 直接写模式全文件零命中（含注释藏尾——防锚退化钉注释文本，
 * C1 判例的唯一不更新锚存活路径） */
const legacyGain = lines.filter((l) => /amb\.filter\.frequency\.value\s*=|amb\.gain\.gain\.value\s*=/.test(l));
check('T1b 旧 .value 直接写模式全文件零命中（含注释行——防旧模式藏尾注释使锚退化钉注释文本）',
  legacyGain.length === 0, '命中 ' + legacyGain.length + ' 行');

check('T2 strength 音色主项在场（320 + strength×780，首数带左边界、尾数带右边界：前缀漂移/值漂移/倍率漂移必红）',
  /(?<![\d.])320\s*\+\s*strength\s*\*\s*780(?![\d.])(?!\s*\*)/.test(line), line);
check('T3 张力分量 m×140 在场（叙事存活通道，da 迁移不动；尾数同右边界）',
  /m[a-z]*\s*\*\s*140(?![\d.])(?!\s*\*)/.test(line), line);
check('T4 频率行不引用响度纪律常量（音色面独立于响度面；τ 字面不落禁用集）',
  !/0\.015|0\.085|0\.05/.test(line), line);

/* T5（da 迁移随迁面）：增益面同为 setTargetAtTime 单源（amb 全参数面连
 * 续调度——增益行写法漂移回 .value 步进会被 T1b 拦截，本项钉增益行自身
 * 的连续调度形态在场） */
const gainLines = lines.filter((l) => l.includes('amb.gain.gain.setTargetAtTime'));
check('T5 增益面 setTargetAtTime 调用行恰一条（amb 全参数面连续调度——W1 双轴修复的写法面）',
  gainLines.length === 1, '命中 ' + gainLines.length + ' 行');

if (fails.length > 0) {
  console.log('DIAG_FAIL: ' + fails.length + ' 项断言失败 → ' + fails.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
