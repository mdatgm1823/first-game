/* AC 行为防回退机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，
 * 为三条 AC 行为子句各补一组锚（每条质疑对应的注入实验必须只转红对应组）：
 *   W 组（AC2「弹道受重力与风力影响」的风力子句）：
 *     W1 integrate 纯函数：wind≠0 时 vx 按 wind*WIND_K*windMul*dt 增量（wind=0 零增量）；
 *     W2 simulate 平地落点：顺风落点严格 > 无风 > 逆风（差值 ≥30px）；
 *     W3 真实对局端到端：同一局同一地形，game.wind=+9 与 -9 各实弹一发，
 *        爆心（effects flash 粒子坐标）顺风比逆风远 ≥60px。
 *   D 组（AC2「命中造成伤害并炸出可破坏地形弹坑」的地形子句）：
 *     D1 dig 纯函数：命中圆覆盖列地表下移（groundY 增大）、中心列精确挖深、
 *        坑外列不变、二次挖同点幂等（返回 false）；
 *     D2 真实对局端到端：真实发射一炮后 heights 快照对比——存在变化列、
 *        全部列不变浅（只向下挖）、变化集中在爆心邻域。
 *   E 组（AC7「从炮台按住拖拽 THEN 实时显示方向、力度与弹道预览，松开即发射」）：
 *     E1 aimDrag 方向链路：三次不同仰角的拖拽点 → t.angle 严格递增且贴合理论角；
 *     E2 aimDrag 力度链路：三次不同长度 → t.power 严格递增且等于 len/3.1（未饱和段）；
 *     E3 barrel 同步：aimDrag 后 barrel.angle/barrel.power 与实体值一致；
 *     E4 发射参数一致性：releaseDrag 发射的弹丸初速/炮口位置与
 *        muzzleVelocity(barrel.angle, barrel.power) 一致（拖拽结果真实决定发射）。
 * 用法: node scripts/diag_behavior_anchors.js */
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
function near(a, b, eps) { return Math.abs(a - b) <= (eps === undefined ? 1e-9 : eps); }

/* 手工平地地形（确定性：groundY 恒为 y，无随机起伏干扰落点单调性）。
 * cache 槽位与真实 generate 同形（dig 会对它重画弹坑），复用 stub canvas。 */
function flatTerrain(y) {
  var h = [];
  for (var i = 0; i < 1481; i++) h.push(y);
  return {
    width: 1280, margin: 100, maxDepth: 760, heights: h,
    cache: document.createElement('canvas'),
    groundY: function (px) { if (px < -100 || px > 1380) return null; return y; }
  };
}

function freshPlayerGame() {
  AG.Game.startGame(false);
  var g = AG.Game.game;
  /* 确定性局基座（E4 概率红修复——探针 150 局 4 坏态实证，2026-12-07）：
   * 随机近距站位使弹道预览虚线停在敌坦克（artillery-9 设计行为：预览在敌坦
   * 克上停住而非穿过）→ samples<3 → releaseDrag 门禁（js/game.js：preview
   * 样本 ≥3 才发射）静默吞发射 → E4 断言前提（发射必然发生）破坏，脚本级
   * 失败率 ~10%；W3 同族残留（近距站位直击敌坦克使爆心位移断言失效）。
   * 平地 + 远距对称站位消除随机态依赖（W3 flatTerrain 先例同构推广到全组
   * ——拖拽/发射/弹道链路断言与地形起伏、站位无关）；断言判据逐字不动。 */
  g.terrain = flatTerrain(600);
  g.tanks[0].x = 340;
  g.tanks[1].x = 940;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60); /* 过开场横幅 + 平地贴地同步 */
  g.phase = 'aim';
  return g;
}

/* 发一发实弹并返回爆心 x（本次爆炸新增的 flash 粒子即爆心精确坐标）。
 * 前置：state=play、turn=0、phase=aim；返回 null 表示飞行未闭合（断言失败）。
 * 新增识别用对象身份去重：effects 是滑动数组（旧粒子随时被 updateEffects 清理），
 * 按「发射前索引」扫描会漏掉落在旧索引区间内的新粒子。 */
function fireAndImpact(g) {
  var oldFlashes = [];
  for (var i = 0; i < g.effects.length; i++) {
    if (g.effects[i].kind === 'flash') oldFlashes.push(g.effects[i]);
  }
  g.firePressed();
  if (g.phase !== 'flight') return null;
  for (var s = 0; s < 12000 && g.phase === 'flight'; s++) {
    capturedTick(1 / 60);
    if (g.projectiles.length === 0) {
      g.phase = 'aim'; /* 拦截 postfx→nextTurn，保持玩家回合可连发 */
      break;
    }
  }
  var last = null;
  for (var j = 0; j < g.effects.length; j++) {
    var e = g.effects[j];
    if (e.kind === 'flash' && oldFlashes.indexOf(e) === -1) last = e;
  }
  return last ? last.x : null;
}

