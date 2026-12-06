/* 环境层噪声材料行为锚 DA3（da 白噪音第二次修复新增，node 运行，无 DOM 依赖）：
 * oracle 缺口（设计档案 artillery-8b-acceptance-defects.md §四 行3）：旧
 * diag 家族的 stub createBuffer 返回全零 Float32Array——噪声材料对全部机
 * 械锚结构性不可见，W3「材料白噪」（均匀白噪平直谱无论响度纪律多严听感
 * 都是静电/电台嘶声——运营者投诉用词是对材料的字面识别，PA3）在锚环境
 * 里不存在。本锚补观测面：捕获 amb 环境层实际生成的 buffer 样本，对材料
 * 行为两轴断言（档案 §八 DA3）：
 *   S1 材料在场：amb loop 源的 buffer 真实通道在案、时长 ≥ 8s（环回呼吸
 *      时长面——2s 环的短周期伪随机感也是材料缺陷面之一）。
 *   S2 谱平直度（比较式自校准断言）：被测材料分窗谱平直度（SFM=谱幅度
 *      几何均值/算术均值——1=纯白、0=纯音）≤ 同长均匀白噪对照样本 ×0.6。
 *      阈值不取绝对数：对照经完全相同的 routine（同窗数/同窗长/同 FFT/
 *      同频带域）计算——校准随环境浮动，免绝对阈值武断。修复=单极积分
 *      粉化（一阶低通积累，谱斜率向 pink 靠拢）后能量集中低中频，SFM
 *      远低于白噪；现状均匀白噪 SFM≈对照 → 红（W3 判别面）。
 *   S3 阵风包络深度：分窗 RMS 呈周期起伏、深度（(max−min)/max）≥ 0.1
 *      （缓慢幅度起伏=风的材料属性「阵风」——固定深度与强度解耦，强度
 *      走增益目标面；现状无烘焙、随机起伏 ~1/√窗长 << 0.1 → 红）。
 *   S4 周期整除/环回连续：分窗 RMS 序列自相关主周期 lag → 周期样本数 =
 *      lag×窗长；断言周期整除 buffer 长 + 首窗/末窗 RMS 相对差 ≤ 0.05
 *      （环回相位连续——loop 播放接缝无跳变；周期不整除时接缝包络跳变
 *      即「周期性咔嗒」缺陷面）。
 *   S5 材料绝对电平（da-r2 pending C1 处置，幅度量）：buffer 峰值 ∈
 *      [0.3, 0.7]——S2 是形状量、S3 是相对量、S1/S4 与幅度无关，峰值归
 *      一常量漂移时四断言全绿沉默（注入实证 −20dB 全绿）；耳感知总响度
 *      的 buffer 峰值分量（gain 分量归 DA2）由本条承载。
 * 谱计算：4096 点 radix-2 FFT 纯函数（Cooley-Tukey 迭代位反转）+ hann 窗，
 * 零依赖。注入检验（scripts/diag_audio_spectre_inject.sh）：删积分行/
 * 删阵风行/平直化（α→近白噪）/周期破坏（周期不整除 buffer 长）/峰值归
 * 一漂移（0.5→0.05=−20dB，S5 面）五向量必红 + 未注入基线绿——防「锚绿
 * 而材料回退」的静默通道。
 * stub 建模：createBuffer 返回真实 Float32Array 通道（材料入锚观测域）；
 * 参数面 setTargetAtTime 收敛语义与 diag_audio_hygiene 同族（本锚不读
 * 参数收敛面，仅建模保 updateWind 写面无 TypeError 静默吞——C2 家族防
 * 线：stub 缺方法时 updateWind try 块 TypeError 被 audio.js 静默 catch、
 * amb 创建面整体跳过、捕获落空即锚空转）。
 * amb 定位：首个 loop=true 的 bufferSrc 即环境层源（事件音 noise() 短源
 * 均 loop=false；捕获其 buffer.getChannelData(0)）。
 * 用法: node scripts/diag_audio_spectre.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var ctxStub = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient') return function () { return { addColorStop: function () {} }; };
    if (k === 'canvas') return { width: 1280, height: 800 };
    return function () {};
  },
  set: function () { return true; }
});
var capturedTick = null;
global.window = global;
global.location = { search: '' };
global.requestAnimationFrame = function () {};
global.setInterval = function (cb) { capturedTick = cb; return 0; };
global.addEventListener = function () {};
global.document = {
  getElementById: function () {
    return {
      width: 1280, height: 800,
      getContext: function () { return ctxStub; },
      addEventListener: function () {},
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 800 }; }
    };
  },
  createElement: function () {
    return { width: 0, height: 0, getContext: function () { return ctxStub; } };
  }
};

var NODES = [];
function makeParam() {
  var val = 0;
  var p = {
    events: [],
    target: null,
    tau: 0,
    setValueAtTime: function (v, t) { p.events.push({ op: 'set', v: v, t: t }); val = v; p.target = null; },
    exponentialRampToValueAtTime: function (v, t) { p.events.push({ op: 'ramp', v: v, t: t }); val = v; p.target = null; },
    setTargetAtTime: function (v, t, tau) { p.events.push({ op: 'target', v: v, t: t, tau: tau }); p.target = v; p.tau = tau; },
    advance: function (dt) {
      if (p.target === null || !(p.tau > 0)) return;
      val += (p.target - val) * (1 - Math.exp(-dt / p.tau));
    }
  };
  Object.defineProperty(p, 'value', { get: function () { return val; }, set: function (v) { val = v; } });
  return p;
}
function RecordingCtx() {
  this.currentTime = 0;
  this.sampleRate = 44100;
  this.state = 'running';
  this.destination = { tag: 'destination' };
}
RecordingCtx.prototype.createGain = function () {
  var n = { kind: 'gain', gain: makeParam(), connect: function () {} };
  NODES.push(n);
  return n;
};
RecordingCtx.prototype.createOscillator = function () {
  var n = { kind: 'osc', type: '', frequency: makeParam(),
    connect: function () {}, start: function () {}, stop: function () {} };
  NODES.push(n);
  return n;
};
RecordingCtx.prototype.createBufferSource = function () {
  var n = { kind: 'bufferSrc', buffer: null, loop: false,
    connect: function () {}, start: function () {}, stop: function () {} };
  NODES.push(n);
  return n;
};
RecordingCtx.prototype.createBiquadFilter = function () {
  var n = { kind: 'filter', type: '', frequency: makeParam(), Q: makeParam(), connect: function () {} };
  NODES.push(n);
  return n;
};
/* 真实 Float32Array 通道（材料入锚观测域——本锚的存在理由） */
RecordingCtx.prototype.createBuffer = function (ch, len, rate) {
  var chan = new Float32Array(len);
  return { length: len, sampleRate: rate, getChannelData: function () { return chan; } };
};
RecordingCtx.prototype.resume = function () { return { catch: function () {} }; };
global.AudioContext = RecordingCtx;

