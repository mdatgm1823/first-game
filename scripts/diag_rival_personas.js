/* 对手人格系统的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document + 记录型 stub AudioContext + stub localStorage，
 * 加载全部产品模块（含 rivals.js），断言：
 *   P 组（人格盘点面——AC1「≥3 可选 + 缺省中立；三类字段齐备；命名纪律表」）：
 *     P1 人格表 ≥3 可选 + 中立缺省（中立不在可选表中）；
 *     P2 中立 = 零偏移零台词（personaOf(null)→null、blipFreqOf→null、
 *        activePersona 缺省 neutral）；
 *     P3 每可选人格三类字段齐备：身份（军衔×代号+自述）/ 行为偏移
 *        （weaponMul 或 itemUse + blipRatio）/ 事件台词表（7 类目每类 ≥3 条）；
 *     P4 命名纪律表在模块注释与设计档案在案（军衔×代号表两处可机械核对）。
 *   O 组（难度×人格正交面——AC2）：
 *     O1 同难度不同人格：同条件同随机流下弹种分布两两互异且异于中立；
 *     O2 同人格跨难度：精度恒由难度决定（DIFFICULTIES 三档逐字快照 +
 *        误差散布随难度分级、同难度跨人格误差散布不变）；
 *     O3 道具倾向确定性可区分（ember 无 / frost 盾 / tomb 修，阈值互异）。
 *   N 组（中立路径面——AC3）：
 *     N1 plan 第 5 参缺省 vs 显式 neutral：同随机流输出逐位一致；
 *     N2 plan 缺省（3 参历史调用面）vs 第 5 参缺省：逐位一致；
 *     N3 demo/two 恒中立（activePersona 恒 neutral + 真实局全程零台词）；
 *     N4 缺省 pve 局（未选人格）泵帧全程零 radio 横幅（非触发时刻零台词）。
 *   T 组（台词/blip 面——AC4）：
 *     T1 台词选择确定性：同事件序同台词序 + 选择过程零 Math.random 调用；
 *     T2 事件触发器接线（真实局）：开局问候 + AI 残血告急经固定步长逻辑步
 *        触发、台词文本 ∈ 人格类目表；
 *     T3 横幅驻留挂固定步长时钟逻辑步（rAF 零参与：泵步推进 t、走完自熄）；
 *     T4 blip 音高派生自 MOTIF 材料且人格间可区分（频率 = 基频×移调比、
 *        两两互异；speak 触发的 osc 起振频率与人格 blipFreq 一致）；
 *     T5 静音下台词文本面照常（blip 零节点）；
 *     T5b 音频故障负路径：blip 运行时抛异常不外抛进结算路径（speak 返回
 *        文本、radio 在场、零节点增量——try/catch 防线在位，AC4 异常半边）；
 *     T6 radio 横幅渲染管线连接点（真实 render 差分）：radio 在场帧主 ctx
 *        文本记录出现 y=182 的「◉ 」前缀绘制且参数含当前台词文本、熄灭帧
 *        同位零记录——绘制块从渲染路径移除即红（状态面锚不承载绘制连接点）。
 *   M 组（模式面——AC7）：
 *     M1 菜单人格选择器在位 + buttonClick 循环 + 持久化同步；
 *     M2 pve 局 updateAI 实际传给 plan 的第 5 参 = 所选人格（接线锚）；
 *     M3 demo 局（persona 强设 ember）实际传参恒 neutral（零扰动）；
 *     M4 HUD 名面：人格局 AI 名 = 军衔 · 代号，中立局名逐字不变。
 * 用法: node scripts/diag_rival_personas.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

/* —— 主画布 ctx（记录型）：fillText/strokeText 全参记录（text/x/y）——
 * T6 渲染管线差分锚的承载面（radio 横幅绘制块的连接点捕获得靠它） */
var MAIN_OPS = [];
function makeMainCtx() {
  MAIN_OPS = [];
  return new Proxy({}, {
    get: function (t, k) {
      if (k === '__ops') return MAIN_OPS;
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return { addColorStop: function () {} }; };
      }
      if (k === 'canvas') return { width: 1280, height: 800 };
      return function () {
        if (k === 'fillText' || k === 'strokeText') {
          MAIN_OPS.push({ op: k, text: String(arguments[0]), x: arguments[1], y: arguments[2] });
        }
      };
    },
    set: function () { return true; }
  });
}
var mainCtx = makeMainCtx();

/* —— 像素层离屏 ctx（数据型）：render 全管线在 node stub 下可跑通的
 * 最小数据面（getImageData/putImageData 真缓冲，绘制记录面本锚不用） —— */
function makePixelCtx() {
  var vbuf = new Uint8ClampedArray(320 * 200 * 4);
  return new Proxy({}, {
    get: function (t, k) {
      if (k === 'getImageData') {
        return function (x, y, w, h) { return { data: vbuf, width: w, height: h }; };
      }
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return { addColorStop: function () {} }; };
      }
      if (k === 'canvas') return { width: 320, height: 200 };
      return function () {};
    },
    set: function () { return true; }
  });
}
/* 通用离屏 no-op ctx（sky/glow/vignette/terrain cache 等非像素缓冲离屏面） */
var noopCtx = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
      return function () { return { addColorStop: function () {} }; };
    }
    if (k === 'canvas') return { width: 1280, height: 800 };
    return function () {};
  },
  set: function () { return true; }
});

var capturedTick = null;
global.window = global;
global.location = { search: '' };
global.requestAnimationFrame = function () {}; /* rAF 空转：一切逻辑步只能来自 capturedTick */
global.setInterval = function (cb) { capturedTick = cb; return 0; };
global.addEventListener = function () {};
var STORE = {};
global.document = {
  getElementById: function () {
    return {
      width: 1280, height: 800,
      getContext: function () { return mainCtx; },
      addEventListener: function () {},
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 800 }; }
    };
  },
  createElement: function (tag) {
    var c = { width: 0, height: 0, _ctx: null, getContext: function () { return this._ctx || noopCtx; } };
    if (String(tag).toLowerCase() === 'canvas') {
      var self = c;
      Object.defineProperty(c, 'width', {
        get: function () { return c._w || 0; },
        set: function (v) {
          c._w = v;
          if (v === 320) self._ctx = makePixelCtx(); /* 像素世界层离屏缓冲 */
        }
      });
    }
    return c;
  }
};
global.localStorage = {
  getItem: function (k) { return STORE[k] !== undefined ? STORE[k] : null; },
  setItem: function (k, v) { STORE[k] = String(v); },
  removeItem: function (k) { delete STORE[k]; }
};

