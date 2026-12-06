/* 白噪音连续性探针（8b-p1 设计轮取证工具，node 运行，零仓库行为改动）：
 * 设计档案 docs/design/artillery-8b-acceptance-defects.md §三/§五 W1 的
 * 机械取证面。观测问题：#7 d1 响度纪律修复（amb.gain = 0.015 +
 * strength×0.05）之后，环境层在回合边界风重掷（nextTurn wind=rand(-10,10)）
 * 处是否仍存在「相邻逻辑步写入差」形式的单步跳变——耳感知的是变化量
 * （Δ），而 diag_audio_hygiene H1 是逐点包络从属断言（每步各自合法），
 * 对「每步都合法、每步都跳」的结构性盲区由本探针独立观测。
 * 方法：记录型 stub AudioContext（diag_audio_hygiene 同族），真实局泵步
 * （开局→玩家发射→跨回合→AI 回合），记录 amb 增益/滤波频率相邻写入差，
 * 打印风值-增益-频率轨迹与最大单步跳变。观测性探针：恒 exit 0（不判定
 * 通过/失败——判定面归 da 轮落库的 DA1 连续性锚）。
 * da-r2 pending C3 处置：调度面迁移（updateWind 全参数 setTargetAtTime）
 * 后本探针 stub makeParam 曾只有 setValueAtTime/exponentialRampToValue
 * AtTime——setTargetAtTime 抛 TypeError 被 audio.js try 块静默 catch、
 * 参数停初始化值，探针输出退化为恒零（step=-1 无信息，「跳变 0%」会被
 * 误读为 W1 已绝）。修复：makeParam 补 setTargetAtTime（target/τ 事件
 * 记录）+ advance(dt) 指数收敛推进，泵步循环 capturedTick 后 advanceAll
 * ——与 diag_audio_hygiene/diag_audio_spectre stub 同族；直读 .value
 * 轨迹恢复「相邻收敛步差」观测语义。修复后健康形态：|Δgain| ≤ 0.004、
 * |Δfreq| ≤ 40Hz（DA1 bound，输出对照行承载）；step=-1 或恒零=失明形态
 * （stub 与实现调度面失配），不得据此判 W1 已绝。
 * 用法: node scripts/probe_wn_jump.js */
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
  return {
    value: 0,
    _target: null,
    _tau: 0,
    setValueAtTime: function (v) { this.value = v; this._target = null; },
    exponentialRampToValueAtTime: function (v) { this.value = v; this._target = null; },
    setTargetAtTime: function (v, t, tau) { this._target = v; this._tau = tau; },
    advance: function (dt) {
      if (this._target === null || !(this._tau > 0)) return;
      this.value += (this._target - this.value) * (1 - Math.exp(-dt / this._tau));
    }
  };
}
function RecordingCtx() {
  this.currentTime = 0;
  this.sampleRate = 44100;
  this.state = 'running';
  this.destination = { tag: 'destination' };
}
RecordingCtx.prototype.createGain = function () {
  var n = { kind: 'gain', gain: makeParam(), connect: function () {} };
  NODES.push(n); return n;
};
RecordingCtx.prototype.createOscillator = function () {
  var n = { kind: 'osc', type: '', frequency: makeParam(), connect: function () {}, start: function () {}, stop: function () {} };
  NODES.push(n); return n;
};
RecordingCtx.prototype.createBufferSource = function () {
  var n = { kind: 'bufferSrc', buffer: null, loop: false, connect: function () {}, start: function () {}, stop: function () {} };
  NODES.push(n); return n;
};
RecordingCtx.prototype.createBiquadFilter = function () {
  var n = { kind: 'filter', type: '', frequency: makeParam(), Q: makeParam(), connect: function () {} };
  NODES.push(n); return n;
};
RecordingCtx.prototype.createBuffer = function (ch, len, rate) {
  return { length: len, sampleRate: rate, getChannelData: function () { return new Float32Array(len); } };
};
RecordingCtx.prototype.resume = function () { return { catch: function () {} }; };
global.AudioContext = RecordingCtx;

['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'rivals.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

function ambNodes() {
  for (var i = NODES.length - 1; i >= 0; i--) {
    if (NODES[i].kind === 'filter' && NODES[i].type === 'bandpass') {
      return { filter: NODES[i], gain: NODES[i + 1] };
    }
  }
  return null;
}

var RUNS = 2, STEPS = 900;
var summary = [];
/* 泵步收敛推进（diag_audio_hygiene advanceAll 同族）：capturedTick 写入
 * setTargetAtTime 目标，advance 沿 τ 指数逼近——直读 .value 即真实宿主
 * 逐泵步离散化轨迹。 */
function advanceAll(dt) {
  for (var i = 0; i < NODES.length; i++) {
    var n = NODES[i];
    if (n.gain && n.gain.advance) n.gain.advance(dt);
    if (n.frequency && n.frequency.advance) n.frequency.advance(dt);
    if (n.Q && n.Q.advance) n.Q.advance(dt);
  }
}
for (var run = 0; run < RUNS; run++) {
  AG.Audio.ensure();
  AG.Game.startGame(false);
  AG.Game.game.firePressed();
  var amb = null;
  var g = AG.Game.game;
  var prevG = null, prevF = null;
  var maxDg = 0, maxDf = 0, dgAt = -1, dfAt = -1;
  var turns = 0, lastTurn = g.turn;
  for (var i = 0; i < STEPS; i++) {
    capturedTick(1 / 60);
    advanceAll(1 / 60);
    if (g.turn !== lastTurn) { turns++; lastTurn = g.turn; }
    if (!amb) amb = ambNodes();
    var gv = amb.gain.gain.value, fv = amb.filter.frequency.value;
    if (prevG !== null) {
      var dg = Math.abs(gv - prevG), df = Math.abs(fv - prevF);
      if (dg > maxDg) { maxDg = dg; dgAt = i; }
      if (df > maxDf) { maxDf = df; dfAt = i; }
    }
    prevG = gv; prevF = fv;
  }
  summary.push({
    run: run, turns: turns, maxDg: maxDg, dgAt: dgAt, maxDf: maxDf, dfAt: dfAt,
    envMax: 0.015 + 1 * 0.05 + 0.005
  });
}
console.log('=== 白噪音连续性探针（' + RUNS + ' 局 × ' + STEPS + ' 逻辑步，含玩家发射→跨回合→AI 回合）');
for (var s = 0; s < summary.length; s++) {
  var r = summary[s];
  console.log('局' + (r.run + 1) + '：跨回合 ' + r.turns + ' 次；最大单步 |Δgain|=' + r.maxDg.toFixed(4)
    + '（step=' + r.dgAt + '）、|Δfreq|=' + r.maxDf.toFixed(1) + 'Hz（step=' + r.dfAt + '）'
    + '；对照响度纪律包络上限 ' + r.envMax.toFixed(3) + ' → 跳变占包络上限 '
    + (r.maxDg / r.envMax * 100).toFixed(1) + '%；DA1 bound 参照 |Δgain|≤0.004、|Δfreq|≤40Hz');
}
console.log('PROBE_DONE（观测性探针，恒 exit 0——判定面归 diag_audio_hygiene 的 DA1 连续性锚；'
  + 'step=-1 或恒零=stub/实现调度面失配的失明形态，不得据此判 W1 已绝）');