['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'rivals.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}

/* —— 4096 点 radix-2 FFT（Cooley-Tukey 迭代，位反转重排；纯函数零依赖） —— */
function fftInplace(re, im) {
  var n = re.length;
  for (var i = 1, j = 0; i < n; i++) {
    var bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      var tr = re[i]; re[i] = re[j]; re[j] = tr;
      var ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  for (var len = 2; len <= n; len <<= 1) {
    var ang = -2 * Math.PI / len;
    var wr = Math.cos(ang), wi = Math.sin(ang);
    for (var b = 0; b < n; b += len) {
      var cr = 1, ci = 0;
      for (var k = 0; k < len / 2; k++) {
        var i0 = b + k, i1 = b + k + len / 2;
        var vr = re[i1] * cr - im[i1] * ci;
        var vi = re[i1] * ci + im[i1] * cr;
        re[i1] = re[i0] - vr; im[i1] = im[i0] - vi;
        re[i0] += vr; im[i0] += vi;
        var ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

/* 谱平直度（SFM）：均匀散布 8 个 4096 点 hann 窗 → 幅度谱（去 DC）→
 * exp(mean ln A)/mean A；返回 8 窗均值。白噪 ≈ 高值（有限样本方差），
 * 斜率谱/窄带谱显著低。 */
function flatnessOf(data) {
  var N = 4096;
  var hops = 8;
  var acc = 0;
  for (var h = 0; h < hops; h++) {
    var start = Math.floor(data.length / hops) * h;
    var re = new Float64Array(N), im = new Float64Array(N);
    for (var i = 0; i < N; i++) {
      var w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)); /* hann */
      re[i] = data[(start + i) % data.length] * w;
    }
    fftInplace(re, im);
    /* SFM 频带域 bin 2..1200（≈21.5Hz..12.9kHz @10.77Hz/bin）：限制到人耳
     * 工作域——全谱域的极高频衰减 bin（粉噪 -40dB+）幅度近零、对数实现
     * 噪声大，是 SFM 跨进程波动主源（实测 ±0.01、与 ×0.6 阈值相切偶发
     * 红）；带域化后波动收窄。对照样本经完全相同 routine——比较式自校
     * 准语义不变。 */
    var logs = 0, sums = 0, cnt = 0;
    for (var k = 2; k < 1200; k++) {
      var mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]) + 1e-12;
      logs += Math.log(mag);
      sums += mag;
      cnt++;
    }
    acc += Math.exp(logs / cnt) / (sums / cnt);
  }
  return acc / hops;
}

/* 分窗 RMS 序列（窗长 winLen，无重叠） */
function rmsEnvelope(data, winLen) {
  var seq = [];
  for (var start = 0; start + winLen <= data.length; start += winLen) {
    var s = 0;
    for (var i = 0; i < winLen; i++) { var v = data[start + i]; s += v * v; }
    seq.push(Math.sqrt(s / winLen));
  }
  return seq;
}

/* 归一化自相关主周期（lag ∈ [4, n/2]）：正弦包络的 RMS 序列主峰 lag =
 * 每周期窗数；返回 { lag, r }。 */
function autocorrPeriod(seq) {
  var n = seq.length;
  var mu = 0;
  for (var i = 0; i < n; i++) mu += seq[i];
  mu /= n;
  var vsum = 0;
  for (var i2 = 0; i2 < n; i2++) { var d = seq[i2] - mu; vsum += d * d; }
  var bestLag = -1, bestR = -1;
  for (var lag = 4; lag <= n / 2; lag++) {
    var s = 0;
    for (var j = 0; j + lag < n; j++) s += (seq[j] - mu) * (seq[j + lag] - mu);
    var r = s / vsum;
    if (r > bestR) { bestR = r; bestLag = lag; }
  }
  return { lag: bestLag, r: bestR };
}

/* —— 触发 amb 创建（ensure 模拟手势 + updateWind 直调窗内子面） —— */
AG.Audio.ensure();
AG.Audio.updateWind(5, 0.5);

var ambSrc = null;
for (var i = 0; i < NODES.length; i++) {
  if (NODES[i].kind === 'bufferSrc' && NODES[i].loop && NODES[i].buffer) { ambSrc = NODES[i]; break; }
}
var rate = 44100;
var n = ambSrc ? ambSrc.buffer.length : 0;
var data = ambSrc ? ambSrc.buffer.getChannelData(0) : new Float32Array(0);

/* S1 材料在场 */
var s1 = !!ambSrc && n >= rate * 8 && data.length === n;
check('S1 材料在场：amb loop 源捕获 buffer ' + n + ' 样本（'
  + (n / rate).toFixed(1) + 's @ ' + rate + 'Hz）≥ 8s（环回呼吸时长面——2s 短环的伪随机感是材料缺陷面之一）',
  s1);

/* S2 谱平直度（比较式自校准）：白噪对照 = 同长均匀白噪经完全相同 routine */
var flatAmb = flatnessOf(data);
var noiseRef = new Float32Array(n);
for (var r2 = 0; r2 < n; r2++) noiseRef[r2] = Math.random() * 2 - 1;
var flatNoise = flatnessOf(noiseRef);
var FLAT_RATIO = 0.6;
check('S2 谱平直度（比较式自校准）：材料 SFM=' + flatAmb.toFixed(4) + ' ≤ 同长白噪对照 SFM='
  + flatNoise.toFixed(4) + ' ×' + FLAT_RATIO + '=' + (flatNoise * FLAT_RATIO).toFixed(4)
  + '——粉化材料能量集中低中频（谱斜率向 pink），均匀白噪≈对照必红（W3 判别面）',
  flatAmb <= flatNoise * FLAT_RATIO);

/* S3 阵风包络深度：RMS 窗 0.25s（11025 样本） */
var winLen = Math.floor(rate * 0.25);
var env = rmsEnvelope(data, winLen);
var emax = -1, emin = Infinity;
for (var e = 0; e < env.length; e++) {
  if (env[e] > emax) emax = env[e];
  if (env[e] < emin) emin = env[e];
}
var depth = emax > 0 ? (emax - emin) / emax : 0;
check('S3 阵风包络深度：' + env.length + ' 窗（0.25s 窗）RMS min=' + emin.toFixed(5) + ' max=' + emax.toFixed(5)
  + ' 深度=' + depth.toFixed(4) + ' ≥ 0.1（缓慢幅度起伏=风的材料属性「阵风」——深度固定与强度解耦，'
  + '随机起伏本底 ~' + (1 / Math.sqrt(winLen)).toFixed(4) + ' << 0.1）',
  depth >= 0.1);

/* S4 周期整除/环回连续（确定性两路）：
 *   ① 算术面：产品公开阵风周期常量 AG.Audio.WIND_GUST × sampleRate 整除
 *      buffer 长（常量公开面与 DESPERATION_T 同款；周期不整除=环回接缝
 *      包络跳变「周期性咔嗒」缺陷的成因面，算术断言确定性红）；
 *   ② 数据面整周期折叠一致性：RMS 序列按常量推导 lag=round(gustSamples/
 *      winLen) 折叠，16 对比较相对差均值 ≤ 0.15——真实整除下两圈包络同
 *      相（系统差 0、仅材料涨落，16 对平均后 σ≈1.7%，0.15=9σ 极稳）；
 *      周期破坏时折叠相位错位、系统差主导必红。首末短窗 RMS 直比不可用
 *      （粉噪窗 RMS 涨落 σ≈4.7%、首末差 σ≈6.7% 超 0.05 带——必偶发红，
 *      实测复跑复现）。
 *   ③ 数据面周期结构在案：自相关主峰 r ≥ 0.3（不钉 lag 精确值——lag 有
 *      ±1 窗随机漂移，只判周期性存在）。 */
var gustPeriod = (AG.Audio.WIND_GUST && typeof AG.Audio.WIND_GUST === 'number') ? AG.Audio.WIND_GUST : -1;
var gustSamples = gustPeriod > 0 ? Math.floor(gustPeriod * rate) : -1;
var divides = gustSamples > 0 && n % gustSamples === 0;
var ac = autocorrPeriod(env);
var foldLag = gustSamples > 0 ? Math.round(gustSamples / winLen) : -1;
var foldDiff = -1;
if (foldLag > 0 && env.length > foldLag) {
  var pairs = 0, dsum = 0;
  for (var fi = 0; fi + foldLag < env.length; fi++) {
    dsum += Math.abs(env[fi] - env[fi + foldLag]) / Math.max(env[fi], env[fi + foldLag]);
    pairs++;
  }
  foldDiff = pairs > 0 ? dsum / pairs : -1;
}
check('S4 周期整除/环回连续：阵风周期 ' + gustPeriod + 's ×' + rate + 'Hz=' + gustSamples
  + ' 样本整除 buffer ' + n + '（余 ' + (gustSamples > 0 ? n % gustSamples : -1) + '=' + divides
  + '）；整周期折叠一致性（lag=' + foldLag + ' 窗 ' + (env.length - Math.max(0, foldLag)) + ' 对）相对差均值='
  + foldDiff.toFixed(4) + ' ≤ 0.15（环回两圈同相）；自相关主峰 r=' + ac.r.toFixed(3)
  + ' ≥ 0.3（周期结构在案，主峰 lag=' + ac.lag + ' 窗）',
  divides && foldDiff >= 0 && foldDiff <= 0.15 && ac.r >= 0.3);

/* S5 材料绝对电平（幅度量，da-r2 pending C1 处置）：S2 是形状量（SFM 比值）、
 * S3 是相对量 ((max−min)/max)、S1/S4 与幅度无关——makeAmbBuffer 峰值归一
 * 常量（scale = 0.5/peak 的 0.5）漂移时四断言全绿沉默（注入实证：0.5→0.05
 * =材料绝对响度 −20dB、床位听感近消失，S1-S4 全绿）。耳感知总响度 =
 * buffer 峰值 × amb.gain：gain 目标面有 DA2 锚、buffer 峰值面由本条钉在
 * 归一常量的漂移带 [0.3, 0.7]（当前实现峰值恰 0.5；带容实现小改不误伤）。 */
var peakAbs = 0;
for (var p5 = 0; p5 < n; p5++) { var a5 = Math.abs(data[p5]); if (a5 > peakAbs) peakAbs = a5; }
check('S5 材料绝对电平：buffer 峰值=' + peakAbs.toFixed(4) + ' ∈ [0.3, 0.7]'
  + '（峰值归一常量 0.5 的漂移带——总响度=buffer 峰值×amb.gain，gain 面有 DA2 锚，'
  + 'buffer 峰值面由本条承载；S2/S3/S4 形状/周期量与幅度无关，归一漂移 −20dB 时四断言全绿沉默）',
  peakAbs >= 0.3 && peakAbs <= 0.7);

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
