/* 音效分层与音频安全面的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document + 记录型 stub AudioContext（构造计数 + 节点/参数
 * 全量记录），加载全部产品模块：
 *   A 组（headless 安全面——AC6「headless 无手势全程零 AudioContext 触碰」）：
 *     A1 无手势泵帧（pve 局 600 帧，含 updateWind/tickMusic 每帧调用）：
 *        AudioContext 构造计数 = 0、零节点创建；
 *     A2 demo 局同样零触碰（?demo=1 观测面路径）。
 *   B 组（爆炸分层——AC6「低频层 <80Hz 仅威力档出现、碎裂层随威力增强」）：
 *     B1 小威力档 explode(false)：无 <80Hz 起振振荡器；
 *     B2 大威力档 explode(true)：存在 <80Hz 起振低频层（58Hz 起振→24Hz 收尾）；
 *     B3 碎裂层（噪声）随威力增强：cutoff 与音量 大档 > 小档；大档附回声尾
 *        （延迟调度）。
 *   C 组（环境风声——AC6「风声参数随风力单调调制」）：
 *     C1 updateWind(0)→(5)→(10)：增益与带通频率单调递增；
 *     C2 |wind| 相同方向相反（±6）：调制参数相同（强度按幅值）。
 *   D 组（合成 BGM——AC6「菜单/对局 BGM 调度存在且静音后零节点创建」；
 *        暮光主题曲动机化后 D 组数值面按动机方向更新，语义锚逐条存活：
 *        D1 调度在场 / D2 两态音序不同（且起音=动机材料移调派生可判——
 *        menu=材料原调原序、play=行军变奏移调派生）/ D3 静音零节点）：
 *     D1 菜单态泵帧有音符调度；D2 对局态音序与菜单不同（动机移调派生）；
 *     D3 静音后泵帧零节点创建（一键全关）。
 *   E 组（音量面——设置持久化的生效面）：setVolume(0.75) → master.gain=0.75。
 *   F 组（命中音高分层）：hitTank 四级起振频率严格单调上行。
 * 用法: node scripts/diag_audio_layers.js */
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

/* —— 记录型 stub AudioContext ——
 * 【da 调度面迁移更新（结构性锚合法更新显式声明，档案 §八 DA1 受牵动锚
 * ②）】amb 全参数面迁到 setTargetAtTime 连续调度后，makeParam 补逐泵步
 * 收敛语义建模（target/τ 事件 + advance 指数推进=真实宿主逐采样指数逼
 * 近在 60Hz 泵步轴的离散化）——否则迁移后 updateWind try 块 TypeError
 * 被 audio.js 静默 catch、写面整体跳过、C1 全零红（p1-r2 质疑 C2 注入
 * 实测）。C1/C2 读 .value = 逐泵步收敛推进后的即时值（锚在直调后推进
 * 60 泵步=1s 虚拟时间再断言）。 */
var CTX_CREATED = 0;
var NODES = [];           /* 全部节点（kind 标记） */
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
    },
    targetValue: function () { return p.target; }
  };
  Object.defineProperty(p, 'value', { get: function () { return val; }, set: function (v) { val = v; } });
  return p;
}
/* 直调后收敛推进（60 泵步 = 1s 虚拟时间，收敛因子 1−e^(−2)≈86%——单调
 * 与对称判据在收敛路径上逐位成立）。 */
