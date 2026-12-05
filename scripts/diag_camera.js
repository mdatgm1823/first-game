/* 镜头语言（game.camera 通道）的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，
 * 以平地确定性场景驱动真实对局，断言：
 *   C 组（镜头三效果——AC6）：
 *     C1 击杀运镜：击杀触发 zoom 聚焦窗口（killT/killDur>0）、窗内 zoom 峰值
 *        >1、窗口走完回弹到 zoom===1；
 *     C2 爆炸冲击波脉冲：幅度记录随武器威力单调（重锤 blast=56 > 标准
 *        blast=36 的 pulseAmp），窗内 zoom 合成值 >1（脉冲在渲染面生效）；
 *     C3 回合切换微运镜：beginTurn 后 panT>0、panDir≠0、位移量峰值 ≠0；
 *     C4 击杀 zoom 分量专属归因：kill 窗合成 zoom 峰值剥离 pulse 贡献
 *        上界（zoomPerBlast×pulseAmp，pulse 包络 sin∈[0,1]）后仍超出
 *        1 达 >0.05——pulse 分量单独最多到该上界，无法遮蔽此锚。
 *   F 组（时钟合规）：
 *     F1 暂停冻结：paused=true 下泵帧 camera 全部窗口计时不动；
 *     F2 与 timeScale 正交不互吞：击杀慢镜头（timeScale=0.3）窗口内
 *        camera.killT 以真实时间（rawDt）速率递减——60 帧 raw=1.0s 递减
 *        ≈1.0（而非 0.3×）。
 * 用法: node scripts/diag_camera.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var ctxStub = new Proxy({}, {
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

/* 手工平地地形（确定性落点，模板同 diag_juice.js） */
function flatTerrain(y) {
  var h = [];
  for (var i = 0; i < 1481; i++) h.push(y);
  return {
    width: 1280, margin: 100, maxDepth: 760, heights: h,
    cache: document.createElement('canvas'),
    groundY: function (px) { if (px < -100 || px > 1380) return null; return y; }
  };
}

/* 场景局：指定弹种、wind=0、angle=70/power=45（固定弹道） */
function setupScene(weaponIdx, enemyX, enemyHp) {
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
  g.tanks[0].weaponIdx = weaponIdx;
  g.tanks[1].hp = enemyHp === undefined ? 100 : enemyHp;
  for (var i = 0; i < 3; i++) capturedTick(1 / 60);
  g.phase = 'aim';
  return g;
}

