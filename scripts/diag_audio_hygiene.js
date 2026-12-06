/* 环境层声景纪律防回归锚（da 白噪音第二次修复，node 运行，无 DOM 依赖）：
 * 运营者缺陷报告（2026-12-05 18:0x + 2026-12-06 实机验收）：#7 d1 响度纪律
 * 修复后本锚旧四锚全绿而实机白噪音缺陷仍在——oracle 缺口=锚观测面（参数
 * 逐点包络）与耳感知因果面（变化量/材料/存在模式）错位（设计档案
 * docs/design/artillery-8b-acceptance-defects.md §四：H1 逐点包络对「每步
 * 合法、每步跳变」结构性盲〔探针实证单步 0.0452=包络上限 64.5%〕、H2 把
 * 单步音色跳变钉成正确行为〔缺陷同谋〕、H4 把恒在可闻钉成资产判据〔语义
 * 混淆〕）。da 修复面重导（结构更新显式声明，档案 §八 DA1/DA2/DA4；材料
 * 行为面归新锚 scripts/diag_audio_spectre.js DA3——stub 全零 buffer 曾使
 * 材料对锚结构性不可见，档案 §3.1-5，本锚 stub 同步改真实 Float32Array）。
 * 断言面：
 *   DA1 连续性（PA2 感知轴=变化量，档案 §五 W1 判别面）：
 *     a) 真实局逐泵步：amb 相邻写入收敛步 |Δgain| ≤ 0.004 且 |Δfreq| ≤
 *        40Hz——bound 推导：τ=0.5s@60Hz 单步收敛因子 (1−e^(−1/30))≈3.28%；
 *        增益全域跨度 ≤0.059（窗内上限 0.065 ↔ duck 床位 0.006）→ 单步
 *        ≤0.00194（bound 0.004 留 margin）；频率全跨度 ≤920Hz（320..1240）
 *        → 单步 ≤30.2Hz（bound 40Hz）。现状树（.value 步进写）单步跳
 *        0.0452/704.8Hz 探针实证——本锚在现状树红、修复后绿（W1 判别）。
 *     b) amb 参数面步进写 op = 0：泵步期间 amb gain/frequency 的直接
 *        .value 赋值 op 增量 = 0，全部写入经 setTargetAtTime 且 τ ≥ 0.5s
 *        （事件驱动的参数跳变即入侵——调度面禁步进写）。
 *   DA2 服务窗包络（PA1 声音服务决策，档案 §五 W2 判别面）：
 *     a) 窗内子面直调全域网格（原 H1a 语义保留）：逐点目标 gain ≤ 0.015 +
 *        strength×0.05 + 0.005（#7 d1 公式退役为窗内子面）；固定风 mood
 *        扫描目标增益逐位恒定（张力不进响度面：mood 系数在增益面恰为 0）。
 *     b) 目标公式面（原 H2 调度面重导）：目标 freq == 320 + strength×780 +
 *        mood×140 逐位 + 固定风 mood 严格单调（跳变修复在调度面不在目标
 *        面——H2 的逐位钉死对象从 .value 迁到 setTargetAtTime 目标值）。
 *     c) 真实局服务窗面：窗内逐泵步 gain ≤ 窗内包络且稳态回到目标（±0.002
 *        收敛带）；窗外（AI 回合/飞行相位）duck 至床位 ≤0.006+0.002（降
 *        不为例静音——BGM 连续承载悬念叙事）；duck 转场 ≤2.0s 达床位（120
 *        泵步计数断言——τ=0.5s 时 90 泵步残差 0.00294 超 0.002 带、120
 *        泵步残差 0.00108 达标 margin 0.00092，p1-r2 按质疑 C3 择定）。
 *        暂停段无泵步写入（固定步长时钟整体短路）——判据面限于运行态。
 *   DA4 源卫生/层存活（语义迁移，档案 §四 行4）：
 *     a) 无 stop 非 loop 源 = 0（原 H3 原样——§十 B2 实测结论防回归面）。
 *     b) loop 常驻源 = 1 且服务窗内 gain > 0（替换原 H4「静置恒>0」——
 *        恒在可闻恰是 W2 投诉面，资产在场语义迁到服务窗：环境风声资产在
 *        玩家瞄准修正窗在场，防修复=删层）。
 *   DA5a 真机探针接线（da-r2 pending C2 处置）：js/game.js demo 探针日志
 *     行恰一条 + AG.Audio.probe 接线恰一条 + audio.js probe 函数面在案
 *     ——DA5 耳测清单的机械观测面宿主防回退（「函数面有锚接线面零锚」
 *     判例的防复发面；注入检验 diag_audio_hygiene_inject.sh）。
 * stub 建模（受牵动显式声明，与 diag_audio_layers/diag_audio_identity 同
 * 族）：参数面补 setTargetAtTime 逐泵步收敛语义——target/τ 事件记录 +
 * advance(dt) 指数收敛推进（真实宿主 setTargetAtTime 的逐采样指数逼近在
 * 锚 60Hz 泵步轴上的离散化：value += (target−value)×(1−e^(−dt/τ))）；
 * .value setter 拦截记录直接写 op（DA1b op=0 判据的机械面；setValueAtTime
 * /exponentialRamp/setTargetAtTime 走方法面不计直接写）。createBuffer 返
 * 回真实 Float32Array 通道（材料面入锚观测域）。
 * amb 节点定位：updateWind 创建的 bandpass 滤波节点全 NODES 唯一，其后
 * 一位即 amb 增益节点（创建序 src→filter→gain）。
 * 用法: node scripts/diag_audio_hygiene.js */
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
global.requestAnimationFrame = function () {}; /* rAF 空转：逻辑步只能来自 capturedTick */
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

