/* 动效系统与状态转场状态机的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，断言：
 *   L 组（集中缓动库 AG.Motion——AC4）：
 *     L1 曲线 ≥5 条且全部纯函数（同参数复现全等）；
 *     L2 端点特征精确：五曲线 f(0)=0、f(1)=1（easeOutElastic 含端点特判）；
 *     L3 单调族（linear/easeOutCubic/easeInOutCubic）[0,1] 采样单调不减；
 *     L4 过冲族（easeOutBack/easeOutElastic）在 (0,1) 内存在 >1 的过冲峰。
 *   B 组（按钮 hover/按下动效——AC4）：
 *     B1 hover 推进：hover 目标置位后泵帧 hoverT 单调上升并饱和至 ~1；
 *     B2 移开衰减：hover 移除后 hoverT 单调下降；
 *     B3 按下脉冲：buttonClick 后 pressT=1 随时间衰减回 0；
 *     B4 hover 与按下参数可区分（hover 态 pressT=0；按下态瞬时 pressT 高）。
 *   Ti 组（标题入场演出——AC4）：
 *     Ti1 t=0 首字未现（alpha=0）、逐字先后（早期帧首字 alpha > 末字 alpha）；
 *     Ti2 演出终态停驻：t 足够大后全部落位（alpha=1、dx=0）且 settled=true、
 *         更大 t 值恒等（一次性演出后停驻，不循环）；
 *     Ti3 中间推进单调（同字 alpha 随 t 单调不减、|dx| 单调不增）。
 *   TR 组（状态转场状态机——AC5）：
 *     TR1 menu→play：buttonClick 触发后状态立即就位（state=play）且转场
 *         活跃（wipe），泵帧进度单调推进至完成；
 *     TR2 转场进行中按钮点击被吞（不可点：任意按钮 id 零状态变化）；
 *     TR3 转场挂固定步长时钟：暂停冻结下转场不推进，解除后推进；
 *     TR4 完成后状态无损：开局语义完整（回合横幅/坦克/aim 相位）；
 *     TR5 play→gameover：overTimer 自然到点触发 fade 转场、完成后胜负面
 *         按钮可达（again 命中面在位、点击生效回 play）；
 *     TR6 遮罩视觉方向：fade 的 alpha 随进度严格递减（暗场从全黑渐退，
 *         p≈0 近全黑、p=1 透明）、wipe 的 radius 随进度严格递增（径向孔
 *         从中心扩大揭开，p≈0 近全遮、p=1 全揭）——方向写反即红。
 * 用法: node scripts/diag_motion.js */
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

/* —— L 组：集中缓动库 —— */
(function () {
  var M = AG.Motion;
  var curves = ['linear', 'easeOutCubic', 'easeInOutCubic', 'easeOutBack', 'easeOutElastic'];
  var present = curves.every(function (c) { return typeof M[c] === 'function'; });
  check('L1 缓动曲线 ≥5 条在位（实际 ' + curves.filter(function (c) { return typeof M[c] === 'function'; }).length + ' 条：'
    + curves.join('/') + '）', present && curves.length >= 5);

  var endOk = curves.every(function (c) { return M[c](0) === 0 && M[c](1) === 1; });
  check('L2 端点特征精确：五曲线 f(0)=0 且 f(1)=1', endOk);

  function monotonic(fn) {
    var prev = -Infinity;
    for (var i = 0; i <= 100; i++) {
      var v = fn(i / 100);
      if (v < prev - 1e-12) return false;
      prev = v;
    }
    return true;
  }
  var monoOk = monotonic(M.linear) && monotonic(M.easeOutCubic) && monotonic(M.easeInOutCubic);
  check('L3 单调族（linear/easeOutCubic/easeInOutCubic）101 点采样单调不减', monoOk);

  function hasOvershoot(fn) {
    var peak = 0;
    for (var i = 1; i < 100; i++) peak = Math.max(peak, fn(i / 100));
    return peak > 1;
  }
  var bkPeak = 0, elPeak = 0;
  for (var i = 1; i < 100; i++) {
    bkPeak = Math.max(bkPeak, M.easeOutBack(i / 100));
    elPeak = Math.max(elPeak, M.easeOutElastic(i / 100));
  }
  var overOk = hasOvershoot(M.easeOutBack) && hasOvershoot(M.easeOutElastic);
  check('L4 过冲族存在过冲峰（easeOutBack 峰=' + bkPeak.toFixed(3) + '、easeOutElastic 峰=' + elPeak.toFixed(3) + '，均 >1）', overOk);

  var pure = curves.every(function (c) {
    return M[c](0.37) === M[c](0.37) && M[c](0.73) === M[c](0.73);
  });
  check('L1b 全曲线纯函数（同参数复现全等）', pure);
})();

