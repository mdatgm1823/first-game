/* 重力异常弹机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，断言：
 *   F1 定义表层：gravityField.radius/life/force 全正数值（场半径/寿命/强度
 *      在定义表层机械可断言——AC 措辞锚面）。
 *   F2 引爆展开：gravity 弹触地爆炸 → gravityFields 恰 1 个场、字段逐位
 *      等于定义表（x/y=爆点、radius/life/force 表值）。
 *   F3 场内纯逻辑加速度：空中静止测试弹（makeProjectile 公开面构造）泵
 *      1 帧（4 物理子步）——「带场速度增量 − 无场对照增量」= 场贡献，
 *      逐位等于 force×步数×(弹丸→场心) 单位向量（指向场心）；
 *      场心正上方与斜上两方位各验一次（方向语义）。对照差分消去重力与风。
 *   F4 场外不受影响：场心远离弹道时同参数弹丸与无场对照逐帧全等。
 *   F5 场过期恢复：寿命走完 → fields 清空 → 后续弹丸与无场对照全等。
 *   F6 零伤害：gravity 弹实弹爆后 heights 全列不变 + 全坦克 hp 不变
 *      （对地形/坦克无伤害——敌坦放在爆点近旁仍零伤害）。
 *   F7 弹道确定性弯曲与复现：场在位时标准弹穿越场区 → 末端与无场基线
 *      分离 ≥50px；同参数两次重放路径逐位全等。
 *   C 组（表现面）：weaponGlow.gravity 在表 + 携场状态渲染帧零异常。
 * 用法: node scripts/diag_gravity_field.js */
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
      return h[AG.Terrain.colAt(px)]; /* 读 heights：地形修改后查询同步 */
    }
  };
}

/* 布置一局确定性平地玩家局（风=0、玩家炮位固定、无 AI 干扰面） */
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

/* 固定参数发射一发 gravity 弹并泵完整段飞行（返回爆点）。
 * 前置：调用方已布置 freshFlatGame/地形/位置——本函数只发射与泵帧。 */
function detonateGravityAt(g, angle, power) {
  var t0 = g.tanks[0];
  g.overTimer = 0;
  t0.weaponIdx = 6;
  t0.angle = angle; t0.power = power;
  t0.barrel.angle = angle; t0.barrel.power = power;
  g.phase = 'aim';
  g.projectiles = [];
  var oldFlashes = [];
  for (var e0 = 0; e0 < g.effects.length; e0++) {
    if (g.effects[e0].kind === 'flash') oldFlashes.push(g.effects[e0]);
  }
  g.firePressed();
  if (g.phase !== 'flight') return null;
  for (var s = 0; s < 20000 && g.projectiles.length > 0; s++) capturedTick(1 / 60);
  var boom = null;
  for (var e = 0; e < g.effects.length; e++) {
    var fx = g.effects[e];
    if (fx.kind === 'flash' && oldFlashes.indexOf(fx) === -1) boom = { x: fx.x, y: fx.y };
  }
  return boom;
}

/* 固定参数发射标准弹，返回逐帧位置路径（前置同上） */
function flyStandard(g, angle, power, maxTicks) {
  var t0 = g.tanks[0];
  g.overTimer = 0;
  t0.weaponIdx = 0;
  t0.angle = angle; t0.power = power;
  t0.barrel.angle = angle; t0.barrel.power = power;
  g.phase = 'aim';
  g.projectiles = [];
  g.firePressed();
  var path = [];
  for (var s = 0; s < (maxTicks || 4000) && g.projectiles.length > 0; s++) {
    capturedTick(1 / 60);
    if (g.projectiles.length > 0) path.push({ x: g.projectiles[0].x, y: g.projectiles[0].y });
  }
  return path;
}

/* —— F1：定义表层 —— */
var gfDef = AG.Weapons.get(6).gravityField;
check('F1 定义表层机械可读：gravityField.radius=' + gfDef.radius + ' life=' + gfDef.life
  + ' force=' + gfDef.force + '（逐位钉 150/3.2/520——场参数值漂移在此变红）',
  gfDef.radius === 150 && gfDef.life === 3.2 && gfDef.force === 520);

/* —— F2：引爆展开与字段一致性 —— */
(function () {
  var g = freshFlatGame();
  var boom = detonateGravityAt(g, 60, 55);
  var fs0 = g.gravityFields;
  var ok = boom !== null && fs0.length === 1
    && near(fs0[0].x, boom.x, 1e-9) && near(fs0[0].y, boom.y, 1e-9)
    && fs0[0].radius === gfDef.radius && fs0[0].life === gfDef.life
    && fs0[0].force === gfDef.force
    && fs0[0].left > 0 && fs0[0].left <= gfDef.life;
  check('F2 引爆展开：gravity 弹触地爆后 gravityFields 恰 1 场，x/y=爆点、'
    + 'radius/life/force 逐位等于定义表，left ∈ (0, life]',
    ok);
})();