/* ———————— W 组：风力 → 弹道 ———————— */

/* W1 integrate 纯函数 */
(function () {
  var p = { x: 0, y: 0, vx: 100, vy: -50 };
  AG.Physics.integrate(p, 0.5, 5, 1);
  var ok1 = near(p.vx, 100 + 5 * AG.Physics.WIND_K * 0.5, 1e-9);
  AG.Physics.integrate(p, 0.5, 5, 2);
  var ok2 = near(p.vx, 100 + 5 * AG.Physics.WIND_K * 0.5 + 5 * AG.Physics.WIND_K * 1.0, 1e-9);
  var before = p.vx;
  AG.Physics.integrate(p, 0.5, 0, 1);
  var ok3 = near(p.vx, before, 1e-9);
  var gravityOk = near(p.vy, -50 + AG.Physics.G * 1.5, 1e-9); /* 三步重力不受风参数影响 */
  check('W1 integrate：vx 增量 = wind*WIND_K*windMul*dt（wind=0 零增量），重力不受影响',
    ok1 && ok2 && ok3 && gravityOk);
})();

/* W2 simulate 平地落点三级单调（AI 解算 / 预览共用的模拟路径） */
(function () {
  var flat = flatTerrain(400);
  function landX(wind) {
    var r = AG.Physics.simulate({
      x: 200, y: 380, angle: 60, power: 70, facing: 1,
      speedMul: 1, windMul: 1, wind: wind,
      terrain: flat, tanks: null, ownerIdx: 0,
      hitRadius: 20
    });
    return r.hit && r.hit.type === 'terrain' ? r.hit.x : null;
  }
  var xTail = landX(8), xCalm = landX(0), xHead = landX(-8);
  check('W2 simulate 平地落点：顺风(' + xTail + ') > 无风(' + xCalm + ') > 逆风(' + xHead + ')，相邻差 ≥30px',
    xTail !== null && xCalm !== null && xHead !== null
    && (xTail - xCalm) >= 30 && (xCalm - xHead) >= 30);
})();

/* W3 真实对局端到端：风向翻转 → 实弹爆心位移（updateFlight 传 game.wind 的闭环） */
(function () {
  var g = freshPlayerGame();
  g.terrain = flatTerrain(600); /* 平地替换：落点单调性数学必然，不受随机地形干扰 */
  var t0 = g.tanks[0];
  for (var i = 0; i < 3; i++) capturedTick(1 / 60); /* 贴地/平滑同步 */
  t0.angle = 70; t0.power = 45;
  t0.barrel.angle = t0.angle; t0.barrel.power = t0.power;
  g.wind = 9;
  var tail = fireAndImpact(g);
  var hpTail = g.tanks[1].hp; /* 远弹不应波及任何坦克 */
  g.wind = -9;
  var head = fireAndImpact(g);
  check('W3 真实对局：wind=+9 爆心 x=' + tail + ' 比 wind=-9 x=' + head + ' 远 ≥60px',
    tail !== null && head !== null && (tail - head) >= 60);
  check('W3 远弹不波及坦克（无 tank 命中干扰判定）', g.tanks[1].hp === hpTail && g.tanks[1].hp === 100);
})();

/* ———————— D 组：命中 → 可破坏地形弹坑 ———————— */

/* D1 dig 纯函数 */
(function () {
  var t = AG.Terrain.generate(null);
  var colAt = AG.Terrain.colAt;
  var cx = 640, r = 30;
  var h0 = t.heights[colAt(cx)];
  var cy = h0 - 15; /* 圆心在地表上方 15px：圆底 = h0+15 */
  var pre = t.heights.slice();
  var changed = AG.Terrain.dig(t, cx, cy, r);
  var centerDeep = near(t.heights[colAt(cx)], h0 + 15, 1e-9);
  var innerOk = true;
  for (var dx = -24; dx <= 24; dx += 6) {
    if (t.heights[colAt(cx + dx)] < pre[colAt(cx + dx)] - 1e-9) innerOk = false;
  }
  var outsideOk = t.heights[colAt(cx + 31)] === pre[colAt(cx + 31)]
    && t.heights[colAt(cx - 31)] === pre[colAt(cx - 31)];
  var again = AG.Terrain.dig(t, cx, cy, r); /* 已挖开区域二次挖掘：无变化 */
  check('D1 dig：返回 changed=true，中心列精确挖深 h0→h0+15，坑内不变浅、坑外(|dx|≥r)不变',
    changed === true && centerDeep && innerOk && outsideOk);
  check('D1 dig 幂等：同一位置二次挖掘返回 false（无重复加深）', again === false);
})();

