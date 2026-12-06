/* 铭牌遮挡几何探针（8b-p1 设计轮取证工具，node 运行，零仓库行为改动）：
 * 设计档案 docs/design/artillery-8b-acceptance-defects.md §三/§六 的机械
 * 取证面。观测问题：#7 d1「铭牌锚定在信息主体旁」策略的实现形态
 * （drawTankLabels 三件套：名字铭牌 y-78..y-54 / HP 条 y-50..y-40 /
 * HP 数字铭牌 y-36..y-10，view.js:787-827）与坦克自身精灵（车体/炮塔/
 * 炮管/行动方箭头/装填标识）、键位幽灵、地形剪影的绘制域交叠率——
 * 运营者实机裁定「与坦克/地形挤在一块且有重叠、根本看不清」的几何
 * 分解。锚定面消费真实公开面：terrain.groundY、game.activeActor、
 * tank.barrel.angle、AG.View.fieldHudState（ghosts/badge 真实状态）。
 * 铭牌矩形取 drawTankLabels 源码几何（设计轮模型；db 轮落库锚以记录型
 * ctx 真实收集坐标复核——D1-C1R 手写表教训的边界在锚注释声明）。
 * 观测性探针：恒 exit 0（判定面归 db 轮落库的 J7 零遮挡锚）。
 * 用法: node scripts/probe_plate_occlusion.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var ctxStub = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return function () { return { addColorStop: function () {} }; };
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
['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'rivals.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

function overlap(a, b) {
  return !(a.x2 < b.x1 || b.x2 < a.x1 || a.y2 < b.y1 || b.y2 < a.y1);
}

var RUNS = 60;
var stats = { total: 0, hull: 0, barrel: 0, arrow: 0, glyph: 0, ghost: 0, badge: 0, terrain: 0, cross: 0 };
for (var run = 0; run < RUNS; run++) {
  AG.Game.startGame(false);
  var g = AG.Game.game;
  /* 偶数局把玩家炮台抬到 85° 高射角（覆盖炮管近竖直扫掠形态），奇数局
   * 保持缺省 45°（缺省瞄准形态）——两类瞄准形态都进统计 */
  if (run % 2 === 0) { g.tanks[0].barrel.angle = g.tanks[0].angle = 85; }
  capturedTick(1 / 60);
  var s = AG.View.fieldHudState(g);
  var terrain = g.terrain;
  for (var ti = 0; ti < g.tanks.length; ti++) {
    /* s.badge 只挂当前人类行动方；isActive 以真实 activeActor 判定 */
    var isActive = typeof g.activeActor === 'function' && g.activeActor() !== null
      && (g.mode === 'two' ? g.activeActor() === ti : ti === g.activeActor());
    var tank = g.tanks[ti];
    var gyRaw = terrain.groundY(tank.x);
    var gy = gyRaw === null ? tank.y : gyRaw;
    var x = tank.x;
    /* drawTankLabels 三件套（view.js:787-827 源码几何） */
    var plates = [
      { x1: x - 44, x2: x + 44, y1: gy - 78, y2: gy - 54 }, /* 名字 88×24 */
      { x1: x - 34, x2: x + 34, y1: gy - 50, y2: gy - 40 }, /* HP 条 64(+4)×10 */
      { x1: x - 32, x2: x + 32, y1: gy - 36, y2: gy - 10 }  /* HP 数字 64×26 */
    ];
    stats.total++;
    /* 坦克自精灵：车体 [±24, y-22..y] + 炮塔圆顶 [±9, y-27..y-18] */
    var hull = { x1: x - 24, x2: x + 24, y1: gy - 22, y2: gy };
    var turret = { x1: x - 9, x2: x + 9, y1: gy - 27, y2: gy - 18 };
    if (plates.some(function (p) { return overlap(p, hull) || overlap(p, turret); })) stats.hull++;
    /* 炮管段 bbox（当前瞄准角——真实 barrel.angle） */
    var f = tank.facing;
    var ang = tank.barrel.angle * Math.PI / 180;
    var bx = x + f * Math.cos(ang) * 34, by = gy - 12 - Math.sin(ang) * 34;
    var barrel = { x1: Math.min(x, bx) - 3, x2: Math.max(x, bx) + 3, y1: Math.min(gy - 14, by) - 3, y2: Math.max(gy - 14, by) + 3 };
    if (plates.some(function (p) { return overlap(p, barrel); })) stats.barrel++;
    if (isActive) {
      var bob = Math.sin(g.time * 5) * 4;
      var arrow = { x1: x - 8, x2: x + 8, y1: gy - 82 + bob, y2: gy - 64 + bob };
      if (overlap(plates[0], arrow)) stats.arrow++;
      var glyph = { x1: x - 7, x2: x + 7, y1: gy - 40, y2: gy - 26 };
      if (plates.some(function (p) { return overlap(p, glyph); })) stats.glyph++;
      /* 常驻弹种徽标（fieldHudState 真实锚点：218×36 @ y-126..y-90） */
      if (s.badge && s.badge.visible) {
        var bxr = s.badge.x, by = s.badge.y;
        var bgr = { x1: bxr - 109, x2: bxr + 109, y1: by - 126, y2: by - 90 };
        if (plates.some(function (p) { return overlap(p, bgr); })) stats.badge++;
      }
      /* 键位幽灵（fieldHudState 真实状态：visible+坐标域 ±76×±13） */
      for (var gi = 0; gi < s.ghosts.length; gi++) {
        var gh = s.ghosts[gi];
        if (!gh.visible || gh.alpha < 0.3) continue;
        var ghr = { x1: gh.x - 76, x2: gh.x + 76, y1: gh.y - 13, y2: gh.y + 13 };
        if (plates.some(function (p) { return overlap(p, ghr); })) { stats.ghost++; break; }
      }
    }
    /* 地形剪影：铭牌 x 域逐 px 消费真实 groundY（heights 为 1px 列，
     * colAt=round(x)+MARGIN——勿按列宽假设采样），表面最高点伸入任一
     * 铭牌矩形即交叠。注意：地形生成在炮台落点 ±46px 压平（terrain.js
     * seedFlattenXs），铭牌 ±44 ⊂ 压平带——交叠天然稀少，此面是完整性
     * 观测而非主缺陷面（主缺陷面=坦克自精灵/炮管 100% 交叠）。 */
    var minY = Infinity;
    for (var px = Math.ceil(plates[0].x1); px <= Math.floor(plates[0].x2); px++) {
      var hy = terrain.groundY(px);
      if (hy !== null && hy < minY) minY = hy;
    }
    var sil = { x1: plates[0].x1, x2: plates[0].x2, y1: minY, y2: gy };
    if (plates.some(function (p) { return overlap(p, sil); })) stats.terrain++;
    /* 对方铭牌互叠 */
    if (ti === 1) {
      var t0 = g.tanks[0];
      var gy0Raw = terrain.groundY(t0.x);
      var gy0 = gy0Raw === null ? t0.y : gy0Raw;
      var name0 = { x1: t0.x - 44, x2: t0.x + 44, y1: gy0 - 78, y2: gy0 - 54 };
      if (overlap(name0, plates[0])) stats.cross++;
    }
  }
}
console.log('=== 铭牌遮挡几何探针（' + RUNS + ' 局采样，逐坦克统计，总样本 ' + stats.total + '）');
console.log('  与坦克车体/炮塔精灵交叠：' + stats.hull + '/' + stats.total);
console.log('  与炮管段 bbox 交叠（当前瞄准角）：' + stats.barrel + '/' + stats.total);
console.log("  常驻弹种徽标 ∩ 铭牌三件套：" + stats.badge + "/" + stats.total);
console.log("  行动方箭头 ∩ 名字铭牌：" + stats.arrow + "/" + stats.total);
console.log('  装填标识 ∩ 铭牌三件套：' + stats.glyph + '/' + stats.total);
console.log('  可见键位幽灵 ∩ 铭牌三件套：' + stats.ghost + '/' + stats.total);
console.log('  地形剪影 ∩ 铭牌三件套：' + stats.terrain + '/' + stats.total);
console.log('  对方名字铭牌 ∩ 己方名字铭牌：' + stats.cross + '/' + stats.total);
console.log('PROBE_DONE（观测性探针，恒 exit 0——判定面归 db 轮落库的 J7 零遮挡锚）');
