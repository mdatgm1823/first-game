/* 音频身份「暮光主题曲」的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document + 记录型 stub AudioContext，加载全部产品模块：
 *   I 组（动机面——AC5「MOTIF 材料 + 五变奏共享音程向量结构、两两可区分、
 *        victory/defeat 用动机变奏」）：
 *     I1 MOTIF 材料盘点：频率序列纯数据（≥5 音、全部正实数）；
 *     I2 五变奏在位：menu/play/victory/defeat/desperation 恰五键；
 *     I3 变奏与材料共享音程向量结构：每变奏相邻半音差排序后与材料逐位
 *        相等（循环移位×移调保持音程多重集——确定性变换可判）；
 *     I4 变奏间两两可区分：频率序列 / 节拍 / 配器组合互异；
 *     I5 victory/defeat 音效使用动机变奏（播放 osc 起振集合 = 变奏序列），
 *        旧独立四音序列（392/523/659/784 上行与 392/330/262/196 下行）移除。
 *   B 组（张力混音面——AC6「battleTension 单调与边界、混音参数单调、
 *        张力阈值切换确定性、告急/高光音分层」）：
 *     B1 battleTension 单调：玩家占比降 → 张力升；敌占比升 → 张力升；
 *        残血加成成立；
 *     B2 边界值确定：碾压=0、濒败=1、超界 clamp；
 *     B3 混音参数随张力单调：play 变奏音符音量、风声情绪参数（windMood）；
 *     B4 desperation 切换阈值确定性：tension≥0.8 → 绝境令变奏调度、
 *        回落恢复行军变奏（可往返；边界 0.8 恰切换）；
 *     B5 风声情绪参数（响度纪律）：缺省基线逐位（gain=0.015+strength×0.05）
 *        + mood 不进响度面（增益逐位恒定）、频率面单调加深（叙事存活）；
 *     B6 绝境告急音 / 击杀高光音分层在案（告急 <200Hz 低鸣、高光=动机
 *        碎片上行 ≥4 音、与命中四级频率面互异）；
 *     B7 风声情绪参数 game 侧接线（真实局差分）：残血 pve 局泵步后 amb
 *        freq = 同风基线 + windMood(tension)×140 频率分量、gain 与张力
 *        无关（game.update → updateWind 第二参传导断开即红）。
 *   S 组（静音面）：静音后 BGM 调度 / victory / defeat / blip / 告急 /
 *        高光 全部零节点创建（一键全关）。
 * 用法: node scripts/diag_audio_identity.js */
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

/* 记录型 stub AudioContext ——
 * 【da 调度面迁移更新（结构性锚合法更新显式声明，档案 §八 DA1 受牵动锚
 * ③——与 diag_audio_layers/diag_audio_hygiene 同族）】amb 全参数面迁到
 * setTargetAtTime 连续调度后，makeParam 补逐泵步收敛语义建模（target/τ
 * 事件 + advance 指数推进）；B5/B7 的逐位断言对象从「直读 .value」迁到
 * 「setTargetAtTime 目标值」（公式面不变，变的是观测语义）——直读即时值
 * 在收敛语义下是路径点（依赖历史），逐位公式判据的本体在写入目标面；
 * 推进复核（120 泵步收敛到位 ≤0.002 带）承载收敛语义建模的存活面。 */
var CTX_CREATED = 0;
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
    },
    targetValue: function () { return p.target; }
  };
  Object.defineProperty(p, 'value', { get: function () { return val; }, set: function (v) { val = v; } });
  return p;
}
/* 直调后收敛推进（120 泵步 = 2.0s：残差 = 跨度×e^(−4)≤0.002 带——与 DA2
 * duck 转场判据同口径）。 */
