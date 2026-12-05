/* 视口适配（letterbox 感知指针换算）的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，断言：
 *   V 组（gameCoordsFromRect 纯函数面——AC1「≥3 组 rect 的映射与钳制」）：
 *     V1 16:10 恒等视口（1280×800@0,0）：任意点恒等映射（行为与历史一致）；
 *     V2 竖向 letterbox（1000×800：内容 1000×625 居中，上下留 87.5px）：
 *        内容顶缘/底缘 → 游戏 y=0/800，letterbox 区钳制到边缘，x 向恒等；
 *     V3 横向 letterbox（1600×800：内容 1280×800 居中，左右留 160px）：
 *        内容左缘/右缘 → 游戏 x=0/1280，letterbox 区钳制到边缘，y 向恒等；
 *     V4 非 16:10 小视口（500×500：内容 500×312.5 居中）：中心点/角点映射；
 *     V5 偏移矩形（1280×800@40,60）：全向恒等 + 偏移量正确扣减。
 *   R 组（接线锚——「按钮命中与拖拽共用同一换算」）：
 *     捕获产品 Input 层注册的真实 pointer 监听器，stub 元素矩形为竖向
 *     letterbox（1000×800），以合成指针事件经真实换算路径驱动：
 *     R1 按钮命中：按 contain 语义反算「双人热座」按钮中心的客户端坐标
 *        点击 → 真实开局（buttonAt 命中经同一换算）；
 *     R2 拖拽瞄准：战场点反算客户端坐标拖拽 → game.mouse 与 aimDrag 落点
 *        为换算后的游戏坐标（拖拽路径共用同一函数）；
 *     R3 letterbox 钳制：点内容外（上 letterbox）→ mouse.y 钳制为 0。
 * 用法: node scripts/diag_viewport.js */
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
var canvasHandlers = {};   /* 产品 Input 层注册的真实指针监听器 */
global.window = global;
global.location = { search: '' };
global.requestAnimationFrame = function () {};
global.setInterval = function (cb) { capturedTick = cb; return 0; };
global.addEventListener = function () {};
/* 元素矩形可换（接线锚用竖向 letterbox 形状） */
var canvasRect = { left: 0, top: 0, width: 1280, height: 800 };
global.document = {
  getElementById: function () {
    return {
      width: 1280, height: 800,
      getContext: function () { return ctxStub; },
      addEventListener: function (type, fn) {
        if (!canvasHandlers[type]) canvasHandlers[type] = [];
        canvasHandlers[type].push(fn);
      },
      getBoundingClientRect: function () { return canvasRect; }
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
function toGame(rect, cx, cy) { return AG.Input.gameCoordsFromRect(rect, cx, cy); }

/* —— V 组：纯函数面 —— */

/* V1 16:10 恒等 */
(function () {
  var rect = { left: 0, top: 0, width: 1280, height: 800 };
  var pts = [[0, 0], [640, 400], [1279, 799], [1, 1], [900, 250]];
  var ok = true;
  for (var i = 0; i < pts.length; i++) {
    var p = toGame(rect, pts[i][0], pts[i][1]);
    if (!near(p.x, pts[i][0], 1e-6) || !near(p.y, pts[i][1], 1e-6)) ok = false;
  }
  check('V1 16:10 恒等视口（1280×800@0,0）：' + pts.length + ' 个采样点全部恒等映射', ok);
})();

/* V2 竖向 letterbox：内容 1000×625 居中于 1000×800（上下各留 87.5px） */
(function () {
  var rect = { left: 0, top: 0, width: 1000, height: 800 };
  var pTop = toGame(rect, 500, 87.5);      /* 内容顶缘 */
  var pBot = toGame(rect, 500, 712.5);     /* 内容底缘（87.5+625） */
  var pAbove = toGame(rect, 500, 0);       /* 上 letterbox */
  var pBelow = toGame(rect, 500, 799);     /* 下 letterbox */
  var pLeft = toGame(rect, 0, 400);        /* 内容左缘（x 向铺满恒等） */
  var pRight = toGame(rect, 1000, 400);    /* 内容右缘 */
  var mid = toGame(rect, 500, 400);        /* 视口中心 → 游戏中心（400=87.5+312.5） */
  var ok = near(pTop.y, 0, 1e-6) && near(pBot.y, 800, 1e-6)
    && near(pAbove.y, 0, 1e-6) && near(pBelow.y, 800, 1e-6)
    && near(pLeft.x, 0, 1e-6) && near(pRight.x, 1280, 1e-6)
    && near(mid.x, 640, 1e-6) && near(mid.y, 400, 1e-6)
    && near(pTop.x, 640, 1e-6);
  check('V2 竖向 letterbox（1000×800）：内容顶/底缘 → y=0/800，letterbox 钳制边缘，x 恒等，中心→(640,400)',
    ok);
})();

/* V3 横向 letterbox：内容 1280×800 居中于 1600×800（左右各留 160px） */
(function () {
  var rect = { left: 0, top: 0, width: 1600, height: 800 };
  var pL = toGame(rect, 160, 400);       /* 内容左缘 */
  var pR = toGame(rect, 1440, 400);      /* 内容右缘（160+1280） */
  var pLeftBox = toGame(rect, 0, 400);   /* 左 letterbox */
  var pRightBox = toGame(rect, 1599, 400); /* 右 letterbox */
  var pTop = toGame(rect, 800, 0);       /* y 向铺满恒等 */
  var pBot = toGame(rect, 800, 800);
  var mid = toGame(rect, 800, 400);
  var ok = near(pL.x, 0, 1e-6) && near(pR.x, 1280, 1e-6)
    && near(pLeftBox.x, 0, 1e-6) && near(pRightBox.x, 1280, 1e-6)
    && near(pTop.y, 0, 1e-6) && near(pBot.y, 800, 1e-6)
    && near(mid.x, 640, 1e-6) && near(mid.y, 400, 1e-6);
  check('V3 横向 letterbox（1600×800）：内容左/右缘 → x=0/1280，letterbox 钳制边缘，y 恒等，中心→(640,400)',
    ok);
})();

/* V4 非 16:10 小视口：500×500 → 内容 500×312.5 居中（上下各留 93.75px） */
(function () {
  var rect = { left: 0, top: 0, width: 500, height: 500 };
  var mid = toGame(rect, 250, 250);
  var topEdge = toGame(rect, 250, 93.75);
  var botEdge = toGame(rect, 250, 406.25);
  var ok = near(mid.x, 640, 1e-6) && near(mid.y, 400, 1e-6)
    && near(topEdge.y, 0, 1e-6) && near(botEdge.y, 800, 1e-6)
    && near(toGame(rect, 250, 0).y, 0, 1e-6) && near(toGame(rect, 250, 499).y, 800, 1e-6);
  check('V4 非 16:10 小视口（500×500）：中心→游戏中心，内容顶/底缘 → y=0/800，letterbox 钳制', ok);
})();

/* V5 偏移矩形：1280×800@40,60 → 恒等 + 偏移扣减 */
(function () {
  var rect = { left: 40, top: 60, width: 1280, height: 800 };
  var ok = near(toGame(rect, 40, 60).x, 0, 1e-6) && near(toGame(rect, 40, 60).y, 0, 1e-6)
    && near(toGame(rect, 1000, 500).x, 960, 1e-6) && near(toGame(rect, 1000, 500).y, 440, 1e-6)
    && near(toGame(rect, 1319, 859).x, 1279, 1e-6) && near(toGame(rect, 1319, 859).y, 799, 1e-6);
  check('V5 偏移矩形（1280×800@40,60）：恒等映射且偏移量正确扣减', ok);
})();

/* —— R 组：接线锚（按钮命中与拖拽共用同一换算） ——
 * stub 元素矩形换为竖向 letterbox（1000×800），经产品 Input 层注册的
 * 真实 pointer 监听器以合成事件驱动。contain 语义：scale=0.78125、
 * 内容 1000×625、oy=87.5 → 客户端 = (gx*0.78125, 87.5+gy*0.78125)。 */
(function () {
  canvasRect = { left: 0, top: 0, width: 1000, height: 800 };
  var SCALE = 0.78125, OY = 87.5;
  function clientOf(gx, gy) { return { x: gx * SCALE, y: OY + gy * SCALE }; }
  function pointer(type, gx, gy) {
    var c = clientOf(gx, gy);
    var ev = { clientX: c.x, clientY: c.y, preventDefault: function () {} };
    var hs = canvasHandlers[type] || [];
    for (var i = 0; i < hs.length; i++) hs[i](ev);
  }

  /* R1 按钮命中：菜单「双人热座」按钮（y=442..494）中心 (640, 468) */
  var g = AG.Game.game;
  if (g.state !== 'menu') AG.Game.toMenu();
  var twoBtn = null;
  AG.View.buttons(g).forEach(function (b) { if (b.id === 'two') twoBtn = b; });
  var cx = twoBtn.x + twoBtn.w / 2, cy = twoBtn.y + twoBtn.h / 2;
  pointer('pointermove', cx, cy);
  var hoverOk = g.mouse.overButton && g.mouse.overButton.id === 'two';
  pointer('pointerdown', cx, cy);
  check('R1 letterbox 视口点击「双人热座」按钮中心：hover 命中（' + (hoverOk ? 'two' : String(g.mouse.overButton))
    + '）且 pointerdown 真实开局（mode=two，按钮命中经同一换算）',
    hoverOk && g.state === 'play' && g.mode === 'two');

  /* R2 拖拽瞄准：过掉横幅后从炮台前方战场点拖拽——落点为换算后的游戏坐标 */
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  g.phase = 'aim';
  var t0 = g.tanks[0];
  var aimGx = t0.x + 120, aimGy = t0.y - 120; /* 游戏坐标瞄准点（拉出方向与力度） */
  pointer('pointerdown', aimGx, aimGy);
  var dragStarted = g.drag === true;
  pointer('pointermove', aimGx + 40, aimGy - 20);
  var mouseOk = near(g.mouse.x, aimGx + 40, 1e-6) && near(g.mouse.y, aimGy - 20, 1e-6);
  var aimOk = t0.power > 10 && t0.angle > 5; /* aimDrag 已按游戏坐标写入角度/力度 */
  window.dispatchEvent ? null : null; /* no-op（stub 无真实 dispatch） */
  var upHandlers = canvasHandlers['pointerup'] ? canvasHandlers['pointerup'] : [];
  for (var u = 0; u < upHandlers.length; u++) upHandlers[u]({ clientX: 0, clientY: 0, preventDefault: function () {} });
  check('R2 letterbox 视口拖拽：game.mouse=' + JSON.stringify({ x: g.mouse.x, y: g.mouse.y })
    + ' 为换算后游戏坐标（鼠标面）且 aimDrag 落点一致（angle/power 已写入）',
    dragStarted && mouseOk && aimOk);

  /* R3 letterbox 区点击钳制：上 letterbox（clientY < oy）→ mouse.y=0 */
  var upY = 40; /* clientY=40 < oy=87.5 → 上 letterbox */
  var ev3 = { clientX: 500, clientY: upY, preventDefault: function () {} };
  var mhs = canvasHandlers['pointermove'] || [];
  for (var m = 0; m < mhs.length; m++) mhs[m](ev3);
  check('R3 letterbox 区点击钳制到边缘：clientY=' + upY + '（< 内容顶缘 87.5）→ mouse.y=' + g.mouse.y + ' = 0',
    g.mouse.y === 0);

  /* 还原：矩形复位 16:10（后续无依赖） */
  canvasRect = { left: 0, top: 0, width: 1280, height: 800 };
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
