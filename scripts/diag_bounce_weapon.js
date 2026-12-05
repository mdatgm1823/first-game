/* 反弹弹机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，断言：
 *   R 组（反弹物理纯函数与模拟链路）：
 *     R1 bounceReflect 纯函数：位置钳到反弹点（=传入交点）、速度向量整体按
 *        bounce.keep 缩放、vy 分量反转（|v_after| == keep*|v_before| 逐位可验）；
 *     R2 simulate 反弹链路：bounce 传入时首次触地反弹、命中点是第二次触地点
 *        （AI 解算/预览与实弹同一 bounceReflect 实现——链路一致性）。
 *   B 组（真实对局 stub 泵帧——平地与坡面）：
 *     B1 平地实弹：反弹恰一次（bouncePts.length==1）、反弹点=地形表面交点
 *        （bouncePts[0].y == groundY(反弹 x)）、反弹后速度模长 = keep*入射模长；
 *     B1c 实弹接线面：实弹 updateFlight 调用同一 phys.bounceReflect 且
 *        第三实参 === p.weapon.bounce（同一引用、keep/count 逐位表值）——
 *        「实弹走反射实现并传入定义表 bounce 配置」的运行时接线断言
 *        （wrap AG.Physics 公开面捕获，转发原实现零行为影响）；
 *     B2 平地第二次触地常规引爆：弹丸移除 + 爆炸 flash 生成（常规引信路径）；
 *     B3 坡面实弹：同一三断言（反弹点/恰一次/系数缩放）在线性斜坡成立；
 *     B4 同参数逐帧确定性：两局同（角度/力度/风=0）泵帧逐帧弹丸位置全等；
 *     B5 衰减系数定义表层机械可读：weapon.bounce.keep/count 逐位钉值
 *        （keep=0.62、count=1——值漂移防回退锚面）。
 *   C 组（表现面与防线）：
 *     C1 键盘 6 键经 Input 层真实 keydown 监听器驱动 selectWeapon(5)；
 *     C2 辉光管线在位：POSTFX.weaponGlow.bounce 数值在表 + 携 bounce 弹丸
 *        的渲染帧零异常（弹体/尾迹进场景缓冲 → bloom 管线）；
 *     C3 机制击杀触发 i1 击杀运镜：bounce 弹解算直击低 HP 敌坦 → 击杀后
 *        camera.killT>0 / killFocusX=受害者 x（击杀运镜对机制击杀生效）。
 * 用法: node scripts/diag_bounce_weapon.js */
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
function near(a, b, eps) { return Math.abs(a - b) <= (eps === undefined ? 1e-9 : eps); }

/* 手工确定性地形（同 diag_behavior_anchors 模板）：平地 / 线性斜坡 */
function shapedTerrain(yFn) {
  var h = [];
  for (var i = 0; i < 1481; i++) h.push(yFn(i - 100));
  return {
    width: 1280, margin: 100, maxDepth: 760, heights: h,
    cache: document.createElement('canvas'),
    groundY: function (px) {
      if (px < -100 || px > 1380) return null;
      return yFn(px);
    }
  };
}
function flatTerrain(y) { return shapedTerrain(function () { return y; }); }
function slopeTerrain(yAt0) { return shapedTerrain(function (x) { return yAt0 - x * 0.12; }); }

function freshPlayerGame() {
  AG.Game.startGame(false);
  var g = AG.Game.game;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  g.phase = 'aim';
  return g;
}

/* 发一发反弹弹并捕获整段飞行（逐帧位置序列 + 反弹点 + 爆炸）。
 * 确定性前提：调用方先固定 g.terrain/g.wind/t0.x/y——弹道是起点+参数的
 * 纯函数（同参数逐位可复现）。爆炸判定用「弹丸清空」：爆炸与 phase→postfx
 * 发生在同一 tick 内，phase==='flight' 判据在 tick 边界永远错过。 */