function settleWindIdentity(pumps) {
  for (var i = 0; i < (pumps || 120); i++) {
    for (var j = 0; j < NODES.length; j++) {
      var n = NODES[j];
      if (n.gain && n.gain.advance) n.gain.advance(1 / 60);
      if (n.frequency && n.frequency.advance) n.frequency.advance(1 / 60);
      if (n.Q && n.Q.advance) n.Q.advance(1 / 60);
    }
  }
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
function oscStarts(from, to) {
  return NODES.slice(from, to === undefined ? NODES.length : to)
    .filter(function (n) { return n.kind === 'osc'; })
    .map(function (n) { return n.frequency.events.length > 0 ? n.frequency.events[0].v : -1; });
}
function near(a, b, eps) {
  return Math.abs(a - b) <= (eps || 0.6); /* 变奏频率容差：移调幂运算的浮点尾差 */
}
function seqHasFreq(seq, f) {
  for (var i = 0; i < seq.length; i++) if (near(seq[i], f)) return true;
  return false;
}

AG.Audio.ensure(); /* 模拟手势：记录面需要 ctx */

/* —— I 组：动机面 —— */
(function () {
  var M = AG.Audio.MOTIF;
  var V = AG.Audio.VARIANTS;
  /* 材料快照（Builder 判断的取值面，DIFFICULTIES 快照同款纪律——防材料
   * 被篡改后「变奏与材料同构」断言全绿沉默：同构锚只判变奏↔材料关系，
   * 材料本体由此处逐位快照承载）+ 结构语义面（A3 基音 + 纯五度骨架） */
  var MOTIF_SNAP = [220.0, 329.63, 392.0, 440.0, 523.25, 440.0];
  var snapOk = M.length === MOTIF_SNAP.length;
  if (snapOk) {
    for (var mi = 0; mi < M.length; mi++) {
      if (Math.abs(M[mi] - MOTIF_SNAP[mi]) > 0.01) { snapOk = false; break; }
    }
  }
  var fifthOk = false; /* 纯五度骨架：材料含相邻 +7 半音音程（A3→E4） */
  for (var fi = 1; fi < M.length; fi++) {
    var iv = Math.round(12 * Math.log(M[fi] / M[fi - 1]) / Math.LN2);
    if (iv === 7) fifthOk = true;
  }
  var i1 = Array.isArray(M) && M.length >= 5 && M.every(function (f) {
    return typeof f === 'number' && isFinite(f) && f > 0;
  });
  check('I1 MOTIF 动机材料为频率序列纯数据（' + M.length + ' 音：'
    + M.map(function (f) { return f.toFixed(2); }).join(', ') + '）且逐位快照一致（暮光材料：'
    + 'A 自然小调 + 纯五度骨架——纯五度音程在场=' + fifthOk + '）', i1 && snapOk && fifthOk);

  var KEYS = ['menu', 'play', 'victory', 'defeat', 'desperation'];
  var i2 = KEYS.every(function (k) { return !!V[k]; })
    && Object.keys(V).length === 5
    && KEYS.every(function (k) {
      var v = V[k];
      return typeof v.rot === 'number' && typeof v.transpose === 'number'
        && typeof v.beat === 'number' && v.beat > 0
        && Array.isArray(v.waves) && v.waves.length > 0;
    });
  check('I2 五变奏恰好在位（menu/play/victory/defeat/desperation；rot/transpose/beat/waves 变换参数齐备）', i2);

  /* 音程向量（相邻半音差，移调不变量）——环形动机判据：变奏 = 材料的
   * 循环移位（主题重入），线性 5 间隔随移位起点轮转、跨接缝间隔互补；
   * 「变奏 5 间隔 ∪ 变奏闭合间隔（末音→首音）」排序后 == 材料环形音程
   * 多重集（同一组半音间隔的环形重入——确定性变换机械可判）。 */
  function roundIv(a, b) {
    return Math.round(12 * Math.log(b / a) / Math.LN2);
  }
  function ringSet(seq) {
    var arr = [];
    for (var i = 1; i < seq.length; i++) arr.push(roundIv(seq[i - 1], seq[i]));
    arr.push(roundIv(seq[seq.length - 1], seq[0])); /* 闭合间隔（环形动机） */
    return arr.slice().sort(function (a, b) { return a - b; });
  }
  var motifRing = ringSet(M);
  var sharedOk = KEYS.every(function (k) {
    var vr = ringSet(AG.Audio.variantSeq(V[k]));
    if (vr.length !== motifRing.length) return false;
    for (var i = 0; i < vr.length; i++) if (vr[i] !== motifRing[i]) return false;
    return true;
  });
  check('I3 五变奏与材料共享环形音程向量结构（材料音程环排序 [' + motifRing.join(',')
    + ']——五变奏逐一同构，循环移位=主题重入）', sharedOk);

  /* 两两可区分：频率序列（逐位容差比较）∪ 节拍 ∪ 配器 组合互异 */
  var pairwiseOk = true, distinctInfo = [];
  for (var a = 0; a < KEYS.length; a++) {
    for (var b = a + 1; b < KEYS.length; b++) {
      var va = V[KEYS[a]], vb = V[KEYS[b]];
      var sa = AG.Audio.variantSeq(va), sb = AG.Audio.variantSeq(vb);
      var seqDiff = sa.length !== sb.length;
      if (!seqDiff) {
        for (var i = 0; i < sa.length; i++) if (!near(sa[i], sb[i], 0.01)) { seqDiff = true; break; }
      }
      var distinct = seqDiff || va.beat !== vb.beat || va.waves.join('/') !== vb.waves.join('/');
      if (!distinct) pairwiseOk = false;
      distinctInfo.push(KEYS[a] + '~' + KEYS[b] + (distinct ? '异' : '同'));
    }
  }
  check('I4 变奏间两两可区分（10 对全部频率序列/节拍/配器互异=' + pairwiseOk + '）', pairwiseOk);

  /* victory/defeat 音效动机化（旧独立四音序列移除） */
  var oldVictory = [392, 523, 659, 784];
  var oldDefeat = [392, 330, 262, 196];
  var mark = NODES.length;
  AG.Audio.victory();
  var vStarts = oscStarts(mark);
  var vSeq = AG.Audio.variantSeq(V.victory);
  var vOk = vStarts.length === vSeq.length * V.victory.waves.length
    && vStarts.every(function (f) { return seqHasFreq(vSeq, f); });
  var oldGoneV = true;
  for (var ov = 0; ov < oldVictory.length; ov++) {
    if (!seqHasFreq(vSeq, oldVictory[ov], 0.01)) { oldGoneV = oldGoneV && true; }
  }
  /* 旧序列整体不再原样出现：变奏序列 ≠ 旧四音序列 */
  var vSeqNotOld = vSeq.length !== oldVictory.length;

  mark = NODES.length;
  AG.Audio.defeat();
  var dStarts = oscStarts(mark);
  var dSeq = AG.Audio.variantSeq(V.defeat);
  var dOk = dStarts.length === dSeq.length * V.defeat.waves.length
    && dStarts.every(function (f) { return seqHasFreq(dSeq, f); });
  var dSeqNotOld = dSeq.length !== oldDefeat.length;
  check('I5 victory/defeat 音效使用动机变奏：victory 播放 ' + vStarts.length + ' osc（6 音×'
    + V.victory.waves.length + ' 层配器，全部 ∈ victory 变奏序列=' + vOk + '，旧四音上行序列移除='
    + vSeqNotOld + '）；defeat 同（=' + dOk + '，旧四音下行移除=' + dSeqNotOld + '）',
    vOk && dOk && vSeqNotOld && dSeqNotOld);
})();

/* —— B 组：张力混音面 —— */
(function () {
  var bt = AG.Audio.battleTension;
  /* B1 单调：玩家占比降 → 张力升；敌占比升 → 张力升；残血加成 */
  var monoPlayer = bt(1, 0.5, false) < bt(0.5, 0.5, false) && bt(0.5, 0.5, false) < bt(0.2, 0.5, false);
  var monoEnemy = bt(0.5, 0, false) < bt(0.5, 0.5, false) && bt(0.5, 0.5, false) < bt(0.5, 1, false);
  var lowBonus = bt(0.3, 0.3, true) > bt(0.3, 0.3, false);
  check('B1 battleTension 单调：玩家占比降张力升（' + [1, 0.5, 0.2].map(function (p) {
    return bt(p, 0.5, false).toFixed(2);
  }).join('<') + '）、敌占比升张力升、残血加成成立（'
    + bt(0.3, 0.3, true).toFixed(2) + '>' + bt(0.3, 0.3, false).toFixed(2) + '）',
    monoPlayer && monoEnemy && lowBonus);

  /* B2 边界确定 */
  var b2 = bt(1, 0, false) === 0 && bt(0, 1, true) === 1
    && bt(-1, 2, true) === 1 && bt(2, -1, false) === 0;
  check('B2 边界值确定：碾压(1,0)=0、濒败(0,1,残血)=1、超界输入 clamp 确定', b2);

  /* B3 混音参数单调：play 音符音量随张力 + windMood 单调 */
  function playNoteVol(tension) {
    AG.Audio.setMusic(false);
    AG.Audio.setMusic(true);   /* 重置音序相位：每轮从头调度 */
    AG.Audio.setTension(tension);
    var mark = NODES.length;
    for (var i = 0; i < 240; i++) AG.Audio.tickMusic('play', 1 / 60);
    var oscs = NODES.slice(mark).filter(function (n) { return n.kind === 'osc'; });
    /* 取首个 gain set（音符音量面） */
    for (var j = mark; j < NODES.length; j++) {
      if (NODES[j].kind === 'gain' && NODES[j].gain.events.length > 0) {
        return { vol: NODES[j].gain.events[0].v, n: oscs.length };
      }
    }
    return { vol: -1, n: oscs.length };
  }
  /* 张力点取 0 / 0.5 / 0.79（<0.8 阈值——张力 ≥0.8 的变奏切换由 B4 承载）：
   * 紧张层增益公式 vol = 0.04 + tension×0.03 对两支变奏一致生效。 */
  var v0 = playNoteVol(0), v05 = playNoteVol(0.5), v1 = playNoteVol(0.79);
  var monoMix = v0.n > 0 && v05.n > 0 && v1.n > 0
    && v1.vol > v05.vol && v05.vol > v0.vol
    && Math.abs(v0.vol - 0.04) < 1e-9
    && Math.abs(v05.vol - (0.04 + 0.5 * 0.03)) < 1e-9
    && Math.abs(v1.vol - (0.04 + 0.79 * 0.03)) < 1e-9;
  var m0 = AG.Audio.windMood(0), m05 = AG.Audio.windMood(0.5), m1 = AG.Audio.windMood(1);
  check('B3 混音参数随张力单调：play 音符音量 ' + v0.vol.toFixed(3) + '<' + v05.vol.toFixed(3)
    + '<' + v1.vol.toFixed(3) + '（张力 0/0.5/0.79，线性增益面逐位）；windMood 单调（'
    + m0 + '<=' + m05 + '<=' + m1 + '）',
    monoMix && m0 === 0 && m05 === 0.5 && m1 === 1);

  /* B4 desperation 阈值确定性切换（0.8 边界 ≥） */
  var DT = AG.Audio.DESPERATION_T;
  var playSeq = AG.Audio.variantSeq(AG.Audio.VARIANTS.play);
  var despSeq = AG.Audio.variantSeq(AG.Audio.VARIANTS.desperation);
  function schedSeqsUnder(tension) {
    AG.Audio.setMusic(false);
    AG.Audio.setMusic(true);
    AG.Audio.setTension(tension);
    var mark = NODES.length;
    for (var i = 0; i < 240; i++) AG.Audio.tickMusic('play', 1 / 60);
    var starts = oscStarts(mark);
    var inPlay = 0, inDesp = 0;
    starts.forEach(function (f) {
      if (seqHasFreq(playSeq, f)) inPlay++;
      if (seqHasFreq(despSeq, f)) inDesp++;
    });
    return { inPlay: inPlay, inDesp: inDesp, n: starts.length };
  }
  var atPlay = schedSeqsUnder(0.5);
  var atDesp = schedSeqsUnder(0.9);
  var atEdge = schedSeqsUnder(DT);
  var backToPlay = schedSeqsUnder(0.5);
  var b4 = DT === 0.8
    && atPlay.n > 0 && atPlay.inPlay === atPlay.n && atPlay.inDesp === 0
    && atDesp.n > 0 && atDesp.inDesp === atDesp.n && atDesp.inPlay === 0
    && atEdge.inDesp === atEdge.n && atEdge.inDesp > 0
    && backToPlay.inPlay === backToPlay.n && backToPlay.n > 0;
  check('B4 desperation 切换阈值确定性：张力 0.5 → 全行军变奏（' + atPlay.inPlay + '/' + atPlay.n
    + '）；0.9 → 全绝境令（' + atDesp.inDesp + '/' + atDesp.n + '）；边界 ' + DT + ' 恰切换（'
    + atEdge.inDesp + '/' + atEdge.n + '）；回落 0.5 → 复行军（=' + (backToPlay.inPlay === backToPlay.n) + '）',
    b4);

  /* B5 风声情绪参数：缺省逐位基线 + mood 单调性在音色面（响度纪律）
   * 〔d1 响度纪律修订（档案 §十 B2）：张力 mood 退出响度增益面、风系数
   * 收紧 0.085→0.05——gain = 0.015 + strength×0.05 与 mood 无关；mood
   * 单调性语义从增益面迁到频率面（freq = 320 + strength×780 + mood×140
   * 不动）。本锚随响度纪律合法更新：基线公式逐位改新纪律；mood 0.5→1
   * 断言从「gain 单调加深」改为「gain 逐位恒定（mood 不进响度面）+
   * freq 单调加深（叙事存活在音色面）」。〕
   * 〔da 调度面迁移更新：逐位断言对象 = setTargetAtTime 目标值（公式面
   * 不变）+ 120 泵步收敛推进复核（stub 建模存活面——收敛到位 ≤0.002
   * 带，与 DA2 转场判据同口径）。〕 */
  AG.Audio.updateWind(5);
  var gainBaseT = NODES[NODES.length - 1].gain.targetValue();
  var freqNode = null;
  for (var fi = NODES.length - 1; fi >= 0; fi--) {
    if (NODES[fi].kind === 'filter' && NODES[fi].type === 'bandpass') { freqNode = NODES[fi]; break; }
  }
  var freqBaseT = freqNode.frequency.targetValue();
  var baseExact = Math.abs(gainBaseT - (0.015 + 0.5 * 0.05)) < 1e-9
    && Math.abs(freqBaseT - (320 + 0.5 * 780)) < 1e-9;
  settleWindIdentity();
  var gainSettled = Math.abs(NODES[NODES.length - 1].gain.value - gainBaseT) <= 0.002;
  AG.Audio.updateWind(5, 0.5);
  var g05 = NODES[NODES.length - 1].gain.targetValue(), f05 = freqNode.frequency.targetValue();
  AG.Audio.updateWind(5, 1);
  var g1 = NODES[NODES.length - 1].gain.targetValue(), f1 = freqNode.frequency.targetValue();
  AG.Audio.updateWind(5); /* 还原缺省 */
  check('B5 风声情绪参数（响度纪律·目标面）：缺省不传 mood 与基线逐位（gain ' + gainBaseT + ' / freq ' + freqBaseT
    + '）；收敛推进复核（120 泵步后即时值进 0.002 带=' + gainSettled + '）；mood 0.5→1 目标增益逐位恒定'
    + '（张力不进响度面：' + g05.toFixed(4) + '==' + g1.toFixed(4) + '==' + gainBaseT + '）、目标 freq 单调加深'
    + '（叙事存活在音色面：' + f05.toFixed(1) + '<' + f1.toFixed(1) + '）',
    baseExact && gainSettled && g05 === g1 && Math.abs(g05 - gainBaseT) < 1e-9 && f05 < f1);

  /* B6 告急音 / 高光音分层 */
  var mark = NODES.length;
  AG.Audio.desperate();
  var despStarts = oscStarts(mark);
  var despOk = despStarts.length === 2 && despStarts.every(function (f) { return f < 200; });
  mark = NODES.length;
  AG.Audio.killHighlight();
  var hlStarts = oscStarts(mark);
  var hlMono = true;
  for (var hi = 1; hi < hlStarts.length; hi++) if (hlStarts[hi] <= hlStarts[hi - 1]) hlMono = false;
  var hlDerived = hlStarts.length >= 4
    && near(hlStarts[0], AG.Audio.MOTIF[0] * 2, 0.01)
    && near(hlStarts[1], AG.Audio.MOTIF[2] * 2, 0.01)
    && near(hlStarts[2], AG.Audio.MOTIF[3] * 2, 0.01)
    && near(hlStarts[3], AG.Audio.MOTIF[4] * 2, 0.01);
  /* 与命中四级频率面（700/900/1120/1380）互异 */
  var hitFreqs = [700, 900, 1120, 1380];
  var disjoint = despStarts.concat(hlStarts).every(function (f) {
    return !hitFreqs.some(function (h) { return near(f, h, 0.01); });
  });
  check('B6 告急/高光音分层：告急双音 <200Hz（' + despStarts.map(function (f) { return f; }).join('/')
    + '）；高光 ' + hlStarts.length + ' 音上行琶音=动机前四音×2（' + hlStarts.map(function (f) {
      return f.toFixed(1);
    }).join('/') + '）；与命中四级频率面互异（=' + disjoint + '）',
    despOk && hlMono && hlDerived && disjoint);

  /* B7 风声情绪参数 game 侧接线（真实对局差分——B5 直调面不承载
   * game.update → updateWind 第二参的传导：接线切断后游戏内风声情绪
   * 参数恒 0（张力混音的风声半边整体死亡）而全部直调锚绿沉默）。
   * 〔d1 响度纪律修订：增益面 mood 分量移除（gain = 0.015 + strength×
   * 0.05 与张力无关），mood 传导面只在频率——残血局断言 freq = 同风
   * 基线 + windMood(tension)×140 分量（tension=battleTension(0.2,1,残血)
   * =0.92），gain 与满血局逐位同值；满血对称局（tension 0.4）freq 分量
   * 较小。两局差分钉住「张力升高 → 频率加深、增益不动」的真实传导
   * （amb 节点是跨局共享单例——数值在泵步后立即快照）。〕
   * 〔da 调度面迁移更新：断言对象 = setTargetAtTime 目标值（写入面公式
   * 逐位——4 泵步的即时值尚在收敛路径 ~12.5% 处，逐位判据本体在目标
   * 面）+ 收敛启动面（泵步后即时值 >0 且 < 目标——写入生效且沿 τ 路径
   * 推进的存活面）。〕
   * amb 定位：updateWind 创建的 bandpass 滤波节点全 NODES 唯一，其后一位
   * 即 amb 增益节点（创建序 src→filter→gain）。 */
  function ambNodes() {
    for (var i = NODES.length - 1; i >= 0; i--) {
      if (NODES[i].kind === 'filter' && NODES[i].type === 'bandpass') {
        return { filter: NODES[i], gain: NODES[i + 1] };
      }
    }
    return null;
  }
  var strength = Math.min(1, Math.abs(5) / 10);
  AG.Game.startGame(false);
  var gb = AG.Game.game;
  gb.wind = 5;
  gb.tanks[0].hp = 20; /* 玩家残血 → 张力 0.92 → 频率面 mood 大分量在场 */
  for (var b7 = 0; b7 < 4; b7++) { gb.wind = 5; capturedTick(1 / 60); }
  var ambLow = ambNodes();
  var tLow = AG.Audio.tension();
  var mLow = AG.Audio.windMood(tLow);
  var gainLowSnap = ambLow ? ambLow.gain.gain.targetValue() : -1;
  var freqLowSnap = ambLow ? ambLow.filter.frequency.targetValue() : -1;
  var gainLowPath = ambLow ? ambLow.gain.gain.value : -1;
  var gainLowExp = 0.015 + strength * 0.05;
  var freqLowExp = 320 + strength * 780 + mLow * 140;
  var lowOk7 = !!ambLow && tLow > 0.9 /* battleTension(0.2,1,残血)=0.92 */
    && Math.abs(gainLowSnap - gainLowExp) < 1e-9
    && Math.abs(freqLowSnap - freqLowExp) < 1e-9
    && gainLowPath > 0 && gainLowPath < gainLowExp; /* 收敛启动面 */
  AG.Game.startGame(false);
  var gb2 = AG.Game.game;
  gb2.wind = 5; /* 满血对称局：tension=battleTension(1,1)=0.4 → 较小频率分量 */
  for (var b7b = 0; b7b < 4; b7b++) { gb2.wind = 5; capturedTick(1 / 60); }
  var ambBase = ambNodes();
  var tBase = AG.Audio.tension();
  var mBase = AG.Audio.windMood(tBase);
  var gainBaseSnap = ambBase ? ambBase.gain.gain.targetValue() : -1;
  var freqBaseSnap = ambBase ? ambBase.filter.frequency.targetValue() : -1;
  var gainBaseExp = 0.015 + strength * 0.05;
  var freqBaseExp = 320 + strength * 780 + mBase * 140;
  var baseOk7 = !!ambBase && tBase > 0 && tBase < 0.5
    && Math.abs(gainBaseSnap - gainBaseExp) < 1e-9
    && Math.abs(freqBaseSnap - freqBaseExp) < 1e-9;
  check('B7 风声情绪参数 game 侧接线（真实局差分·响度纪律·目标面）：残血局泵步后 amb 写入目标 = 同风增益基线（'
    + gainLowSnap.toFixed(4) + '≈' + gainLowExp.toFixed(4) + '，与张力无关；即时值 ' + gainLowPath.toFixed(4)
    + ' 在收敛路径 0<值<目标）+ windMood('
    + tLow.toFixed(2) + ')×140 频率分量（freq ' + freqLowSnap.toFixed(1) + '≈' + freqLowExp.toFixed(1)
    + '）=' + lowOk7 + '；满血对称局（张力 ' + tBase.toFixed(2) + '）= 较小频率分量（gain '
    + gainBaseSnap.toFixed(4) + ' 同值 / freq ' + freqBaseSnap.toFixed(1) + '≈' + freqBaseExp.toFixed(1)
    + '）=' + baseOk7 + '——game.update 传导断开即红（两局频率同落 m=0 基线）', lowOk7 && baseOk7);
})();

/* —— S 组：静音面（一键全关） —— */
(function () {
  AG.Audio.setMuted(true);
  var mark = NODES.length;
  for (var i = 0; i < 240; i++) AG.Audio.tickMusic('play', 1 / 60);
  AG.Audio.tickMusic('menu', 1 / 60);
  AG.Audio.victory();
  AG.Audio.defeat();
  AG.Audio.blip(220);
  AG.Audio.desperate();
  AG.Audio.killHighlight();
  var silentOk = NODES.length === mark;
  AG.Audio.setMuted(false);
  mark = NODES.length;
  AG.Audio.victory();
  var resumedOk = NODES.length > mark;
  check('S1 静音后 BGM/胜败/blip/告急/高光 全部零节点创建（=' + silentOk + '），取消静音恢复（='
    + resumedOk + '）', silentOk && resumedOk);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