/* —— 记录型 stub AudioContext（blip 音高记录面） —— */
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

/* 确定性随机流（LCG）：偏移对照要求同流可比——用后须还原原生 Math.random */
var nativeRandom = Math.random;
function stubRandom(seed) {
  var s = seed >>> 0;
  Math.random = function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function restoreRandom() { Math.random = nativeRandom; }

/* —— P 组：人格盘点面 —— */
(function () {
  var R = AG.Rivals;
  var nOpt = R.PERSONA_ORDER.length;
  var uniq = {};
  for (var u = 0; u < nOpt; u++) uniq[R.PERSONA_ORDER[u]] = 1;
  var distinct = nOpt >= 3 && Object.keys(uniq).length === nOpt
    && R.PERSONA_ORDER.every(function (id) { return !!R.PERSONAS[id]; });
  check('P1 人格表 ≥3 个可选人格（' + R.PERSONA_ORDER.join('/') + '）且缺省中立不在可选表中（'
    + 'neutral=' + (R.PERSONAS[R.NEUTRAL_ID] ? '在表' : '不在表') + '）',
    distinct && R.NEUTRAL_ID === 'neutral' && !R.PERSONAS[R.NEUTRAL_ID]);

  var neutralZero = R.personaOf('neutral') === null && R.personaOf(undefined) === null
    && R.personaOf('no-such-id') === null
    && R.blipFreqOf('neutral') === null
    && R.weaponMulOf('neutral') === null
    && R.activePersona({ mode: 'pve', persona: undefined }) === 'neutral';
  check('P2 缺省中立 = 零偏移零台词（personaOf(缺省/中立/未知)→null、blip/weaponMul→null、'
    + 'pve 未选 → activePersona=neutral）', neutralZero);

  var CATS = R.RADIO_CATEGORIES;
  var shapeOk = true, detail = [];
  R.PERSONA_ORDER.forEach(function (id) {
    var p = R.PERSONAS[id];
    var identity = typeof p.rank === 'string' && p.rank.length > 0
      && typeof p.code === 'string' && p.code.length > 0
      && typeof p.motto === 'string' && p.motto.length > 0;
    var offset = typeof p.blipRatio === 'number' && p.blipRatio > 0
      && ((p.weaponMul && Object.keys(p.weaponMul).length > 0) || !!p.itemUse);
    var linesOk = CATS.every(function (c) {
      return Array.isArray(p.lines[c]) && p.lines[c].length >= 3
        && p.lines[c].every(function (s) { return typeof s === 'string' && s.length > 0; });
    });
    if (!(identity && offset && linesOk)) shapeOk = false;
    detail.push(id + '[身份=' + (identity ? 'ok' : 'bad') + ' 偏移=' + (offset ? 'ok' : 'bad')
      + ' 台词7类×≥3=' + (linesOk ? 'ok' : 'bad') + ']');
  });
  check('P3 每可选人格三类字段齐备（身份=军衔×代号+自述 / 行为偏移=blipRatio+weaponMul|itemUse / '
    + '台词表 7 类目每类 ≥3 条）' + detail.join(' '), shapeOk);

  /* 命名纪律表两处在案：模块头注释（军衔×代号全名）+ 设计档案（纪律节+代号） */
  var src = fs.readFileSync(path.join(SRC, 'rivals.js'), 'utf8');
  var doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'design', 'artillery-4-audio-narrative.md'), 'utf8');
  var inModule = src.indexOf('命名纪律表') >= 0 && R.PERSONA_ORDER.every(function (id) {
    var p = R.PERSONAS[id];
    return src.indexOf(p.rank + ' · ' + p.code) >= 0;
  });
  var inDoc = doc.indexOf('命名纪律') >= 0 && R.PERSONA_ORDER.every(function (id) {
    return doc.indexOf(R.PERSONAS[id].code) >= 0;
  }) && doc.indexOf('上尉') >= 0 && doc.indexOf('军衔') >= 0;
  check('P4 军衔×代号命名纪律表在案：模块注释=' + (inModule ? 'ok' : 'bad')
    + ' / 设计档案（§四.③ 纪律节+人格代号）=' + (inDoc ? 'ok' : 'bad'), inModule && inDoc);
})();

/* —— O 组：难度×人格正交面 —— */
/* 固定离线局面（同条件解算）：地形/站位/风/回合全部固定，仅人格/难度变化 */
function fixedGame() {
  var terrain = AG.Terrain.generate([150, 1130]);
  function mkTank(idx, x, facing) {
    var t = { idx: idx, x: x, y: 0, facing: facing, hp: 100, maxHp: 100, angle: 45, power: 55,
      weaponIdx: 0, ammo: {}, items: {}, shield: 0, dead: false, flash: 0, barrel: { angle: 45, power: 55 } };
    AG.Entities.resetAmmo(t);
    AG.Entities.resetItems(t);
    t.y = terrain.groundY(t.x);
    return t;
  }
  return { terrain: terrain, tanks: [mkTank(0, 180, 1), mkTank(1, 1100, -1)], wind: 3, round: 2 };
}

function weaponHistogram(persona, diff, runs) {
  var hist = {};
  for (var i = 0; i < runs; i++) {
    stubRandom(1234 + i);
    var g = fixedGame();
    var plan = AG.AI.plan(g, g.tanks[1], g.tanks[0], diff, persona);
    hist[plan.weaponIdx] = (hist[plan.weaponIdx] || 0) + 1;
  }
  restoreRandom();
  return hist;
}
function histKey(h) {
  return Object.keys(h).sort().map(function (k) { return k + ':' + h[k]; }).join(',');
}