/* 校准一发标准弹确定爆心 x（同 diag_juice 方法） */
var impactX = -1;
(function () {
  var g = setupScene(0, 1120);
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

/* —— C1：击杀运镜（zoom 聚焦窗口 + 回弹） —— */
(function () {
  var g = setupScene(0, impactX + 20, 15); /* near 摆位 + hp15 致死 */
  g.firePressed();
  var peakZoom = 0, seenKill = false;
  for (var s = 0; s < 6000; s++) {
    capturedTick(1 / 60);
    if (g.juice.lastLevel === 'kill') seenKill = true;
    if (seenKill) peakZoom = Math.max(peakZoom, g.camera.zoom);
    if (seenKill && g.camera.killT === 0) break;
  }
  var backOk = g.camera.killT === 0 && Math.abs(g.camera.zoom - 1) < 1e-9;
  check('C1 击杀运镜：kill 聚焦窗触发（seenKill=' + seenKill + '）、zoom 峰值=' + peakZoom.toFixed(4)
    + ' >1、走完回弹 zoom=' + g.camera.zoom.toFixed(6), seenKill && peakZoom > 1 && backOk);
})();

/* —— C2：爆炸冲击波脉冲（幅度随威力单调） —— */
(function () {
  var ampStd = 0, ampHeavy = 0, zoomStd = 0;
  var g = setupScene(0, impactX + 60); /* 远位敌坦克（不受波及、纯脉冲观测） */
  g.firePressed();
  for (var s = 0; s < 6000 && (g.projectiles.length > 0 || g.camera.pulseT > 0); s++) {
    capturedTick(1 / 60);
    ampStd = Math.max(ampStd, g.camera.pulseAmp);
    zoomStd = Math.max(zoomStd, g.camera.zoom);
  }
  var g2 = setupScene(1, impactX + 60); /* 重锤弹 blast=56 */
  g2.firePressed();
  for (var s2 = 0; s2 < 6000 && (g2.projectiles.length > 0 || g2.camera.pulseT > 0); s2++) {
    capturedTick(1 / 60);
    ampHeavy = Math.max(ampHeavy, g2.camera.pulseAmp);
  }
  var mono = ampHeavy > ampStd;
  var pulseVisible = zoomStd > 1;
  check('C2 爆炸冲击波：pulseAmp 随威力单调（重锤 blast56→' + ampHeavy + ' > 标准 blast36→' + ampStd
    + '）、窗内 zoom 合成峰值=' + zoomStd.toFixed(4) + ' >1', mono && pulseVisible);
})();

/* —— C3：回合切换微运镜 —— */
(function () {
  var g = setupScene(0, impactX + 60);
  /* 等发射→结算→nextTurn 自然切换（短观察窗内标准弹落地结算） */
  var peakX = 0, seenPan = false;
  g.firePressed();
  for (var s = 0; s < 9000; s++) {
    capturedTick(1 / 60);
    if (g.camera.panT > 0) {
      seenPan = true;
      peakX = Math.max(peakX, Math.abs(g.camera.x));
    }
    if (seenPan && g.camera.panT === 0) break;
  }
  var dirOk = g.camera.panDir !== 0;
  check('C3 回合微运镜：panT>0 触发（seenPan=' + seenPan + '）、位移峰值=' + peakX.toFixed(2)
    + ' >0、panDir=' + g.camera.panDir + ' ≠0', seenPan && peakX > 0 && dirOk);
})();

/* —— C4：击杀 zoom 分量专属归因（剥离 pulse 上界法） ——
 * 击杀场景中 pulse 分量对合成 zoom 的贡献上界 = camPulse.zoomPerBlast ×
 * camera.pulseAmp（= 命中弹 blast，包络 pulse()=sin ∈[0,1]）。kill 窗观测
 * 峰值剥离该上界后仍须显著超出 1：kill 聚焦分量被移除时合成峰值恰落在
 * pulse 上界内（≈1.0126 @ blast36），此锚必红——pulse 分量无法遮蔽。 */
(function () {
  var zp = AG.Tokens.MOTION.camPulse.zoomPerBlast;
  var g = setupScene(0, impactX + 20, 15);
  g.firePressed();
  var peakZoom = 0, pulseCap = 0, seenKill = false;
  for (var s = 0; s < 6000; s++) {
    capturedTick(1 / 60);
    if (g.juice.lastLevel === 'kill') seenKill = true;
    if (seenKill) {
      peakZoom = Math.max(peakZoom, g.camera.zoom);
      pulseCap = Math.max(pulseCap, zp * g.camera.pulseAmp);
    }
    if (seenKill && g.camera.killT === 0 && g.camera.pulseT === 0) break;
  }
  var killOnly = peakZoom - pulseCap - 1; /* kill 分量超出基线 1 的净贡献下界（保守剥离） */
  check('C4 击杀 zoom 分量专属归因：kill 窗合成峰值=' + peakZoom.toFixed(4)
    + '，pulse 贡献上界=' + pulseCap.toFixed(4) + '（blast=' + (pulseCap / zp) + '），剥离后 kill 净贡献 ≥'
    + killOnly.toFixed(4) + ' >0.05（pulse 单独封顶 ' + (1 + pulseCap).toFixed(4) + '）',
    seenKill && killOnly > 0.05);
})();

/* —— F1：暂停冻结 camera —— */
(function () {
  var g = setupScene(0, impactX + 20, 15);
  g.firePressed();
  for (var s = 0; s < 6000 && g.juice.lastLevel !== 'kill'; s++) capturedTick(1 / 60);
  var snap = {
    killT: g.camera.killT, pulseT: g.camera.pulseT, panT: g.camera.panT,
    zoom: g.camera.zoom, x: g.camera.x
  };
  g.paused = true;
  for (var f = 0; f < 30; f++) capturedTick(1 / 60);
  var frozen = g.camera.killT === snap.killT && g.camera.pulseT === snap.pulseT
    && g.camera.panT === snap.panT && g.camera.zoom === snap.zoom && g.camera.x === snap.x;
  g.paused = false;
  check('F1 暂停冻结：paused 下泵帧 30 帧 camera 窗口/zoom/位移全部不动（killT=' + snap.killT.toFixed(3) + ' 保持）',
    frozen);
})();

/* —— F2：与 timeScale 正交（killT 以 rawDt 递减，不受慢镜头 0.3× 拖慢） —— */
(function () {
  var g = setupScene(0, impactX + 20, 15);
  g.firePressed();
  for (var s = 0; s < 6000 && g.juice.lastLevel !== 'kill'; s++) capturedTick(1 / 60);
  /* 击杀后立即处于 slowMo（timeScale≈0.3）：泵 12 帧（raw 0.2s、世界 0.06s），
   * killT 应按 raw 速率递减 ≈0.2s（而非 0.06s）。 */
  var t0 = g.camera.killT;
  for (var f = 0; f < 12 && g.camera.killT > 0; f++) capturedTick(1 / 60);
  var dropped = t0 - g.camera.killT;
  var rawRate = Math.abs(dropped - 0.2) < 0.05;   /* raw 0.2s（±容差：首帧边界） */
  var notScaled = dropped > 0.1;                   /* 显著大于 0.3× 速率的 0.06s */
  check('F2 camera 与 timeScale 正交：慢镜头窗内 killT 12 帧递减 ' + dropped.toFixed(3)
    + 's（raw 速率 ≈0.2，非 0.3× 的 ≈0.06）', rawRate && notScaled);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
