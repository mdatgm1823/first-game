/* 暂停菜单的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧：
 *   F 组（冻结完备性——AC4「固定步长逻辑时钟冻结：连续泵帧后 time/相位/
 *      计时器不变」）：
 *     F1 aim 态暂停：泵帧 120 次 → game.time / phase / turn / 横幅计时 /
 *        炮台参数 / AI 态 全部不变；
 *     F2 flight 态暂停：弹丸在飞时暂停 → 弹丸坐标与 time 冻结；
 *     F3 postfx 计时器冻结：postfxTimer 停走（回合切换不推进）。
 *   A 组（暂停面板动作——AC4「继续/重开/回菜单/设置入口语义正确」，
 *      全部经 buttonAt 命中面驱动）：
 *     A1 暂停态按钮面 = 面板四动作；
 *     A2 继续：paused=false 且 time 恢复推进、对局状态无损（快照对比）；
 *     A3 设置入口：打开设置面板（与主菜单同一按钮行为面）、面板期间时钟
 *        仍冻结、返回后回暂停态且对局状态无损、再继续后无损推进；
 *     A4 重开：新局（turn=0/round=1/paused=false）；
 *     A5 回主菜单：menu 态（paused 解除）；
 *     A6 叠加态（暂停+设置面板）：P 在面板在位被忽略（面板优先，与 help
 *        在位 P 忽略同型）、Esc 先关面板回四动作暂停面板（对局状态无损）、
 *        再按 Esc 恢复对局且面板零残留。
 *   N 组（负路径——AC4「菜单/gameover 态不响应暂停」+ 暂停态动作面拒绝）：
 *     N1 menu 态 togglePause 与 P 键均不进暂停；
 *     N2 gameover 态 togglePause 不进暂停；
 *     N3 暂停态人类动作全拒：firePressed / selectWeapon / aimDrag+releaseDrag
 *        被拒（无弹丸、弹药不动、相位不动）。
 * 用法: node scripts/diag_pause.js */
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
var keydownHandlers = [];
global.window = global;
global.location = { search: '' };
global.requestAnimationFrame = function () {};
global.setInterval = function (cb) { capturedTick = cb; return 0; };
global.addEventListener = function (type, fn) {
  if (type === 'keydown') keydownHandlers.push(fn);
};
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
function pressKey(key) {
  var ev = { key: key, preventDefault: function () {} };
  for (var i = 0; i < keydownHandlers.length; i++) keydownHandlers[i](ev);
}
function buttonById(g, id) {
  var list = AG.View.buttons(g);
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === id) return list[i];
  }
  return null;
}
function clickViaButtonAt(g, id) {
  var b = buttonById(g, id);
  if (!b) return false;
  var hit = AG.View.buttonAt(g, b.x + b.w / 2, b.y + b.h / 2);
  if (!hit || hit.id !== id) return false;
  g.buttonClick(id);
  return true;
}
function tankSnap(t) {
  return { x: t.x, y: t.y, angle: t.angle, power: t.power, hp: t.hp, widx: t.weaponIdx,
    a0: t.ammo.standard, a1: t.ammo.heavy, a2: t.ammo.cluster, a3: t.ammo.triple, a4: t.ammo.bunker };
}
function snapEqual(a, b) {
  for (var k in a) { if (a[k] !== b[k]) return false; }
  return true;
}

/* —— F1：aim 态冻结 —— */
(function () {
  AG.Game.startGame(false);
  var g = AG.Game.game;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  g.phase = 'aim';
  g.togglePause();
  var t0 = g.tanks[0], t1 = g.tanks[1];
  var snap = {
    time: g.time, phase: g.phase, turn: g.turn, bannerT: g.banner ? g.banner.t : -1,
    postfx: g.postfxTimer, over: g.overTimer,
    t0: tankSnap(t0), t1: tankSnap(t1), ai: JSON.stringify(g.ai),
    proj: g.projectiles.length, effects: g.effects.length
  };
  for (var s = 0; s < 120; s++) capturedTick(1 / 60);
  var frozen = g.time === snap.time && g.phase === snap.phase && g.turn === snap.turn
    && (g.banner ? g.banner.t : -1) === snap.bannerT
    && g.postfxTimer === snap.postfx && g.overTimer === snap.over
    && snapEqual(snap.t0, tankSnap(g.tanks[0])) && snapEqual(snap.t1, tankSnap(g.tanks[1]))
    && JSON.stringify(g.ai) === snap.ai && g.projectiles.length === snap.proj
    && g.effects.length === snap.effects
    && g.paused === true && g.state === 'play';
  check('F1 aim 态暂停后泵帧 120 帧：time/相位/回合/横幅/计时器/炮台/AI/特效场全部不变（时钟冻结）', frozen);
  returnGame = g;
})();
var returnGame;