(function () {
  var RUNS = 300;
  var neutral = weaponHistogram(undefined, 'veteran', RUNS);
  var ember = weaponHistogram('ember', 'veteran', RUNS);
  var frost = weaponHistogram('frost', 'veteran', RUNS);
  var tomb = weaponHistogram('tomb', 'veteran', RUNS);
  var ember2 = weaponHistogram('ember', 'veteran', RUNS);
  var detOk = histKey(ember) === histKey(ember2);
  var all = [neutral, ember, frost, tomb].map(histKey);
  var histUniq = {};
  for (var hu = 0; hu < all.length; hu++) histUniq[all[hu]] = 1;
  var pairwise = Object.keys(histUniq).length === 4;
  check('O1 同难度不同人格：同条件弹种分布两两互异且异于中立（确定性可复现=' + detOk + '）——'
    + '中立[' + all[0] + '] 烬桥[' + all[1] + '] 霜刃[' + all[2] + '] 静墓[' + all[3] + ']',
    pairwise && detOk);

  /* 精度层：DIFFICULTIES 三档逐字快照（人格不触碰精度层的参数面前提） */
  var SNAP = {
    rookie: { name: '新兵', errALo: 2.0, errAHi: 4.8, capA: 3.0, roundA: 0.16,
      errPLo: 3.0, errPHi: 7.0, capP: 3.5, roundP: 0.12,
      missP: 0.25, critP: 0.03, missMulA: 2.2, missMulP: 2.0, critMulA: 0.5, critMulP: 0.55 },
    veteran: { name: '老兵', errALo: 0.8, errAHi: 2.6, capA: 1.8, roundA: 0.1,
      errPLo: 1.5, errPHi: 4.5, capP: 2.5, roundP: 0.08,
      missP: 0.12, critP: 0.1, missMulA: 2.1, missMulP: 2.0, critMulA: 0.45, critMulP: 0.5 },
    elite: { name: '精英', errALo: 0.2, errAHi: 0.9, capA: 0.7, roundA: 0.04,
      errPLo: 0.4, errPHi: 1.8, capP: 1.0, roundP: 0.03,
      missP: 0.04, critP: 0.18, missMulA: 1.8, missMulP: 1.7, critMulA: 0.5, critMulP: 0.5 }
  };
  var snapOk = true;
  ['rookie', 'veteran', 'elite'].forEach(function (k) {
    var d = AG.AI.DIFFICULTIES[k];
    Object.keys(SNAP[k]).forEach(function (f) {
      if (d[f] !== SNAP[k][f]) { snapOk = false; console.log('    快照漂移: ' + k + '.' + f); }
    });
  });
  var orderOk = AG.AI.DIFFICULTY_ORDER.length === 3
    && AG.AI.DIFFICULTY_ORDER[0] === 'rookie' && AG.AI.DIFFICULTY_ORDER[1] === 'veteran'
    && AG.AI.DIFFICULTY_ORDER[2] === 'elite';
  check('O2a 难度三档参数逐字快照一致（误差注入/失手率/暴击率 15 字段×3 档 + 档序）',
    snapOk && orderOk);

  /* 受控局面：清零全部限量弹种 → pickWeapon 确定性回退标准弹（solve 基准
   * 唯一、人格弹种偏移被中和）→ plan 输出差异全部来自误差注入——
   * 精度层唯一来源 = 难度参数（人格不触碰）可干净分级。 */
  var STD_TERRAIN = null;
  function stdGame() {
    if (!STD_TERRAIN) STD_TERRAIN = AG.Terrain.generate([150, 1130]); /* 单一固定地形：solve 基准恒定 */
    var terrain = STD_TERRAIN;
    function mkTank(idx, x, facing) {
      var t = { idx: idx, x: x, y: 0, facing: facing, hp: 100, maxHp: 100, angle: 45, power: 55,
        weaponIdx: 0, ammo: {}, items: {}, shield: 0, dead: false, flash: 0, barrel: { angle: 45, power: 55 } };
      AG.Entities.resetAmmo(t);
      AG.Entities.resetItems(t);
      t.y = terrain.groundY(t.x);
      return t;
    }
    var t1 = mkTank(1, 1100, -1);
    for (var i = 1; i < AG.Weapons.count(); i++) t1.ammo[AG.Weapons.get(i).id] = 0;
    t1.items['repair'] = 0;
    t1.items['shield'] = 0;
    return { terrain: terrain, tanks: [mkTank(0, 180, 1), t1], wind: 3, round: 2 };
  }
  function angleSpread(persona, diff) {
    var arr = [];
    for (var i = 0; i < 160; i++) {
      stubRandom(9999 + i);
      var g = stdGame();
      var plan = AG.AI.plan(g, g.tanks[1], g.tanks[0], diff, persona);
      arr.push(plan.angle);
      if (plan.weaponIdx !== 0) { restoreRandom(); return -1; } /* 受控面自检 */
    }
    restoreRandom();
    var mean = arr.reduce(function (a, b) { return a + b; }, 0) / arr.length;
    return Math.sqrt(arr.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / arr.length);
  }
  var sRookie = angleSpread('frost', 'rookie');
  var sVeteran = angleSpread('frost', 'veteran');
  var sElite = angleSpread('frost', 'elite');
  /* 同难度跨人格：精度散布逐位一致（误差注入参数唯一来源 = 难度） */
  var spreadNeutral = angleSpread(undefined, 'veteran');
  var spreadEmber = angleSpread('ember', 'veteran');
  var spreadFrost = angleSpread('frost', 'veteran');
  var spreadTomb = angleSpread('tomb', 'veteran');
  check('O2b 同人格跨难度精度恒由难度决定（霜刃散布 新兵 ' + sRookie.toFixed(2) + ' > 老兵 '
    + sVeteran.toFixed(2) + ' > 精英 ' + sElite.toFixed(2) + '）；同难度跨人格散布逐位一致（'
    + spreadNeutral.toFixed(3) + ' / ' + spreadEmber.toFixed(3) + ' / ' + spreadFrost.toFixed(3)
    + ' / ' + spreadTomb.toFixed(3) + '）',
    sRookie > sVeteran && sVeteran > sElite
      && spreadNeutral === spreadEmber && spreadNeutral === spreadFrost
      && spreadNeutral === spreadTomb);

  /* 道具倾向确定性可区分：ember 无 / frost 盾(≤0.6) / tomb 修(≤0.35) */
  function itemAt(id, hpRatio, used) {
    var g = fixedGame();
    g.rivalItemUsed = [false, used];
    g.tanks[1].hp = g.tanks[1].maxHp * hpRatio;
    return AG.AI.plan(g, g.tanks[1], g.tanks[0], 'veteran', id).itemChoice;
  }
  var emberNone = itemAt('ember', 0.1, false);
  var frostShield = itemAt('frost', 0.5, false);
  var frostHealthy = itemAt('frost', 0.9, false);
  var frostUsed = itemAt('frost', 0.5, true);
  var tombRepair = itemAt('tomb', 0.3, false);
  var tombHigher = itemAt('tomb', 0.4, false);
  check('O3 道具倾向可区分且确定：烬桥恒无倾向（' + emberNone + '）；霜刃 ≤0.6 上盾（0.5→'
    + frostShield + '、0.9→' + frostHealthy + '、已用→' + frostUsed + '）；静墓 ≤0.35 修复（0.3→'
    + tombRepair + '、0.4→' + tombHigher + '）',
    emberNone === null && frostShield === 1 && frostHealthy === null && frostUsed === null
      && tombRepair === 0 && tombHigher === null);
})();