var CTX_CREATED = 0;
var NODES = [];
/* 记录型参数面：setTargetAtTime 逐泵步收敛语义（target/τ 事件 + advance
 * 指数推进）+ .value 直接写拦截计数。 */
function makeParam() {
  var val = 0;
  var p = {
    events: [],
    target: null,
    tau: 0,
    directWrites: 0,
    setValueAtTime: function (v, t) { p.events.push({ op: 'set', v: v, t: t }); val = v; p.target = null; },
    exponentialRampToValueAtTime: function (v, t) { p.events.push({ op: 'ramp', v: v, t: t }); val = v; p.target = null; },
    setTargetAtTime: function (v, t, tau) { p.events.push({ op: 'target', v: v, t: t, tau: tau }); p.target = v; p.tau = tau; },
    advance: function (dt) {
      if (p.target === null || !(p.tau > 0)) return;
      val += (p.target - val) * (1 - Math.exp(-dt / p.tau));
    },
    targetValue: function () { return p.target; }
  };
  Object.defineProperty(p, 'value', {
    get: function () { return val; },
    set: function (v) { val = v; p.directWrites++; }
  });
  return p;
}
function RecordingCtx() {
  CTX_CREATED++;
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
/* 真实 Float32Array 通道：材料样本入锚观测域（全零 stub 曾使 W3 材料缺陷
 * 结构性不可见——档案 §3.1-5） */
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

function ambNodes() {
  for (var i = NODES.length - 1; i >= 0; i--) {
    if (NODES[i].kind === 'filter' && NODES[i].type === 'bandpass') {
      return { filter: NODES[i], gain: NODES[i + 1] };
    }
  }
  return null;
}
/* 逐泵步收敛推进：真实局泵步 = capturedTick（update 写入目标）+ advance
 * （stub 参数面沿 τ 指数逼近目标——60Hz 泵步离散化）。 */
function advanceAll(dt) {
  for (var i = 0; i < NODES.length; i++) {
    var n = NODES[i];
    if (n.gain && n.gain.advance) n.gain.advance(dt);
    if (n.frequency && n.frequency.advance) n.frequency.advance(dt);
    if (n.Q && n.Q.advance) n.Q.advance(dt);
  }
}
function pump(steps) {
  for (var i = 0; i < steps; i++) {
    capturedTick(1 / 60);
    advanceAll(1 / 60);
  }
}
/* 服务窗判定（与 game 侧 serviceWindow 同源语义）：play ∧ aim ∧ 行动方在
 * 场 ∧ 非暂停。 */
function inServiceWindow() {
  var g = AG.Game.game;
  return g.state === 'play' && !g.paused && g.phase === 'aim'
    && typeof g.activeActor === 'function' && g.activeActor() !== null;
}
/* 窗内响度包络（DA2 窗内子面判据）：amb.gain ≤ 0.015 + strength×0.05 +
 * 0.005（0.005 = 判读容差；张力 mood 分量不在包络内） */
function gainCeiling(wind) {
  var strength = Math.min(1, Math.abs(wind) / 10);
  return 0.015 + strength * 0.05 + 0.005;
}
/* DA1 bound（推导见头注释）：τ=0.5s@60Hz 单步收敛因子 × 全域跨度 */
var STEP_FACTOR = 1 - Math.exp(-1 / 30); /* ≈0.03278 */
var GAIN_BOUND = 0.004;
var FREQ_BOUND = 40;
var BED = 0.006;
var BED_BAND = 0.002; /* 窗外稳态带：床位 0.006 + 0.002 = 0.008 上界 */

AG.Audio.ensure(); /* 模拟手势 */

/* —— 源生命周期全程记录：包装 start/stop（须在首个 updateWind 之前
 * 挂上——amb 环境层是模块级单例、首个 updateWind 创建后跨局复用，
 * 迟挂的包装会漏记 loop 源）。 —— */
var seen = [];
(function () {
  var origSrc = RecordingCtx.prototype.createBufferSource;
  var origOsc = RecordingCtx.prototype.createOscillator;
  RecordingCtx.prototype.createBufferSource = function () {
    var n = origSrc.call(this);
    n._started = false; n._stopped = false;
    var os = n.start, ost = n.stop;
    n.start = function () { n._started = true; return os.apply(n, arguments); };
    n.stop = function () { n._stopped = true; return ost.apply(n, arguments); };
    seen.push(n);
    return n;
  };
  RecordingCtx.prototype.createOscillator = function () {
    var n = origOsc.call(this);
    n._started = false; n._stopped = false;
    var os = n.start, ost = n.stop;
    n.start = function () { n._started = true; return os.apply(n, arguments); };
    n.stop = function () { n._stopped = true; return ost.apply(n, arguments); };
    seen.push(n);
    return n;
  };
})();

/* —— DA2a：窗内子面直调全域网格（公式面） + DA2b：目标公式面（原 H2
 * 调度面重导） + DA1b 前置：直调写入全部经 setTargetAtTime 且 τ≥0.5 —— */
(function () {
  var winds = [-10, -7.5, -5, -2.5, -1, 0, 1, 2.5, 5, 7.5, 10];
  var moods = [0, 0.25, 0.4, 0.5, 0.75, 0.92, 1];
  var amb = null;
  var over = 0, overAt = '';
  var moodFlat = true;
  var exactOk = true, exactAt = '';
  var monoOk = true, monoAt = '';
  var tauOk = true, tauAt = '';
  var targetWrites = 0;
  for (var wi = 0; wi < winds.length; wi++) {
    var baseGain = null;
    var prevF = -1;
    for (var mi = 0; mi < moods.length; mi++) {
      var before = amb ? amb.gain.gain.events.length : -1;
      AG.Audio.updateWind(winds[wi], moods[mi]);
      amb = ambNodes();
      var tp = amb.gain.gain.events[amb.gain.gain.events.length - 1];
      var tf = amb.filter.frequency.events[amb.filter.frequency.events.length - 1];
      if (!tp || tp.op !== 'target') { tauOk = false; tauAt = 'gain 写入非 setTargetAtTime'; break; }
      if (!tf || tf.op !== 'target') { tauOk = false; tauAt = 'freq 写入非 setTargetAtTime'; break; }
      if (!(tp.tau >= 0.5 - 1e-9)) { tauOk = false; tauAt = 'gain τ=' + tp.tau; }
      if (!(tf.tau >= 0.5 - 1e-9)) { tauOk = false; tauAt = 'freq τ=' + tf.tau; }
      targetWrites += 2;
      var gv = amb.gain.gain.targetValue();
      var fv = amb.filter.frequency.targetValue();
      var strength = Math.min(1, Math.abs(winds[wi]) / 10);
      if (baseGain === null) baseGain = gv;
      else if (gv !== baseGain) moodFlat = false;
      if (gv > gainCeiling(winds[wi]) + 1e-9) { over++; overAt = 'wind=' + winds[wi] + ' mood=' + moods[mi] + ' gain=' + gv.toFixed(4); }
      var expect = 320 + strength * 780 + moods[mi] * 140;
      if (Math.abs(fv - expect) > 1e-9) { exactOk = false; exactAt = 'wind=' + winds[wi] + ' mood=' + moods[mi] + ' freq=' + fv; }
      if (mi > 0 && !(fv > prevF)) { monoOk = false; monoAt = 'wind=' + winds[wi] + ' mood ' + moods[mi - 1] + '→' + moods[mi] + ' freq ' + prevF + '→' + fv; }
      prevF = fv;
    }
    if (!tauOk) break;
  }
  check('DA2a 服务窗包络·窗内子面（直调全域 ' + winds.length + '×' + moods.length + ' 网格目标值）：逐点 gain ≤ '
    + '0.015+strength×0.05+0.005（超界 ' + over + ' 点'
    + (over ? '【首点 ' + overAt + '】' : '') + '）；固定风 mood 扫描目标增益逐位恒定（张力不进响度面=' + moodFlat + '）',
    over === 0 && moodFlat);
  check('DA2b 目标公式面（原 H2 调度面重导）：全域目标 freq == 320+strength×780+mood×140 逐位（失配 '
    + (exactOk ? 0 : '【' + exactAt + '】') + '）；固定风 mood 目标严格单调（'
    + (monoOk ? '升调方向正确' : '【' + monoAt + '】') + '）——跳变修复在调度面不在目标面，张力叙事在音色面存活',
    exactOk && monoOk);
  check('DA1b 调度面 op（直调 ' + targetWrites + ' 次写入）：全部经 setTargetAtTime 且 τ≥0.5s'
    + (tauOk ? '' : '【' + tauAt + '】'), tauOk && targetWrites > 0);
})();

/* —— DA1a + DA2c + DA4b：真实局逐泵步（连续性 + 服务窗包络 + duck 转场
 * + 层存活）。判据轴（动态窗态——每泵步后读真实窗态选判据，段标签只作
 * 叙述分组）：
 *   连续性（DA1a）：逐泵步 |Δvalue|/|Δfreq| ≤ bound，全部步。
 *   目标面（写入面）：窗内 → setTargetAtTime 目标 ≤ 窗内包络；窗外 →
 *     目标 ≤ 床位+带。写入公式/门控违例（mood 进增益、duck 失效、窗态
 *     判定断线）在此必红。收敛途中的滞后值（来自合法历史）不判违例——
 *     指数收敛不过冲，超包络的值必以超包络的目标为因（目标面红）或未
 *     收敛到位（稳态面红），判别力完整无重叠。
 *   值面稳态：窗外连续 >120 泵步（转场豁免窗，p1-r2 C3 口径）后逐步
 *     value ≤ 0.008；窗内连续 120 泵步处 |value−目标| ≤ 0.002（收敛带）。
 *   duck 转场计数：切出窗后恰第 120 泵步 value ≤ 0.008（≤2.0s 达床位）。
 *   层存活（DA4b）：回到服务窗且窗内 value > 0。 */
(function () {
  var amb = null;
  var dgWorst = 0, dfWorst = 0, dgAt = '', dfAt = '';
  var winTgtOver = 0, winTgtOverAt = '';
  var bedTgtOver = 0, bedTgtOverAt = '';
  var bedValOver = 0, bedValOverAt = '';
  var duckOk = false, duckDetail = '';
  var winSettle = false, winSettleDetail = '';
  var breakOk = false;
  var outSteps = 0, inSteps = 0;
  function step(tag) {
    /* 写入时刻语义：updateWind 在 update 开头以「步开始时的 wind」写入
     * 目标；回合切换（nextTurn 风重掷）发生在同一步内 updateWind 之后
     * ——连续性与包络判据用步前 wind（写入值对应的风），否则回合边界
     * 步会拿重掷后的新风判旧风的写入值（时序错位误报）。 */
    var windWritten = AG.Game.game.wind;
    var was = amb.gain.gain.value, wasF = amb.filter.frequency.value;
    pump(1);
    var gv = amb.gain.gain.value;
    var fv = amb.filter.frequency.value;
    var dg = Math.abs(gv - was), df = Math.abs(fv - wasF);
    if (dg > dgWorst) { dgWorst = dg; dgAt = tag; }
    if (df > dfWorst) { dfWorst = df; dfAt = tag; }
    var strength = Math.min(1, Math.abs(windWritten) / 10);
    var tg = amb.gain.gain.targetValue();
    if (inServiceWindow()) {
      inSteps++; outSteps = 0;
      var ceil = gainCeiling(windWritten);
      if (tg === null || tg > ceil + 1e-9) { winTgtOver++; if (!winTgtOverAt) winTgtOverAt = tag + ' 目标=' + tg + ' > 包络 ' + ceil.toFixed(4); }
      if (inSteps === 120) {
        winSettle = tg !== null && Math.abs(gv - tg) <= 0.002;
        winSettleDetail = '窗内连续 120 泵步后稳态 value=' + gv.toFixed(5) + ' vs 目标 ' + (tg === null ? 'null' : tg.toFixed(5)) + '（收敛带 0.002）';
      }
      if (inSteps >= 120 && gv > 0) breakOk = true;
    } else {
      outSteps++; inSteps = 0;
      if (tg === null || tg > BED + BED_BAND + 1e-9) { bedTgtOver++; if (!bedTgtOverAt) bedTgtOverAt = tag + ' 目标=' + tg; }
      if (outSteps === 120) {
        duckOk = gv <= BED + BED_BAND + 1e-9;
        duckDetail = '切出窗后第 120 泵步（=2.0s）value=' + gv.toFixed(5) + ' ≤ 床位上界 0.008'
          + '（残差判据 τ=0.5s：120 泵步残差 ' + (0.059 * Math.exp(-4)).toFixed(5) + '）';
      }
      if (outSteps > 120 && gv > BED + BED_BAND + 1e-9) { bedValOver++; if (!bedValOverAt) bedValOverAt = tag + ' value=' + gv.toFixed(4); }
    }
  }
  /* 场景一：均势开局 → 窗内瞄准（服务窗）→ 发射（窗外飞行 duck）→ 命中
   * 结算/回合切换（风重掷分量）→ AI 回合全程（窗外稳态）→ 回玩家 aim
   * （窗内回升）。窗态判定动态跟随真实相位——1200 步长窗内若已回窗自动
   * 切换窗内判据（不误报）。 */
  AG.Game.startGame(false);
  amb = ambNodes();
  /* DA1b 基线：首个 updateWind 已完成（amb 创建+首写）——此后泵步期间
   * amb 参数直接 .value 写 op 增量必须为 0。 */
  var dwBase = amb.gain.gain.directWrites + amb.filter.frequency.directWrites;
  var evBase = amb.gain.gain.events.length + amb.filter.frequency.events.length;
  var total = 0, waited = 0;
  for (var i1 = 0; i1 < 120; i1++) { step('窗内瞄准:' + i1); total++; }
  AG.Game.game.firePressed();
  for (var i2 = 0; i2 < 120; i2++) { step('duck转场:' + i2); total++; }
  /* 命中结算/回合切换/AI 回合全程+回玩家回合：1200 步覆盖（p1 探针 900
   * 步跨 2 回合同量级）。 */
  for (var i3 = 0; i3 < 1200; i3++) { step('窗外跨回合:' + i3); total++; }
  /* 若尚未回到服务窗：循环泵至服务窗（上限 600 步防线）。 */
  for (waited = 0; waited < 600 && !inServiceWindow(); waited++) { step('回窗等待:' + waited); total++; }
  var backIn = inServiceWindow();
  for (var i4 = 0; i4 < 120; i4++) { step('窗内回升:' + i4); total++; }
  /* DA1b：泵步期间 op 统计（全部写入 = setTargetAtTime，直接写=0）。 */
  var dwDelta = (amb.gain.gain.directWrites + amb.filter.frequency.directWrites) - dwBase;
  var evDelta = (amb.gain.gain.events.length + amb.filter.frequency.events.length) - evBase;
  var allTargeted = true;
  for (var e = evBase; e < amb.gain.gain.events.length; e++) {
    if (amb.gain.gain.events[e].op !== 'target' || !(amb.gain.gain.events[e].tau >= 0.5 - 1e-9)) allTargeted = false;
  }
  for (var e2 = evBase; e2 < amb.filter.frequency.events.length; e2++) {
    if (amb.filter.frequency.events[e2].op !== 'target' || !(amb.filter.frequency.events[e2].tau >= 0.5 - 1e-9)) allTargeted = false;
  }
  check('DA1a 连续性（真实局 ' + total + ' 泵步逐步：窗内瞄准→duck→跨回合窗外→窗内回升）：'
    + '最大单步 |Δgain|=' + dgWorst.toFixed(5) + ' ≤ ' + GAIN_BOUND + '（step=' + dgAt + '）、'
    + '|Δfreq|=' + dfWorst.toFixed(2) + 'Hz ≤ ' + FREQ_BOUND + 'Hz（step=' + dfAt + '）'
    + '——bound 推导 τ=0.5s@60Hz 收敛因子 3.28%×跨度（增益 0.059/频率 920Hz）',
    dgWorst <= GAIN_BOUND + 1e-9 && dfWorst <= FREQ_BOUND + 1e-9);
  check('DA1b amb 步进写 op：泵步期间直接 .value 写增量=' + dwDelta + '（=0）、setTargetAtTime 写入 '
    + evDelta + ' 条全部 τ≥0.5s（=' + allTargeted + '）——调度面禁步进写',
    dwDelta === 0 && evDelta > 0 && allTargeted);
  check('DA2c-窗内目标面（真实局服务窗逐泵步写入目标）：违例 ' + winTgtOver + ' 步'
    + (winTgtOver ? '【首步 ' + winTgtOverAt + '】' : '') + '——窗内写入目标 ≤ 0.015+strength×0.05+0.005'
    + '（公式/门控违例必红）；' + winSettleDetail, winTgtOver === 0 && winSettle);
  check('DA2c-duck 转场计数：发射切窗后 ' + duckDetail + '——≤2.0s 达床位（120 泵步，p1-r2 C3 择定）',
    duckOk);
  check('DA2c-窗外 床位（目标面+转场豁免后值面）：目标违例 ' + bedTgtOver + ' 步'
    + (bedTgtOver ? '【首步 ' + bedTgtOverAt + '】' : '') + '、稳态值超界 ' + bedValOver + ' 步'
    + (bedValOver ? '【首步 ' + bedValOverAt + '】' : '')
    + '——窗外目标 ≤ 床位 0.006+0.002 且转场 120 泵步豁免窗后 value 同界（降不为例静音）',
    bedTgtOver === 0 && bedValOver === 0);
  check('DA4b 层存活（服务窗语义）：回到玩家瞄准窗（=' + backIn + '）且窗内 gain > 0（=' + breakOk
    + '）——loop 源在场 ∧ 服务窗内 gain>0（替换静置恒>0——恒在可闻是 W2 投诉面）',
    backIn && breakOk);
})();

/* —— 场景二：残血高张力局（张力抬升分量：mood 不进响度面 + 频率面
 * mood 分量在场），泵 360 步全程服务窗（玩家不发射、phase 恒 aim）。 —— */
(function () {
  AG.Game.startGame(false);
  var g = AG.Game.game;
  g.tanks[0].hp = 20; /* 玩家残血 → 张力 0.92 常驻 */
  var amb = ambNodes();
  var winTgtOver = 0, winTgtOverAt = '';
  var moodInGain = false, moodAbsent = false;
  var dgWorst = 0, dfWorst = 0;
  var freqMoodSeen = -1;
  var inSteps = 0, winSettle = false;
  for (var i = 0; i < 360; i++) {
    var windWritten = g.wind;
    var was = amb.gain.gain.value, wasF = amb.filter.frequency.value;
    pump(1);
    var gv = amb.gain.gain.value, fv = amb.filter.frequency.value;
    var dg = Math.abs(gv - was), df = Math.abs(fv - wasF);
    if (dg > dgWorst) dgWorst = dg;
    if (df > dfWorst) dfWorst = df;
    if (inServiceWindow()) {
      inSteps++;
      var tg = amb.gain.gain.targetValue();
      var strength = Math.min(1, Math.abs(windWritten) / 10);
      var ceil = gainCeiling(windWritten);
      if (tg === null) moodAbsent = true; /* 目标面缺位（无 setTargetAtTime——DA1b 同根） */
      else if (tg > ceil + 1e-9) { winTgtOver++; if (!winTgtOverAt) winTgtOverAt = 'step=' + i + ' 目标=' + tg.toFixed(4) + ' > ' + ceil.toFixed(4); }
      else if (Math.abs(tg - (0.015 + strength * 0.05)) > 1e-9) moodInGain = true; /* 目标含 mood 分量即违例 */
      var t = AG.Audio.tension();
      freqMoodSeen = Math.max(freqMoodSeen, AG.Audio.windMood(t));
      if (inSteps === 120) winSettle = tg !== null && Math.abs(gv - tg) <= 0.002;
    } else {
      inSteps = 0;
    }
  }
  check('DA2c-张力抬升 残血高张力局（tension≈0.92 常驻，360 泵步）：窗内目标违例 ' + winTgtOver
    + ' 步' + (winTgtOver ? '【首步 ' + winTgtOverAt + '】' : '') + '；目标面缺位=' + moodAbsent
    + '、目标含 mood 分量=' + moodInGain + '（均=false）；稳态回目标=' + winSettle
    + '；mood 扫描面峰值=' + freqMoodSeen.toFixed(2) + '（频率面承载张力叙事）',
    winTgtOver === 0 && !moodAbsent && !moodInGain && winSettle && freqMoodSeen > 0.5);
  check('DA1a-残血局 连续性复验：最大单步 |Δgain|=' + dgWorst.toFixed(5) + ' ≤ ' + GAIN_BOUND
    + '、|Δfreq|=' + dfWorst.toFixed(2) + 'Hz ≤ ' + FREQ_BOUND + 'Hz（张力抬升路径在 bound 内）',
    dgWorst <= GAIN_BOUND + 1e-9 && dfWorst <= FREQ_BOUND + 1e-9);
})();

/* —— DA4a：源卫生（无悬挂） —— */
(function () {
  /* 统计面 = 全程包装记录（amb 单例创建于首个 updateWind，已在记录域内）；
   * 另补一局发射→跨回合边界确保统计域含事件音全生命周期 */
  var noStopNonLoop = 0;
  var loopSources = 0;
  AG.Game.startGame(false);
  AG.Game.game.firePressed();
  pump(900);
  for (var j = 0; j < seen.length; j++) {
    var src = seen[j];
    if (src._started && !src._stopped && !src.loop) noStopNonLoop++;
    if (src.loop) loopSources++;
  }
  check('DA4a 源卫生：全程模拟 ' + seen.length + ' 源中「无 stop 的非 loop 源」（真悬挂）= '
    + noStopNonLoop + '（=0 无悬挂——发射音按 t0+dur 自动 stop、短音自然跨越）',
    noStopNonLoop === 0 && loopSources >= 1);
})();

/* —— DA5a：真机探针日志接线面（da-r2 pending C2 处置） ——
 * probe() 函数面（audio.js）有锚，但 demo 输出接线面（game.js 探针日志行）
 * 曾零锚——注入实验（da-r2 交付）：删除该行块后全家 30 个 diag 全绿沉默，
 * 而 README「真机验收协议」节以该行 [demo] 输出为宿主探针——协议文本与
 * 实现漂移无防线，运营者真机矩阵协议失去机械可收的观测输出（「函数面有
 * 锚接线面零锚」判例形态）。grep 级锚三面：接线行恰一条（防删除回退 +
 * 防双写漂移）、AG.Audio.probe() 调用接线恰一条（防「log 行在但探针数据
 * 源断链」退化形态）、probe 函数面 + absent 语义在案（防函数面删除）。
 * 注入检验：scripts/diag_audio_hygiene_inject.sh 删行块必红。 */
(function () {
  var gameSrc = fs.readFileSync(path.join(SRC, 'game.js'), 'utf8');
  var audioSrc = fs.readFileSync(path.join(SRC, 'audio.js'), 'utf8');
  var logLines = (gameSrc.match(/audio ctx\.state=/g) || []).length;
  /* 计数口径 = 带调用括号的 AG.Audio.probe()（typeof 防御检查不带括号，
   * 同一行共现恰 1 次——按裸名计数会把 typeof+调用两处计成 2，da-r2 实测
   * 修正）。 */
  var probeWires = (gameSrc.match(/AG\.Audio\.probe\(\)/g) || []).length;
  var probeFn = /probe: function \(\)/.test(audioSrc) && /present: false/.test(audioSrc);
  check('DA5a 真机探针接线：js/game.js「audio ctx.state=」输出行恰 1 条（=' + logLines
    + '）、AG.Audio.probe 接线恰 1 条（=' + probeWires + '）、audio.js probe 函数面'
    + '（present/absent 语义）在案（=' + probeFn + '）——DA5 耳测清单的机械观测面宿主'
    + '（README 真机验收协议节以该行 [demo] 输出为探针源），删行/双写/断链/函数面删除任一即红',
    logLines === 1 && probeWires === 1 && probeFn);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