/* —— F2/F3：flight 与 postfx 冻结 —— */
(function () {
  var g = returnGame;
  g.togglePause(); /* 恢复 */
  for (var i = 0; i < 5; i++) capturedTick(1 / 60);
  g.phase = 'aim';
  var ammoBefore = g.tanks[0].ammo.standard;
  g.firePressed(); /* 发射进 flight（标准弹无限） */
  var inFlight = g.phase === 'flight' && g.projectiles.length > 0 && g.tanks[0].ammo.standard === ammoBefore;
  var p = g.projectiles[0];
  var px = p ? p.x : -1, py = p ? p.y : -1;
  var tSnap = g.time;
  g.togglePause();
  for (var s = 0; s < 90; s++) capturedTick(1 / 60);
  var pFrozen = p && p.x === px && p.y === py && g.time === tSnap && g.phase === 'flight';
  check('F2 flight 态暂停：弹丸坐标（' + (px | 0) + ',' + (py | 0) + '）与 time 泵帧 90 帧冻结', inFlight && pFrozen);

  g.togglePause(); /* 恢复：弹丸继续飞行至 postfx */
  var guard = 0;
  while (g.phase !== 'postfx' && guard++ < 12000) capturedTick(1 / 60);
  g.togglePause();
  var postfx = g.postfxTimer;
  for (var s2 = 0; s2 < 60; s2++) capturedTick(1 / 60);
  var postFrozen = g.paused === true && g.postfxTimer === postfx;
  check('F3 postfx 态暂停：结算计时器 ' + postfx.toFixed(3) + ' 泵帧 60 帧不变（回合切换不推进）', postFrozen);
  g.togglePause();
  var guard2 = 0;
  while (g.phase !== 'aim' && guard2++ < 12000 && g.state === 'play') capturedTick(1 / 60);
})();

/* —— A 组：暂停面板动作（buttonAt 命中面驱动） —— */
(function () {
  var g = returnGame;
  g.phase = 'aim';
  g.togglePause();
  var ids = AG.View.buttons(g).map(function (b) { return b.id; });
  var faceOk = ['resume', 'restart', 'pausemenu', 'pausesettings'].every(function (id) {
    return ids.indexOf(id) >= 0;
  });
  check('A1 暂停态按钮面 = [resume,restart,pausemenu,pausesettings]（实际 ' + ids.join(',') + '）', faceOk && g.paused);

  /* A3 设置入口：打开设置面板（与主菜单同一行为面）、面板期间时钟仍冻结 */
  var t0 = g.time;
  var pre = tankSnap(g.tanks[0]);
  var opened = clickViaButtonAt(g, 'pausesettings');
  var sameFace = buttonById(g, 'vol') !== null && buttonById(g, 'back') !== null
    && buttonById(g, 'resume') === null; /* 按钮面已切到设置面板（同一 settingsButtons 面） */
  for (var s = 0; s < 60; s++) capturedTick(1 / 60);
  var stillFrozen = g.time === t0 && g.paused === true && g.settingsOpen === true;
  check('A3 设置入口打开设置面板（buttonAt 命中）：面板按钮面与主菜单同面（vol/back 在、resume 消失），'
    + '面板期间泵帧 60 帧时钟仍冻结', opened && sameFace && stillFrozen);

  /* 返回暂停态：back → settingsOpen=false、paused 仍 true、对局状态无损 */
  var backOk = clickViaButtonAt(g, 'back');
  var backState = g.settingsOpen === false && g.paused === true && g.state === 'play'
    && snapEqual(pre, tankSnap(g.tanks[0]));
  check('A3 从设置返回暂停态：面板关、暂停保持、炮台快照无损', backOk && backState);

  /* 继续：恢复推进（状态无损） */
  var resumeOk = clickViaButtonAt(g, 'resume');
  for (var s2 = 0; s2 < 10; s2++) capturedTick(1 / 60);
  var resumed = resumeOk && g.paused === false && g.time > t0 && g.state === 'play';
  check('A2 继续按钮：paused=false 且 time 恢复推进（' + t0.toFixed(3) + '→' + g.time.toFixed(3)
    + '）、对局状态无损', resumed);

  /* A4 重开 */
  g.togglePause();
  var roundBefore = g.round;
  var restartOk = clickViaButtonAt(g, 'restart');
  var restarted = restartOk && g.paused === false && g.round === 1 && g.turn === 0
    && g.state === 'play' && g.projectiles.length === 0;
  check('A4 重开按钮：新局（round=' + g.round + ' turn=' + g.turn + ' paused=false，重开前 round=' + roundBefore + '）',
    restarted);
  /* 重开触发入局径向擦除转场（i1 转场状态机）：转场进行中按钮点击被吞，
   * 泵帧至转场完成再驱动后续面板动作。 */
  for (var rw = 0; rw < 40 && g.trans.active; rw++) capturedTick(1 / 60);
  check('A4b 重开转场：入局径向擦除在泵帧后完成（trans.active=false）', g.trans.active === false);

  /* A5 回主菜单 */
  g.togglePause();
  var menuOk = clickViaButtonAt(g, 'pausemenu');
  var toMenuOk = menuOk && g.state === 'menu' && g.paused === false && g.settingsOpen === false;
  check('A5 回主菜单按钮：state=menu 且暂停态解除', toMenuOk);
})();