/* —— N 组：中立路径面 —— */
(function () {
  /* N1/N2：同随机流下 plan 输出逐位一致（缺省 vs neutral vs 历史三参调用） */
  function runOnce(mode) {
    stubRandom(777);
    var g = fixedGame();
    var plan = mode === 'three'
      ? AG.AI.plan(g, g.tanks[1], g.tanks[0])
      : (mode === 'neutral' ? AG.AI.plan(g, g.tanks[1], g.tanks[0], 'veteran', 'neutral')
        : AG.AI.plan(g, g.tanks[1], g.tanks[0], 'veteran'));
    restoreRandom();
    return JSON.stringify([plan.weaponIdx, plan.angle, plan.power, plan.thinkTime, plan.aimTime, plan.itemChoice]);
  }
  var def = runOnce('default'), neu = runOnce('neutral'), three = runOnce('three');
  check('N1 中立路径 plan 输出逐位一致：缺省=' + def + ' =显式neutral=' + neu
    + ' =历史三参调用=' + three, def === neu && def === three);

  /* N3：demo/two 恒中立（persona 强设不注入） */
  var demoOk = AG.Rivals.activePersona({ mode: 'demo', persona: 'ember' }) === 'neutral'
    && AG.Rivals.activePersona({ mode: 'two', persona: 'ember' }) === 'neutral'
    && AG.Rivals.activePersona({ mode: 'pve', persona: 'ember' }) === 'ember'
    && AG.Rivals.activePersona({ mode: 'timed', persona: 'frost' }) === 'frost'
    && AG.Rivals.activePersona({ mode: 'wild', persona: 'tomb' }) === 'tomb';
  check('N3 activePersona 模式语义：pve/timed/wild 随所选、demo/two 恒 neutral'
    + '（强设 ember 的 demo→' + AG.Rivals.activePersona({ mode: 'demo', persona: 'ember' }) + '）', demoOk);

  /* N4：真实局零台词——缺省 pve 局与 demo 局泵帧全程 radio 恒 null */
  AG.Game.startGame(false);
  var g = AG.Game.game;
  var leaked = false;
  for (var i = 0; i < 3600; i++) {
    capturedTick(1 / 60);
    if (g.radio) leaked = true;
    if (g.state === 'gameover' && g.demoRestartTimer > 0 && !g.demo) break;
  }
  var pveOk = !leaked;
  AG.Game.startGame(true);
  var gd = AG.Game.game;
  gd.persona = 'ember'; /* 强设也不注入 demo */
  var leakedDemo = false;
  for (var j = 0; j < 2400; j++) {
    capturedTick(1 / 60);
    if (gd.radio) leakedDemo = true;
  }
  check('N4 中立路径真实局零台词横幅：缺省 pve 泵帧 3600 步 radio 恒 null（=' + !leaked
    + '）；demo 局强设 ember 泵帧 2400 步同样恒 null（=' + !leakedDemo + '——恒中立）',
    pveOk && !leakedDemo);
})();

