/* 环境层响度纪律防回归锚（d1 白噪音缺陷修复，node 运行，无 DOM 依赖）：
 * 运营者缺陷报告（2026-12-05 18:0x，最高消费优先级）：玩家开第一枪后
 * AI 回合背景白噪音可闻。实测根因（档案 §十 B2）：不是「回合切换未
 * stop」（源卫生实测真悬挂=0），而是事件驱动的响度跳变双分量——回合
 * 边界风重掷（nextTurn wind=rand(-10,10)）+ 命中→玩家掉血→战况张力
 * 抬升，两分量经旧公式 amb.gain = 0.015 + strength×0.085 + mood×0.03
 * 推高环境层可闻度（AI 回合窗口实测 gain 0.046→0.108）。修复=响度
 * 纪律：张力（mood）退出增益面、风系数收紧 0.085→0.05——amb.gain =
 * 0.015 + strength×0.05；张力叙事保留在滤波音色通道（320 + strength×
 * 780 + mood×140 不动，叙事走音色不走响度）。
 * 先红后绿：本锚 H1 响度纪律面在修复前现状树红（均势开局 mood 分量
 * 0.4×0.03=0.012 已超容差 0.005；满格风现状 gain 0.10、满格风+满张力
 * 0.13 > 新包络上限 0.065/0.07）、修复后绿——先红面由 evidence 沙箱
 * 注入旧公式承载（钉修复态树 + sed 注入 → 锚必红，无 HEAD 时序耦合）。
 * 四锚：
 *   H1 响度纪律（缺陷修复行为面）：
 *     a) 直调全域网格（wind × mood 全组合）逐点 amb.gain ≤ 0.015 +
 *        strength×0.05 + 0.005（张力不进响度面：固定风 mood 扫描增益
 *        逐位恒定——mood 系数在增益面必须恰为 0）；
 *     b) 真实局逐步面（AI 回合窗口逐写入步）：开局→玩家发射→弹丸
 *        飞行→命中结算→回合切换（风重掷）→AI 回合全程，每逻辑步
 *        泵后断言同上界（覆盖风重掷与张力抬升双分量）；残血高张力局
 *        同面复验（tension 抬升路径在包络内）。
 *   H2 张力音色通道（叙事存活面）：全域网格 freq == 320 + strength×
 *      780 + mood×140 逐位 + 固定风 mood 严格单调（响度面迁出的张力
 *      语义在音色面存活且方向正确——修红不修哑）。
 *   H3 源卫生：真实局全程模拟后「无 stop 的非 loop 源」= 0（无悬挂
 *      ——§十 B2 实测结论的防回归面）。
 *   H4 层存活：loop 常驻源 = 1 且静置（wind=0）gain > 0（环境风声
 *      资产在场——防修复=删层的降级路径）。
 * amb 节点定位：updateWind 创建的 bandpass 滤波节点全 NODES 唯一，
 * 其后一位即 amb 增益节点（创建序 src→filter→gain）。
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
function makeParam() {
  return {
    value: 0,
    events: [],
    setValueAtTime: function (v, t) { this.events.push({ op: 'set', v: v, t: t }); this.value = v; },
    exponentialRampToValueAtTime: function (v, t) { this.events.push({ op: 'ramp', v: v, t: t }); }
  };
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
RecordingCtx.prototype.createBuffer = function (ch, len, rate) {
  return { length: len, sampleRate: rate, getChannelData: function () { return new Float32Array(len); } };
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
/* 响度纪律包络（修复锚面）：amb.gain ≤ 0.015 + strength×0.05 + 0.005
 * （0.005 = 判读容差；张力 mood 分量不在包络内——增益面 mood 系数 0） */
function gainCeiling(wind) {
  var strength = Math.min(1, Math.abs(wind) / 10);
  return 0.015 + strength * 0.05 + 0.005;
}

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

/* —— H1a：直调全域网格（公式面） —— */
(function () {
  var amb = null;
  var worst = { gain: -1, wind: 0, mood: -1 };
  var moodFlat = true; /* 固定风 mood 扫描增益逐位恒定（mood 不进响度面） */
  var winds = [-10, -7.5, -5, -2.5, -1, 0, 1, 2.5, 5, 7.5, 10];
  var moods = [0, 0.25, 0.4, 0.5, 0.75, 0.92, 1];
  var over = 0, overAt = '';
  for (var wi = 0; wi < winds.length; wi++) {
    var baseGain = null;
    for (var mi = 0; mi < moods.length; mi++) {
      AG.Audio.updateWind(winds[wi], moods[mi]);
      amb = ambNodes();
      var gv = amb.gain.gain.value;
      if (baseGain === null) baseGain = gv;
      else if (gv !== baseGain) moodFlat = false;
      if (gv > worst.gain) worst = { gain: gv, wind: winds[wi], mood: moods[mi] };
      if (gv > gainCeiling(winds[wi]) + 1e-9) { over++; overAt = 'wind=' + winds[wi] + ' mood=' + moods[mi] + ' gain=' + gv.toFixed(4); }
    }
  }
  check('H1a 响度纪律（直调全域 ' + winds.length + '×' + moods.length + ' 网格）：逐点 gain ≤ '
    + '0.015+strength×0.05+0.005（超界 ' + over + ' 点'
    + (over ? '【首点 ' + overAt + '】' : '') + '）；最坏点 gain=' + worst.gain.toFixed(4)
    + '（wind=' + worst.wind + ' mood=' + worst.mood + '，上限 ' + gainCeiling(worst.wind).toFixed(4)
    + '）；固定风 mood 扫描增益逐位恒定（张力不进响度面=' + moodFlat + '）',
    over === 0 && moodFlat);
})();