function advanceAllLayers(dt) {
  for (var i = 0; i < NODES.length; i++) {
    var n = NODES[i];
    if (n.gain && n.gain.advance) n.gain.advance(dt);
    if (n.frequency && n.frequency.advance) n.frequency.advance(dt);
    if (n.Q && n.Q.advance) n.Q.advance(dt);
  }
}
function settleWind(pumps) {
  for (var i = 0; i < (pumps || 60); i++) advanceAllLayers(1 / 60);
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

['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}

/* —— A 组：无手势零触碰 —— */
(function () {
  AG.Game.startGame(false);
  var g = AG.Game.game;
  for (var i = 0; i < 600; i++) capturedTick(1 / 60); /* update 每帧调 updateWind/tickMusic */
  var ok = CTX_CREATED === 0 && NODES.length === 0;
  check('A1 无手势泵帧 pve 局 600 帧（含每帧风声/BGM 调度路径）：AudioContext 构造=' + CTX_CREATED
    + ' 节点=' + NODES.length + '（零触碰）', ok);
})();

(function () {
  AG.Game.startGame(true); /* demo 局（?demo=1 路径同构） */
  var g = AG.Game.game;
  for (var i = 0; i < 400; i++) capturedTick(1 / 60);
  var ok = CTX_CREATED === 0 && NODES.length === 0;
  check('A2 demo 局泵帧 400 帧同样零 AudioContext 触碰（构造=' + CTX_CREATED + '）', ok);
  g.toMenu();
})();

/* —— B 组：爆炸分层（ensure 模拟手势后） —— */
(function () {
  AG.Audio.ensure();
  var ctxOk = CTX_CREATED === 1;
  var masterOk = NODES.length === 1 && NODES[0].kind === 'gain';

  var mark = NODES.length;
  AG.Audio.explode(false); /* 小威力档 */
  var small = NODES.slice(mark);
  var smallOscStarts = small.filter(function (n) { return n.kind === 'osc'; })
    .map(function (n) { return n.frequency.events.length > 0 ? n.frequency.events[0].v : -1; });
  var smallLow = smallOscStarts.some(function (f) { return f >= 0 && f < 80; });
  var smallNoise = small.filter(function (n) { return n.kind === 'filter' && n.type === 'lowpass'; });
  var smallSrc = small.filter(function (n) { return n.kind === 'bufferSrc'; });

  mark = NODES.length;
  AG.Audio.explode(true); /* 大威力档 */
  var big = NODES.slice(mark);
  var bigOscStarts = big.filter(function (n) { return n.kind === 'osc'; })
    .map(function (n) { return n.frequency.events.length > 0 ? n.frequency.events[0].v : -1; });
  var bigLowOscs = big.filter(function (n) {
    return n.kind === 'osc' && n.frequency.events.length > 0 && n.frequency.events[0].v < 80;
  });
  var bigNoise = big.filter(function (n) { return n.kind === 'filter' && n.type === 'lowpass'; });
  var bigSrc = big.filter(function (n) { return n.kind === 'bufferSrc'; });

  var b1 = ctxOk && masterOk && !smallLow;
  check('B1 小威力档爆炸：无 <80Hz 起振低频层（起振频率 ' + JSON.stringify(smallOscStarts) + '）', b1);
  var b2 = bigLowOscs.length > 0 && bigLowOscs[0].frequency.events[0].v < 80
    && bigLowOscs[0].frequency.events[0].v > 20;
  check('B2 大威力档爆炸：低频层出现且 <80Hz（起振 ' + JSON.stringify(bigOscStarts) + '）', b2);

  /* 碎裂层随威力增强：filter cutoff 与 bufferSrc 数量、gain 音量 */
  var smallCut = smallNoise.length > 0 ? smallNoise[0].frequency.events[0].v : -1;
  var bigCut = bigNoise.length > 0 ? bigNoise[0].frequency.events[0].v : -1;
  var smallVol = smallSrc.length > 0 && smallSrc[0].buffer ? null : null; /* gain 在链上 */
  /* 噪声层音量：跟随在 bufferSrc 后的第一个 gain 节点的 setValueAtTime */
  function noiseVol(arr) {
    var idx = -1;
    for (var i = 0; i < arr.length; i++) if (arr[i].kind === 'bufferSrc') { idx = i; break; }
    for (var j = idx + 1; j < arr.length; j++) {
      if (arr[j].kind === 'gain' && arr[j].gain.events.length > 0) return arr[j].gain.events[0].v;
    }
    return -1;
  }
  var sv = noiseVol(small), bv = noiseVol(big);
  var b3 = smallCut > 0 && bigCut > smallCut && sv > 0 && bv > sv;
  check('B3 碎裂层随威力增强：cutoff 小档 ' + smallCut + ' < 大档 ' + bigCut
    + '，音量 小档 ' + sv + ' < 大档 ' + bv, b3);

  /* 回声尾：大档的延迟调度节点（延迟 >0 的 gain set） */
  var echoTail = false;
  for (var e = 0; e < big.length; e++) {
    var nd = big[e];
    if (nd.kind === 'gain' && nd.gain.events.length > 0 && nd.gain.events[0].t > 0.1) echoTail = true;
  }
  check('B3+ 大威力档附回声尾（延迟调度节点在场）', echoTail);
})();

/* —— C 组：环境风声单调调制（da 迁移语义：直调后逐泵步收敛推进再断言
 * .value——写入面是 setTargetAtTime 目标，即时值为收敛路径点） —— */
(function () {
  var g = AG.Game.game;
  AG.Audio.updateWind(0);
  var ambNodes = NODES.filter(function (n) { return n.kind === 'filter' && n.type === 'bandpass'; });
  var okExists = ambNodes.length > 0;
  var amb = ambNodes[0];
  /* gain 节点：bandpass 之后连接的 gain——取 filter 之后最后创建的 gain */
  function ambGain() {
    for (var i = NODES.length - 1; i >= 0; i--) {
      if (NODES[i].kind === 'gain') return NODES[i];
    }
    return null;
  }
  settleWind();
  var g0 = ambGain().gain.value, f0 = amb.frequency.value;
  AG.Audio.updateWind(5);
  settleWind();
  var g1 = ambGain().gain.value, f1 = amb.frequency.value;
  AG.Audio.updateWind(10);
  settleWind();
  var g2 = ambGain().gain.value, f2 = amb.frequency.value;
  var mono = g0 < g1 && g1 < g2 && f0 < f1 && f1 < f2;
  check('C1 风声调制单调：gain ' + g0.toFixed(4) + '<' + g1.toFixed(4) + '<' + g2.toFixed(4)
    + '，bandpass ' + f0.toFixed(1) + '<' + f1.toFixed(1) + '<' + f2.toFixed(1)
    + '（wind 0→5→10；da 迁移语义——直调后逐泵步收敛推进 1s 再断言）', okExists && mono);
  AG.Audio.updateWind(-6);
  var gn = ambGain().gain.targetValue(), fn = amb.frequency.targetValue();
  AG.Audio.updateWind(6);
  var gp = ambGain().gain.targetValue(), fp = amb.frequency.targetValue();
  check('C2 强度按幅值：wind=-6 与 +6 调制相同（gain ' + gn.toFixed(4) + '=' + gp.toFixed(4)
    + '，freq ' + fn.toFixed(1) + '=' + fp.toFixed(1) + '）', gn === gp && fn === fp);
})();

/* —— D 组：合成 BGM —— */
(function () {
  var mark = NODES.length;
  for (var i = 0; i < 240; i++) AG.Audio.tickMusic('menu', 1 / 60); /* 4s ≈ 9 拍 */
  var menuNodes = NODES.slice(mark);
  var menuOscs = menuNodes.filter(function (n) { return n.kind === 'osc'; });
  var menuFreqs = menuOscs.map(function (n) { return n.frequency.events[0].v; });
  check('D1 菜单态 BGM 调度存在：240 帧（4s）调度 ' + menuOscs.length + ' 个音符（频率集 '
    + JSON.stringify(menuFreqs.slice(0, 4)) + '…）', menuOscs.length >= 6);

  mark = NODES.length;
  for (var j = 0; j < 240; j++) AG.Audio.tickMusic('play', 1 / 60);
  var playOscs = NODES.slice(mark).filter(function (n) { return n.kind === 'osc'; });
  var playFreqs = playOscs.map(function (n) { return n.frequency.events[0].v; });
  var distinct = menuFreqs.length > 0 && playFreqs.length > 0
    && menuFreqs[0] !== playFreqs[0];
  /* 动机派生面：菜单起音 = MOTIF 材料原调原序首音、对局起音 = 行军变奏
   * 移调派生首音（调度面消费动机变奏的接线锚；变奏共享结构的本体在
   * diag_audio_identity I 组）。 */
  var motifDerived = Math.abs(menuFreqs[0] - AG.Audio.MOTIF[0]) < 0.01
    && Math.abs(playFreqs[0] - AG.Audio.variantSeq(AG.Audio.VARIANTS.play)[0]) < 0.01;
  check('D2 对局态 BGM 音序与菜单不同（菜单起音 ' + menuFreqs[0] + ' vs 对局起音 ' + playFreqs[0]
    + '）且为动机移调派生（menu=MOTIF[0]、play=行军变奏首音）', distinct && motifDerived);

  AG.Audio.setMuted(true);
  mark = NODES.length;
  for (var k = 0; k < 240; k++) AG.Audio.tickMusic('menu', 1 / 60);
  var silent = NODES.length === mark;
  AG.Audio.setMuted(false);
  mark = NODES.length;
  AG.Audio.tickMusic('menu', 1 / 60);
  for (var k2 = 0; k2 < 60; k2++) AG.Audio.tickMusic('menu', 1 / 60);
  var resumed = NODES.length > mark;
  check('D3 静音后 BGM 泵帧零节点创建（一键全关），取消静音恢复调度', silent && resumed);
})();

/* —— E 组：音量生效面 —— */
(function () {
  var applied = AG.Audio.setVolume(0.75);
  var master = NODES.filter(function (n) { return n.kind === 'gain'; })[0];
  var ok = applied === 0.75 && master && Math.abs(master.gain.value - 0.75) < 1e-9;
  check('E1 setVolume(0.75)：返回 0.75 且 master.gain.value=' + master.gain.value + '（立即生效）', ok);
})();

/* —— F 组：命中音高分层 —— */
(function () {
  var mark = NODES.length;
  var levels = ['graze', 'near', 'direct', 'kill'];
  var starts = [];
  for (var i = 0; i < levels.length; i++) {
    var m2 = NODES.length;
    AG.Audio.hitTank(levels[i]);
    var oscs = NODES.slice(m2).filter(function (n) { return n.kind === 'osc'; });
    starts.push(oscs.length > 0 ? oscs[0].frequency.events[0].v : -1);
  }
  var mono = starts[0] > 0 && starts[0] < starts[1] && starts[1] < starts[2] && starts[2] < starts[3];
  check('F1 命中音高随等级严格上行：' + levels.map(function (l, idx) {
    return l + '=' + starts[idx];
  }).join(' < '), mono);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
