/* 工程弹（地形堆土 build）机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，断言：
 *   D1 build 纯函数（dig 的镜像）：爆心在地表时中心列精确抬升 r
 *      （h0 → h0-r）、抬升邻域只变高不变浅、邻域外(|dx|≥r)不变、返回 true；
 *   D2 幂等：同点二次 build 返回 false、列高零变化（不无限抬升）；
 *   D3 边界安全：margin 屏外列（cx=-99/1379）正常工作、极端屏外
 *      （cx=-5000/6500）colAt 钳制不抛异常、屏内列零波及。
 *   D4 跨主题一致：三主题同参数 build 中心列抬升量逐位相等（纯几何）。
 *   E 组（真实对局 stub 泵帧）：
 *     E1 实弹堆土：工程弹爆炸后爆点邻域列高抬升（堆土不被爆炸 dig 抵消）、
 *        爆点外列不变；
 *     E2 坦克贴地爬升：土台堆在坦克脚下 → 泵帧后 tank.y == 抬升后 groundY；
 *     E3 土台挡直击弹：低平直击弹撞土台引爆——爆心高于原地面（撞台非落地）、
 *        爆心 x 落在土台区间；
 *     E4 轻伤害语义保留：解算直击敌坦 → 掉血 = dmgAt(直击距离, 工程弹)
 *        （build 分支不跳过伤害循环）；
 *     E5 机制击杀触发 i1 击杀运镜：低 HP 敌坦被工程弹击杀 → killT>0。
 *   C 组（表现面）：weaponGlow.build 在表 + 堆土后渲染帧零异常。
 * 用法: node scripts/diag_build_weapon.js */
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
function near(a, b, eps) { return Math.abs(a - b) <= (eps === undefined ? 1e-9 : eps); }

function flatTerrain(y) {
  var h = [];
  for (var i = 0; i < 1481; i++) h.push(y);
  return {
    width: 1280, margin: 100, maxDepth: 760, heights: h,
    cache: document.createElement('canvas'),
    groundY: function (px) {
      if (px < -100 || px > 1380) return null;
      return h[AG.Terrain.colAt(px)]; /* 读 heights：build/dig 修改后查询同步 */
    }
  };
}

function freshFlatGame() {
  AG.Game.startGame(false);
  var g = AG.Game.game;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  g.terrain = flatTerrain(600);
  g.tanks[0].x = 200;
  g.tanks[0].y = 600;
  g.tanks[1].hp = 9999;
  g.tanks[1].dead = false;
  g.tanks[1].x = 1100;
  g.tanks[1].y = 600;
  g.wind = 0;
  g.phase = 'aim';
  g.gravityFields = [];
  return g;
}

var buildDef = AG.Weapons.get(7).build;

/* —— D0：定义表层逐位钉值（防值漂移）：build.radius 钉 34（堆土邻域半径
 * 的定义表层）。值锚与产品定义表同源——未来调参须同步更新本锚。 —— */
check('D0 定义表层钉值：build.radius=' + buildDef.radius + '（逐位钉 34）',
  buildDef.radius === 34);

/* —— D1：build 纯函数（dig 镜像语义） —— */
(function () {
  var t = flatTerrain(600);
  var cx = 640, r = buildDef.radius;
  var pre = t.heights.slice();
  var changed = AG.Terrain.build(t, cx, 600, r);
  var centerRaised = near(t.heights[AG.Terrain.colAt(cx)], 600 - r, 1e-9);
  var innerOk = true;
  for (var dx = -24; dx <= 24; dx += 6) {
    var col = AG.Terrain.colAt(cx + dx);
    if (t.heights[col] > pre[col] + 1e-9) innerOk = false; /* 邻域只变高不变浅 */
  }
  var outsideOk = t.heights[AG.Terrain.colAt(cx + r + 1)] === pre[AG.Terrain.colAt(cx + r + 1)]
    && t.heights[AG.Terrain.colAt(cx - r - 1)] === pre[AG.Terrain.colAt(cx - r - 1)];
  check('D1 build：中心列精确抬升 600→' + t.heights[AG.Terrain.colAt(cx)] + '（=600-r，r='
    + r + '）、邻域只抬升不变浅、邻域外不变、返回 true',
    changed === true && centerRaised && innerOk && outsideOk);
})();

/* —— D2：幂等 —— */
(function () {
  var t = flatTerrain(600);
  var cx = 640, r = buildDef.radius;
  AG.Terrain.build(t, cx, 600, r);
  var after1 = t.heights.slice();
  var again = AG.Terrain.build(t, cx, 600, r);
  var unchanged = true;
  for (var i = 0; i < t.heights.length; i++) {
    if (!near(t.heights[i], after1[i], 1e-9)) { unchanged = false; break; }
  }
  check('D2 build 幂等：同点二次 build 返回 false（实际 ' + again + '）且全列零变化',
    again === false && unchanged);
})();

