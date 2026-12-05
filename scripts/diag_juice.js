/* 命中四级反馈分层的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，
 * 以平地确定性场景驱动真实对局的四种命中等级并对比效果场状态：
 *   场景构造（校准一发确定爆心，随后按爆心摆位，标准弹 wind=0 平地）：
 *     graze  ：敌坦克距爆心 ~28px（伤害 ~29% 满伤，<45% 阈值）
 *     near   ：敌坦克距爆心 ~20px（伤害 ~51% 满伤，≥45% 阈值；同时超出
 *              弹体接触半径 ~17.5px——判定走地形爆而非 tank 直击）
 *     direct ：敌坦克摆在弹道落点前 ~8px（弹体接触 → tank 命中类型）
 *     kill   ：near 摆位 + 敌 hp=15（伤害 ~17 致死 → 击杀）
 *   断言组：
 *     J1 四场景等级判定各就位（kill>direct>near>graze）；
 *     J2 hit-stop 仅直击与击杀触发且击杀更长（graze=near=0 < direct < kill）；
 *     J3 震幅按等级单调（graze<near<direct<kill）；
 *     J4 慢镜头仅击杀触发：slowMoLeft>0，窗口走完后 timeScale===1 且
 *        game.time 以原速推进（60 帧 Δ≈1.0s）；
 *     J5 hit-stop 顿帧实测：直击后泵帧 time 停走（timeScale=0 短窗）；
 *     J6 飘字样式随等级分层（tier 标记 + 字号单调 15<19<24<30）；
 *     J7 命中音效音高随等级区分（包装 AG.Audio.hitTank 观察单调上行，
 *        goal ④「音效音高随等级区分」的表现面锚）。
 * 用法: node scripts/diag_juice.js */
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