/* D2 真实对局端到端：实弹命中后地形被挖掘（heights 快照对比） */
(function () {
  var g = freshPlayerGame();
  var pre = g.terrain.heights.slice();
  var t0 = g.tanks[0];
  t0.angle = 45; t0.power = 62;
  t0.barrel.angle = t0.angle; t0.barrel.power = t0.power;
  g.wind = 0;
  var impact = fireAndImpact(g);
  var post = g.terrain.heights;
  var changedCols = [];
  for (var x = -100; x <= 1380; x++) {
    var c = AG.Terrain.colAt(x);
    if (post[c] > pre[c] + 1e-9) changedCols.push(x);
  }
  var noneShallower = true;
  for (var x2 = -100; x2 <= 1380; x2++) {
    var c2 = AG.Terrain.colAt(x2);
    if (post[c2] < pre[c2] - 1e-9) noneShallower = false;
  }
  var span = changedCols.length > 0 ? changedCols[changedCols.length - 1] - changedCols[0] : 0;
  var nearImpact = changedCols.length > 0 && impact !== null
    ? Math.abs((changedCols[0] + changedCols[changedCols.length - 1]) / 2 - impact) <= 60
    : false;
  check('D2 真实对局：一炮后 ' + changedCols.length + ' 列被挖深（跨度 ' + span + 'px），全图无任何列变浅',
    impact !== null && changedCols.length >= 5 && span >= 20 && noneShallower);
  check('D2 挖掘集中在爆心邻域（变化区中点距爆心 ≤60px）', nearImpact);
})();

/* ———————— E 组：拖拽 → 发射参数链路 ———————— */

(function () {
  var g = freshPlayerGame();
  var t0 = g.tanks[0];
  var cx = t0.x, cy = t0.y - 14; /* aimDrag 的锚点几何与实现一致 */
  function drag(angleDeg, len) {
    var a = angleDeg * Math.PI / 180;
    g.aimDrag(cx + Math.cos(a) * len, cy - Math.sin(a) * len);
  }

  /* E1 方向链路：三次仰角拖拽 → angle 严格递增且贴合理论角 */
  var angles = [];
  var theory = [15, 45, 80];
  for (var i = 0; i < 3; i++) {
    drag(theory[i], 150);
    angles.push(t0.angle);
  }
  var e1 = angles[0] < angles[1] && angles[1] < angles[2]
    && near(angles[0], 15, 0.5) && near(angles[1], 45, 0.5) && near(angles[2], 80, 0.5);
  check('E1 拖拽方向→角度：15°/45°/80° 拖拽点 → t.angle=' + angles.join('/') + ' 严格递增且贴合理论',
    e1);

  /* E2 力度链路：三次长度 → power 严格递增且 = len/3.1（未饱和段） */
  var powers = [];
  var lens = [60, 96, 150];
  for (var j = 0; j < 3; j++) {
    drag(45, lens[j]);
    powers.push(t0.power);
  }
  var e2 = powers[0] < powers[1] && powers[1] < powers[2]
    && near(powers[0], lens[0] / 3.1, 1e-6)
    && near(powers[1], lens[1] / 3.1, 1e-6)
    && near(powers[2], lens[2] / 3.1, 1e-6);
  check('E2 拖拽长度→力度：len 60/96/150 → t.power=' + powers.map(function (p) { return p.toFixed(2); }).join('/')
    + ' 严格递增且 = len/3.1', e2);

  /* E3 barrel 同步 */
  drag(60, 130);
  var e3 = t0.barrel.angle === t0.angle && t0.barrel.power === t0.power;
  check('E3 拖拽后 barrel.angle/power 与实体 angle/power 同步', e3);

  /* E4 发射参数一致性：松开发射的弹丸初速/炮口位置来自拖拽写入的 barrel 参数 */
  var wpn = AG.Weapons.get(t0.weaponIdx);
  var expV = AG.Physics.muzzleVelocity(t0.barrel.angle, t0.barrel.power, t0.facing, wpn.speedMul);
  var expM = AG.AI.muzzlePos(t0);
  var hadPreview = !!(g.preview && g.preview.samples && g.preview.samples.length >= 3);
  g.releaseDrag();
  var proj = g.projectiles[0];
  var e4 = hadPreview && g.projectiles.length === 1
    && near(proj.vx, expV.vx, 1e-6) && near(proj.vy, expV.vy, 1e-6)
    && near(proj.x, expM.x, 1e-9) && near(proj.y, expM.y, 1e-9)
    && t0.ammo['standard'] === Infinity;
  check('E4 releaseDrag 发射：弹丸初速/炮口 = muzzleVelocity(barrel 参数)（拖拽决定发射）', e4);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