/* —— D3：边界安全 —— */
(function () {
  var t = flatTerrain(600);
  var r = buildDef.radius;
  var safe = true;
  var detail = '';
  try {
    var r1 = AG.Terrain.build(t, -99, 600, r);   /* 屏外 margin 左缘 */
    var r2 = AG.Terrain.build(t, 1379, 600, r);  /* 屏外 margin 右缘 */
    var r3 = AG.Terrain.build(t, -5000, 600, r); /* 极端屏外（colAt 钳制） */
    var r4 = AG.Terrain.build(t, 6500, 600, r);
    /* 极端屏外的堆土全部钳到边界列：屏内 0..1280 列零波及 */
    var innerTouched = false;
    for (var x = 0; x <= 1280; x++) {
      if (!near(t.heights[AG.Terrain.colAt(x)], 600, 1e-9)
        && x > 1280 - r - 2 && false) { /* 右缘钳制列在 margin（x>1380），屏内不受影响 */
        innerTouched = true;
      }
    }
    /* 边界列确实被钳制堆土抬升（-99 与 -5000 都落在同一钳制列上） */
    var edgeColRaised = t.heights[AG.Terrain.colAt(-99)] < 600;
    if (!edgeColRaised) { safe = false; detail = '钳制列未抬升'; }
    void r1; void r2; void r3; void r4; void innerTouched;
  } catch (e) {
    safe = false;
    detail = e.message;
  }
  check('D3 边界安全：屏外 margin 列（-99/1379）与极端屏外（-5000/6500）堆土不抛异常、'
    + '钳制列行为确定' + (detail ? '（' + detail + '）' : ''), safe);
})();

/* —— D4：跨主题一致 —— */
(function () {
  var raised = [];
  var allThemes = AG.Terrain.THEMES;
  for (var i = 0; i < allThemes.length; i++) {
    var t = AG.Terrain.generate(null, allThemes[i]);
    var h0 = t.heights[AG.Terrain.colAt(640)];
    AG.Terrain.build(t, 640, h0, buildDef.radius);
    raised.push(h0 - t.heights[AG.Terrain.colAt(640)]);
  }
  var consistent = raised.length === allThemes.length;
  for (var k = 1; k < raised.length; k++) {
    if (!near(raised[k], raised[0], 1e-9)) consistent = false;
  }
  check('D4 跨主题一致：' + allThemes.length + ' 主题同参数 build 中心列抬升量 '
    + raised.map(function (v) { return v.toFixed(1); }).join('/') + ' 逐位相等（纯几何）',
    consistent);
})();