/* —— H2：张力音色通道（叙事存活面） —— */
(function () {
  var amb = null;
  var exactOk = true, exactAt = '';
  var monoOk = true, monoAt = '';
  var moods = [0, 0.25, 0.5, 0.75, 1];
  for (var wi = 0; wi < 3; wi++) {
    var wind = [-10, 0, 10][wi];
    var prevF = -1;
    for (var mi = 0; mi < moods.length; mi++) {
      AG.Audio.updateWind(wind, moods[mi]);
      amb = ambNodes();
      var fv = amb.filter.frequency.value;
      var strength = Math.min(1, Math.abs(wind) / 10);
      var expect = 320 + strength * 780 + moods[mi] * 140;
      if (Math.abs(fv - expect) > 1e-9) { exactOk = false; exactAt = 'wind=' + wind + ' mood=' + moods[mi] + ' freq=' + fv; }
      if (mi > 0 && !(fv > prevF)) { monoOk = false; monoAt = 'wind=' + wind + ' mood ' + moods[mi - 1] + '→' + moods[mi] + ' freq ' + prevF + '→' + fv; }
      prevF = fv;
    }
  }
  check('H2 张力音色通道（叙事存活）：全域 freq == 320+strength×780+mood×140 逐位（失配 '
    + (exactOk ? 0 : '【' + exactAt + '】') + '）；固定风 mood 严格单调（'
    + (monoOk ? '升调方向正确' : '【' + monoAt + '】') + '）——张力叙事在音色面存活',
    exactOk && monoOk);
})();

/* —— H1b：真实局逐步面（AI 回合窗口逐写入步） —— */
(function () {
  function pumpAssert(tag, steps) {
    var amb = ambNodes();
    var g = AG.Game.game;
    var worst = { gain: -1, wind: 0, step: -1 };
    var over = 0, overAt = '';
    for (var i = 0; i < steps; i++) {
      /* 写入时刻语义：updateWind 在 update 开头以「步开始时的 wind」写入
       * gain；回合切换（nextTurn 风重掷）发生在同一步内 updateWind 之后
       * ——断言上限必须用步前 wind（写入值对应的风），否则回合边界步
       * 会拿重掷后的新风判旧风的写入值（时序错位误报）。 */
      var windWritten = g.wind;
      capturedTick(1 / 60);
      var gv = amb.gain.gain.value;
      var ceil = gainCeiling(windWritten);
      if (gv > worst.gain) worst = { gain: gv, wind: windWritten, step: i };
      if (gv > ceil + 1e-9) { over++; if (!overAt) overAt = 'step=' + i + ' wind=' + windWritten.toFixed(2) + ' gain=' + gv.toFixed(4) + ' > ' + ceil.toFixed(4); }
    }
    check('H1b 响度纪律（' + tag + ' 真实局 ' + steps + ' 逻辑步逐写入步）：超界 ' + over
      + ' 步' + (over ? '【首步 ' + overAt + '】' : '') + '；最坏步 gain=' + worst.gain.toFixed(4)
      + '（step=' + worst.step + ' wind=' + worst.wind.toFixed(2) + '，上限 '
      + gainCeiling(worst.wind).toFixed(4) + '）', over === 0);
  }
  /* 场景一：均势开局 → 玩家立即发射 → 飞行 → 命中结算 → 回合切换
   *（风重掷分量）→ AI 回合全程（思考/发射）→ 回到玩家回合。
   * 15s 虚拟时间覆盖完整跨回合窗口（AI 思考窗 + 双次飞行）。 */
  AG.Game.startGame(false);
  AG.Game.game.firePressed();
  pumpAssert('风重掷分量·均势局跨回合', 900);
  /* 场景二：残血高张力局（玩家 hp=20 → tension 0.92 常驻——张力抬升
   * 分量路径在包络内），泵 6s 含回合边界。 */
  AG.Game.startGame(false);
  AG.Game.game.tanks[0].hp = 20;
  AG.Game.game.firePressed();
  pumpAssert('张力抬升分量·残血局', 360);
})();

/* —— H3：源卫生（无悬挂）+ H4：层存活 —— */
(function () {
  /* 统计面 = 上方全程包装记录（amb 单例创建于首个 updateWind，已在
   * 记录域内）；另补一局发射→跨回合边界确保统计域含事件音全生命周期 */
  var noStopNonLoop = 0;
  var loopSources = 0;
  AG.Game.startGame(false);
  AG.Game.game.firePressed();
  for (var s = 0; s < 900; s++) capturedTick(1 / 60);
  for (var j = 0; j < seen.length; j++) {
    var src = seen[j];
    if (src._started && !src._stopped && !src.loop) noStopNonLoop++;
    if (src.loop) loopSources++;
  }
  /* H4：层存活——amb 是唯一 loop 常驻源；静置（wind=0）gain = 基线 > 0 */
  AG.Audio.updateWind(0);
  var amb = ambNodes();
  var idleGain = amb.gain.gain.value;
  check('H3 源卫生：全程模拟 ' + seen.length + ' 源中「无 stop 的非 loop 源」（真悬挂）= '
    + noStopNonLoop + '（=0 无悬挂——发射音按 t0+dur 自动 stop、短音自然跨越）',
    noStopNonLoop === 0);
  check('H4 层存活：loop 常驻源 = ' + loopSources + '（amb 环境层，=1）且静置 wind=0 gain='
    + idleGain + ' > 0（基线 0.015——环境风声资产在场，防修复=删层）',
    loopSources === 1 && idleGain > 0);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