/* —— B 组：按钮 hover/按下动效（game.buttonFx 状态面，固定步长时钟推进） —— */
(function () {
  var g = AG.Game.game;
  if (g.state !== 'menu') g.toMenu();
  for (var i = 0; i < 3; i++) capturedTick(1 / 60);

  var btn = AG.View.buttons(g)[1]; /* 'start' */
  g.mouse.overButton = btn;
  var seq = [];
  for (var h = 0; h < 40; h++) {
    capturedTick(1 / 60);
    seq.push(g.buttonFx.start.hoverT);
  }
  var monoUp = true;
  for (var u = 1; u < seq.length; u++) if (seq[u] < seq[u - 1] - 1e-12) monoUp = false;
  var saturated = seq[seq.length - 1] > 0.95;
  check('B1 hover 推进：hoverT 40 帧单调上升并饱和（终值 ' + seq[seq.length - 1].toFixed(3) + '）', monoUp && saturated);

  g.mouse.overButton = null;
  var down = [];
  for (var d = 0; d < 40; d++) {
    capturedTick(1 / 60);
    down.push(g.buttonFx.start.hoverT);
  }
  var monoDown = true;
  for (var v = 1; v < down.length; v++) if (down[v] > down[v - 1] + 1e-12) monoDown = false;
  check('B2 移开衰减：hoverT 40 帧单调下降（终值 ' + down[down.length - 1].toFixed(3) + '）', monoDown && down[down.length - 1] < 0.05);

  /* 按下脉冲：pressT=1 → 衰减；与 hover 参数可区分 */
  g.mouse.overButton = null;
  g.buttonClick('help'); /* 面板切换动作（无状态破坏：help 面开→关恢复） */
  var pressAt0 = g.buttonFx.help ? g.buttonFx.help.pressT : -1;
  for (var w = 0; w < 30; w++) capturedTick(1 / 60);
  var pressAfter = g.buttonFx.help ? g.buttonFx.help.pressT : -1;
  /* hover 态（另一按钮）pressT 恒 0 */
  g.mouse.overButton = btn;
  capturedTick(1 / 60);
  var hoverPressT = g.buttonFx.start.pressT;
  var hoverT = g.buttonFx.start.hoverT;
  g.mouse.overButton = null;
  check('B3 按下脉冲：click 即 pressT=' + pressAt0.toFixed(2) + ' → 30 帧衰减至 ' + pressAfter.toFixed(3),
    pressAt0 === 1 && pressAfter >= 0 && pressAfter < 1);
  check('B4 hover 与按下参数可区分：hover 态（hoverT=' + hoverT.toFixed(2) + '，pressT=' + hoverPressT + '）'
    + ' vs 按下态（pressT=' + pressAt0 + '）', hoverPressT === 0 && pressAt0 === 1);
  if (g.help) g.buttonClick('help'); /* 恢复主按钮面 */
  g.mouse.overButton = null;
})();