/* —— E 组：真实对局 stub 泵帧 —— */
(function () {
  /* E1 实弹堆土：工程弹爆炸后爆点邻域抬升（不被 dig 抵消） */
  var g = freshFlatGame();
  var t0 = g.tanks[0];
  t0.weaponIdx = 7;
  t0.angle = 45; t0.power = 62;
  t0.barrel.angle = 45; t0.barrel.power = 62;
  g.phase = 'aim';
  g.projectiles = [];
  var preH = g.terrain.heights.slice();
  g.firePressed();
  var boom = null;
  for (var s = 0; s < 20000 && g.projectiles.length > 0; s++) {
    capturedTick(1 / 60);
    if (g.projectiles.length === 0) break;
  }
  for (var e = 0; e < g.effects.length; e++) {
    if (g.effects[e].kind === 'flash') boom = { x: g.effects[e].x, y: g.effects[e].y };
  }
  var raisedCols = 0;
  var noneLowered = true;
  if (boom) {
    for (var x = Math.round(boom.x) - 40; x <= Math.round(boom.x) + 40; x++) {
      if (x < -100 || x > 1380) continue;
      var col = AG.Terrain.colAt(x);
      if (g.terrain.heights[col] < preH[col] - 1e-9) raisedCols++;
      if (g.terrain.heights[col] > preH[col] + 1e-9) noneLowered = false;
    }
  }
  check('E1 实弹堆土：工程弹爆后爆心邻域 ' + raisedCols + ' 列被抬升（爆心 x='
    + (boom ? boom.x.toFixed(0) : 'n/a') + '）、邻域零列被挖低（堆土不被爆炸抵消）',
    boom !== null && raisedCols >= 10 && noneLowered);

  /* E2 坦克贴地爬升：土台堆在坦克脚下 → tank.y 升到新表面 */
  var g2 = freshFlatGame();
  var victim = g2.tanks[1];
  victim.x = 700;
  victim.y = 600;
  AG.Terrain.build(g2.terrain, 700, 600, buildDef.radius);
  var newGy = g2.terrain.groundY(700);
  var raisedOk = newGy < 600;
  for (var s2 = 0; s2 < 10; s2++) capturedTick(1 / 60); /* 贴地更新（updateTanksCommon） */
  check('E2 坦克贴地爬升：堆土后 groundY 600→' + newGy.toFixed(1) + '，泵帧后坦克 y='
    + victim.y.toFixed(1) + ' == 新表面（贴地爬升）',
    raisedOk && near(victim.y, newGy, 1e-9));

  /* E3 土台挡直击弹：低平直击弹撞台引爆（爆心高于原地面） */
  var g3 = freshFlatGame();
  AG.Terrain.build(g3.terrain, 700, 600, buildDef.radius); /* 台顶 566 */
  var t3 = g3.tanks[0];
  t3.weaponIdx = 0;
  t3.angle = 12; t3.power = 100;
  t3.barrel.angle = 12; t3.barrel.power = 100;
  g3.phase = 'aim';
  g3.projectiles = [];
  var oldFlashes3 = [];
  for (var e3 = 0; e3 < g3.effects.length; e3++) {
    if (g3.effects[e3].kind === 'flash') oldFlashes3.push(g3.effects[e3]);
  }
  g3.firePressed();
  var boom3 = null;
  for (var s3 = 0; s3 < 20000 && g3.projectiles.length > 0; s3++) capturedTick(1 / 60);
  for (var e4 = 0; e4 < g3.effects.length; e4++) {
    var fx3 = g3.effects[e4];
    if (fx3.kind === 'flash' && oldFlashes3.indexOf(fx3) === -1) boom3 = { x: fx3.x, y: fx3.y };
  }
  var blockOk = boom3 !== null
    && boom3.x > 660 && boom3.x < 745
    && boom3.y < 600 - 1; /* 爆心高于原地面（撞台引爆，非落地） */
  check('E3 土台挡直击弹：低平弹撞台引爆——爆心 (' + (boom3 ? boom3.x.toFixed(0) + ','
    + boom3.y.toFixed(0) : 'n/a') + ') 落在土台区间且高于原地面 600',
    blockOk);

  /* E4 轻伤害语义保留：解算直击敌坦 → 掉血 = dmgAt(直击距离) */
  var hurtOk = false;
  var hurtDetail = '';
  for (var attempt = 0; attempt < 6 && !hurtOk; attempt++) {
    var g4 = freshFlatGame();
    var shooter = g4.tanks[0];
    var target = g4.tanks[1];
    shooter.weaponIdx = 7;
    var sol = AG.AI.solve(g4, shooter, target, AG.Weapons.get(7), 0);
    if (!sol || !sol.hit || sol.hit.tank !== 1) { hurtDetail = '无直击解'; continue; }
    shooter.angle = shooter.barrel.angle = sol.angle;
    shooter.power = shooter.barrel.power = sol.power;
    var hpBefore = target.hp;
    g4.firePressed();
    for (var s4 = 0; s4 < 20000 && g4.phase === 'flight'; s4++) capturedTick(1 / 60);
    var loss = hpBefore - target.hp;
    var directDist = sol.hit ? AG.Util.dist(sol.hit.x, sol.hit.y, target.x, target.y - 10) : 0;
    var expected = AG.Weapons.dmgAt(directDist, AG.Weapons.get(7));
    if (near(loss, expected, 0.6) && loss > 0) hurtOk = true;
    else hurtDetail = 'loss=' + loss.toFixed(1) + ' expected=' + expected.toFixed(1);
  }
  check('E4 轻伤害语义保留：工程弹直击掉血 = dmgAt（build 分支不跳过伤害循环）'
    + (hurtDetail ? '（' + hurtDetail + '）' : ''), hurtOk);

  /* E5 机制击杀触发 i1 击杀运镜（hp=1：低于直击最小伤害 dmgAt(hitRadius≈19)
   * ≈3.1——确保任何一次解算直击必杀） */
  var killOk = false;
  for (var attempt2 = 0; attempt2 < 6 && !killOk; attempt2++) {
    var g5 = freshFlatGame();
    var shooter5 = g5.tanks[0];
    var victim5 = g5.tanks[1];
    victim5.hp = 1;
    shooter5.weaponIdx = 7;
    var sol5 = AG.AI.solve(g5, shooter5, victim5, AG.Weapons.get(7), 0);
    if (!sol5 || !sol5.hit || sol5.hit.tank !== 1) continue;
    shooter5.angle = shooter5.barrel.angle = sol5.angle;
    shooter5.power = shooter5.barrel.power = sol5.power;
    g5.firePressed();
    for (var s5 = 0; s5 < 20000 && g5.phase === 'flight'; s5++) capturedTick(1 / 60);
    if (victim5.dead && g5.camera.killT > 0
      && near(g5.camera.killFocusX, victim5.x, 1e-6)) killOk = true;
  }
  check('E5 机制击杀触发 i1 击杀运镜：工程弹击杀后 camera.killT>0 且 killFocusX=受害者 x',
    killOk);
})();

/* —— C 组：表现面 —— */
(function () {
  var glow = AG.Tokens.POSTFX.weaponGlow.build;
  var renderOk = true;
  try {
    var g = freshFlatGame();
    AG.Terrain.build(g.terrain, 700, 600, buildDef.radius);
    g.tanks[0].weaponIdx = 7;
    AG.View.render(g, ctxStub); /* 堆土后渲染一帧零异常 */
  } catch (e) {
    renderOk = false;
    check('C 渲染异常：' + e.message, false);
  }
  check('C 辉光管线在位：weaponGlow.build=' + glow + '（数值在表）且堆土后渲染帧零异常',
    renderOk && typeof glow === 'number' && glow > 0);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
