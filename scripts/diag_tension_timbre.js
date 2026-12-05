/* 张力音色通道在场静态锚（开发工具，node 运行，无 DOM 依赖）：
 * 机械判别 js/audio.js updateWind 滤波频率公式的张力（mood）分量在场——
 * 档案 §十 B2 修复锚面「叙事走音色不走响度」的音色半边静态存在面
 * （设计轮 #7-p1 第 3 轮按 Challenger C4 处置入库：替换上一轮证据脚本中
 * 的恒真断言；响度半边 amb.gain 响度纪律与频率单调性由 d1
 * diag_audio_hygiene 动态锚先红后绿承载，本锚只锚「公式分量在场」）。
 * 判别面（任一被篡改即红——注入检验已做，含第 4 轮按 C16 追加的常量值
 * 漂移两型、第 5 轮按 C18 追加的前缀数字漂移型）：
 *   T1 频率公式行在场：amb.filter.frequency.value 赋值恰一条；
 *   T2 strength 音色主项 320 + strength×780 系数面在场——首数 320 带左
 *      边界（前随数字/小数点均不匹配：前缀漂移 1320/4320/3.20 必红
 *      〔第 5 轮按 C18 加边界，前版正则以 320 起头、1320 前缀漂移沉默
 *      误绿〕）；尾数 780 带右边界（后随数字/小数点/乘号均不匹配）：
 *      常量值漂移（780→7800、780.5）与倍率漂移（780*2）注入必红〔第 4
 *      轮按 C16 加边界，初版正则无右边界、7800 漂移沉默误绿〕；
 *   T3 张力分量 m×140 系数面在场（叙事存活通道——d1 修复不动此公式）——
 *      同右边界纪律：140→1400/140.5/140*2 注入必红〔C16〕；
 *   T4 张力分量与增益面解耦的静态事实：频率行不引用响度增益常量
 *      （0.015/0.085/0.05 均不在频率行内——音色面独立于响度面）。
 * 变量名耦合声明：T2/T3 以公式行字面（strength / m）为锚对象；若 d1
 * 重命名公式局部变量，须按「结构性锚合法更新显式声明」纪律同步本锚。 */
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
const freqLines = lines.filter((l) => l.includes('amb.filter.frequency.value'));

check('T1 频率公式赋值恰一条（单源，无双源漂移面）', freqLines.length === 1,
  '命中 ' + freqLines.length + ' 行');
const line = (freqLines[0] || '').trim();

check('T2 strength 音色主项在场（320 + strength×780，首数带左边界、尾数带右边界：前缀漂移/值漂移/倍率漂移必红）',
  /(?<![\d.])320\s*\+\s*strength\s*\*\s*780(?![\d.])(?!\s*\*)/.test(line), line);
check('T3 张力分量 m×140 在场（叙事存活通道，d1 修复不动；尾数同右边界）',
  /m[a-z]*\s*\*\s*140(?![\d.])(?!\s*\*)/.test(line), line);
check('T4 频率行不引用响度纪律常量（音色面独立于响度面）',
  !/0\.015|0\.085|0\.05/.test(line), line);

if (fails.length > 0) {
  console.log('DIAG_FAIL: ' + fails.length + ' 项断言失败 → ' + fails.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