/* —— Ti 组：标题入场演出（titleProgress 纯函数） —— */
(function () {
  var tp0 = AG.View.titleProgress(0);
  var firstAtZero = tp0.chars[0].alpha === 0;
  var tMid = AG.View.titleProgress(0.2);
  var stagger = tMid.chars[0].alpha > tMid.chars[tMid.chars.length - 1].alpha;
  check('Ti1 标题 t=0 首字未现（alpha=' + tp0.chars[0].alpha + '）、t=0.2 逐字先后（首='
    + tMid.chars[0].alpha.toFixed(2) + ' > 末=' + tMid.chars[3].alpha.toFixed(2) + '）',
    firstAtZero && stagger);

  var T = 5; /* 足够大：演出完全结束 */
  var tpE1 = AG.View.titleProgress(T);
  var settled = tpE1.settled === true && tpE1.chars.every(function (c) { return c.alpha === 1 && c.dx === 0; });
  var tpE2 = AG.View.titleProgress(T + 10);
  /* 停驻锚指入场演出（逐字落位）：chars 与 settled 恒等；pulse 是稳态呼吸
   * 辉光（0..1 周期函数，不属入场演出，不在停驻判据内）。 */
  var frozen = JSON.stringify(tpE1.chars) === JSON.stringify(tpE2.chars)
    && tpE1.settled === tpE2.settled && tpE2.pulse >= 0 && tpE2.pulse <= 1;
  check('Ti2 演出终态停驻：settled=true、全部落位（alpha=1 dx=0）且入场演出更大 t 恒等（pulse 为稳态呼吸不判停驻）', settled && frozen);

  var mono = true;
  var prevA = -1, prevDx = Infinity;
  for (var t = 0; t <= 2.5; t += 0.05) {
    var c = AG.View.titleProgress(t).chars[1]; /* 第二字 */
    if (c.alpha < prevA - 1e-12) mono = false;
    if (Math.abs(c.dx) > prevDx + 1e-12) mono = false;
    prevA = c.alpha;
    prevDx = Math.abs(c.dx);
  }
  check('Ti3 中间推进单调：同字 alpha 单调不减、|dx| 单调不增（滑入收敛）', mono);
})();