/* —— A6：叠加态（暂停 + 设置面板在位）的 Esc/P 语义 —— */
(function () {
  var g = returnGame;
  if (g.state !== 'play' || g.paused) { AG.Game.startGame(false); g = AG.Game.game; }
  for (var i = 0; i < 40 && g.trans.active; i++) capturedTick(1 / 60); /* 等入局转场完成（转场中面板点击被吞） */
  g.phase = 'aim';
  g.togglePause();
  var pre = tankSnap(g.tanks[0]);
  var opened = clickViaButtonAt(g, 'pausesettings') && g.paused === true && g.settingsOpen === true;
  /* P 在设置面板在位被忽略（与 help 在位 P 忽略同型：面板优先、下层不动作） */
  pressKey('p');
  var pIgnored = g.paused === true && g.settingsOpen === true && g.state === 'play';
  /* Esc 先关面板：回四动作暂停面板、暂停保持、对局状态无损 */
  pressKey('Escape');
  var pauseFace = buttonById(g, 'resume') !== null && buttonById(g, 'pausesettings') !== null
    && buttonById(g, 'vol') === null && buttonById(g, 'back') === null;
  var escClosed = g.settingsOpen === false && g.paused === true && g.state === 'play'
    && pauseFace && snapEqual(pre, tankSnap(g.tanks[0]));
  /* 再按 Esc（无面板叠加）：恢复对局、面板零残留 */
  pressKey('Escape');
  var resumed = g.paused === false && g.settingsOpen === false && g.state === 'play';
  check('A6 暂停态叠加设置面板：P 被忽略（面板优先）、Esc 先关面板回四动作暂停面板'
    + '（暂停保持、炮台快照无损）、再 Esc 恢复对局且面板零残留',
    opened && pIgnored && escClosed && resumed);
})();

/* —— N 组：负路径 —— */
(function () {
  /* N1 menu 态 */
  var g = returnGame;
  if (g.state !== 'menu') g.toMenu();
  var r1 = g.togglePause();
  pressKey('p');
  var n1 = r1 === false && g.paused === false && g.state === 'menu';
  check('N1 menu 态：togglePause 返回 false 且 P 键不进暂停（菜单不响应暂停）', n1);

  /* N2 gameover 态：泵帧跑完一局进 gameover */
  AG.Game.startGame(false);
  var g2 = AG.Game.game;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  var guard = 0;
  while (g2.state === 'play' && guard++ < 80000) {
    if (g2.phase === 'aim' && g2.turn === 0 && !g2.paused) {
      g2.firePressed();
    }
    capturedTick(1 / 60);
  }
  var r2 = g2.togglePause();
  var n2 = g2.state === 'gameover' && r2 === false && g2.paused === false;
  check('N2 gameover 态（发射 ' + (g2.stats.shots[0] + g2.stats.shots[1]) + ' 炮 winner=' + g2.winner
    + '）：togglePause 不进暂停', n2);

  /* N3 暂停态人类动作全拒 */
  AG.Game.startGame(false);
  var g3 = AG.Game.game;
  for (var i2 = 0; i2 < 30; i2++) capturedTick(1 / 60);
  g3.phase = 'aim';
  g3.togglePause();
  var t0 = g3.tanks[0];
  var before = tankSnap(t0);
  var projBefore = g3.projectiles.length;
  g3.firePressed();
  g3.selectWeapon(1);
  g3.useItem(0);
  g3.aimDrag(t0.x + 200, t0.y - 200);
  g3.releaseDrag();
  var projAfter = g3.projectiles.length;
  var rejected = g3.phase === 'aim' && projAfter === projBefore
    && snapEqual(before, tankSnap(t0)) && g3.preview === null;
  check('N3 暂停态 firePressed/selectWeapon/useItem/aimDrag+releaseDrag 全部被拒'
    + '（无弹丸、弹药/弹种/道具不动、无预览、相位不变）', rejected);
  g3.togglePause();
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