/* —— T 组：台词/blip 面 —— */
(function () {
  /* T1：确定性选择（同事件序=各自从局首计数 → 同台词序）+ 零随机依赖 */
  function freshRivalGame() { return { mode: 'pve', persona: 'ember' }; }
  var g = freshRivalGame();
  var seq1 = [];
  for (var i = 0; i < 7; i++) seq1.push(AG.Rivals.speak(g, 'hit'));
  var seq2 = [];
  var g2 = freshRivalGame();
  for (var j = 0; j < 7; j++) seq2.push(AG.Rivals.speak(g2, 'hit'));
  var detOk = JSON.stringify(seq1) === JSON.stringify(seq2) && seq1[0] !== seq1[1];
  var rndCalls = 0;
  var origRnd = Math.random;
  Math.random = function () { rndCalls++; return 0.5; };
  AG.Rivals.speak(g, 'taunt');
  Math.random = origRnd;
  check('T1 台词确定性：同事件序同台词序（' + seq1.length + ' 发两次序列全等=' + detOk
    + '、循环取模轮转首尾不同=' + (seq1[0] !== seq1[1]) + '）；选择过程 Math.random 调用 '
    + rndCalls + ' 次（=0 禁随机驱动）', detOk && rndCalls === 0);

  /* T2：真实局触发器接线——开局问候（startGame 即触发）+ AI 残血告急（逻辑步检测） */
  AG.Audio.ensure(); /* 模拟手势：blip 记录面需要 ctx */
  AG.Game.startGame(false);
  var gp = AG.Game.game;
  gp.persona = 'frost';
  AG.Game.startGame(false); /* 所选人格随开局生效：问候 ∈ frost greet */
  var gp2 = AG.Game.game;
  var greetOk = !!gp2.radio && AG.Rivals.PERSONAS.frost.lines.greet.indexOf(gp2.radio.text) >= 0;
  gp2.persona = 'ember';
  AG.Game.startGame(false); /* 人格改 ember 再开局：问候换人格 */
  var gp2 = AG.Game.game;
  var greetOk2 = !!gp2.radio && AG.Rivals.PERSONAS.ember.lines.greet.indexOf(gp2.radio.text) >= 0;
  gp2.radio = null;
  gp2.tanks[1].hp = 20; /* AI 残血（20%）→ 下一逻辑步告急台词 */
  var pumped = 0;
  while (!gp2.radio && pumped < 10) { capturedTick(1 / 60); pumped++; }
  var desperateOk = !!gp2.radio
    && AG.Rivals.PERSONAS.ember.lines.desperate.indexOf(gp2.radio.text) >= 0;
  check('T2 真实局触发器接线：开局问候 ∈ 霜刃 greet（=' + greetOk + '）与 烬桥 greet（=' + greetOk2
    + '）；AI 残血 20% 泵 ' + pumped + ' 逻辑步 → 告急台词 ∈ ember desperate（=' + desperateOk + '）',
    greetOk && greetOk2 && desperateOk);

  /* T3：横幅驻留挂固定步长时钟逻辑步（rAF 空转——t 只能由泵步推进） */
  var radio = gp2.radio;
  var t0 = radio.t;
  capturedTick(1 / 60);
  var stepAdvanced = gp2.radio && gp2.radio.t === t0 + 1 / 60;
  var untilNull = 0;
  while (gp2.radio && untilNull < 300) { capturedTick(1 / 60); untilNull++; }
  var expiredOk = gp2.radio === null && untilNull <= Math.ceil(AG.Rivals.RADIO_DUR) * 60 + 2;
  check('T3 横幅驻留由逻辑步推进：泵 1 步 t 恰 +1/60（=' + stepAdvanced
    + '）；泵 ' + untilNull + ' 步走完驻留窗自熄 radio=null（=' + expiredOk + '）',
    stepAdvanced && expiredOk);

  /* T4：blip 音高派生自 MOTIF 且人格可区分（osc 起振频率与 blipFreq 一致） */
  var base = AG.Audio.MOTIF[0];
  var freqs = ['ember', 'frost', 'tomb'].map(function (id) { return AG.Rivals.blipFreqOf(id); });
  var freqUniq = {};
  for (var fu = 0; fu < freqs.length; fu++) freqUniq[freqs[fu]] = 1;
  var distinct = Object.keys(freqUniq).length === 3;
  var derived = freqs.every(function (f, i) {
    var ratio = AG.Rivals.PERSONAS[AG.Rivals.PERSONA_ORDER[i]].blipRatio;
    return Math.abs(f - base * ratio) < 1e-6 && Math.abs(f / base - ratio) < 1e-6;
  });
  var mark = NODES.length;
  AG.Rivals.speak(gp2, 'miss');
  var blipOscs = NODES.slice(mark).filter(function (n) { return n.kind === 'osc'; });
  var firstF = blipOscs.length > 0 ? blipOscs[0].frequency.events[0].v : -1;
  var emberFreq = AG.Rivals.blipFreqOf('ember');
  check('T4 blip 派生自 MOTIF（基频 ' + base + ' × 移调比）：三人格频率 [' + freqs.map(function (f) {
    return f.toFixed(2);
  }).join(', ') + '] 两两互异=' + distinct + '；speak 触发 osc 起振 ' + firstF.toFixed(2)
    + ' = ember blipFreq（=' + (Math.abs(firstF - emberFreq) < 1e-6) + '）',
    distinct && derived && Math.abs(firstF - emberFreq) < 1e-6);

  /* T5：静音下台词文本面照常（blip 零节点） */
  AG.Audio.setMuted(true);
  var mark2 = NODES.length;
  var text = AG.Rivals.speak(gp2, 'crit');
  var silentOk = NODES.length === mark2 && !!gp2.radio && gp2.radio.text === text
    && AG.Rivals.PERSONAS.ember.lines.crit.indexOf(text) >= 0;
  AG.Audio.setMuted(false);
  check('T5 静音不影响台词文本面：静音下 speak 返回「' + text.slice(0, 10) + '…」且 radio 在场（='
    + silentOk + '）、零音频节点（一键全关）', silentOk);

  /* T5b：音频故障负路径（AC4 异常半边）——blip 运行时抛异常（异常实现
   * 形态注入）不得把异常抛进结算路径：speak 返回文本、radio 在场、零
   * 节点增量（speak 内 try/catch 防线在位——防线拆除即红）。 */
  var origBlip = AG.Audio.blip;
  AG.Audio.blip = function () { throw new Error('audio fault (anchor-injected)'); };
  var markF = NODES.length;
  var faultThrew = null;
  var faultText = null;
  try { faultText = AG.Rivals.speak(gp2, 'taunt'); } catch (e) { faultThrew = e; }
  var faultOk = faultThrew === null && faultText !== null && !!gp2.radio
    && gp2.radio.text === faultText
    && AG.Rivals.PERSONAS.ember.lines.taunt.indexOf(faultText) >= 0
    && NODES.length === markF;
  AG.Audio.blip = origBlip;
  check('T5b blip 抛异常负路径：speak 不外抛（=' + (faultThrew === null) + '）且返回「'
    + (faultText ? faultText.slice(0, 8) + '…' : 'none') + '」∈ ember taunt、radio 在场、零音频节点'
    + '（try/catch 防线在位）', faultOk);

  /* T6：radio 横幅渲染管线连接点（真实 render 差分——状态面锚 T1-T5 不
   * 承载 view.js 绘制块的连接点，绘制块整体移除后状态锚全绿沉默）：
   * radio 在场帧真实 render 一次 → 主画布 ctx 文本记录出现 y=182 的
   * 「◉ 」前缀 strokeText+fillText 且参数=当前台词文本；radio 熄灭帧
   * 同位零记录（差分）——绘制连接点断开即红。 */
  var renderErr = null;
  MAIN_OPS.length = 0;
  try { AG.View.render(gp2, mainCtx); } catch (e6) { renderErr = e6; }
  var onOps = MAIN_OPS.filter(function (o) {
    return (o.op === 'fillText' || o.op === 'strokeText') && o.y === 182;
  });
  var onOk = renderErr === null && !!gp2.radio && onOps.length === 2
    && onOps.every(function (o) { return o.text === '◉ ' + gp2.radio.text; })
    && onOps.some(function (o) { return o.op === 'fillText'; })
    && onOps.every(function (o) { return o.x === 640; }); /* W/2 居中 */
  gp2.radio = null;
  renderErr = null;
  MAIN_OPS.length = 0;
  try { AG.View.render(gp2, mainCtx); } catch (e6b) { renderErr = e6b; }
  var offOps = MAIN_OPS.filter(function (o) {
    return (o.op === 'fillText' || o.op === 'strokeText') && o.y === 182;
  });
  var offOk = renderErr === null && offOps.length === 0;
  check('T6 radio 横幅渲染管线连接点（真实 render 差分）：在场帧主 ctx 记录 y=182 x=640 的'
    + '「◉ 」前缀绘制〔d1 简报带重排 112→182〕（strokeText+fillText 参数=当前台词「'
    + (onOps.length > 0 ? onOps[0].text.slice(0, 8) + '…' : 'none') + '」）=' + onOk
    + '；熄灭帧同位零记录=' + offOk, onOk && offOk);
})();