/* —— F3：场内纯逻辑加速度（方向指向场心、大小=force×步数） —— */
(function () {
  var STEP = AG.Physics.STEP;
  var SUBSTEPS = 4; /* 1 帧 = 4 物理子步 */
  var CENTER = { x: 640, y: 480 }; /* 空中场心（平地 y=600 之上） */
  function probeFieldDelta(px, py) {
    /* 同参数测速：带场局与无场对照局各构造一枚空中静止测试弹（标准弹、
     * vx=vy=0、风=0），泵 1 帧，返回速度向量差=场贡献（重力/风已消去）。 */
    function run(withField) {
      var gr = freshFlatGame();
      gr.phase = 'flight';
      gr._flightAcc = 0;
      if (withField) {
        gr.gravityFields.push({
          x: CENTER.x, y: CENTER.y, radius: 170, life: 4, left: 4, force: gfDef.force
        });
      }
      var probe = AG.Entities.makeProjectile({
        x: px, y: py, vx: 0, vy: 0,
        weapon: AG.Weapons.get(0), ownerIdx: 0
      });
      gr.projectiles = [probe];
      capturedTick(1 / 60);
      return { vx: probe.vx, vy: probe.vy };
    }
    var withF = run(true);
    var noF = run(false);
    return { dx: withF.vx - noF.vx, dy: withF.vy - noF.vy };
  }

  /* 方位一：场心正上方 60px → 场贡献 = (0, +force×4×STEP)（向下指场心） */
  var above = probeFieldDelta(CENTER.x, CENTER.y - 60);
  var exp = gfDef.force * SUBSTEPS * STEP;
  check('F3 场内纯逻辑加速度（场心正上方 60px）：场贡献=(' + above.dx.toFixed(4) + ','
    + above.dy.toFixed(4) + ') == (0, +force×4×STEP=' + exp.toFixed(4) + ')——指向场心',
    near(above.dx, 0, 1e-6) && near(above.dy, exp, 1e-6));

  /* 方位二：场心斜上（左 96 / 上 72，d=120）→ 初始单位向量 (0.8, 0.6) 指场心。
   * 容差 0.05（≈理论值 0.7%）：4 个子步内弹丸向场心移动后方向向量逐子步
   * 重算（向心场物理正确行为），首子步方向语义在容差内断言。 */
  var diag = probeFieldDelta(CENTER.x - 96, CENTER.y - 72);
  var expX = exp * 0.8, expY = exp * 0.6;
  check('F3 场内纯逻辑加速度（斜上 96/72, d=120）：场贡献=(' + diag.dx.toFixed(4) + ','
    + diag.dy.toFixed(4) + ') ≈ force×4×STEP×(0.8,0.6)=(' + expX.toFixed(4) + ','
    + expY.toFixed(4) + ')——归一方向指向场心',
    near(diag.dx, expX, 0.05) && near(diag.dy, expY, 0.05));
})();

/* —— F4：场外不受影响 —— */
(function () {
  function pathWithFieldAt(cx, cy) {
    var gr = freshFlatGame();
    gr.gravityFields.push({ x: cx, y: cy, radius: 150, life: 3.2, left: 3.2, force: 520 });
    return flyStandard(gr, 30, 50);
  }
  var pathF = pathWithFieldAt(950, 300); /* 场心远离 30°/50 弹道 */
  var grN = freshFlatGame();
  var pathN = flyStandard(grN, 30, 50);
  var outsideOk = pathF.length === pathN.length && pathF.length > 5;
  if (outsideOk) {
    for (var i = 0; i < pathF.length; i++) {
      if (!near(pathF[i].x, pathN[i].x, 1e-9) || !near(pathF[i].y, pathN[i].y, 1e-9)) {
        outsideOk = false;
        break;
      }
    }
  }
  check('F4 场外不受影响：场心 (950,300) 远离弹道，' + pathF.length
    + ' 帧位置与无场对照逐位全等', outsideOk);
})();

/* —— F5：场过期恢复 —— */
(function () {
  var gr = freshFlatGame();
  gr.gravityFields.push({ x: 640, y: 480, radius: 170, life: 0.5, left: 0.5, force: 520 });
  gr.phase = 'aim'; /* 玩家回合 aim：updateGravityFields 在 play 通用区照常推进 */
  var ticks = Math.ceil(0.6 * 60);
  for (var s = 0; s < ticks; s++) capturedTick(1 / 60);
  var expired = gr.gravityFields.length === 0;
  /* 过期后再飞一枚穿越原场区的弹：与无场对照全等 */
  var pathAfter = flyStandard(gr, 40, 70);
  var grN = freshFlatGame();
  var pathN = flyStandard(grN, 40, 70);
  var afterOk = expired && pathAfter.length === pathN.length && pathAfter.length > 5;
  if (afterOk) {
    for (var i2 = 0; i2 < pathAfter.length; i2++) {
      if (!near(pathAfter[i2].x, pathN[i2].x, 1e-9) || !near(pathAfter[i2].y, pathN[i2].y, 1e-9)) {
        afterOk = false;
        break;
      }
    }
  }
  check('F5 场过期恢复：寿命走完 fields 清空（expired=' + expired + '），后续弹丸 '
    + pathAfter.length + ' 帧与无场常态逐位全等', expired && afterOk);
})();

