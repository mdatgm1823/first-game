/* fire 弹药防线与 AI 弹种同步的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，
 * 驱动真实游戏循环断言：
 *   1) 键盘发射（firePressed）在 ammoLeft<=0 时被拒绝：不产生弹丸、弹药不变负；
 *   2) 拖拽松开（releaseDrag）在 ammoLeft<=0 时被拒绝：同上；
 *   3) 弹种切换（selectWeapon）对耗尽弹种仍被拒绝（与发射路径行为一致）；
 *   4) 有弹药时（含限量 1 发与标准无限）发射照常工作；
 *   5) AI 实弹弹种与 plan.weaponIdx 一致（解算弹种 = 发射弹种），弹药扣在正确弹种上；
 *   6) AI 计划弹种异常耗尽时回退标准弹发射、回合不卡死；
 *   7) demo 模式整局泵帧：任何时刻无负弹药、无 NaN、能完成整局。
 * 用法: node scripts/diag_fire_guard.js */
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

/* 确定性平坦地形（与 diag_touch_reach 同型——第 2 轮 C4 归因的同根因修复）：
 * 段 2 的「最后一发合法打出」依赖 aimDrag 产生 ≥3 弹道采样点（releaseDrag
 * 门禁 preview.samples≥3），随机地形偶发在炮口前方生成近峰使弹道 <3 采样
 * 点不发射——suite 级偶发红（suite_run1 实录）。压平 y=740 后弹道恒在高处
 * 飞行、发射确定性发生；锚测的是耗尽拒绝防线，不是随机地形能否挡住弹道。 */
function flatTerrain(y) {
  var COLS = 1481; /* = W + MARGIN*2 + 1（terrain.js 常量同值） */
  var h = [];
  for (var i = 0; i < COLS; i++) h.push(y);
  return {
    width: 1280, margin: 100, heights: h, maxDepth: 760,
    groundY: function () { return y; },
    cache: { width: 0, height: 0 }
  };
}

function freshPlayerGame() {
  AG.Game.startGame(false);
  var g = AG.Game.game;
  g.terrain = flatTerrain(740);
  for (var i = 0; i < 30; i++) capturedTick(1 / 60); /* 过掉开场横幅计时 */
  g.phase = 'aim';
  return g;
}

/* —— 1) firePressed 耗尽拒绝 —— */
var g = freshPlayerGame();
var t0 = g.tanks[0];
t0.weaponIdx = 1;
t0.ammo['heavy'] = 1;
var fired = [];
for (var shot = 0; shot < 3; shot++) {
  g.phase = 'aim';
  g.projectiles = [];
  g.firePressed();
  fired.push({ left: t0.ammo['heavy'], flying: g.projectiles.length });
}
check('firePressed 限量 1 发恰好打 1 发（3→打后 0，第 2/3 次被拒）',
  fired[0].left === 0 && fired[0].flying === 1
  && fired[1].left === 0 && fired[1].flying === 0
  && fired[2].left === 0 && fired[2].flying === 0);
var dryText = g.effects.some(function (e) { return e.kind === 'text' && /已耗尽/.test(e.text); });
check('耗尽拒绝有游戏内反馈浮字', dryText);

/* —— 2) releaseDrag 耗尽拒绝 —— */
g = freshPlayerGame();
t0 = g.tanks[0];
t0.weaponIdx = 2;
t0.ammo['cluster'] = 1;
g.phase = 'aim';
g.projectiles = [];
g.aimDrag(t0.x + 200, t0.y - 200);
g.releaseDrag(); /* 最后一发合法打出 */
var legalDrag = t0.ammo['cluster'] === 0 && g.projectiles.length === 1;
/* 打完后继续拖拽并松开：必须被拒 */
g.phase = 'aim';
g.projectiles = [];
g.aimDrag(t0.x + 200, t0.y - 200);
var hadPreview = !!(g.preview && g.preview.samples && g.preview.samples.length >= 3);
g.releaseDrag();
check('releaseDrag 耗尽后拖拽松开不发射、弹药不变负',
  legalDrag && hadPreview && t0.ammo['cluster'] === 0 && g.projectiles.length === 0);

/* —— 3) selectWeapon 对耗尽弹种仍拒绝 —— */
g = freshPlayerGame();
t0 = g.tanks[0];
t0.ammo['heavy'] = 0;
g.selectWeapon(1);
var keptAfterSelect = t0.weaponIdx !== 1;
/* 对照：有弹药时可正常切换 */
t0.ammo['cluster'] = 1;
g.selectWeapon(2);
check('selectWeapon 耗尽拒绝/有弹药放行（两路径行为一致）',
  keptAfterSelect && t0.weaponIdx === 2);