/* —— R 组：真实局接线锚（触发器/道具/混音/告急音的 game 侧连接点——
 * 单元面锚无法承载的「真实对局路径在位」面；全部受控布置、确定性） —— */
(function () {
  /* 布置 helper：开局 + 等 greet 过期 + 移动坦克 + 贴地 */
  function setupRival(mode, persona) {
    AG.Game.startGame(mode);
    var g = AG.Game.game;
    g.persona = persona;
    AG.Game.startGame(mode); /* 人格随开局生效（问候+HUD 名定格） */
    var g2 = AG.Game.game;
    for (var i = 0; i < 160; i++) capturedTick(1 / 60); /* greet 驻留窗（2.2s=132 步）走完 */
    return g2;
  }
  function snap(t, terrain) {
    var gy = terrain.groundY(t.x);
    if (gy !== null) t.y = gy;
  }
  function linesOf(persona, cat) { return AG.Rivals.PERSONAS[persona].lines[cat]; }
  function inLines(text, persona, cat) {
    return linesOf(persona, cat).indexOf(text) >= 0;
  }
  /* 布置修正 helper（第 2 轮 C1/C2 处置）：db 重锚定后站台带形态=中心 yT
   * 平台+±46 lerp 斜坡——AI 瞬移点 +20px 落斜坡、与站台中心列落差可达
   * 主题起伏全幅×(20/46)（实测 34px）。落差破坏的贴脸几何按两侧场景实测
   * 分叉：R2（AI 发射）——AI solve 直击解失效、解出高弧远弹 miss（假红
   * 实测 16.7%——击杀事件链 hit/killHighlight/taunt 整体不发生）；R3（AI
   * 受击）——玩家自砸弹的爆炸域对斜坡上的 AI 擦边（落点距 AI 三维
   * ≈39.5px 落在 blast 有效域边缘）：AI 或自伤不死（AI 回合反复开火流
   * ——crit 永不触发）或死于 AI 自己回合弹的爆炸（ownerIdx=1→hit 台词
   * +concede——crit 永不触发、radio 终值=concede 红样本实测形态；
   * speakCalls=[desperate,hit,concede] 轨迹实证，300 局 2 红样本）。
   * 场景构造面列手术：x0±half 列压平到 x0 列当前高度——双坦克同高、贴脸
   * 几何对地形形态免疫（R2 低角解 muzzle 恰落玩家 hitRadius 域、高弧解
   * 落点 blast 覆盖——两族解都直击；R3 玩家爆炸域确切覆盖 AI dist=20<blast
   * →AI 死于玩家弹的爆炸结算 ownerIdx=0→crit），不依赖种子挑选（随地形
   * 生成器演化失真——T2g 旧红种子新形态恒绿判例）。真实局路径
   * （updateAI/结算/台词接线）全真实——本 helper 只手术地形数据（场景
   * 布置面，diag_bounce_weapon 合成地形先例同族）。 */
  function alignFlat(g, x0, half) {
    var gy = g.terrain.groundY(x0);
    for (var dx = -half; dx <= half; dx++) {
      g.terrain.heights[AG.Terrain.colAt(x0 + dx)] = gy;
    }
    snap(g.tanks[0], g.terrain);
    snap(g.tanks[1], g.terrain);
    return gy;
  }
  /* R1：AI 失手触发器（受控确定性布置——60/60 实证）：玩家标记 dead 置于
   * AI 面向侧屏内（classify/爆炸结算都跳过 dead 坦克）→ AI 直击解穿体而过
   * 落地爆炸（terrain、波及面全空）→ level=none → miss 台词在真实爆炸
   * 结算路径上触发；AI 清成只剩标准弹（弹种随缘会选中零伤害的重力异常弹
   * ——其展开分支无台词触发面）；AI 先手（无玩家弹干扰）+ 零风（solve 与
   * 实弹同源、注入误差不被强风放大）。 */
  var g1 = setupRival(false, 'ember');
  g1.tanks[0].hp = 0;
  g1.tanks[0].dead = true;
  g1.tanks[0].x = 600;
  snap(g1.tanks[0], g1.terrain);
  (function () {
    var t1 = g1.tanks[1];
    for (var wi = 1; wi < AG.Weapons.count(); wi++) t1.ammo[AG.Weapons.get(wi).id] = 0;
  })();
  g1.turn = 1;
  g1.ai = { stage: 'think', t: 0, plan: null };
  g1.phase = 'aim';
  var r1Ok = false;
  for (var s1i = 0; s1i < 6000 && !r1Ok; s1i++) {
    g1.wind = 0;
    capturedTick(1 / 60);
    if (g1.radio && g1.radio.t < 0.05 && inLines(g1.radio.text, 'ember', 'miss')) r1Ok = true;
  }
  var s1 = s1i;
  check('R1 AI 失手触发器接线（真实局）：死玩家布置 → AI 弹穿体落地爆（level=none）'
    + '→ 泵 ' + s1 + ' 步后 radio ∈ ember miss（「' + (g1.radio ? g1.radio.text.slice(0, 8) + '…' : 'none')
    + '」=' + r1Ok + '）', r1Ok);

  /* R2：AI 击杀 → hit 台词 + 胜负面 taunt（elite 精度层贴脸布置+列手术同高
   * （C1 处置——误差全域落点都在 blast 覆盖内的前提=双坦克同高）→ 玩家
   * hp1 必死 → level=kill → hit；1.5s 后 gameover → taunt 接线） */
  var g2 = setupRival(false, 'ember');
  g2.difficulty = 'elite';
  g2.tanks[1].x = g2.tanks[0].x + 20; /* AI 贴脸 dist=20：直击 0.15s 即达、无地形可挡 */
  alignFlat(g2, g2.tanks[0].x, 60); /* 双坦克 ±60 列同高——贴脸几何对形态免疫（C1 处置） */
  g2.tanks[0].hp = 1;
  (function () {
    var t1 = g2.tanks[1];
    for (var wi = 1; wi < AG.Weapons.count(); wi++) t1.ammo[AG.Weapons.get(wi).id] = 0;
  })();
  /* 受控 AI 先手（beginTurn 的 AI 初始化面——无 P1 交回合弹干扰）+ 零风
   * （solve 与实弹同源：贴脸直击误差全域都在 blast 覆盖内 → hp1 必死） */
  g2.turn = 1;
  g2.ai = { stage: 'think', t: 0, plan: null };
  g2.phase = 'aim';
  /* 击杀高光音的 game 侧接线差分（C2 形态：锚侧直调 killHighlight 的单元
   * 面只验证函数本身，game.js killTank → beginDeathSequence 内的调用被删
   * 后单元锚全绿沉默）——布置完成后取 NODES 基线，击杀窗口内增量 osc
   * 起振 ∈ MOTIF×2 频率集合（killHighlight 恰 4 音；其它音效/BGM 变奏/
   * blip/告急音频率集合与之互不相交——计数面即连接点面）。 */
  var markKill = NODES.length;
  var s2 = 0;
  var hitOk = false;
  for (var s2i = 0; s2i < 6000 && !hitOk; s2i++) {
    g2.wind = 0;
    capturedTick(1 / 60);
    if (g2.radio && g2.radio.t < 0.05 && inLines(g2.radio.text, 'ember', 'hit')) hitOk = true;
  }
  var killStarts = [];
  for (var kn = markKill; kn < NODES.length; kn++) {
    if (NODES[kn].kind === 'osc' && NODES[kn].frequency.events.length > 0) {
      killStarts.push(NODES[kn].frequency.events[0].v);
    }
  }
  var HL_HARMONICS = [AG.Audio.MOTIF[0] * 2, AG.Audio.MOTIF[2] * 2,
    AG.Audio.MOTIF[3] * 2, AG.Audio.MOTIF[4] * 2];
  var hlCount = killStarts.filter(function (f) {
    return HL_HARMONICS.some(function (h) { return Math.abs(f - h) < 0.6; });
  }).length;
  /* gameover 转换（overTimer 1.5s）后的胜利宣言 */
  var goSteps = 0;
  while (g2.state !== 'gameover' && goSteps < 9000) { g2.wind = 0; capturedTick(1 / 60); goSteps++; }
  var s2b = 0;
  while ((!g2.radio || g2.radio.t >= g2.radio.dur) && s2b < 300) { capturedTick(1 / 60); s2b++; }
  var tauntOk = g2.state === 'gameover' && !!g2.radio
    && inLines(g2.radio.text, 'ember', 'taunt');
  check('R2 AI 击杀接线（真实局）：AI 贴脸击杀 hp1 玩家 → hit 台词（=' + hitOk
    + '）；击杀窗口 NODES 增量中 ∈ MOTIF×2 频率集合的 osc 起振 ' + hlCount
    + ' 个（killHighlight 经 game.js 真实结算路径触发，≥4 在场）→ gameover 后 taunt 胜利宣言（='
    + tauntOk + '）', hitOk && hlCount >= 4 && tauntOk);

  /* R3：玩家击杀 → crit 台词 + 胜负面 concede（受控自砸布置：AI hp1 贴脸、
   * 列手术同高（C2 处置——玩家爆炸域确切覆盖同高 AI，AI 死于玩家弹的爆炸
   * 结算 ownerIdx=0、level=kill→crit；旧布置斜坡落差下爆炸域对 AI 擦边、
   * crit 永不触发——红样本实测 speakCalls=[desperate,hit,concede]）、
   * 玩家 85° 低力几乎垂直上抛落自己脚下 blast 覆盖贴脸 AI → kill） */
  var g3 = setupRival(false, 'ember');
  g3.tanks[1].x = g3.tanks[0].x + 20;
  alignFlat(g3, g3.tanks[0].x, 60); /* 双坦克 ±60 列同高——玩家爆炸域确切覆盖 AI（C2 处置） */
  g3.tanks[1].hp = 1;
  g3.phase = 'aim';
  g3.tanks[0].barrel.angle = g3.tanks[0].angle = 88;
  g3.tanks[0].barrel.power = g3.tanks[0].power = 15;
  g3.firePressed();
  var critOk = false;
  for (var s3i = 0; s3i < 6000 && !critOk; s3i++) {
    g3.wind = 0;
    capturedTick(1 / 60);
    if (g3.radio && g3.radio.t < 0.05 && inLines(g3.radio.text, 'ember', 'crit')) critOk = true;
  }
  var goSteps3 = 0;
  while (g3.state !== 'gameover' && goSteps3 < 9000) { g3.wind = 0; capturedTick(1 / 60); goSteps3++; }
  var s3b = 0;
  while ((!g3.radio || g3.radio.t >= g3.radio.dur) && s3b < 300) { capturedTick(1 / 60); s3b++; }
  var concedeOk = g3.state === 'gameover' && !!g3.radio
    && inLines(g3.radio.text, 'ember', 'concede');
  check('R3 玩家击杀接线（真实局）：贴脸自砸击杀 hp1 AI → crit 台词（=' + critOk
    + '）→ gameover 后 concede 认输（=' + concedeOk + '）', critOk && concedeOk);

  /* R4：AI 道具倾向消费（真实 AI 回合：frost 残血 50% → plan 道具决策 →
   * updateAI 执行护盾并消耗本回合——不发射、存量扣减、回合照常流转） */
  var g4 = setupRival(false, 'frost');
  g4.tanks[1].hp = 50; /* ≤0.6 阈值 */
  g4.phase = 'aim';
  g4.firePressed();
  var used = false;
  for (var w4 = 0; w4 < 6000 && !used; w4++) {
    capturedTick(1 / 60);
    if (g4.rivalItemUsed[1] === true) used = true;
  }
  var shieldOk = g4.tanks[1].shield === 1;
  var noShot = g4.stats.shots[1] === 0; /* 本回合消耗在道具上（未发射） */
  var flowOk = g4.phase !== 'aim' || g4.turn === 0; /* 回合照常流转（不卡死） */
  check('R4 AI 道具消费接线（真实局）：frost 残血 AI 回合 → 护盾展开（shield=' + g4.tanks[1].shield
    + '=' + shieldOk + '）且本回合消耗在道具未发射（shots=' + g4.stats.shots[1] + '=' + noShot
    + '）且回合流转不卡死（=' + flowOk + '）', used && shieldOk && noShot && flowOk);

  /* R5：玩家残血 → 告急音接线 + 张力混音接线（固定步长逻辑步检测点） */
  var markR5 = NODES.length;
  var g5 = setupRival(false, 'ember');
  g5.tanks[0].hp = 20; /* ≤25% 残血 */
  for (var w5 = 0; w5 < 4; w5++) capturedTick(1 / 60);
  var lowOscs = NODES.slice(markR5).filter(function (n) {
    return n.kind === 'osc' && n.frequency.events.length > 0 && n.frequency.events[0].v < 200;
  });
  var lowOk = g5.playerLowPlayed === true && lowOscs.length >= 2;
  var tensionOk = AG.Audio.tension() > 0.8; /* battleTension(0.2,1,残血)=0.88 → 绝境混音域 */
  check('R5 告急音+张力混音接线（真实局）：玩家 hp20 泵 4 步 → 告急音低鸣双层 <200Hz 在场（'
    + lowOscs.length + ' 个）=' + lowOk + '；play 态张力混音 tension=' + AG.Audio.tension().toFixed(2)
    + '（>0.8 绝境域）=' + tensionOk, lowOk && tensionOk);

  /* 中立路径回归面（R 组布置后）：demo 局全程张力恒 0 */
  AG.Game.startGame(true);
  var g6 = AG.Game.game;
  for (var w6 = 0; w6 < 300; w6++) capturedTick(1 / 60);
  var demoTensionOk = AG.Audio.tension() === 0;
  check('R6 demo 局张力恒 0（中立音频面零扰动）=' + demoTensionOk, demoTensionOk);
})();

