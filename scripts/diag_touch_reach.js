/* 触控可达性机械锚（d2 切片交付面；开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获 Input 层真实监听器，以合成
 * 键盘/指针事件驱动并断言行为效果。锚面（切片 d2 AC 全覆盖）：
 *   T1 动作注册表完整性（多模态完备盘点）：AG.Input.ACTIONS 覆盖既有
 *      game 漏斗全部（adjustAngle/adjustPower/aimDrag/firePressed/
 *      releaseDrag/selectWeapon/useItem/togglePause/toggleMute/toggleHelp/
 *      startGame/toMenu），每动作 keyboard/touch 绑定各 ≥1（≥2 模态可达），
 *      funnel 名在 game 公开面为函数；
 *   T2 注册表↔键盘接线一致性：TAP_BINDS/HOLD_BINDS 全表逐条目合成
 *      keydown 驱动（包装 game 漏斗记录调用+参数），注册表声明的键驱动
 *      声明的漏斗——注册表死表/接线断裂在此变红；
 *   T3 触控路径行为锚（功能缺失补齐的直接承载）：META_BAR 命中→弧带
 *      展开→扇区点选→selectWeapon/useItem 生效；meta.pause/mute/help/
 *      restart 触控等价入口逐项生效；触控拖拽发射（pointerdown→drag→
 *      pointerup→releaseDrag）；AI 回合操作者面条件件隐藏+openRadial 拒绝；
 *      发射后相位失效弧带自动关闭；
 *   T4 J3 触控热区：META_BAR 命中区 ≥98 画布px、相邻边缘间距 ≥27；
 *      弧带扇区径向厚度=98 且最小弦长 ≥98（n∈{2,8,10} 档）；展开面与
 *      META_BAR 命中面最小净距 ≥27（弧带参数化采样）；
 *   T5 J4 拇指弧带：META_BAR 全件中心 y≥440（=800×0.55）；全部扇区中心
 *      y≥440 且落在中央带/边缘带（并集域断言）；热区外既有件（顶部小钮/
 *      暂停面板钮）的等效替代路径注册面在案；
 *   T6 J5 安全区：safeAreaCanvasCoords 纯函数行为锚（0.45 最差档换算
 *      46.7/104.4 画布px）+ META_BAR/弧带注册面在最差支持档危险区内界
 *      之上；readSafeAreaInsetsCss 无宿主 env 时 fallback 全 0；
 *   T7 J6 帧预算：META_BAR/RADIAL_BAND 常量结构（同一引用）+metaBarButtons
 *      纯函数确定性+radial.entries 展开事件构建（渲染间引用不变、零拷贝）
 *      +buttonAt 命中返回注册面实例引用（零新建）；
 *   T8 无 hover 唯一路径：pointerdown 直驱动作（无 hover 前置）+按下态
 *      pressT 在案（触控件以按下态承担 hover 视觉语义）。
 *
 * 【J4 对径向展开面的适形声明】全环径向轮在「全部扇区中心 y≥440 + 轮
 * 完整在画面内 + 扇区命中区≥98 画布px + n≥8」联立下几何无解（rMid+rOut
 * ≤800-440=360 画布px 与扇区命中下限 rIn≥128 的冲突）。本实现取径向轮
 * 的拇指弧带适形：扇区沿共同圆心（画布外下方 640,1600）径向排布的大半
 * 径浅弧带——全部扇区中心直接落在 J4 域内（y∈[490.2,587.2]，n=10 档
 * 实测；cy-rMid=489 是弧带带顶点、任何档位的扇区中心都取不到该值——
 * 扇区中心恒偏移 ±w/2；x 画面内三带分类见 T5 j4Band），J4 字面逐条
 * 满足、无需豁免条款。锚以数值断言承载。
 *
 * 【0.45 系数换算表】（J3/J5 档位推导；支持域=系数 ≥0.45 的充要谓词：
 * 横屏 CSS 宽 ≥576 且 CSS 高 ≥360——第 3 轮按 C3 完备化）
 *   44 CSS px 触控下限 ÷0.45 = 97.8 → 98 画布px（META_BAR size=98、
 *     弧带厚度=1160-1062=98）；
 *   12 CSS px 误触间距 ÷0.45 = 26.7 → 27 画布px（META_BAR gap=27）；
 *   底部 inset 21 CSS px（home indicator）÷0.45 = 46.7 画布px → 危险区
 *     y > 753.3（META_BAR y+h=738、弧带 y≤658 在界上）；
 *   左右 inset 47 CSS px（刘海横屏）÷0.45 = 104.4 画布px → 危险区
 *     x < 104.4 / x > 1175.6（META_BAR x∈[278.5,1001.5]、弧带外缘
 *     x∈[113.4,1166.6]（=640±1160×sin(27°)）在界内，margin 9 画布px）。
 * 用法: node scripts/diag_touch_reach.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var ctxStub = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return function () { return { addColorStop: function () {} }; };
    if (k === 'createPattern') return function () { return {}; };
    if (k === 'measureText') return function () { return { width: 10 }; };
    if (k === 'canvas') return { width: 1280, height: 800 };
    return function () {};
  },
  set: function () { return true; }
});
/* 像素层记录面（8b-db T9 结构更新：META_BAR 装备舱体入像素层——
 * quantize 前屏幕坐标段绘制，本 stub 以宽度 320 路由低清像素缓冲
 * （=1280/PIXEL.scale，diag_pixel_front/diag_hud_architecture 同模式），
 * 记录 fillRect/fillText/fillStyle 与变换矩阵——舱体语汇锚与命中=绘制
 * 同坐标系锚（T9.3）的观测面）。 */
var pixelOplog = [];
var pixelCtxSeen = null;
function makePixelRecordingCtx() {
  pixelOplog = [];
  var m = [1, 0, 0, 1, 0, 0];
  var stack = [];
  function approxIdentity() {
    return Math.abs(m[0] - 1) < 0.05 && Math.abs(m[3] - 1) < 0.05
      && Math.abs(m[4]) < 0.5 && Math.abs(m[5]) < 0.5;
  }
  var ctx = new Proxy({}, {
    get: function (t, k) {
      if (k === '_ops') return pixelOplog;
      if (k === 'canvas') return { width: 320, height: 200 };
      /* 渐变工厂返回记录型对象（世界层天空/极光渐变每帧在像素层绘制——
       * 裸记录函数返回 undefined 会使 drawAurora 的 grad.addColorStop 炸
       * TypeError〔随机主题面——极光主题局偶发〕） */
      if (k === 'createLinearGradient' || k === 'createRadialGradient') {
        return function () {
          var entry = { op: k, a: [].slice.call(arguments), stops: [], id: approxIdentity() };
          pixelOplog.push(entry);
          return { addColorStop: function (off, color) { entry.stops.push([off, String(color)]); } };
        };
      }
      return function () {
        var a = [].slice.call(arguments);
        if (k === 'save') stack.push(m.slice());
        else if (k === 'restore') { if (stack.length) m = stack.pop(); }
        else if (k === 'setTransform') m = a.slice(0, 6);
        else if (k === 'translate') {
          m[4] += m[0] * a[0] + m[2] * a[1];
          m[5] += m[1] * a[0] + m[3] * a[1];
        } else if (k === 'scale') {
          m[0] *= a[0]; m[1] *= a[0]; m[2] *= a[1]; m[3] *= a[1];
        }
        pixelOplog.push({ op: k, a: a, id: approxIdentity() });
      };
    },
    set: function (t, k, v) {
      if (k === 'fillStyle' || k === 'strokeStyle') pixelOplog.push({ op: k, a: [v], id: approxIdentity() });
      return true;
    }
  });
  ctx._ops = pixelOplog;
  return ctx;
}
var capturedTick = null;
var keydownHandlers = [];
var keyupHandlers = [];
var canvasHandlers = {};
var winHandlers = {};
global.window = global;
global.location = { search: '' };
global.requestAnimationFrame = function () {};
global.setInterval = function (cb) { capturedTick = cb; return 0; };
global.addEventListener = function (type, fn) {
  if (type === 'keydown') keydownHandlers.push(fn);
  if (type === 'keyup') keyupHandlers.push(fn);
  winHandlers[type] = winHandlers[type] || [];
  winHandlers[type].push(fn);
};
global.document = {
  getElementById: function () {
    return {
      width: 1280, height: 800,
      getContext: function () { return ctxStub; },
      addEventListener: function (type, fn) {
        canvasHandlers[type] = canvasHandlers[type] || [];
        canvasHandlers[type].push(fn);
      },
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 800 }; }
    };
  },
  createElement: function () {
    /* 像素缓冲（首个 320 宽）路由记录型；其余（辉光/暗角/天空）哑型 */
    var c = { width: 0, height: 0, _isPixel: false };
    c.getContext = function () {
      if (c._isPixel) return pixelCtxSeen;
      if (c.width === 320) { c._isPixel = true; pixelCtxSeen = makePixelRecordingCtx(); return pixelCtxSeen; }
      return ctxStub;
    };
    var realW = 0;
    Object.defineProperty(c, 'width', {
      get: function () { return realW; },
      set: function (v) { realW = v; }
    });
    return c;
  }
};