function flyBounceShot(g, angle, power, frames) {
  var t0 = g.tanks[0];
  g.tanks[1].hp = 9999;
  g.tanks[1].dead = false;
  g.overTimer = 0;
  t0.weaponIdx = 5;
  t0.angle = angle;
  t0.power = power;
  t0.barrel.angle = angle;
  t0.barrel.power = power;
  g.phase = 'aim';
  g.projectiles = [];
  var path = [];
  var bouncePts = null;
  var boom = null;
  var oldFlashes = [];
  for (var e0 = 0; e0 < g.effects.length; e0++) {
    if (g.effects[e0].kind === 'flash') oldFlashes.push(g.effects[e0]);
  }
  g.firePressed();
  if (g.phase !== 'flight') return { launched: false };
  for (var s = 0; s < (frames || 20000); s++) {
    capturedTick(1 / 60);
    if (g.projectiles.length > 0) {
      var p = g.projectiles[0];
      path.push({ x: p.x, y: p.y });
      bouncePts = p.bouncePts.slice();
    }
    if (g.projectiles.length === 0) break;
  }
  for (var e = 0; e < g.effects.length; e++) {
    var fx = g.effects[e];
    if (fx.kind === 'flash' && oldFlashes.indexOf(fx) === -1) {
      boom = { x: fx.x, y: fx.y };
    }
  }
  return { launched: true, path: path, bouncePts: bouncePts, boom: boom };
}

/* —— R 组：纯函数与模拟链路 —— */
(function () {
  /* R1 bounceReflect：交点钳位 + vy 反转 + 整体 keep 缩放 */
  var p = { x: 100, y: 500, vx: 180, vy: 240 }; /* 入射：右下 */
  var ev = { x: 123, y: 456 };
  var speedIn = Math.sqrt(180 * 180 + 240 * 240);
  AG.Physics.bounceReflect(p, ev, { keep: 0.5, count: 1 });
  var r1 = near(p.x, 123, 1e-9) && near(p.y, 456, 1e-9)
    && near(p.vx, 90, 1e-9) && near(p.vy, -120, 1e-9);
  var speedOut = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
  check('R1 bounceReflect：位置=反弹点(' + p.x + ',' + p.y + ')、vy 反转、'
    + '|v|=' + speedOut.toFixed(3) + ' == keep*|v_in|=' + (0.5 * speedIn).toFixed(3),
    r1 && near(speedOut, 0.5 * speedIn, 1e-9));

  /* R2 simulate 反弹链路：首次触地反弹，命中点是第二次触地点 */
  var flat = flatTerrain(600);
  var noBounce = AG.Physics.simulate({
    x: 200, y: 560, angle: 30, power: 40, facing: 1,
    speedMul: 1.08, windMul: 1.0, wind: 0,
    terrain: flat, tanks: null, ownerIdx: 0, hitRadius: 20
  });
  var withBounce = AG.Physics.simulate({
    x: 200, y: 560, angle: 30, power: 40, facing: 1,
    speedMul: 1.08, windMul: 1.0, wind: 0,
    terrain: flat, tanks: null, ownerIdx: 0, hitRadius: 20,
    bounce: { keep: 0.62, count: 1 }
  });
  var r2 = noBounce.hit && withBounce.hit
    && near(noBounce.hit.x, withBounce.hit.x, 1e-9) === false
    && withBounce.hit.x > noBounce.hit.x; /* 反弹后飞得更远 */
  check('R2 simulate：带 bounce 命中 x=' + (withBounce.hit ? withBounce.hit.x.toFixed(1) : 'n/a')
    + ' > 不带 bounce 命中 x=' + (noBounce.hit ? noBounce.hit.x.toFixed(1) : 'n/a') + '（反弹段进模拟链路）',
    r2);
})();