/* —— 4) 标准弹（无限）照常发射 —— */
g = freshPlayerGame();
t0 = g.tanks[0];
g.selectWeapon(0);
g.firePressed();
check('标准弹无限弹药发射照常', g.projectiles.length === 1
  && t0.ammo['standard'] === Infinity);

/* —— 5) AI 实弹弹种与 plan 一致 —— */
AG.Game.startGame(true);
g = AG.Game.game;
for (var i = 0; i < 30; i++) capturedTick(1 / 60);
var fires = [];
for (var step = 0; step < 120000 && fires.length < 14; step++) {
  capturedTick(1 / 60);
  var flying = g.projectiles.length;
  if (flying > 0 && prevFlying === 0) { /* 只记录 0→>0 的首发事件（集束分裂不计） */
    var shooter = g.tanks[g.turn];
    var plan = g.aiPlan;
    fires.push({
      tank: shooter.weaponIdx,
      plan: plan ? plan.weaponIdx : null,
      id: g.projectiles[g.projectiles.length - 1].weapon.id,
      heavy: shooter.ammo['heavy'],
      cluster: shooter.ammo['cluster']
    });
  }
  prevFlying = flying;
}
var allSync = fires.length > 0 && fires.every(function (f) {
  return f.plan !== null && f.tank === f.plan;
});
/* 弹种 id 与 weaponIdx 对应 */
var allIdMatch = fires.every(function (f) {
  return AG.Weapons.get(f.tank).id === f.id;
});
var noNegAmmo = fires.every(function (f) { return f.heavy >= 0 && f.cluster >= 0; });
var usedSpecial = fires.some(function (f) { return f.plan > 0; });
check('AI 观察到 ' + fires.length + ' 次发射且覆盖限量弹种（plan>0 出现 ' + usedSpecial + '）',
  fires.length >= 10 && usedSpecial);
check('AI 每次发射：tank.weaponIdx === plan.weaponIdx', allSync);
check('AI 每次发射：弹丸弹种与 weaponIdx 对应', allIdMatch);
check('AI 弹药永不变负', noNegAmmo);

/* —— 6) AI 计划弹种异常耗尽 → 回退标准弹，回合不卡死 —— */
var fallbackOk = false;
for (var attempt = 0; attempt < 6 && !fallbackOk; attempt++) {
  AG.Game.startGame(true);
  g = AG.Game.game;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  /* 等 AI 进入 aim 阶段且计划弹种是限量弹 */
  for (var s2 = 0; s2 < 3000; s2++) {
    capturedTick(1 / 60);
    if (g.aiPlan && g.ai && g.ai.stage === 'aim' && g.aiPlan.weaponIdx > 0) break;
  }
  if (!(g.aiPlan && g.aiPlan.weaponIdx > 0)) continue;
  var shooter = g.tanks[g.turn];
  shooter.ammo[AG.Weapons.get(g.aiPlan.weaponIdx).id] = 0; /* 异常耗尽计划弹种 */
  for (var s3 = 0; s3 < 3000 && g.phase !== 'flight'; s3++) capturedTick(1 / 60);
  fallbackOk = g.phase === 'flight'
    && shooter.weaponIdx === 0
    && g.projectiles.length === 1
    && g.projectiles[0].weapon.id === 'standard';
}
check('AI 计划弹种异常耗尽时回退标准弹且回合推进（不卡死）', fallbackOk);

/* —— 7) demo 整局泵帧：无负弹药 / 无 NaN / 能完成整局 —— */
var gameDone = false;
var negSeen = false;
AG.Game.startGame(true);
g = AG.Game.game;
for (var i = 0; i < 30; i++) capturedTick(1 / 60);
for (var s4 = 0; s4 < 180000 && !gameDone; s4++) {
  capturedTick(1 / 60);
  for (var ti = 0; ti < g.tanks.length; ti++) {
    var tk = g.tanks[ti];
    if (tk.ammo['heavy'] < 0 || tk.ammo['cluster'] < 0) negSeen = true;
    if (isNaN(tk.hp) || isNaN(tk.x) || isNaN(tk.y)) negSeen = true;
  }
  if (g.state === 'gameover') gameDone = true;
}
check('demo 泵帧完成整局（state=gameover）', gameDone);
check('demo 全程无负弹药、无 NaN', !negSeen);

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