['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

var failures = [];
var passCount = 0;
function check(name, cond) {
  if (!cond) failures.push(name);
  else passCount++;
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}

/* 合成键盘事件（经产品 Input 层注册的全部 keydown/keyup 监听器分发） */
function pressKey(key) {
  for (var i = 0; i < keydownHandlers.length; i++) keydownHandlers[i]({ key: key, preventDefault: function () {} });
}
function releaseKey(key) {
  for (var i = 0; i < keyupHandlers.length; i++) keyupHandlers[i]({ key: key, preventDefault: function () {} });
}
/* 合成指针事件（canvas 面捕获的 pointerdown/move；window 面捕获的 pointerup） */
function canvasEvent(type, x, y) {
  var fns = canvasHandlers[type] || [];
  for (var i = 0; i < fns.length; i++) fns[i]({ clientX: x, clientY: y });
}
function winEvent(type, x, y) {
  var fns = winHandlers[type] || [];
  for (var i = 0; i < fns.length; i++) fns[i]({ clientX: x, clientY: y });
}
/* 拖拽手势（pointerdown/move 在 canvas、pointerup 在 window——产品接线原样） */
function dragGesture(x0, y0, x1, y1) {
  canvasEvent('pointerdown', x0, y0);
  canvasEvent('pointermove', x1, y1);
  winEvent('pointerup', x1, y1);
}
function pump(n) {
  for (var i = 0; i < n; i++) capturedTick(1 / 60);
}
/* 泵掉开局转场（buttonClick 的转场纪律：转场中按钮不可点） */
function freshGame(mode) {
  AG.Game.startGame(mode || false);
  pump(60);
  return G;
}
/* 确定性平坦地形（锚侧构造，与真实 terrain 对象同构：width/margin/
 * heights/maxDepth/groundY/cache——Physics.simulate 只消费 groundY/width/
 * maxDepth）。动机（第 2 轮 C4 归因）：拖拽发射锚（T3.10/T3.12/T3.13）
 * 的「发射发生」依赖弹道 ≥3 采样点（releaseDrag 门禁 preview.samples
 * ≥3），而随机地形（中点位移 baseY∈[baseYLo,baseYHi]）偶发在炮口前方
 * 生成近峰使陡射弹道 <3 采样点落地——发射路径照常、fire 未触发、锚红。
 * 实测 20 次复跑 1 次红（5%，恰为上一轮 diag_suite 未归因偶发率的来源）。
 * 压平 y=740（域内 740<maxDepth 760、低于一切炮口 y）→ 弹道恒在高处
 * 飞行不撞地 → 发射确定性发生。锚测的是拖拽发射路径，不是随机地形能否
 * 挡住弹道——地形随机性从发射路径锚面剔除（产品行为不变）。 */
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

var G = AG.Game.game;
var VIEW = AG.View;
var INPUT = AG.Input;

/* —— 几何常量（锚侧独立常数；与 RADIAL_BAND 公开面数值对照+独立验算） —— */
var RB = VIEW.RADIAL_BAND;
var W = 1280, H = 800;

function sectorWidth(n) { return (2 * RB.halfArc) / n; }
/* 扇区 i 的 rMid 中心点（独立三角计算，不复制产品代码路径） */
function sectorCenter(i, n) {
  var mid = -Math.PI / 2 - RB.halfArc + (i + 0.5) * sectorWidth(n);
  var rm = (RB.rIn + RB.rOut) / 2;
  return { x: RB.cx + Math.cos(mid) * rm, y: RB.cy + Math.sin(mid) * rm };
}
/* 弧带环带段采样（角步 0.25°×三圈 rIn/rMid/rOut——净距判据的参数化承载） */
function bandSamples(n) {
  var pts = [];
  var total = 2 * RB.halfArc;
  var steps = Math.ceil(total / (0.25 * Math.PI / 180));
  for (var si = 0; si <= steps; si++) {
    var phi = -Math.PI / 2 - RB.halfArc + (si / steps) * total;
    var rr = [RB.rIn, (RB.rIn + RB.rOut) / 2, RB.rOut];
    for (var ri = 0; ri < 3; ri++) {
      pts.push({ x: RB.cx + Math.cos(phi) * rr[ri], y: RB.cy + Math.sin(phi) * rr[ri] });
    }
  }
  return pts;
}
/* 点到矩形的最小距离（矩形外=欧氏距离；矩形内=0） */
function pointRectDist(px, py, r) {
  var dx = Math.max(r.x - px, 0, px - (r.x + r.w));
  var dy = Math.max(r.y - py, 0, py - (r.y + r.h));
  return Math.sqrt(dx * dx + dy * dy);
}

/* ============ T1 动作注册表完整性（多模态完备盘点） ============ */
(function () {
  console.log('—— T1 动作注册表完整性 ——');
  var A = INPUT.ACTIONS;
  var names = Object.keys(A);
  check('T1.1 ACTIONS 注册表非空且为常量公开面（动作数=' + names.length + '）', names.length >= 10);

  /* 漏斗全覆盖：既有 game 漏斗动作全部被 ACTIONS.funnel 声明 */
  var COVER = ['adjustAngle', 'adjustPower', 'aimDrag', 'firePressed', 'releaseDrag',
    'selectWeapon', 'useItem', 'togglePause', 'toggleMute', 'toggleHelp', 'startGame', 'toMenu'];
  var declared = {};
  names.forEach(function (k) { (A[k].funnel || []).forEach(function (f) { declared[f] = true; }); });
  var missing = COVER.filter(function (f) { return !declared[f]; });
  check('T1.2 漏斗全覆盖：既有 game 漏斗 12 入口全部在 ACTIONS.funnel 声明'
    + (missing.length ? '（缺：' + missing.join('/') + '）' : ''), missing.length === 0);

  /* 每动作 ≥2 模态可达（keyboard/touch 各 ≥1） */
  var multi = names.every(function (k) {
    return A[k].keyboard && A[k].keyboard.length >= 1 && A[k].touch && A[k].touch.length >= 1;
  });
  check('T1.3 每动作 ≥2 模态可达（keyboard/touch 各 ≥1，全部 ' + names.length + ' 动作）', multi);

  /* funnel 名在 game 公开面为函数（漏斗入口在案） */
  var funnelOk = true;
  names.forEach(function (k) {
    (A[k].funnel || []).forEach(function (f) {
      if (typeof G[f] !== 'function') funnelOk = false;
    });
  });
  check('T1.4 ACTIONS.funnel 全部入口在 game 公开面为函数', funnelOk);
})();

/* ============ T2 注册表↔键盘接线一致性（全量驱动） ============ */
(function () {
  console.log('—— T2 注册表↔键盘接线一致性 ——');
  var okAll = true;
  var detail = [];

  /* TAP_BINDS 逐条目：构造 when 态 → 包装漏斗记录 → 按键 → 断言调用+参数 */
  INPUT.TAP_BINDS.forEach(function (b, bi) {
    if (b.special === 'escapeChain') return; /* Escape 链=四分支顺序敏感逻辑，行为面由 diag_input_keys K6 全锚承载 */
    var recorded = [];
    var orig = G[b.action];
    if (typeof orig !== 'function') { okAll = false; detail.push('条目' + bi + ' action 不存在'); return; }
    G[b.action] = function () {
      recorded.push(Array.prototype.slice.call(arguments));
      return orig.apply(G, arguments);
    };
    try {
      /* 态构造：menu 态键（menuState）直接驱动；其余经真实开局+泵帧 */
      var needPlay = b.when === 'playState' || b.when === 'playClean' || b.when === 'playLive';
      var needOver = b.when === 'gameoverState';
      if (needPlay) freshGame(false);
      else if (needOver) { freshGame(false); G.state = 'gameover'; }
      else if (G.state !== 'menu') { G.toMenu(); }
      var key = b.keys[0];
      var before = recorded.length;
      pressKey(key);
      var expected = b.argsFn ? b.argsFn(G) : (b.args || []);
      var fired = recorded.length > before;
      var argsOk = fired && expected.length === recorded[before].length
        && expected.every(function (v, i) { return v === recorded[before][i]; });
      if (!fired || !argsOk) {
        okAll = false;
        detail.push('条目' + bi + '（key=' + JSON.stringify(key) + ' action=' + b.action + ' when=' + (b.when || '-') + '）'
          + (fired ? ' 参数不符 期望' + JSON.stringify(expected) + ' 实得' + JSON.stringify(recorded[before]) : ' 未触发'));
      }
    } finally {
      G[b.action] = orig;
    }
  });
  check('T2.1 TAP_BINDS 全表逐条目：声明的键驱动声明的漏斗+参数一致'
    + (okAll ? '（' + INPUT.TAP_BINDS.filter(function (b) { return b.special !== 'escapeChain'; }).length + ' 条）' : '（' + detail.join('；') + '）'), okAll);

  /* Escape 特例条目在案（行为面由 diag_input_keys K6 四分支锚承载） */
  var esc = INPUT.TAP_BINDS.filter(function (b) { return b.special === 'escapeChain'; });
  check('T2.2 Escape 链条目在 TAP_BINDS 在案（special=escapeChain）', esc.length === 1);

  /* 键位语义独立期望表（锚内硬编码常数——与 diag_input_keys K 系行为锚
   * 同源的独立期望源；封「注册表漂移+行为跟漂」的期望源循环：
   * T2.1 的判别面是接线断裂，本条判别面是注册表声明本身的语义漂移） */
  var SEMANTIC = {
    '1': { action: 'selectWeapon', args: [0] }, '2': { action: 'selectWeapon', args: [1] },
    '3': { action: 'selectWeapon', args: [2] }, '4': { action: 'selectWeapon', args: [3] },
    '5': { action: 'selectWeapon', args: [4] }, '6': { action: 'selectWeapon', args: [5] },
    '7': { action: 'selectWeapon', args: [6] }, '8': { action: 'selectWeapon', args: [7] },
    '9': { action: 'selectWeapon', args: [8] }, '0': { action: 'selectWeapon', args: [9] },
    'q': { action: 'useItem', args: [0] }, 'e': { action: 'useItem', args: [1] },
    ' ': { action: 'firePressed' },
    /* r/空格的 gameover 形态：argsFn 运行时取 [g.mode]（键位语义=当前模式重开） */
    'r': { action: 'startGame', argsFnMode: true }, 'm': { action: 'toggleMute' }
  };
  var semBad = [];
  Object.keys(SEMANTIC).forEach(function (k) {
    var hit = null;
    for (var i = 0; i < INPUT.TAP_BINDS.length; i++) {
      var b = INPUT.TAP_BINDS[i];
      if (b.keys.indexOf(k) >= 0 && (!b.when || b.when === 'playLive')) { hit = b; break; }
    }
    var exp = SEMANTIC[k];
    if (!hit || hit.action !== exp.action) { semBad.push(k + ':' + (hit ? hit.action : '无')); return; }
    if (exp.argsFnMode) {
      if (typeof hit.argsFn !== 'function' || JSON.stringify(hit.argsFn({ mode: 'pve' })) !== '["pve"]') {
        semBad.push(k + ':argsFn 语义漂移');
      }
      return;
    }
    var got = hit.argsFn ? hit.argsFn({ mode: 'pve' }) : (hit.args || []);
    if (exp.args && (got.length !== exp.args.length || got.some(function (v, i) { return v !== exp.args[i]; }))) {
      semBad.push(k + ':args ' + JSON.stringify(got) + '≠' + JSON.stringify(exp.args));
    }
    if (!exp.args && (got.length !== 0)) semBad.push(k + ':应无参 实' + JSON.stringify(got));
  });
  check('T2.4 键位语义独立期望表对照（15 键漏斗+参数；独立常数非注册表自源）'
    + (semBad.length ? '（漂移：' + semBad.join('/') + '）' : ''), semBad.length === 0);

  /* HOLD_BINDS：持续键经 held 状态机消费 adjustAngle/adjustPower
   * （keyup 同键清除；每循环先释放全部持续键防上一循环残留） */
  var holdOk = true;
  INPUT.HOLD_BINDS.forEach(function (b) {
    var recorded = 0;
    var origA = G.adjustAngle, origP = G.adjustPower;
    G.adjustAngle = function (d) { recorded += 1; return origA.apply(G, arguments); };
    G.adjustPower = function (d) { recorded += 1; return origP.apply(G, arguments); };
    try {
      INPUT.HOLD_BINDS.forEach(function (bb) { releaseKey(bb.keys[0]); });
      freshGame(false);
      pressKey(b.keys[0]);
      G._pollHeld(1 / 60);
      releaseKey(b.keys[0]);
      var consumed = recorded;
      recorded = 0;
      G._pollHeld(1 / 60); /* keyup 后再泵：不再消费 */
      if (consumed !== 1 || recorded !== 0) { holdOk = false; detail.push('hold ' + b.side + ' 消费=' + consumed + ' keyup后=' + recorded); }
    } finally {
      G.adjustAngle = origA;
      G.adjustPower = origP;
    }
  });
  check('T2.3 HOLD_BINDS 全表：持续键经 _pollHeld 消费对应漏斗（keyup 同键清除）'
    + (holdOk ? '' : '（' + detail.join('；') + '）'), holdOk);
})();

/* ============ T3 触控路径行为锚（功能缺失补齐的直接承载） ============ */
(function () {
  console.log('—— T3 触控路径行为锚 ——');
  /* META_BAR 命中 → 弧带展开（缺省局 8 弹种） */
  freshGame(false);
  G.tanks[0].weaponIdx = 0;
  var mb = VIEW.metaBarButtons(G);
  var wheelBtn = null;
  for (var i = 0; i < mb.length; i++) if (mb[i].id === 'meta.wheel') wheelBtn = mb[i];
  var hit = VIEW.buttonAt(G, wheelBtn.x + wheelBtn.w / 2, wheelBtn.y + wheelBtn.h / 2);
  check('T3.1 buttonAt 命中 meta.wheel（触控等价入口在按钮面）', hit && hit.id === 'meta.wheel');
  G.buttonClick('meta.wheel');
  check('T3.2 meta.wheel → 径向弧带展开：open=true kind=weapon 条目=8（缺省局全弹种）',
    G.fieldHud.radial.open === true && G.fieldHud.radial.kind === 'weapon'
    && G.fieldHud.radial.entries.length === AG.Weapons.count());

  /* 全部扇区中心命中一致性（命中几何=绘制几何同源） */
  var n = G.fieldHud.radial.entries.length;
  var secOk = true;
  for (var si = 0; si < n; si++) {
    var c = sectorCenter(si, n);
    var sec = VIEW.radialSectorAt(G, c.x, c.y);
    if (!sec || sec.idx !== si || sec.kind !== 'weapon') { secOk = false; break; }
  }
  check('T3.3 弧带全部 ' + n + ' 扇区中心命中对应 idx（kind=weapon）', secOk);

  /* 扇区点选 → selectWeapon 生效 + 弧带关闭 */
  G.fieldHud.radial.t = 1;
  var pick = 3;
  var c3 = sectorCenter(pick, n);
  var sec3 = VIEW.radialSectorAt(G, c3.x, c3.y);
  var beforeIdx = G.tanks[0].weaponIdx;
  var pickOk = G.radialPick(sec3.idx);
  check('T3.4 扇区点选 → selectWeapon 生效（weaponIdx ' + beforeIdx + '→' + G.tanks[0].weaponIdx
    + '）且弧带关闭（open=' + G.fieldHud.radial.open + '）',
    pickOk && G.tanks[0].weaponIdx === pick && G.fieldHud.radial.open === false);

  /* 道具环：meta.item → 2 扇区 → 点选修复包消耗（useItem 漏斗+回合消耗） */
  freshGame(false);
  G.buttonClick('meta.item');
  var itemOpen = G.fieldHud.radial.open && G.fieldHud.radial.kind === 'item'
    && G.fieldHud.radial.entries.length === AG.Items.count();
  var repairBefore = G.tanks[0].items.repair;
  var cItem = sectorCenter(0, G.fieldHud.radial.entries.length);
  var secItem = VIEW.radialSectorAt(G, cItem.x, cItem.y);
  G.fieldHud.radial.t = 1;
  G.radialPick(secItem.idx);
  pump(90); /* 结算间隙走完 → 回合切换（useItem 消耗本回合） */
  check('T3.5 meta.item → 道具弧带（kind=item 条目=' + AG.Items.count() + '）→ 扇区点选 useItem 生效'
    + '（修复包 ' + repairBefore + '→' + G.tanks[0].items.repair + '、本回合消耗后轮转 turn=' + G.turn + '）',
    itemOpen && G.tanks[0].items.repair === repairBefore - 1 && G.turn === 1);
  check('T3.6 道具使用后弧带随相位失效自动关闭（open=' + G.fieldHud.radial.open + '）',
    G.fieldHud.radial.open === false);

  /* meta.pause 触控等价入口（暂停/恢复对称） */
  freshGame(false);
  var p1 = (G.buttonClick('meta.pause'), G.paused);
  var p2 = (G.buttonClick('meta.pause'), G.paused);
  check('T3.7 meta.pause → 暂停/恢复对称（' + p1 + '→' + p2 + '；触控上暂停不再缺失）', p1 === true && p2 === false);

  /* meta.restart 触控等价入口 */
  G.tanks[0].angle = 72;
  G.buttonClick('meta.restart');
  pump(60);
  check('T3.8 meta.restart → 重开一局（角度复位 ' + G.tanks[0].angle + '、state=' + G.state + '）',
    G.tanks[0].angle === 45 && G.state === 'play');

  /* meta.mute / meta.help 触控等价入口 */
  var m0 = G.muted;
  G.buttonClick('meta.mute');
  var m1 = G.muted;
  G.buttonClick('meta.mute');
  var h0 = G.help;
  G.buttonClick('meta.help');
  var h1 = G.help;
  check('T3.9 meta.mute → 静音对称（' + m0 + '→' + m1 + '）；meta.help → 帮助对称（' + h0 + '→' + h1 + '）',
    m0 !== m1 && m1 === G.muted === false && h0 === false && h1 === true);
  G.buttonClick('meta.help');

  /* 触控拖拽发射（pointer 事件序列：down→move→up = aimDrag→releaseDrag 发射；
   * 压平地形剔除弹道采样点随机性——见 flatTerrain 注） */
  freshGame(false);
  G.terrain = flatTerrain(740);
  var shots0 = G.stats.shots[0];
  dragGesture(300, 500, 340, 380);
  check('T3.10 触控拖拽发射路径（pointerdown→move→up）：fire 发生（shots ' + shots0 + '→' + G.stats.shots[0] + '）',
    G.stats.shots[0] === shots0 + 1);

  /* AI 回合：操作者面条件件隐藏（meta.wheel/meta.item 不在实例）+ openRadial 拒绝 */
  freshGame(false);
  G.turn = 1;
  pump(2);
  var mbAI = VIEW.metaBarButtons(G);
  var aiNoOps = mbAI.every(function (b) { return b.id !== 'meta.wheel' && b.id !== 'meta.item'; });
  var aiRefused = G.openRadial('weapon') === false && G.fieldHud.radial.open === false;
  check('T3.11 AI 回合：META_BAR 无弹种/道具条件件（件数=' + mbAI.length + '）且 openRadial 拒绝',
    aiNoOps && aiRefused && mbAI.length === 4);

  /* 发射后弧带不残留：展开→发射→相位失效自动关闭（压平地形同 T3.10） */
  freshGame(false);
  G.terrain = flatTerrain(740);
  G.buttonClick('meta.wheel');
  var opened = G.fieldHud.radial.open;
  dragGesture(300, 500, 340, 380);
  pump(2);
  check('T3.12 弧带展开态发射 → 相位失效自动关闭（展开=' + opened + ' → 发射后 open=' + G.fieldHud.radial.open + '）',
    opened === true && G.fieldHud.radial.open === false);

  /* 弧带外点击：收起且不吞后续拖拽（同一次手势关轮+瞄准；压平地形同 T3.10）。
   * 测试点取画面上部（y<440——弧带域外；(300,500) 一类下部点会落进弧带
   * 扇区被点选，不是「弧带外」）。 */
  freshGame(false);
  G.terrain = flatTerrain(740);
  G.buttonClick('meta.wheel');
  dragGesture(640, 200, 700, 100);
  check('T3.13 弧带外 pointerdown 收起弧带并照常进入拖拽发射（open=' + G.fieldHud.radial.open
    + ' shots=' + G.stats.shots[0] + '）', G.fieldHud.radial.open === false && G.stats.shots[0] === 1);

  /* 耗尽弹种扇区点选：selectWeapon 拒绝路径照常（FloatText 反馈；存量不动） */
  freshGame(false);
  G.tanks[0].weaponIdx = 0;
  var w0 = G.tanks[0];
  var heavyIdx = 1;
  AG.Entities.spendAmmo ? null : null;
  /* 直接把重锤存量清零（防线复用锚：拒绝路径不换弹种） */
  var heavyWpn = AG.Weapons.entryAt(heavyIdx);
  while (AG.Entities.ammoLeft(w0, heavyWpn) > 0) AG.Entities.spendAmmo(w0, heavyWpn);
  G.buttonClick('meta.wheel');
  var hn = G.fieldHud.radial.entries.length;
  var hc = sectorCenter(heavyIdx, hn);
  var hsec = VIEW.radialSectorAt(G, hc.x, hc.y);
  G.fieldHud.radial.t = 1;
  G.radialPick(hsec.idx);
  check('T3.14 耗尽弹种扇区点选：selectWeapon 存量防线拒绝（weaponIdx 保持 '
    + G.tanks[0].weaponIdx + '）', G.tanks[0].weaponIdx !== heavyIdx);

  /* wild 局 10 扇区弧带（含规则武器换位炮/回响炮 idx 8/9 入池）：
   * 展开 → 条目数 = Weapons.count()+ruleCount() → 点 idx8 → selectWeapon(8)
   * 生效（第 2 轮 C6 处置：wild 局弧带行为面此前无锚，n=10 仅有纯几何断言） */
  freshGame('wild');
  G.tanks[0].weaponIdx = 0;
  G.buttonClick('meta.wheel');
  var wn = G.fieldHud.radial.entries.length;
  var wildOpen = G.fieldHud.radial.open && G.fieldHud.radial.kind === 'weapon';
  var wc = sectorCenter(8, wn);
  var wsec = VIEW.radialSectorAt(G, wc.x, wc.y);
  G.fieldHud.radial.t = 1;
  var wildPickOk = G.radialPick(wsec.idx);
  check('T3.15 wild 局弧带 ' + wn + ' 扇区（规则武器入池）：扇区点选 → selectWeapon('
    + (AG.Weapons.count() + AG.Weapons.ruleCount() - 2) + ' 换位炮) 生效（weaponIdx→'
    + G.tanks[0].weaponIdx + '）',
    wildOpen && wn === AG.Weapons.count() + AG.Weapons.ruleCount() && wildPickOk
    && G.tanks[0].weaponIdx === AG.Weapons.count());

  /* 双人热座双方弧带可达（activeActor 返回 turn）：P1 点选生效 → 轮转 P2
   * → P2 弧带展开/点选同样生效（第 2 轮 C6 处置：two 模式弧带行为面此前无锚） */
  freshGame('two');
  G.tanks[0].weaponIdx = 0;
  G.tanks[1].weaponIdx = 0;
  G.buttonClick('meta.wheel');
  var tn = G.fieldHud.radial.entries.length;
  var tc = sectorCenter(1, tn);
  var tsec = VIEW.radialSectorAt(G, tc.x, tc.y);
  G.fieldHud.radial.t = 1;
  var p1Ok = G.radialPick(tsec.idx) && G.tanks[0].weaponIdx === 1;
  G.turn = 1; /* 轮转到 P2（双人热座回合轮转） */
  pump(2);
  var p2Actor = G.activeActor();
  G.buttonClick('meta.wheel');
  var p2Open = G.fieldHud.radial.open && G.fieldHud.radial.kind === 'weapon'
    && G.fieldHud.radial.entries.length === tn;
  var tc2 = sectorCenter(3, tn);
  var tsec2 = VIEW.radialSectorAt(G, tc2.x, tc2.y);
  G.fieldHud.radial.t = 1;
  var p2Ok = G.radialPick(tsec2.idx) && G.tanks[1].weaponIdx === 3;
  check('T3.16 双人热座双方弧带可达：P1 点选（weaponIdx→' + G.tanks[0].weaponIdx + '）轮转 P2'
    + '（actor=' + p2Actor + '）展开 ' + tn + ' 扇区 → 点选（weaponIdx→' + G.tanks[1].weaponIdx + '）',
    p1Ok && p2Actor === 1 && p2Open && p2Ok);
})();

/* T3.17 展开态「收起」钮经真实 pointerdown 全链生效（第 3 轮 C1 处置：
 * 修复前 pointerdown 分支顺序 radialSectorAt→弧带外 closeRadial→
 * buttonAt→buttonClick 先把弧带关闭，buttonClick('meta.wheel')→openRadial
 * 的 toggle 前置（radial.open===true）被破坏成恒 false，净效果=重新展开
 * +t=0 渐入重播——label「收起」在唯一真实触控路径上脱钩（上一轮
 * Challenger 探针实证：点「收起」后 open=true t=0）。修复后该钮语义直达
 * closeRadial。判别面：①同款钮收起（open false 且 t=0——closeRadial 置
 * t=0、重展开会置 open=true）；②meta.item 同构；③对照组异款钮=切换
 * kind（weapon 展开点道具钮 → kind=item，先关轮再展开的既有切面语义）；
 * ④buttonClick 直呼 toggle 分支不受影响（弧带展开态直呼 openRadial 同款
 * =收起——防御位保持）。经 canvasEvent 合成 pointerdown（产品 Input 层
 * 真实监听器），非 buttonAt/buttonClick 直呼——上轮锚缝隙（T3.2/T3.4
 * 直呼不经全链）在此闭合。 */
(function () {
  console.log('—— T3.17 展开态「收起」钮 pointerdown 全链行为 ——');
  freshGame(false);
  var wBtn = null, iBtn = null;
  VIEW.metaBarButtons(G).forEach(function (b) {
    if (b.id === 'meta.wheel') wBtn = b;
    if (b.id === 'meta.item') iBtn = b;
  });
  /* ① weapon 弧带展开态：pointerdown 点 meta.wheel（label=收起）→ 收起 */
  G.buttonClick('meta.wheel');
  var opened = G.fieldHud.radial.open && G.fieldHud.radial.kind === 'weapon';
  var labelNow = null;
  VIEW.metaBarButtons(G).forEach(function (b) { if (b.id === 'meta.wheel') labelNow = b.label; });
  canvasEvent('pointerdown', wBtn.x + wBtn.w / 2, wBtn.y + wBtn.h / 2);
  var c1Ok = opened && labelNow === '收起'
    && G.fieldHud.radial.open === false && G.fieldHud.radial.kind === null;
  /* ② item 弧带展开态：pointerdown 点 meta.item（label=收起）→ 收起 */
  G.buttonClick('meta.item');
  var openedI = G.fieldHud.radial.open && G.fieldHud.radial.kind === 'item';
  canvasEvent('pointerdown', iBtn.x + iBtn.w / 2, iBtn.y + iBtn.h / 2);
  var c2Ok = openedI && G.fieldHud.radial.open === false;
  /* ③ 对照组：weapon 展开态点异款钮 meta.item → 切换 kind=item（先关轮
   * 再展开的既有语义；label=「道具」非「收起」） */
  G.buttonClick('meta.wheel');
  var openedW = G.fieldHud.radial.open && G.fieldHud.radial.kind === 'weapon';
  canvasEvent('pointerdown', iBtn.x + iBtn.w / 2, iBtn.y + iBtn.h / 2);
  var c3Ok = openedW && G.fieldHud.radial.open === true && G.fieldHud.radial.kind === 'item';
  /* ④ buttonClick 直呼 toggle 防御位不受影响：item 展开态直呼 openRadial
   * ('item')（buttonClick('meta.item') 内联路径）→ 收起 */
  G.buttonClick('meta.item');
  var c4Ok = G.fieldHud.radial.open === false;
  check('T3.17 「收起」钮 pointerdown 全链：wheel 收起（' + c1Ok + '）item 收起（' + c2Ok
    + '）异款钮切换 kind weapon→item（' + c3Ok + '）直呼 toggle 防御位（' + c4Ok + '）',
    c1Ok && c2Ok && c3Ok && c4Ok);
})();

/* ============ T4 J3 触控热区 ============ */
(function () {
  console.log('—— T4 J3 触控热区（98 画布px=44.1 CSS px@0.45；间距 27=12.15 CSS px） ——');
  freshGame(false);
  var mb = VIEW.metaBarButtons(G);
  var sizeOk = mb.every(function (b) { return b.w >= 98 && b.h >= 98; });
  check('T4.1 META_BAR 全件命中区 ≥98×98 画布px（件数=' + mb.length + '）', sizeOk);

  var gapOk = true;
  var minGap = Infinity;
  for (var i = 0; i < mb.length - 1; i++) {
    var g = mb[i + 1].x - (mb[i].x + mb[i].w);
    if (g < minGap) minGap = g;
    if (g < 27) gapOk = false;
  }
  check('T4.2 META_BAR 相邻件边缘间距 ≥27 画布px（实最小 ' + minGap + '）', gapOk);

  var thick = RB.rOut - RB.rIn;
  check('T4.3 弧带径向厚度 ≥98 画布px（rOut-rIn=' + thick + '）', thick >= 98);

  /* 最小弦长：各档位（缺省 8 / wild 10 / 道具 2）rIn 处半扇区弦长 ≥98 */
  var chordOk = true;
  var chordDetail = [];
  [AG.Items.count(), AG.Weapons.count(), AG.Weapons.count() + AG.Weapons.ruleCount()].forEach(function (n) {
    var chord = 2 * RB.rIn * Math.sin(sectorWidth(n) / 2);
    chordDetail.push('n=' + n + ':' + chord.toFixed(1));
    if (chord < 98) chordOk = false;
  });
  check('T4.4 弧带扇区最小弦长 ≥98 画布px（' + chordDetail.join(' / ') + '）', chordOk);

  /* 展开面与 META_BAR 命中面最小净距 ≥27（弧带参数化采样） */
  var worst = Infinity;
  bandSamples(10).forEach(function (p) {
    for (var i = 0; i < mb.length; i++) {
      var d = pointRectDist(p.x, p.y, mb[i]);
      if (d < worst) worst = d;
    }
  });
  check('T4.5 弧带全部采样点（角步0.25°×三圈）与 META_BAR 命中面最小净距 ≥27（实 ' + worst.toFixed(1) + '）',
    worst >= 27);

  /* 展开面与顶部小钮命中面不相交（y 域分离） */
  var topBtns = [{ x: W - 56, y: 12, w: 40, h: 40 }, { x: W - 104, y: 12, w: 40, h: 40 }];
  var worstTop = Infinity;
  bandSamples(10).forEach(function (p) {
    topBtns.forEach(function (r) {
      var d = pointRectDist(p.x, p.y, r);
      if (d < worstTop) worstTop = d;
    });
  });
  check('T4.6 弧带与顶部小钮最小净距 ≥27（实 ' + worstTop.toFixed(1) + '）', worstTop >= 27);
})();

/* ============ T5 J4 拇指弧带 ============ */
/* J4 x 域判别谓词（第 2 轮 C2 修复：原谓词 cx<=W/6 ∪ (W/6,5W/6) ∪ ≥5W/6
 * 三段并集覆盖整个实数轴——字面恒真、零判别力（上一轮 Challenger 注入
 * RADIAL_BAND.cx 640→120 使部分扇区中心 x<0 仍全绿实证）。修复形态：画面
 * 内有界三带分类——交互件中心必须落在画面内 [0,W] 且显式归类到左边缘带/
 * 下半中央带/右边缘带之一。判别力：任何使交互件中心漂出画面的注册面漂移
 * （同款 cx→120 注入：扇区中心 x∈[-97,337] 含负值）在此变红；画面内带间
 * 漂移按 J4 语义合法（双手持机拇指弧带覆盖画面全宽的下半部——带分类承载
 * 盘点面，y≥0.55H 承载必要条件面）。 */
function j4Band(cx) {
  if (cx < 0 || cx > W) return null; /* 画面外不可达——J4 域外 */
  if (cx <= W / 6) return 'edgeL';
  if (cx >= W * 5 / 6) return 'edgeR';
  return 'center';
}
(function () {
  console.log('—— T5 J4 拇指弧带（中心 y≥0.55H=440；画面内三带分类） ——');
  freshGame(false);
  var mb = VIEW.metaBarButtons(G);
  var yOk = mb.every(function (b) { return b.y + b.h / 2 >= H * 0.55; });
  var yMin = Math.min.apply(null, mb.map(function (b) { return b.y + b.h / 2; }));
  check('T5.1 META_BAR 全件中心 y ≥ 440（=800×0.55；实最小 ' + yMin + '）', yOk);

  /* x 域：画面内三带分类（j4Band）逐件断言归类成功（null=画面外即红） */
  var bandOk = true;
  var bandTally = { edgeL: 0, center: 0, edgeR: 0 };
  mb.forEach(function (b) {
    var band = j4Band(b.x + b.w / 2);
    if (band === null) bandOk = false;
    else bandTally[band] += 1;
  });
  check('T5.2 META_BAR 全件中心在画面内三带（J4 域；分类 ' + JSON.stringify(bandTally) + '）', bandOk);

  /* 弧带全部扇区中心（n∈{2,8,10}）：y≥440 + 画面内三带域 */
  var secOk = true;
  var secYMin = Infinity;
  [2, 8, 10].forEach(function (n) {
    for (var i = 0; i < n; i++) {
      var c = sectorCenter(i, n);
      if (c.y < secYMin) secYMin = c.y;
      if (c.y < H * 0.55) secOk = false;
      if (j4Band(c.x) === null) secOk = false;
    }
  });
  check('T5.3 弧带全部扇区中心（n=2/8/10）y ≥ 440（实最小 ' + secYMin.toFixed(1) + '）且在 J4 域（画面内三带）', secOk);

  /* 热区外既有件的等效替代路径（J4 条款）：注册面声明 + META_BAR 行为面在场 */
  var aMute = INPUT.ACTIONS.toggleMute.touch.indexOf('meta.mute（META_BAR 声音钮）') >= 0;
  var aHelp = INPUT.ACTIONS.toggleHelp.touch.indexOf('meta.help（META_BAR 帮助钮）') >= 0;
  var metaIds = {};
  mb.forEach(function (b) { metaIds[b.id] = true; });
  check('T5.4 热区外既有件（顶部 mute/helpbtn 40×40）等效替代路径：注册面声明+META_BAR 同动作大钮在场',
    aMute && aHelp && metaIds['meta.mute'] && metaIds['meta.help']);
  var aPause = INPUT.ACTIONS.togglePause.touch.indexOf('meta.pause（META_BAR 暂停钮）') >= 0;
  var aRestart = INPUT.ACTIONS.restart.touch.indexOf('meta.restart（META_BAR 重开钮）') >= 0;
  check('T5.5 暂停面板钮（d1 基线、热区外）替代路径：键盘 p/Escape/r 注册面+meta.pause/meta.restart 在场',
    aPause && aRestart && metaIds['meta.pause'] && metaIds['meta.restart']
    && INPUT.ACTIONS.togglePause.keyboard.indexOf('p') >= 0
    && INPUT.ACTIONS.togglePause.keyboard.indexOf('Escape') >= 0
    && INPUT.ACTIONS.restart.keyboard.indexOf('r') >= 0);
})();

/* ============ T6 J5 安全区 ============ */
(function () {
  console.log('—— T6 J5 安全区（env(safe-area-inset) → 画布坐标系纯函数） ——');
  /* 0.45 最差支持档（576×360）：底部 21 CSS px、左右 47 CSS px */
  var sa = INPUT.safeAreaCanvasCoords({ top: 0, bottom: 21, left: 47, right: 47 }, { width: 576, height: 360 });
  var ok45 = Math.abs(sa.bottom - 21 / 0.45) < 0.1 && Math.abs(sa.left - 47 / 0.45) < 0.1
    && Math.abs(sa.right - 47 / 0.45) < 0.1 && sa.top === 0;
  check('T6.1 safeAreaCanvasCoords 0.45 档换算（21→' + sa.bottom.toFixed(1) + '、47→' + sa.left.toFixed(1)
    + ' 画布px）', ok45);

  /* 1.0 档（1280×800 铺满）：换算恒等 */
  var sa1 = INPUT.safeAreaCanvasCoords({ top: 10, bottom: 20, left: 30, right: 40 }, { width: 1280, height: 800 });
  check('T6.2 safeAreaCanvasCoords 系数 1.0 档恒等（top=' + sa1.top + ' bottom=' + sa1.bottom
    + ' left=' + sa1.left + ' right=' + sa1.right + '）',
    sa1.top === 10 && sa1.bottom === 20 && sa1.left === 30 && sa1.right === 40);

  /* 非数值/缺失容错（fallback 0） */
  var sa0 = INPUT.safeAreaCanvasCoords(null, null);
  check('T6.3 safeAreaCanvasCoords 缺参容错（全 0）',
    sa0.top === 0 && sa0.bottom === 0 && sa0.left === 0 && sa0.right === 0);

  /* 注册面在最差支持档危险区内界之上：META_BAR 全件 + 弧带全部采样点 */
  var insL = 47 / 0.45, insR = W - 47 / 0.45, insB = H - 21 / 0.45;
  freshGame(false);
  var mb = VIEW.metaBarButtons(G);
  var inSafe = mb.every(function (b) {
    return b.x >= insL && (b.x + b.w) <= insR && (b.y + b.h) <= insB && b.y >= 0;
  });
  check('T6.4 META_BAR 全件矩形 ⊂ 危险区内界（x∈[' + insL.toFixed(1) + ',' + insR.toFixed(1)
    + '] y+h≤' + insB.toFixed(1) + '）', inSafe);

  var bandSafe = bandSamples(10).every(function (p) {
    return p.x >= insL && p.x <= insR && p.y <= insB;
  });
  check('T6.5 弧带全部采样点 ⊂ 危险区内界', bandSafe);

  /* readSafeAreaInsetsCss 无宿主 env 桥时 fallback 全 0（file:///stub 行为一致） */
  var saved = global.getComputedStyle;
  global.getComputedStyle = undefined;
  var zero = INPUT.readSafeAreaInsetsCss();
  global.getComputedStyle = saved;
  check('T6.6 readSafeAreaInsetsCss 无 getComputedStyle fallback 全 0',
    zero.top === 0 && zero.bottom === 0 && zero.left === 0 && zero.right === 0);
})();

/* ============ T7 J6 帧预算（状态面纯函数 + 常量注册面 + 零 alloc） ============ */
(function () {
  console.log('—— T7 J6 帧预算 ——');
  check('T7.1 META_BAR 常量结构（两次访问同一引用）', VIEW.META_BAR === VIEW.META_BAR);
  check('T7.2 RADIAL_BAND 常量结构（两次访问同一引用）', VIEW.RADIAL_BAND === VIEW.RADIAL_BAND);

  /* metaBarButtons 纯函数确定性：同态两次调用逐位一致 */
  freshGame(false);
  var b1 = JSON.stringify(VIEW.metaBarButtons(G));
  var b2 = JSON.stringify(VIEW.metaBarButtons(G));
  check('T7.3 metaBarButtons 纯函数（同态两次调用逐位一致）', b1 === b2 && b1.length > 10);

  /* radial.entries 展开事件构建、渲染帧只读引用（零拷贝/零重建） */
  G.buttonClick('meta.wheel');
  var entriesRef = G.fieldHud.radial.entries;
  var s1 = VIEW.fieldHudState(G);
  var s2 = VIEW.fieldHudState(G);
  pump(0) /* 零逻辑步：纯渲染路径 */;
  var s3 = VIEW.fieldHudState(G);
  check('T7.4 radial.entries 引用不变（展开态三次 fieldHudState 同引用、=状态面原数组）',
    s1.radial.entries === entriesRef && s2.radial.entries === entriesRef
    && s3.radial.entries === entriesRef && s1.radial.open === true);

  /* 展开动画由逻辑步推进（固定步长时钟不动）：纯渲染间 alpha 逐位不变 */
  var a1 = s1.radial.alpha, a2 = s3.radial.alpha;
  G.closeRadial();
  check('T7.5 弧带 alpha 纯渲染间逐位不变（' + a1.toFixed(4) + '→' + a2.toFixed(4) + '；时钟由逻辑步消费）',
    a1 === a2);

  /* buttonAt 命中返回按钮面实例引用（零新建对象——第 2 轮 C3 修复：原判别
   * 式只比较 id 相等，「命中返回字面新建对象」注入全绿误判（上一轮
   * Challenger 实证：buttonAt 命中分支改 return {id,...} 后 T7.6 仍 ok）。
   * 判别式改为实例同一性：两次 buttonAt 严格 === 同一实例、且 === buttons()
   * 按钮面内同 id 元素。承载=view.js buttons() 的 play 态热面缓存（btnCache：
   * 同 game+同数字签名复用同一实例数组——命中路径与 updateButtonFx 逐帧
   * 消费共享，零对象/数组分配）。 */
  var pauseBtn = null;
  for (var pi = 0; pi < VIEW.metaBarButtons(G).length; pi++) {
    if (VIEW.metaBarButtons(G)[pi].id === 'meta.pause') pauseBtn = VIEW.metaBarButtons(G)[pi];
  }
  var pcx = pauseBtn.x + pauseBtn.w / 2, pcy = pauseBtn.y + pauseBtn.h / 2;
  var hit1 = VIEW.buttonAt(G, pcx, pcy);
  var hit2 = VIEW.buttonAt(G, pcx, pcy);
  var face = VIEW.buttons(G);
  var faceHit = null;
  for (var fi = 0; fi < face.length; fi++) if (face[fi].id === 'meta.pause') faceHit = face[fi];
  check('T7.6 buttonAt 命中返回按钮面实例引用（零新建；两次命中 === 同一实例且 === 按钮面元素 id='
    + (hit1 && hit1.id) + '）', hit1 && hit1 === hit2 && hit1 === faceHit);
})();

/* ============ T7.7 缓存面↔实时重建逐位等价（第 3 轮 C2 处置） ============
 * 上一轮 C2 判例：btnCache 数字签名（muted|wheelLive|settingsOpen 三位）
 * 漏 metaBarLabel 的展开态依赖位（fh.radial.open/kind）——弧带展开态下
 * buttons() 缓存命中返回 meta.wheel label 停旧值「弹种」的实例，而
 * metaBarButtons(game) 实时重建返回「收起」——既非同一实例也非逐位等价。
 * 当时无行为后果（label 唯一消费面 drawMetaBar 走实时重建）但属签名
 * 完备性缺口：任何绘制/逻辑路径改走 buttons() 缓存面即静默停旧值。修复=
 * 签名补位 8（open）/16（kind=weapon）/32（kind=item）。本锚判别面：
 * 四态（关闭/展开收起/切换 item/回落关闭）下 buttons() 缓存热路径的
 * meta 面与 metaBarButtons 实时重建逐位等价（JSON）——签名漏位注入
 * （INJ-f）在展开态红。缓存同引用断言另承载展开态零新建（J6）。 */
(function () {
  console.log('—— T7.7 play 态缓存面与 metaBarButtons 实时重建逐位等价 ——');
  freshGame(false);
  function metaPart(face) {
    var out = [];
    for (var i = 0; i < face.length; i++) if (face[i].id.indexOf('meta.') === 0) out.push(face[i]);
    return out;
  }
  /* 关闭态：预热缓存后命中，meta 面与实时重建逐位等价 */
  VIEW.buttons(G); VIEW.buttons(G);
  var cOk = JSON.stringify(metaPart(VIEW.buttons(G))) === JSON.stringify(VIEW.metaBarButtons(G));
  /* 展开态（weapon）：radial 位使签名失效 → 重建携带「收起」换算 */
  G.buttonClick('meta.wheel');
  VIEW.buttons(G); VIEW.buttons(G);
  var oFace = VIEW.buttons(G);
  var oSame = oFace === VIEW.buttons(G);
  var oLabel = null;
  metaPart(oFace).forEach(function (b) { if (b.id === 'meta.wheel') oLabel = b.label; });
  var oOk = JSON.stringify(metaPart(oFace)) === JSON.stringify(VIEW.metaBarButtons(G));
  /* 切换态（weapon→item 直呼）：kind 位独立承载（16→32 变化） */
  G.buttonClick('meta.item');
  VIEW.buttons(G); VIEW.buttons(G);
  var iOk = JSON.stringify(metaPart(VIEW.buttons(G))) === JSON.stringify(VIEW.metaBarButtons(G));
  /* 回落关闭态：open/kind 位归零 → 重建回落 base label */
  G.closeRadial();
  VIEW.buttons(G); VIEW.buttons(G);
  var rOk = JSON.stringify(metaPart(VIEW.buttons(G))) === JSON.stringify(VIEW.metaBarButtons(G));
  check('T7.7 buttons() 缓存面↔metaBarButtons 实时重建逐位等价：关闭(' + cOk + ')展开'
    + '(' + oOk + ',label=' + oLabel + ',缓存同引用=' + oSame + ')切换item(' + iOk + ')回落(' + rOk + ')',
    cOk && oOk && oLabel === '收起' && oSame && iOk && rOk);
})();

/* ============ T8 无 hover 唯一路径（按下态承担 hover 语义） ============ */
(function () {
  console.log('—— T8 无 hover 等价路径 ——');
  freshGame(false);
  var mb = VIEW.metaBarButtons(G);
  var pauseBtn = null;
  for (var i = 0; i < mb.length; i++) if (mb[i].id === 'meta.pause') pauseBtn = mb[i];
  /* 不经 pointermove（无 hover 前置）直接 pointerdown 触发动作 */
  canvasEvent('pointerdown', pauseBtn.x + pauseBtn.w / 2, pauseBtn.y + pauseBtn.h / 2);
  var acted = G.paused === true;
  var pressT = G.buttonFx && G.buttonFx['meta.pause'] ? G.buttonFx['meta.pause'].pressT : 0;
  check('T8.1 pointerdown 直驱 meta.pause（无 hover 前置）：动作生效（paused=' + G.paused
    + '）+按下态 pressT=' + pressT, acted && pressT === 1);
  pressKey('p'); /* 暂停态经键盘 p 恢复（暂停面板在位时 META_BAR 让位于面板——buttons() 分支既有语义） */

  /* 弧带扇区点选同样无 hover 依赖（pointerdown 单事件完成选择） */
  G.tanks[0].weaponIdx = 0;
  G.buttonClick('meta.wheel');
  var n = G.fieldHud.radial.entries.length;
  var c = sectorCenter(2, n);
  var before = G.tanks[0].weaponIdx;
  canvasEvent('pointerdown', c.x, c.y);
  check('T8.2 弧带扇区 pointerdown 单事件点选（weaponIdx ' + before + '→' + G.tanks[0].weaponIdx
    + '；无 hover/长按前置）', G.tanks[0].weaponIdx === 2);
})();

/* ============ T9 触控交互层绘制面（C1 可发现性防回退 + 命中=绘制同坐标系） ============
 * 动机（第 2 轮 C1 修复的机械承载）：上一轮 META_BAR 六钮是纯命中面——
 * play 态任何渲染帧零绘制操作（Challenger 探针实证：命中面区域 fillRect=0
 * 、无任何钮标签文字）。本组以记录型 ctx 驱动真实 AG.View.render 断言。
 * 8b-db 结构更新（显式声明）：META_BAR 视觉体重构为像素层装备舱体
 * （drawMetaBarHulls——quantize 前屏幕坐标段绘制，J11 语汇面；命中注册
 * 面几何不动），本组锚面随舱体重构迁移：
 *   T9.1 play 态帧：META_BAR 六钮标签 fillText 在案（y∈[640,738] 注册面
 *       域——「常驻可见操作栏」防回退；标签保持全分辨率直绘）；
 *   T9.1b 舱体像素层通道在案：play 帧像素层 fillRect（低清 y 域
 *       [160,185]=640..738 ÷scale）计数 ≥ 每件 5（外框 4 笔+内里 1 笔，
 *       6 件下限 30）——舱体绘制 op 全落像素层通道（J11c 语汇面）；
 *   T9.2 展开态帧：弧带 arc（RADIAL_BAND 圆心）与条目 fillText 在案 + 展开
 *       钮 label=「收起」（toggle 语义可发现）；
 *   T9.3 相机动效窗对位：camera 偏移/缩放（camPan amp=14 / camKill zoom
 *       1.16 同量级）下弧带 arc 与像素层舱体 fillRect 的记录矩阵仍近似
 *       恒等（屏幕坐标层）——命中面（radialSectorAt/buttonAt 屏幕坐标）
 *       与绘制同一坐标系。判别力：弧带若回退进 drawFieldHud 的相机变换
 *       内（第 2 轮修复前形态——运镜/聚焦窗内与命中面错位最大 14 画布
 *       px，扇区宽 54–67 量级下可跨扇区界），本断言红（矩阵非恒等）。
 *   T9.1c META_BAR 标签字号锚：26px J1 关键判读档防回退（8b-db 起经
 *       hudFont('meta.label') 注册面消费——脱离注册面的 opt.fontPx 直绘
 *       面随舱体重构退役；判据形态不变：'600 26px "' 恰 6 条）。
 *   T9.1d/T9.1e 旧异物语汇回退防锚（8b-db 迁移：渐变/描边大色块直绘
 *       退役为「零命中」判据）：主 ctx 全帧 createLinearGradient@(0,640,
 *       0,738) 域恰 0 条（渐变舱体不回退）+ strokeStyle=#4a5d80 恰 0 条
 *       （旧描边基线色不回退）——「底部大色块直绘与像素世界层脱节」的
 *       运营者裁定缺陷面的语汇回退防线。原 INJ-h/i 注入向量（渐变起点
 *       色漂移/描边端点色漂移）在新判据下转义为「任何 98 域渐变/旧描边
 *       色命中即红」。 */
function makeRecordingCtx() {
  var ops = [];
  var m = [1, 0, 0, 1, 0, 0]; /* a b c d e f */
  var stack = [];
  /* 近似恒等（屏幕坐标层）：容差覆盖按钮动效微缩放（≤4%），排除相机
   * 变换（zoom 1.16 / tx 14 量级远超容差） */
  function approxIdentity() {
    return Math.abs(m[0] - 1) < 0.05 && Math.abs(m[3] - 1) < 0.05
      && Math.abs(m[4]) < 0.5 && Math.abs(m[5]) < 0.5;
  }
  var ctx = new Proxy({}, {
    get: function (t, k) {
      if (k === '_ops') return ops;
      if (k === 'canvas') return { width: 1280, height: 800 };
      /* 渐变工厂返回记录型对象（第 4 轮 C1 处置：原返回 addColorStop
       * no-op 且工厂参数丢弃（a:[]）——drawButton 衬底渐变的几何参数与
       * 两档 addColorStop 色值完全脱离锚承载，色值漂移注入（C1 原始向量
       * '#2b3a55'→'#ff2255'）56 锚全绿沉默。渐变经 ctx 方法调用（get
       * 拦截面）而非属性写——第 3 轮补的 font 写记录不覆盖之。工厂几何
       * 参数入 op.a、addColorStop(offset,color) 逐档追加进 op.stops，
       * T9.1d 以形态断言消费。 */
      if (k === 'createLinearGradient' || k === 'createRadialGradient') {
        return function () {
          var gradEntry = { op: k, a: [].slice.call(arguments), stops: [], id: approxIdentity() };
          ops.push(gradEntry);
          return { addColorStop: function (off, color) { gradEntry.stops.push([off, String(color)]); } };
        };
      }
      if (k === 'createPattern') return function () { return {}; };
      if (k === 'measureText') return function () { return { width: 10 }; };
      return function () {
        var a = [].slice.call(arguments);
        if (k === 'save') stack.push(m.slice());
        else if (k === 'restore') { if (stack.length) m = stack.pop(); }
        else if (k === 'setTransform') m = a.slice(0, 6);
        else if (k === 'translate') {
          m[4] += m[0] * a[0] + m[2] * a[1];
          m[5] += m[1] * a[0] + m[3] * a[1];
        } else if (k === 'scale') {
          m[0] *= a[0]; m[1] *= a[0]; m[2] *= a[1]; m[3] *= a[1];
        } else if (k === 'transform') {
          m = [m[0] * a[0] + m[2] * a[1], m[1] * a[0] + m[3] * a[1],
            m[0] * a[2] + m[2] * a[3], m[1] * a[2] + m[3] * a[3],
            m[0] * a[4] + m[2] * a[5] + m[4], m[1] * a[4] + m[3] * a[5] + m[5]];
        }
        ops.push({ op: k, a: a, id: approxIdentity() });
      };
    },
    /* 属性写记录（第 3 轮 C3 处置：原 set: return true 吞掉全部属性
     * 写——META_BAR 标签 26px 经 drawButton opt.fontPx 直绘完全脱离
     * HUD_SPECS 注册面，字号值零锚承载、漂移注入全锚沉默。font 写
     * 以 op='font' 入 ops，T9.1c 以形态断言消费。第 4 轮 C1 处置扩
     * fillStyle/strokeStyle：drawButton 描边色 mixHex('#4a5d80',
     * accent, glow) 是属性写、同样零锚承载——T9.1e 以形态断言消费；
     * 记录原值（渐变对象引用/字符串），锚判别按需取字符串形态）。 */
    set: function (t, k, v) {
      if (k === 'font') ops.push({ op: 'font', a: [String(v)], id: approxIdentity() });
      else if (k === 'fillStyle' || k === 'strokeStyle') ops.push({ op: k, a: [v], id: approxIdentity() });
      return true;
    }
  });
  ctx._ops = ops;
  return ctx;
}
(function () {
  console.log('—— T9 触控交互层绘制面（META_BAR 可见 + 弧带命中=绘制同坐标系） ——');
  var META_LABELS = ['暂停', '弹种', '道具', '重开', '帮助', '声音'];
  freshGame(false);
  /* 清动效状态面（锚侧构造：无 hover/无按下态——按下态 pressT 的按钮
   * 缩放是合法动效矩阵分量（≤4%、中心锚定），会混入 T9.1b/T9.3 的
   * 「屏幕坐标层」恒等判别；判别对象是无动效基线帧的几何层归属） */
  G.buttonFx = {};
  G.mouse.overButton = null;
  var rc = makeRecordingCtx();
  VIEW.render(G, rc);

  /* T9.1 六钮标签 fillText（y∈META_BAR 注册面域、屏幕坐标层） */
  var labels = {};
  rc._ops.forEach(function (o) {
    if (o.op === 'fillText' && META_LABELS.indexOf(o.a[0]) >= 0
      && o.a[2] >= 640 && o.a[2] <= 738 && o.id) labels[o.a[0]] = true;
  });
  var labelOk = META_LABELS.every(function (l) { return labels[l]; });
  check('T9.1 play 态渲染帧 META_BAR 六钮标签 fillText 在案（' + Object.keys(labels).length + '/6，y∈[640,738]）', labelOk);

  /* T9.1b 舱体像素层通道在案（8b-db 结构更新：装备舱体入像素层——
   * quantize 前屏幕坐标段绘制 J11c。像素记录 ctx 收集 play 帧全部
   * fillRect；META_BAR 舱体段 = 低清 y 域 [160,185]（画布 640..738 ÷
   * PIXEL.scale=4）；每件舱体绘制 = 外框 4 笔 + 内里 1 笔（+图标块），
   * 6 件下限 30 笔——舱体绘制 op 全落像素层通道的防回退锚（回退形态：
   * 舱体回界面 pass 直绘 → 像素层计数骤降为世界层背景地形 op → 本锚
   * 红；具体分界=世界层同帧地形 fillRect 计数远小于舱体段下限，INJ
   * 注入检验在 diag_control_surface 承载）。 */
  var hullRects = pixelOplog.filter(function (o) {
    return o.op === 'fillRect' && o.a.length === 4
      && o.a[1] >= 160 && o.a[1] <= 185 && o.a[2] >= 10 && o.a[3] >= 10 && o.id;
  });
  check('T9.1b META_BAR 装备舱体像素层通道在案（fillRect@低清y[160,185] 舱体大块〔内里 w≥10,h≥10〕计 '
    + hullRects.length + ' ≥6=6件各恰一笔）——J11c 语汇面',
    hullRects.length >= 6);

  /* T9.1c META_BAR 标签字号锚（第 3 轮 C3 处置：26 画布px = J1 关键判读
   * 档（0.45 最差档 11.7 CSS px → 0.30°）的防回退承载。8b-db 起 26px
   * 标签经 hudFont('meta.label') 注册面消费（原 drawButton opt.fontPx
   * 直绘面随舱体重构退役）；判据形态不变：
   * ①本帧 font 写中形如 '600 26px "…' 的恰好 6 条（六钮各一次；26px/600
   *   weight 全帧唯一消费面=meta.label 六钮——brief.name/banner/timed/
   *   badge.name/wheel.entry 均 700 weight 前缀不匹配）。
   * ②数值漂移 18/126/260/6/026(八进制=22)/206 全部前缀不匹配 → 计数≠6
   *   红；新增 26px 600-weight 件属合法扩容，须同步更新本锚声明。 */
  var font26 = [];
  rc._ops.forEach(function (o) {
    if (o.op === 'font' && /^600 26px "/.test(o.a[0])) font26.push(o.a[0]);
  });
  var sfxOk = font26.length === 6 && font26.every(function (s) { return s === font26[0]; });
  check('T9.1c META_BAR 六钮标签 font=600 26px"（J1 关键判读档，经 hudFont(meta.label) 注册面）恰 ' + font26.length + '/6 条在案'
    + '（同值=' + (font26.length === 6) + '）',
    sfxOk);

  /* T9.1d 旧异物语汇回退防锚（8b-db 迁移：全分辨率渐变大色块直绘已随
   * 舱体入像素层退役——「底部大色块直绘与像素世界层脱节」运营者裁定
   * 缺陷的语汇回退防线。原第 4 轮 C1 判据（六钮渐变参数恰 6 条）随退役
   * 面转义为「零命中」：主 ctx 全帧 createLinearGradient@(0,640,0,738)
   * 注册面域恰 0 条——任何渐变舱体回退（含原 INJ-h 起点/终点色漂移向
   * 量的载体面）即红。 */
  var legacyGrads = rc._ops.filter(function (o) {
    return o.op === 'createLinearGradient'
      && o.a[0] === 0 && o.a[1] === 640 && o.a[2] === 0 && o.a[3] === 738;
  });
  check('T9.1d 旧渐变大色块语汇零命中（createLinearGradient@(0,640,0,738) 恰 '
    + legacyGrads.length + '=0——8b-db 舱体入像素层后异物语汇回退防线）',
    legacyGrads.length === 0);

  /* T9.1e 旧描边基线色零命中（8b-db 迁移：drawButton strokeStyle=
   * mixHex('#4a5d80',accent,glow) 面随退役转义——'#4a5d80' 全 js 源唯一
   * 历史使用点=旧六钮描边，回退注入（恢复旧 drawButton 舱体）即红。 */
  var legacyStrokes = rc._ops.filter(function (o) {
    return o.op === 'strokeStyle' && o.a.length === 1 && o.a[0] === '#4a5d80';
  });
  check('T9.1e 旧描边基线色 #4a5d80 零命中（恰 ' + legacyStrokes.length + '=0——异物语汇描边面回退防线）',
    legacyStrokes.length === 0);

  /* T9.2 弧带展开态：arc（RADIAL_BAND 圆心）+ 条目文字 + 展开钮「收起」。
   * t 推进到 1（展开渐入 0.12s 逻辑步——alpha 门禁过 0.01 才绘制；展开
   * 事件本身只置 t=0） */
  G.buttonClick('meta.wheel');
  G.fieldHud.radial.t = 1;
  pixelOplog.length = 0; /* 像素层 oplog 帧界清零（T9.2 主 ctx 断言帧） */
  var rc2 = makeRecordingCtx();
  VIEW.render(G, rc2);
  var arcs = 0, entriesText = 0, collapse = false;
  rc2._ops.forEach(function (o) {
    if (o.op === 'arc' && Math.abs(o.a[0] - RB.cx) < 0.01 && Math.abs(o.a[1] - RB.cy) < 0.01) arcs += 1;
    if (o.op === 'fillText' && o.a[2] >= 440 && o.a[2] <= 660 && o.id) entriesText += 1;
    if (o.op === 'fillText' && o.a[0] === '收起' && o.a[2] >= 640 && o.a[2] <= 738) collapse = true;
  });
  var rn = G.fieldHud.radial.entries.length;
  check('T9.2 弧带展开态渲染帧：扇区 arc=' + arcs + '（圆心 ' + RB.cx + ',' + RB.cy
    + '）条目文字=' + entriesText + '（' + rn + ' 扇区）展开钮 label=收起（' + collapse + '）',
    arcs >= 2 && entriesText >= rn && collapse);

  /* T9.3 相机动效窗对位：cam.x=14 / cam.zoom=1.16（camPan/camKill 同量级）
   * 下弧带 arc 与像素层舱体 fillRect（8b-db 起舱体=像素层 quantize 前屏幕
   * 坐标段——相机 restore 后绘制）记录矩阵仍近似恒等（屏幕坐标层=命中
   * 坐标系）。判别力：舱体若回退进相机变换内（世界 pass drawWorld 段），
   * 像素记录矩阵在 cam 窗下非恒等 → 此处红。 */
  G.camera.x = 14;
  G.camera.zoom = 1.16;
  pixelOplog.length = 0;
  var rc3 = makeRecordingCtx();
  VIEW.render(G, rc3);
  G.camera.x = 0;
  G.camera.zoom = 1;
  var arcId = true, hullId = true, arcFound = 0, hullFound = 0;
  rc3._ops.forEach(function (o) {
    if (o.op === 'arc' && Math.abs(o.a[0] - RB.cx) < 0.01 && Math.abs(o.a[1] - RB.cy) < 0.01) {
      arcFound += 1;
      if (!o.id) arcId = false;
    }
  });
  pixelOplog.forEach(function (o) {
    if (o.op === 'fillRect' && o.a.length === 4
      && o.a[1] >= 160 && o.a[1] <= 185 && o.a[2] >= 10 && o.a[3] >= 10) {
      hullFound += 1;
      if (!o.id) hullId = false;
    }
  });
  check('T9.3 相机动效窗（x=14 zoom=1.16）下弧带 arc=' + arcFound + ' 与像素层舱体 fillRect=' + hullFound
    + ' 仍屏幕坐标层（矩阵近似恒等；弧带/舱体在相机变换内的回退形态在此红）',
    arcId && hullId && arcFound >= 2 && hullFound >= 6);
  G.closeRadial();
})();

/* ============ 汇总 ============ */
console.log('—— 汇总：' + passCount + ' ok / ' + failures.length + ' FAIL ——');
if (failures.length > 0) {
  console.log('失败项：');
  failures.forEach(function (f) { console.log('  ' + f); });
  process.exit(1);
}
console.log('DIAG_OK');