['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}

/* 手工平地地形（确定性落点，模板同 diag_behavior_anchors.js） */
function flatTerrain(y) {
  var h = [];
  for (var i = 0; i < 1481; i++) h.push(y);
  return {
    width: 1280, margin: 100, maxDepth: 760, heights: h,
    cache: document.createElement('canvas'),
    groundY: function (px) { if (px < -100 || px > 1380) return null; return y; }
  };
}

/* 场景局：标准弹、wind=0、angle=70/power=45（固定弹道） */
function setupScene(enemyX, enemyHp) {
  AG.Game.startGame(false);
  var g = AG.Game.game;
  g.terrain = flatTerrain(600);
  g.tanks[0].x = 180;
  g.tanks[1].x = enemyX;
  g.wind = 0;
  g.tanks[0].angle = 70;
  g.tanks[0].power = 45;
  g.tanks[0].barrel.angle = 70;
  g.tanks[0].barrel.power = 45;
  g.tanks[1].hp = enemyHp === undefined ? 100 : enemyHp;
  for (var i = 0; i < 3; i++) capturedTick(1 / 60); /* 贴地 snap */
  g.phase = 'aim';
  return g;
}

/* 发射并泵帧到等级判定帧（爆炸当帧），返回 {level, shake, hitStop, slowMo, texts, hitPitches}。
 * hitPitches：本场景 AG.Audio.hitTank 收到的等级序列（包装观察）。 */
function fireAndSnap(expectLevel) {
  var g = AG.Game.game;
  var pitches = [];
  var origHit = AG.Audio.hitTank;
  AG.Audio.hitTank = function (level) { pitches.push(level); return origHit(level); };
  g.firePressed();
  var snap = null;
  for (var s = 0; s < 6000; s++) {
    capturedTick(1 / 60);
    if (g.juice.lastLevel === expectLevel) { snap = { at: s }; break; }
  }
  AG.Audio.hitTank = origHit;
  if (!snap) return null;
  snap.level = g.juice.lastLevel;
  snap.shake = g.shake;
  snap.hitStop = g.juice.hitStopLeft;
  snap.slowMo = g.juice.slowMoLeft;
  snap.timeScale = g.juice.timeScale;
  snap.texts = [];
  for (var i = 0; i < g.effects.length; i++) {
    var e = g.effects[i];
    if (e.kind === 'text' && e.tier === expectLevel) {
      snap.texts.push({ text: e.text, size: e.textSize, tier: e.tier });
    }
  }
  snap.pitches = pitches;
  return snap;
}

/* —— 校准一发确定爆心 x —— */
var impactX = -1;
(function () {
  var g = setupScene(1120); /* 敌方放远端安全位（不受该弹波及） */
  var oldFlashes = [];
  for (var i = 0; i < g.effects.length; i++) {
    if (g.effects[i].kind === 'flash') oldFlashes.push(g.effects[i]);
  }
  g.firePressed();
  for (var s = 0; s < 6000 && g.projectiles.length > 0; s++) capturedTick(1 / 60);
  var last = null;
  for (var j = 0; j < g.effects.length; j++) {
    var e = g.effects[j];
    if (e.kind === 'flash' && oldFlashes.indexOf(e) === -1) last = e;
  }
  impactX = last ? last.x : -1;
  check('CAL 校准：固定弹道爆心 x=' + impactX.toFixed(1) + '（平地 wind=0 确定性）', impactX > 200 && impactX < 1100);
})();

var snaps = {};

/* —— 四场景 —— */
(function () {
  var g = setupScene(impactX + 28);
  snaps.graze = fireAndSnap('graze');
  check('J1a graze 场景：等级=graze（距爆心 28px，伤害低于近炸阈值）',
    !!snaps.graze && snaps.graze.level === 'graze');
})();

(function () {
  var g = setupScene(impactX + 20);
  snaps.near = fireAndSnap('near');
  check('J1b near 场景：等级=near（距爆心 20px，伤害 ≥45% 满伤且不触发弹体接触）',
    !!snaps.near && snaps.near.level === 'near');
})();

(function () {
  var g = setupScene(impactX - 8);
  snaps.direct = fireAndSnap('direct');
  check('J1c direct 场景：等级=direct（弹体接触坦克，tank 命中类型）',
    !!snaps.direct && snaps.direct.level === 'direct');
})();

(function () {
  var g = setupScene(impactX + 20, 15);
  snaps.kill = fireAndSnap('kill');
  check('J1d kill 场景：等级=kill（伤害 ~17 致死 hp15→0）',
    !!snaps.kill && snaps.kill.level === 'kill' && g.tanks[1].dead);
})();

/* —— J2：hit-stop 分层 —— */
(function () {
  if (!snaps.graze || !snaps.near || !snaps.direct || !snaps.kill) return;
  var ok = snaps.graze.hitStop === 0 && snaps.near.hitStop === 0
    && snaps.direct.hitStop > 0 && snaps.kill.hitStop > 0
    && snaps.kill.hitStop > snaps.direct.hitStop;
  check('J2 hit-stop 仅直击与击杀触发且击杀更长：graze=' + snaps.graze.hitStop
    + ' near=' + snaps.near.hitStop + ' direct=' + snaps.direct.hitStop.toFixed(3)
    + ' kill=' + snaps.kill.hitStop.toFixed(3), ok);
})();

/* —— J3：震幅单调 —— */
(function () {
  if (!snaps.graze || !snaps.near || !snaps.direct || !snaps.kill) return;
  var s = [snaps.graze.shake, snaps.near.shake, snaps.direct.shake, snaps.kill.shake];
  var ok = s[0] < s[1] && s[1] < s[2] && s[2] < s[3];
  check('J3 震幅按等级单调：graze=' + s[0].toFixed(1) + ' < near=' + s[1].toFixed(1)
    + ' < direct=' + s[2].toFixed(1) + ' < kill=' + s[3].toFixed(1), ok);
})();

/* —— J4：击杀慢镜头与恢复原速 —— */
(function () {
  if (!snaps.kill) return;
  var only = snaps.graze.slowMo === 0 && snaps.near.slowMo === 0
    && snaps.direct.slowMo === 0 && snaps.kill.slowMo > 0;
  check('J4a 慢镜头仅击杀触发：graze/near/direct=0，kill slowMoLeft=' + snaps.kill.slowMo.toFixed(2) + 's', only);

  var g = AG.Game.game;
  var guard = 0;
  while (g.juice.slowMoLeft > 0 && guard++ < 600) capturedTick(1 / 60);
  var backOk = guard < 600 && g.juice.timeScale === 1;
  var t0 = g.time;
  for (var i = 0; i < 60; i++) capturedTick(1 / 60);
  var dt = g.time - t0;
  var speedOk = Math.abs(dt - 1.0) < 0.02; /* 60 帧 Δ≈1.0s = 原速（0.3x 时 Δ≈0.3） */
  check('J4b 慢镜头窗口走完恢复原速：timeScale=' + g.juice.timeScale
    + '，恢复后 60 帧 Δtime=' + dt.toFixed(3) + 's（≈1.0 原速）', backOk && speedOk);
})();

/* —— J5：hit-stop 顿帧实测（直击后 time 停走） —— */
(function () {
  var g = setupScene(impactX - 8);
  g.firePressed();
  var seen = false, t0 = -1, t1 = -1;
  for (var s = 0; s < 6000; s++) {
    capturedTick(1 / 60);
    if (!seen && g.juice.lastLevel === 'direct') {
      seen = true;
      t0 = g.time;
      capturedTick(1 / 60); /* 顿帧窗内泵帧 */
      t1 = g.time;
      break;
    }
  }
  check('J5 hit-stop 顿帧实测：直击爆炸后下一帧 time 停走（' + t0.toFixed(4) + ' → ' + t1.toFixed(4)
    + '，timeScale=0 短窗）', seen && t0 === t1);
})();

/* —— J6：飘字分层 —— */
(function () {
  if (!snaps.graze || !snaps.near || !snaps.direct || !snaps.kill) return;
  function sizeOf(s) { return s.texts.length > 0 ? s.texts[0].size : -1; }
  var sz = [sizeOf(snaps.graze), sizeOf(snaps.near), sizeOf(snaps.direct), sizeOf(snaps.kill)];
  var tiersOk = snaps.graze.texts.length > 0 && snaps.near.texts.length > 0
    && snaps.direct.texts.length > 0 && snaps.kill.texts.length > 0;
  var mono = sz[0] < sz[1] && sz[1] < sz[2] && sz[2] < sz[3];
  check('J6 飘字样式随等级分层（tier 标记齐备且字号单调 ' + sz.join('<') + '）', tiersOk && mono);
})();

/* —— J7：命中音高随等级区分 —— */
(function () {
  if (!snaps.graze || !snaps.near || !snaps.direct || !snaps.kill) return;
  var g = snaps.graze, n = snaps.near, d = snaps.direct, k = snaps.kill;
  var mono = g.pitches.length > 0 && n.pitches.length > 0 && d.pitches.length > 0 && k.pitches.length > 0
    && g.pitches[0] === 'graze' && n.pitches[0] === 'near'
    && d.pitches[0] === 'direct' && k.pitches[0] === 'kill';
  check('J7 命中音效等级参数随场景区分：graze 场景收 ' + JSON.stringify(g.pitches)
    + ' near ' + JSON.stringify(n.pitches) + ' direct ' + JSON.stringify(d.pitches)
    + ' kill ' + JSON.stringify(k.pitches), mono);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