/* —— TR 组：状态转场状态机 —— */
(function () {
  var g = AG.Game.game;
  if (g.state !== 'menu') g.toMenu();
  for (var i = 0; i < 3; i++) capturedTick(1 / 60);

  /* TR1：menu→play（径向擦除） */
  g.buttonClick('start');
  var immediate = g.state === 'play' && g.trans.active === true && g.trans.kind === 'wipe';
  var prog = [];
  for (var p = 0; p < 40 && g.trans.active; p++) {
    prog.push(g.trans.t);
    capturedTick(1 / 60);
  }
  var monoT = true;
  for (var q = 1; q < prog.length; q++) if (prog[q] < prog[q - 1] - 1e-12) monoT = false;
  var done = g.trans.active === false;
  check('TR1 menu→play：状态立即就位（state=play + wipe 转场活跃）、进度单调推进并完成（泵 ' + prog.length + ' 帧）',
    immediate && monoT && done);

  /* TR4：完成后状态无损（开局语义完整） */
  var intact = g.tanks.length === 2 && g.phase === 'aim' && g.banner !== null
    && g.turn === 0 && g.round === 1 && AG.View.transitionMask(g).active === false;
  check('TR4 转场完成后状态无损：坦克就位/aim 相位/回合横幅/转场遮罩已撤', intact);

  /* TR2：转场进行中按钮点击被吞（再开一次局并立即点击） */
  if (g.state !== 'menu') g.toMenu();
  for (var c = 0; c < 3; c++) capturedTick(1 / 60);
  g.buttonClick('start');
  var inTrans = g.trans.active === true;
  g.buttonClick('demo');       /* 转场中点击：应被吞 */
  g.buttonClick('settings');   /* 转场中点击：应被吞 */
  var swallowed = g.mode === 'pve' && g.demo === false && g.settingsOpen === false;
  for (var e = 0; e < 40 && g.trans.active; e++) capturedTick(1 / 60);
  /* 转场完成后同一点击生效（对照面：吞的是转场窗，不是按钮本身） */
  g.buttonClick('settings');
  var afterOpen = g.settingsOpen === true;
  if (g.settingsOpen) g.buttonClick('back');
  check('TR2 转场进行中按钮点击被吞（demo/settings 零状态变化），转场完成后同按钮生效（对照）',
    inTrans && swallowed && afterOpen);

  /* TR3：转场挂固定步长时钟（暂停冻结下不推进） */
  if (g.state !== 'menu') g.toMenu();
  for (var c2 = 0; c2 < 3; c2++) capturedTick(1 / 60);
  g.buttonClick('start');
  g.paused = true;             /* 冻结固定步长时钟路径 */
  var tFrozen = g.trans.t;
  for (var f = 0; f < 20; f++) capturedTick(1 / 60);
  var frozenOk = g.trans.active === true && g.trans.t === tFrozen;
  g.paused = false;
  for (var f2 = 0; f2 < 60 && g.trans.active; f2++) capturedTick(1 / 60);
  var resumedOk = g.trans.active === false;
  check('TR3 转场挂固定步长时钟：暂停冻结下 t 不推进（' + tFrozen.toFixed(3) + ' 保持），解除后走完',
    frozenOk && resumedOk);

  /* TR5：play→gameover（fade）→ 完成后按钮可达 */
  AG.Game.startGame(false);
  for (var c3 = 0; c3 < 3; c3++) capturedTick(1 / 60);
  g.overTimer = 0.001;
  var seenFade = false;
  for (var f3 = 0; f3 < 10; f3++) {
    capturedTick(1 / 60);
    if (g.state === 'gameover' && g.trans.active && g.trans.kind === 'fade') seenFade = true;
  }
  for (var f4 = 0; f4 < 40 && g.trans.active; f4++) capturedTick(1 / 60);
  var btn = null;
  AG.View.buttons(g).forEach(function (b) { if (b.id === 'again') btn = b; });
  var againOk = btn !== null;
  g.buttonClick('again');
  var againWorked = g.state === 'play' && g.round === 1;
  check('TR5 play→gameover：fade 转场触发并完成，胜负面 again 按钮可达且点击生效回 play',
    seenFade && againOk && againWorked);

  /* TR6：遮罩视觉方向（公开纯函数 transitionMask 直接采样，方向写反即红） */
  var savedTrans = g.trans;
  var ts = [0.001, 0.2, 0.4, 0.6, 0.8, 0.999];
  var fadeA = [], wipeR = [];
  for (var t6 = 0; t6 < ts.length; t6++) {
    g.trans = { active: true, kind: 'fade', t: ts[t6], dur: 1 };
    fadeA.push(AG.View.transitionMask(g).alpha);
    g.trans = { active: true, kind: 'wipe', t: ts[t6], dur: 1 };
    wipeR.push(AG.View.transitionMask(g).radius);
  }
  g.trans = savedTrans;
  var fadeDown = true, wipeUp = true;
  for (var d6 = 1; d6 < fadeA.length; d6++) {
    if (fadeA[d6] >= fadeA[d6 - 1]) fadeDown = false;
    if (wipeR[d6] <= wipeR[d6 - 1]) wipeUp = false;
  }
  var endpoints = fadeA[0] > 0.9 && fadeA[fadeA.length - 1] < 0.1
    && wipeR[0] < 0.1 && wipeR[wipeR.length - 1] > 0.9;
  /* 终态端点：p=1 时 fade 全透明、wipe 全揭开（clamp01 后精确） */
  g.trans = { active: true, kind: 'fade', t: 1, dur: 1 };
  var fadeEnd = AG.View.transitionMask(g).alpha === 0;
  g.trans = { active: true, kind: 'wipe', t: 1, dur: 1 };
  var wipeEnd = AG.View.transitionMask(g).radius === 1;
  g.trans = savedTrans;
  check('TR6 遮罩视觉方向：fade alpha 随进度严格递减（' + fadeA.map(function (v) { return v.toFixed(2); }).join('→')
    + '，p≈0 近全黑、p→1 透明）、wipe radius 严格递增（' + wipeR.map(function (v) { return v.toFixed(2); }).join('→')
    + '，孔从中心扩大揭开）、终态 fade alpha=0 / wipe radius=1',
    fadeDown && wipeUp && endpoints && fadeEnd && wipeEnd);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