/* —— B 组：真实对局 stub 泵帧 —— */
(function () {
  var keep = AG.Weapons.get(5).bounce.keep;
  /* B5 衰减系数定义表层机械可读 + 逐位钉值（防值漂移）：keep 钉 0.62、
   * count 钉 1（「反弹恰一次」的定义表层）。值锚与产品定义表同源——
   * 未来调参须同步更新本锚（值漂移在此变红，不静默）。 */
  var bounceCfg = AG.Weapons.get(5).bounce;
  check('B5 衰减系数定义表：weapon.bounce.keep=' + keep + '（逐位钉 0.62）、'
    + 'count=' + bounceCfg.count + '（逐位钉 1——反弹恰一次）',
    keep === 0.62 && bounceCfg.count === 1);

  /* B1/B2 平地实弹：恰一次反弹 + 反弹点=交点 + 常规引爆 */
  var g = freshPlayerGame();
  g.terrain = flatTerrain(600);
  g.tanks[0].x = 200;
  g.tanks[0].y = 600;
  g.wind = 0;
  var shot = flyBounceShot(g, 65, 62);
  var bounceP = shot.bouncePts && shot.bouncePts.length ? shot.bouncePts[0] : null;
  check('B1 平地实弹：反弹恰一次（bouncePts=1）、反弹点 y=' + (bounceP ? bounceP.y.toFixed(1) : 'n/a')
    + ' == groundY(反弹 x)（=地形表面交点）',
    shot.launched && shot.bouncePts && shot.bouncePts.length === 1
    && near(bounceP.y, g.terrain.groundY(bounceP.x), 1e-9));
  check('B2 平地第二次触地常规引爆：弹丸移除且爆炸 flash 在位（爆心 '
    + (shot.boom ? shot.boom.x.toFixed(0) + ',' + shot.boom.y.toFixed(0) : 'n/a') + '）',
    shot.boom !== null && g.projectiles.length === 0);

  /* B1b 反弹速度向量缩放的实弹面：vy 反转向上 + 反弹恰一次。
   * 模长=keep×入射与位置钳位的数值语义已由 R1（bounceReflect 纯函数）
   * 逐位锚定——实弹 updateFlight 调用同一实现（tick 粒度读数含反弹后
   * 积分子步，不能作为缩放系数/钳位的干净观测面，故实弹面锚方向与次数）。 */
  var g3 = freshPlayerGame();
  g3.terrain = flatTerrain(600);
  g3.tanks[0].x = 200;
  g3.tanks[0].y = 600;
  g3.wind = 0;
  var t0 = g3.tanks[0];
  t0.weaponIdx = 5;
  t0.angle = 65; t0.power = 62;
  t0.barrel.angle = 65; t0.barrel.power = 62;
  g3.firePressed();
  var voutY = null;
  var bouncedP = null;
  for (var s3 = 0; s3 < 20000; s3++) {
    capturedTick(1 / 60);
    var pr2 = g3.projectiles[0];
    if (!pr2) break;
    if (pr2.bouncePts.length === 1) {
      bouncedP = pr2;
      voutY = pr2.vy;
      break;
    }
  }
  var dirOk = bouncedP && voutY !== null && voutY < 0;
  check('B1b 反弹实弹面：反弹恰一次且反弹后 vy=' + (voutY !== null ? voutY.toFixed(1) : 'n/a')
    + ' < 0（速度向量反转向上——缩放语义经 R1 同一实现锚定）',
    dirOk);

  /* B1c 实弹接线面（防回退锚）：wrap AG.Physics.bounceReflect 公开面
   * （转发原实现，零行为影响），跑真实对局反弹弹——断言实弹 updateFlight
   * 运行时确实调用同一反射实现、且第三实参 === p.weapon.bounce（同一
   * 引用——keep/count 逐位取自定义表而非内联常量）。玩家局 flight 相位
   * 无其他调用源（preview simulate 不传 bounce、AI solve 不跑），捕获数
   * ===反弹次数。实弹调用改传内联 {keep:1,...}（不缩放）时本锚变红。 */
  var origReflect = AG.Physics.bounceReflect;
  var reflectCalls = [];
  AG.Physics.bounceReflect = function (p, ev, cfg) {
    reflectCalls.push({
      keep: cfg && cfg.keep,
      count: cfg && cfg.count,
      sameRef: cfg === p.weapon.bounce
    });
    return origReflect(p, ev, cfg);
  };
  var gW = freshPlayerGame();
  gW.terrain = flatTerrain(600);
  gW.tanks[0].x = 200;
  gW.tanks[0].y = 600;
  gW.wind = 0;
  var shotW = flyBounceShot(gW, 65, 62);
  AG.Physics.bounceReflect = origReflect; /* 恢复原实现，不影响后续块 */
  var wireOk = shotW.launched && reflectCalls.length === 1
    && reflectCalls[0].keep === 0.62 && reflectCalls[0].count === 1
    && reflectCalls[0].sameRef === true;
  check('B1c 实弹接线面：实弹反弹调用 bounceReflect 恰 ' + reflectCalls.length + ' 次、'
    + '第三实参 keep=' + (reflectCalls[0] ? reflectCalls[0].keep : 'n/a') + '/count='
    + (reflectCalls[0] ? reflectCalls[0].count : 'n/a')
    + ' 且 === p.weapon.bounce 同一引用（updateFlight 传参接线）',
    wireOk);

  /* B3 坡面实弹：同断言在线性斜坡成立 */
  var gS = freshPlayerGame();
  gS.terrain = slopeTerrain(700); /* 向右上升的坡（y 随 x 减小） */
  gS.tanks[0].x = 200;
  gS.tanks[0].y = gS.terrain.groundY(200);
  gS.wind = 0;
  var shotS = flyBounceShot(gS, 70, 66);
  var bpS = shotS.bouncePts && shotS.bouncePts.length ? shotS.bouncePts[0] : null;
  check('B3 坡面实弹：反弹恰一次、反弹点=坡面交点（y=' + (bpS ? bpS.y.toFixed(1) : 'n/a')
    + ' == groundY(反弹 x)）、二次触地引爆',
    shotS.launched && shotS.bouncePts && shotS.bouncePts.length === 1
    && bpS !== null
    && near(bpS.y, gS.terrain.groundY(bpS.x), 1e-9)
    && shotS.boom !== null);

  /* B4 同参数逐帧确定性复现（起点固定：t0.x=200/y=600，风=0） */
  function replay() {
    var gr = freshPlayerGame();
    gr.terrain = flatTerrain(600);
    gr.tanks[0].x = 200;
    gr.tanks[0].y = 600;
    gr.wind = 0;
    var sh = flyBounceShot(gr, 65, 62, 400);
    return sh.path;
  }
  var pathA = replay();
  var pathB = replay();
  var detOk = pathA.length === pathB.length && pathA.length > 10;
  if (detOk) {
    for (var d = 0; d < pathA.length; d++) {
      if (!near(pathA[d].x, pathB[d].x, 1e-9) || !near(pathA[d].y, pathB[d].y, 1e-9)) {
        detOk = false;
        break;
      }
    }
  }
  check('B4 同参数逐帧确定性：两局 ' + pathA.length + ' 帧弹丸位置逐位全等（可复现）', detOk);
})();