/* —— F6：场对地形/坦克零伤害 —— */
(function () {
  var g = freshFlatGame();
  /* 敌方坦克放在弹道落点近旁（<blast 距离内也必须零伤害） */
  g.tanks[1].x = 560;
  g.tanks[1].y = 600;
  var preH = g.terrain.heights.slice();
  var preHp = [g.tanks[0].hp, g.tanks[1].hp];
  var boom = detonateGravityAt(g, 20, 44);
  var distToVictim = boom ? AG.Util.dist(boom.x, boom.y, g.tanks[1].x, g.tanks[1].y - 10) : null;
  var postH = g.terrain.heights;
  var terrainUnchanged = true;
  for (var i = 0; i < postH.length; i++) {
    if (!near(postH[i], preH[i], 1e-9)) { terrainUnchanged = false; break; }
  }
  var hpUnchanged = g.tanks[0].hp === preHp[0] && g.tanks[1].hp === preHp[1];
  check('F6 零伤害：gravity 弹实弹爆（爆心距敌坦 d='
    + (distToVictim !== null ? distToVictim.toFixed(0) : 'n/a') + 'px）后 heights '
    + preH.length + ' 列全不变、坦克 hp 不变（hp0=' + g.tanks[0].hp + ' hp1='
    + g.tanks[1].hp + '）、场照常展开（fields=' + g.gravityFields.length + '）',
    boom !== null && terrainUnchanged && hpUnchanged && g.gravityFields.length === 1);
})();

/* —— F7：弹道确定性弯曲 + 复现 —— */
(function () {
  function curvedPath() {
    var gr = freshFlatGame();
    gr.gravityFields.push({ x: 700, y: 500, radius: 200, life: 4, left: 4, force: 900 });
    return flyStandard(gr, 40, 70);
  }
  var pathC1 = curvedPath();
  var pathC2 = curvedPath();
  var grN = freshFlatGame();
  var pathN = flyStandard(grN, 40, 70);
  var endC = pathC1[pathC1.length - 1];
  var endN = pathN[pathN.length - 1];
  var sep = Math.abs(endC.x - endN.x);
  var detOk = pathC1.length === pathC2.length && pathC1.length > 5;
  if (detOk) {
    for (var d = 0; d < pathC1.length; d++) {
      if (!near(pathC1[d].x, pathC2[d].x, 1e-9) || !near(pathC1[d].y, pathC2[d].y, 1e-9)) {
        detOk = false;
        break;
      }
    }
  }
  check('F7 弹道确定性弯曲：带场末端 x=' + endC.x.toFixed(1) + ' vs 无场 x='
    + endN.x.toFixed(1) + '（分离 ' + sep.toFixed(1) + 'px ≥ 50）且两次重放 '
    + pathC1.length + ' 帧逐位全等',
    sep >= 50 && detOk);
})();

/* —— F8：新局清空跨局残留场（防回退锚）——startGame 重置 gravityFields
 * （防跨局场泄漏：上一局的场不该带进新局）。注入残留场后重开对局，
 * 断言清空——pve 与 timed 两模式各验一次（重置在同一 startGame 路径）。
 * startGame 清场分支被删时本锚变红。 */
(function () {
  AG.Game.startGame(false);
  var g8 = AG.Game.game;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  g8.gravityFields.push({ x: 640, y: 500, radius: 150, life: 3.2, left: 3.0, force: 520 });
  g8.gravityFields.push({ x: 800, y: 520, radius: 150, life: 3.2, left: 3.0, force: 520 });
  var leaked8 = g8.gravityFields.length; /* 残留在位（注入成功） */
  AG.Game.startGame(false);
  var clearedPve = AG.Game.game.gravityFields.length === 0;
  AG.Game.startGame('timed');
  for (var j = 0; j < 30; j++) capturedTick(1 / 60);
  AG.Game.game.gravityFields.push({ x: 640, y: 500, radius: 150, life: 3.2, left: 3.0, force: 520 });
  AG.Game.startGame('timed');
  var clearedTimed = AG.Game.game.gravityFields.length === 0;
  check('F8 新局清空跨局残留场：注入 ' + leaked8 + ' 个残留场后 pve 重开清空='
    + clearedPve + '、timed 重开清空=' + clearedTimed + '（startGame 重置面）',
    leaked8 === 2 && clearedPve && clearedTimed);
})();

/* —— C 组：表现面 —— */
(function () {
  var glow = AG.Tokens.POSTFX.weaponGlow.gravity;
  var renderOk = true;
  try {
    var g = freshFlatGame();
    g.gravityFields.push({ x: 640, y: 550, radius: 150, life: 3.2, left: 2.0, force: 520 });
    AG.View.render(g, ctxStub); /* 携场状态渲染一帧（drawGravityFields 路径） */
  } catch (e) {
    renderOk = false;
    check('C 渲染异常：' + e.message, false);
  }
  check('C 辉光管线在位：weaponGlow.gravity=' + glow + '（数值在表）且携场状态渲染帧零异常',
    renderOk && typeof glow === 'number' && glow > 0);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