/* —— M 组：模式面 —— */
(function () {
  /* M1：菜单人格选择器在位 + 循环 + 持久化（泵步消化回菜单擦除转场——
   * 转场进行中 buttonClick 被整体吞掉是产品行为面） */
  var g = AG.Game.game;
  if (g.state !== 'menu') g.toMenu();
  for (var mw = 0; mw < 40; mw++) capturedTick(1 / 60);
  g.persona = 'neutral';
  var ids = AG.View.buttons(g).map(function (b) { return b.id; });
  var personaBtn = null;
  AG.View.buttons(g).forEach(function (b) { if (b.id === 'persona') personaBtn = b; });
  var inMenu = ids.indexOf('persona') >= 0 && personaBtn.label.indexOf('对手人格') >= 0
    && personaBtn.label.indexOf('中立') >= 0;
  var cycle = [];
  var emberLabelOk = false;
  for (var i = 0; i < 4; i++) {
    g.buttonClick('persona');
    cycle.push(g.persona);
    AG.View.buttons(g).forEach(function (b) { if (b.id === 'persona') personaBtn = b; });
    if (cycle.length === 1) emberLabelOk = personaBtn.label.indexOf('上尉 · 烬桥') >= 0;
  }
  var cycleOk = cycle[0] === 'ember' && cycle[1] === 'frost' && cycle[2] === 'tomb' && cycle[3] === 'neutral';
  var stored = JSON.parse(STORE['artillery-duel-settings-v1']);
  var persistOk = stored.persona === 'neutral';
  check('M1 菜单人格选择器在位（label 含「对手人格：中立」=' + inMenu + '）；循环 neutral→'
    + cycle.join('→') + '（=' + cycleOk + '）；人格局 label 随动（含「上尉 · 烬桥」=' + emberLabelOk
    + '）；选择持久化同步（=' + persistOk + '）',
    inMenu && cycleOk && emberLabelOk && persistOk);

  /* M2：pve 局 updateAI 实际传给 plan 的第 5 参 = 所选人格（接线锚） */
  var origPlan = AG.AI.plan;
  var seenPersona = [];
  AG.AI.plan = function (game, self, enemy, difficulty, persona) {
    seenPersona.push(persona);
    return origPlan(game, self, enemy, difficulty, persona);
  };
  AG.Game.startGame(false);
  var gp = AG.Game.game;
  gp.persona = 'tomb';
  for (var w = 0; w < 30; w++) capturedTick(1 / 60);
  gp.phase = 'aim';
  gp.firePressed(); /* P1 交回合给 AI */
  var guard = 0;
  while (seenPersona.length === 0 && guard < 6000) { capturedTick(1 / 60); guard++; }
  var pveSeen = seenPersona.slice();
  check('M2 pve 局 updateAI 实际传入 plan 第 5 参 = tomb（seen=[' + pveSeen.join(',') + ']）',
    pveSeen.length > 0 && pveSeen.every(function (x) { return x === 'tomb'; }));

  /* M3：demo 局恒 neutral（persona 强设 ember 也不注入） */
  seenPersona.length = 0;
  AG.Game.startGame(true);
  var gd = AG.Game.game;
  gd.persona = 'ember';
  var guard2 = 0;
  while (seenPersona.length === 0 && guard2 < 6000) { capturedTick(1 / 60); guard2++; }
  var demoSeen = seenPersona.slice();
  AG.AI.plan = origPlan;
  check('M3 demo 局（persona 强设 ember）传入恒 neutral——零扰动（seen=[' + demoSeen.join(',') + ']）',
    demoSeen.length > 0 && demoSeen.every(function (x) { return x === 'neutral'; }));

  /* M4：HUD 名面（人格局军衔·代号 / 中立逐字不变） */
  AG.Game.startGame(false);
  var gf = AG.Game.game;
  gf.persona = 'frost';
  AG.Game.startGame(false); /* 名字面随开局定格 */
  var namedOk = gf.tanks[1].name === '中尉 · 霜刃';
  gf.persona = 'neutral';
  AG.Game.startGame(false);
  var gn = AG.Game.game;
  var neutralNameOk = gn.tanks[1].name === 'AI 敌军';
  AG.Game.startGame('two');
  var gt = AG.Game.game;
  gt.persona = 'ember';
  var twoNameOk = gt.tanks[1].name === 'P2';
  check('M4 HUD 名面：人格局 AI 名=中尉 · 霜刃（=' + namedOk + '）；中立局名逐字不变「AI 敌军」（='
    + neutralNameOk + '）；two 局名不随强设人格变化「P2」（=' + twoNameOk + '）',
    namedOk && neutralNameOk && twoNameOk);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