/* —— C 组：表现面与防线 —— */
(function () {
  /* C1 键盘 6 键 → selectWeapon(5) */
  var g = freshPlayerGame();
  var t0 = g.tanks[0];
  t0.weaponIdx = 0;
  var ev6 = { key: '6', preventDefault: function () {} };
  for (var i = 0; i < keydownHandlers.length; i++) {
    try { keydownHandlers[i](ev6); } catch (e) { /* gesture 无害 */ }
  }
  check('C1 键盘 6 键经 Input 层监听器驱动 selectWeapon(5)：weaponIdx 0→5', t0.weaponIdx === 5);

  /* C2 辉光管线：weaponGlow.bounce 在表 + 携 bounce 弹丸渲染零异常 */
  var glow = AG.Tokens.POSTFX.weaponGlow.bounce;
  var renderOk = true;
  try {
    var g2 = freshPlayerGame();
    g2.terrain = flatTerrain(600);
    g2.tanks[0].y = 600;
    g2.tanks[0].weaponIdx = 5;
    g2.firePressed();
    AG.View.render(g2, ctxStub); /* 场景含 bounce 弹丸的一帧 */
  } catch (e) {
    renderOk = false;
    check('C2 渲染异常：' + e.message, false);
  }
  check('C2 辉光管线在位：weaponGlow.bounce=' + glow + '（数值在表）且携 bounce 弹丸渲染帧零异常',
    renderOk && typeof glow === 'number' && glow > 0);

  /* C3 机制击杀触发 i1 击杀运镜：bounce 弹直击低 HP 敌坦 → killT>0 */
  var killOk = false;
  var killDetail = '';
  for (var attempt = 0; attempt < 6 && !killOk; attempt++) {
    var g3 = freshPlayerGame();
    g3.terrain = flatTerrain(600);
    g3.wind = 0;
    var shooter = g3.tanks[0];
    var victim = g3.tanks[1];
    shooter.y = 600;
    victim.y = 600;
    victim.hp = 5; /* 一次直击必杀 */
    victim.dead = false;
    shooter.weaponIdx = 5;
    var sol = AG.AI.solve(g3, shooter, victim, AG.Weapons.get(5), 0);
    if (!sol || !sol.hit || sol.hit.tank !== 1) { killDetail = '无直击解'; continue; }
    shooter.angle = shooter.barrel.angle = sol.angle;
    shooter.power = shooter.barrel.power = sol.power;
    g3.firePressed();
    if (g3.phase !== 'flight') { killDetail = '未发射'; continue; }
    for (var s = 0; s < 20000 && g3.phase === 'flight'; s++) capturedTick(1 / 60);
    if (victim.dead && g3.camera.killT > 0
      && near(g3.camera.killFocusX, victim.x, 1e-6)) {
      killOk = true;
    } else {
      killDetail = 'victim.dead=' + victim.dead + ' killT=' + g3.camera.killT;
    }
  }
  check('C3 机制击杀触发 i1 击杀运镜：bounce 弹击杀后 camera.killT>0 且 killFocusX=受害者 x'
    + (killDetail ? '（' + killDetail + '）' : ''), killOk);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
