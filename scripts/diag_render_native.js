/* 原生分辨率渲染管线机械锚（artillery-9-s1；开发工具，node 运行，无 DOM
 * 依赖，记录型+差分 stub；设计档案 docs/design/artillery-7-hi-def.md §六
 * S 组判据的机械承载——diag_pixel_front 管线锚退役后的承接锚）：
 * stub canvas/document（主画布 ctx 记录 op 时序/属性写/矩阵/getImageData
 * 计数 + 大画布创建计数；离屏缓存 ctx 哑型），加载全部产品模块，断言：
 *   S1 原生管线（零读回差分锚——量化退役）：
 *     S1a 渲染全程（menu/play/gameover 三态各一帧 + 含弹丸/爆炸强调帧）
 *         getImageData/putImageData 计数 == 0（quantizePass/pixelBuf 退役
 *         ——渲染路径零 CPU↔GPU 读回往返，F6 拔除）；
 *     S1b 逻辑坐标映射在位：渲染帧主 ctx setTransform(k,0,0,k,ox,oy)
 *         适配映射（缺省 1:1 stub 环境 k=1/ox=oy=0）先于全部绘制 op
 *         （画布适配器的管线连接点——适配器断开即红）。
 *   S2 contain 互逆（computeCanvasMetrics × gameCoordsFromRect）：
 *     S2a 1:1 域逐档：DPR 策略=设备像素 1:1 优先（cssW×cssH×DPR² ≤ 8.4M
 *         时 dprEff==DPR——iPhone 844×390@DPR3〔移动主诉域〕/iPad
 *         1024×768@DPR2/桌面 1280×800@DPR2/4K 3840×2160@DPR1 8.29M 全部
 *         入域，physW==round(cssW×DPR)——宿主零插值）；
 *     S2b 例外域：iMac 5K 视口 2560×1440@DPR2（14.75M>8.4M）dprEff==
 *         sqrt(8.4M/(cssW×cssH))（面积兜底——宿主插值显式声明域）；
 *     S2c style 同源：applyCanvasMetrics 后 canvas.width==physW 且
 *         style.width==cssW+'px'（无 CSS 缩放——1:1 域宿主零插值的
 *         结构承载）；
 *     S2d rect↔逻辑坐标往返恒等：任一支持视口（1:1 域 + 例外域 + 含偏移
 *         rect）下 computeCanvasMetrics 布局矩形 {left,top,width,height}
 *         内任一逻辑点经 client=(ox+lx·scale, oy+ly·scale) →
 *         gameCoordsFromRect 往返恒等（含 css 尺寸整数舍入的 ≤0.5 逻辑px
 *         舍入界——舍入面显式声明）。
 *   S3 逐帧零重建（缓存复用 + 固定步长时钟不动）：
 *     S3a 首帧惰性建缓存（天空/地形/vignette）后连续两帧零新建大画布；
 *     S3b 渲染解耦逻辑锚（diag_pixel_front P6 语义迁移）：全程不调
 *         render、只泵固定步长 tick → 世界逻辑时钟照常推进、AI 回合照常
 *         出膛弹丸（逻辑行为与渲染完全解耦）。
 *   S4 身份令牌（暮光三主题 + POSTFX 分层表盘点）：
 *     S4a 三主题令牌组（sky.stops/celestial/ridges≥3 层/particles/ui
 *         五色）在位不降级；三主题 ui 五色亮度层级 textHi>textMid>textLo；
 *     S4b POSTFX.tierGlow 严格递增（kill>direct>near>graze≥none）+
 *         weaponGlow 两两互异（表保留——光晕盘消费面）。
 *   S5 强调语法（glowAlpha 复现 + 光晕盘在位）：
 *     S5a glowAlpha 分层复现：kill>direct>near>graze>基线、弹种两两互异
 *         （纯函数语义与常驻 bloom 时代逐位一致——消费面迁移为光晕盘
 *         alpha）；
 *     S5b 光晕盘径向渐变在位：含在飞弹丸帧主 ctx createRadialGradient
 *         （弹体光晕盘）+ 'lighter' 合成操作（事件强调面——radial-gradient
 *         圆盘 + lighter，零缓冲零读回零缩放）。
 *   S6 世界/界面两 pass 分层 + 镜头变换作用于世界变换：
 *     S6a 世界段零文本：play 帧布置 camera.zoom=1.1（首个相机变换窗=
 *         drawWorld/drawMenuWorld 段）内 fillText==0（文字全部在界面
 *         pass——「世界是模型，界面是仪器」分层保留；世界段矩阵跟踪
 *         stub——非恒等矩阵窗即世界变换窗）；
 *     S6b 镜头三窗作用于世界变换：zoom=1.1 帧世界段 scale(1.1) 在案
 *         （相机语言与 shake 同通道作用于世界 pass——像素运镜语法的
 *         原生分辨率延续）。
 *   R 组（diag_pixel_front R 组语义迁移——HUD 令牌生命周期/版本标识）：
 *     R1 HUD 现场节奏令牌：hudFadeIn/hudHold/hudFadeOut 在位、>0、
 *        fadeIn<hold、fadeOut<hold、总窗 ≤3s；
 *     R2 hudLifecycle 包络端点与单调特征；
 *     R3 版本标识：VERSION.semver 语义化格式、series/iteration 在位、
 *        versionLabel() 复合输出、菜单帧主 ctx fillText 消费该值 +
 *        渲染经 versionLabel() 消费计数 >0（单一事实源接线面）。
 * 用法: node scripts/diag_render_native.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var bigCanvasCount = 0;

/* 主画布记录 ctx（op 时序 + 矩阵跟踪 + 读回差分计数） */
var mainOplog = [];
var readbackCount = 0;
function makeMainCtx() {
  mainOplog = [];
  var m = [1, 0, 0, 1, 0, 0];
  var stack = [];
  function approxIdentity() {
    return Math.abs(m[0] - 1) < 0.05 && Math.abs(m[3] - 1) < 0.05
      && Math.abs(m[4]) < 0.5 && Math.abs(m[5]) < 0.5;
  }
  return new Proxy({}, {
    get: function (t, k) {
      if (k === '_ops') return mainOplog;
      if (k === 'getImageData') return function () { readbackCount++; return { data: new Uint8ClampedArray(4), width: 1, height: 1 }; };
      if (k === 'putImageData') return function () { readbackCount++; };
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () {
          var entry = { op: k, a: [].slice.call(arguments), stops: [], id: approxIdentity() };
          mainOplog.push(entry);
          return { addColorStop: function (off, color) { entry.stops.push([off, String(color)]); } };
        };
      }
      if (k === 'measureText') return function () { return { width: 10 }; };
      if (k === 'canvas') return { width: 1280, height: 800 };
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
        mainOplog.push({ op: k, a: a, id: approxIdentity() });
      };
    },
    set: function (t, k, v) {
      if (k === 'globalCompositeOperation') mainOplog.push({ op: 'composite', a: [String(v)], id: true });
      if (k === 'globalAlpha') mainOplog.push({ op: 'alpha', a: [Number(v)], id: true });
      return true;
    }
  });
}
var noopCtx = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return function () { return { addColorStop: function () {} }; };
    if (k === 'canvas') return { width: 1280, height: 800 };
    return function () {};
  },
  set: function () { return true; }
});

var capturedTick = null;
/* window 监听器记录（S3c resize 驱动面——产品 boot 的
 * window.addEventListener('resize', fitCanvas) 注册可观测可驱动） */
var winListeners = {};
global.window = global;
global.location = { search: '' };
global.requestAnimationFrame = function () {};
global.setInterval = function (cb) { capturedTick = cb; return 0; };
global.addEventListener = function (type, cb) { winListeners[String(type)] = cb; };
global.document = {
  getElementById: function () {
    return {
      width: 1280, height: 800,
      style: {},
      getContext: function () { return noopCtx; },
      addEventListener: function () {},
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 800 }; }
    };
  },
  createElement: function () {
    var c = { width: 0, height: 0 };
    c.getContext = function () { return noopCtx; };
    var realW = 0;
    Object.defineProperty(c, 'width', {
      get: function () { return realW; },
      set: function (v) { realW = v; if (v >= 100) bigCanvasCount++; }
    });
    return c;
  }
};
Object.defineProperty(global, 'localStorage', { value: undefined });

var GAME_SRC = fs.readFileSync(path.join(SRC, 'game.js'), 'utf8');
['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });
eval(GAME_SRC);

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}
function pump(n) { for (var i = 0; i < n; i++) capturedTick(1 / 60); }

var g = AG.Game.game;
var renderErr = null;
function safeRender(tag) {
  try { AG.View.render(g, makeMainCtx()); } catch (e) { renderErr = renderErr || (tag + ': ' + e.message); }
}

/* —— S1：原生管线（零读回差分 + 逻辑映射在位） —— */
(function () {
  if (g.state !== 'menu') g.toMenu();
  pump(3);
  readbackCount = 0;
  safeRender('menu');
  AG.Game.startGame(false);
  pump(3);
  /* 锚侧构造在飞弹丸 + 爆炸 flash（强调帧——光晕盘路径全程零读回） */
  g.projectiles.push({
    x: 400, y: 300, vx: 0, vy: 0, trail: [{ x: 396, y: 300 }],
    ownerIdx: 0, sub: false,
    weapon: { id: 'heavy', coreColor: 'rgb(255, 180, 90)', trailColor: 'rgba(255, 180, 90, ',
      radius: 5, blast: 56, dmg: 60, speedMul: 0.8, windMul: 0.4 }
  });
  g.effects.push({ kind: 'flash', x: 500, y: 400, size: 40, life: 0.2, maxLife: 0.22 });
  safeRender('play');
  g.projectiles.length = 0; g.effects.length = 0;
  g.overTimer = 0.001;
  pump(3);
  safeRender('gameover');
  check('S1a 渲染全程零读回（量化退役差分锚）：menu/play(含弹丸+flash)/gameover 三态帧'
    + ' getImageData+putImageData 计数=' + readbackCount + '（==0——pixelBuf/quantizePass/bloomPass'
    + ' 退役，渲染路径零 CPU↔GPU 读回往返）', renderErr === null && readbackCount === 0);

  /* S1b 逻辑坐标映射在位：帧首 setTransform(1..) 全清 → setTransform(k,0,0,k,ox,oy) */
  var ctx = makeMainCtx();
  AG.View.render(g, ctx);
  var setT = mainOplog.filter(function (o) { return o.op === 'setTransform'; });
  var adaptT = setT.length >= 2
    && setT[0].a[0] === 1 && setT[0].a[3] === 1
    && Math.abs(setT[1].a[0] - 1) < 1e-9 && Math.abs(setT[1].a[4]) < 1e-9 && Math.abs(setT[1].a[5]) < 1e-9;
  var firstDraw = mainOplog.findIndex(function (o) {
    return o.op !== 'setTransform' && o.op !== 'clearRect';
  });
  var adaptIdx = 1;
  check('S1b 逻辑坐标映射在位：帧首 setTransform 全清（' + setT.length + ' 次）+ 适配映射'
    + ' setTransform(k,0,0,k,ox,oy)（缺省 1:1 stub 环境 k=1/ox=oy=0——=' + adaptT + '）'
    + ' 先于首个绘制 op（@' + firstDraw + '）——画布适配器管线连接点在位',
    renderErr === null && setT.length >= 2 && adaptT && firstDraw > adaptIdx);
})();

/* —— S2：contain 互逆（computeCanvasMetrics × gameCoordsFromRect） —— */
(function () {
  var CCM = AG.View.computeCanvasMetrics;
  var GCR = AG.Input.gameCoordsFromRect;
  var MAX = 8.4e6;
  /* S2a 1:1 域逐档（真实设备档——E3b 核算的机械承载） */
  var devices = [
    { name: 'iPhone 13/14 横屏', vw: 844, vh: 390, dpr: 3 },
    { name: 'iPhone SE 横屏', vw: 667, vh: 320, dpr: 2 },
    { name: 'iPad 横屏', vw: 1080, vh: 810, dpr: 2 },
    { name: '桌面 1080p@DPR2', vw: 1280, vh: 720, dpr: 2 },
    { name: '桌面 4K@DPR1', vw: 3840, vh: 2160, dpr: 1 },
    { name: '桌面 1280×800@DPR1（冒烟窗）', vw: 1280, vh: 800, dpr: 1 }
  ];
  var oneToOneOk = true, d1 = [];
  devices.forEach(function (dev) {
    var m = CCM(dev.vw, dev.vh, dev.dpr);
    var area = m.cssW * m.cssH * dev.dpr * dev.dpr;
    var ok = m.oneToOne === true && m.dprEff === dev.dpr
      && m.physW === Math.round(m.cssW * dev.dpr) && m.physH === Math.round(m.cssH * dev.dpr)
      && area <= MAX + 1e-6;
    if (!ok) oneToOneOk = false;
    d1.push(dev.name + ':' + m.cssW + '×' + m.cssH + '@DPR' + dev.dpr + '→' + m.physW + '×' + m.physH
      + '（' + (area / 1e6).toFixed(2) + 'M）');
  });
  check('S2a 1:1 域逐档（设备像素 1:1 优先——宿主零插值含 DPR3 移动端）：'
    + d1.join('；') + ' 全部 dprEff==DPR、phys==css×DPR', oneToOneOk);

  /* S2b 例外域：iMac 5K（面积超上限——sqrt 兜底） */
  var m5k = CCM(2560, 1440, 2);
  var expectEff = Math.sqrt(MAX / (m5k.cssW * m5k.cssH));
  var excOk = m5k.oneToOne === false
    && Math.abs(m5k.dprEff - expectEff) < 1e-9
    && m5k.cssW * m5k.cssH * m5k.dprEff * m5k.dprEff <= MAX + 1e-6;
  check('S2b 例外域（iMac 5K 视口 2560×1440@DPR2 → 物理面积 ' + (m5k.physW * m5k.physH / 1e6).toFixed(2)
    + 'M ≤8.4M 上限）：dprEff=' + m5k.dprEff.toFixed(4) + ' == sqrt(8.4M/(cssW×cssH))='
    + expectEff.toFixed(4) + '（面积兜底——宿主插值显式声明域）', excOk);

  /* S2c style 同源（applyCanvasMetrics——stub 画布 style/width 可写面） */
  var fakeCanvas = { style: {}, width: 0, height: 0 };
  var mApplied = AG.View.applyCanvasMetrics(fakeCanvas, 1280, 800, 1);
  var styleOk = fakeCanvas.width === mApplied.physW && fakeCanvas.height === mApplied.physH
    && fakeCanvas.style.width === mApplied.cssW + 'px' && fakeCanvas.style.height === mApplied.cssH + 'px';
  /* 真实 DPR2 档：style 与内部分辨率同源（无 CSS 缩放） */
  var fakeCanvas2 = { style: {}, width: 0, height: 0 };
  var mApplied2 = AG.View.applyCanvasMetrics(fakeCanvas2, 1280, 800, 2);
  var styleOk2 = fakeCanvas2.width === mApplied2.physW
    && fakeCanvas2.style.width === mApplied2.cssW + 'px'
    && mApplied2.physW === mApplied2.cssW * 2;
  AG.View.applyCanvasMetrics(fakeCanvas, 1280, 800, 1); /* 还原缺省 1:1（后续帧面） */
  check('S2c style 尺寸与内部分辨率同源（无 CSS 缩放）：DPR1 档 canvas.width=' + fakeCanvas.width
    + '==physW、style.width="' + fakeCanvas.style.width + '"==cssW px；DPR2 档 physW='
    + mApplied2.physW + '==cssW×2、style.width="' + fakeCanvas2.style.width + '"——1:1 域宿主零插值结构承载',
    styleOk && styleOk2);

  /* S2d rect↔逻辑坐标往返恒等（任一支持视口——含舍入界声明） */
  var roundTrips = [
    { name: '1280×800@1', vw: 1280, vh: 800, dpr: 1 },
    { name: '844×390@3（iPhone 横屏）', vw: 844, vh: 390, dpr: 3 },
    { name: '1000×800（竖向 letterbox）', vw: 1000, vh: 800, dpr: 1 },
    { name: '1600×800（横向 letterbox）', vw: 1600, vh: 800, dpr: 2 },
    { name: '2560×1440@2（例外域）', vw: 2560, vh: 1440, dpr: 2 }
  ];
  var points = [[0, 0], [640, 400], [1280, 800], [100, 50], [1100, 700]];
  var rtOk = true, rtDetail = [];
  roundTrips.forEach(function (rt) {
    var m = CCM(rt.vw, rt.vh, rt.dpr);
    /* 适配器布局矩形（css 域）：内容子矩形居中——与 gameCoordsFromRect
     * 的 contain 换算同式（互逆对的两侧） */
    var rect = { left: (rt.vw - m.cssW) / 2, top: (rt.vh - m.cssH) / 2, width: m.cssW, height: m.cssH };
    points.forEach(function (pt) {
      var clientX = rect.left + pt[0] * m.scale;
      var clientY = rect.top + pt[1] * m.scale;
      var back = GCR(rect, clientX, clientY);
      var dx = Math.abs(back.x - pt[0]), dy = Math.abs(back.y - pt[1]);
      if (dx > 0.5 + 1e-9 || dy > 0.5 + 1e-9) {
        rtOk = false;
        rtDetail.push(rt.name + '(' + pt[0] + ',' + pt[1] + ')→(' + back.x.toFixed(2) + ',' + back.y.toFixed(2) + ')');
      }
    });
  });
  check('S2d rect↔逻辑坐标往返恒等（5 视口 × 5 逻辑点双向）：'
    + (rtOk ? '全部往返误差 ≤0.5 逻辑px（css 尺寸整数舍入界——舍入面显式声明）'
      : '违例：' + rtDetail.slice(0, 3).join('；')), rtOk);
})();

/* —— S3：逐帧零重建 + 渲染解耦 —— */
(function () {
  AG.Game.startGame(false);
  pump(3);
  safeRender('S3-warm'); /* 首帧惰性建缓存 */
  var c0 = bigCanvasCount;
  safeRender('S3-f1');
  safeRender('S3-f2');
  check('S3a 逐帧零重建（缓存复用——resize 低频事件承载）：首帧建缓存后连续两帧'
    + ' 大画布创建 ' + c0 + ' → ' + bigCanvasCount + '（==基线）',
    renderErr === null && bigCanvasCount === c0);

  /* S3b 渲染解耦逻辑锚（diag_pixel_front P6 语义迁移） */
  AG.Game.startGame(true); /* demo 局：AI 全自动 */
  var timeBefore = g.time;
  var renderCalls = 0;
  var viewRender = AG.View.render;
  AG.View.render = function () { renderCalls++; return viewRender.apply(AG.View, arguments); };
  for (var p6 = 0; p6 < 600; p6++) capturedTick(1 / 60);
  AG.View.render = viewRender;
  check('S3b 渲染解耦逻辑锚：600 逻辑步零 render 调用（=' + renderCalls + '）且世界时钟推进 '
    + timeBefore.toFixed(2) + '→' + g.time.toFixed(2) + '、AI 回合弹丸出膛累计 shots='
    + (g.stats.shots[0] + g.stats.shots[1]) + '（固定步长时钟不动——逻辑与渲染完全解耦）',
    renderCalls === 0 && g.time > timeBefore + 5 && (g.stats.shots[0] + g.stats.shots[1]) > 0);

  /* S3c 地形缓存物理分辨率同源桥接（r2 C3 修正承载）：fitCanvas→
   * AG.Terrain.resizeTo 桥接必须传物理尺寸（缓存分辨率与画布内部分辨率
   * 同源——传 css 尺寸时 DPR≠1 真机上缓存半分辨率再被世界变换放大，
   * 恰是 F5 缩放采样糊源形态）。判别面选 DPR2 档（1:1 域：1280×800×4
   * =4.096M ≤8.4M）——physW=2560 ≠ cssW=1280，物理/css 可辨（DPR1 缺省
   * 档两者相等零判别力，正是既往 u6/S3a 双绿的盲区）。驱动面=resize
   * 监听器（fitCanvas 是 boot 闭包，不公开——监听器是唯一公开驱动面）。 */
  var resizeCalls = [];
  var origResizeTo = AG.Terrain.resizeTo;
  AG.Terrain.resizeTo = function (terrain, w, h) {
    resizeCalls.push({
      w: w, h: h,
      id: terrain === g.terrain ? 'terrain' : (terrain === g.menuTerrain ? 'menuTerrain' : 'other')
    });
    return origResizeTo.apply(AG.Terrain, arguments);
  };
  global.innerWidth = 1280; global.innerHeight = 800; global.devicePixelRatio = 2;
  resizeCalls.length = 0;
  if (winListeners.resize) winListeners.resize();
  var d2 = resizeCalls.slice();
  var dpr2Ok = d2.length >= 1 && d2.every(function (c) { return c.w === 2560 && c.h === 1600; });
  var hasTerrain = d2.some(function (c) { return c.id === 'terrain'; });
  var hasMenu = d2.some(function (c) { return c.id === 'menuTerrain'; });
  /* 还原缺省 1:1（后续判据零牵动——DPR1 档 physW==cssW 桥接同值面） */
  delete global.innerWidth; delete global.innerHeight; delete global.devicePixelRatio;
  resizeCalls.length = 0;
  if (winListeners.resize) winListeners.resize();
  var d1 = resizeCalls.slice();
  var dpr1Ok = d1.length >= 1 && d1.every(function (c) { return c.w === 1280 && c.h === 800; });
  AG.Terrain.resizeTo = origResizeTo;
  check('S3c 地形缓存物理分辨率同源桥接（r2 C3）：DPR2 档 resize 事件 → AG.Terrain.resizeTo '
    + '收到 terrain=' + hasTerrain + '/menuTerrain=' + hasMenu + ' 参数 '
    + d2.map(function (c) { return c.id + ':' + c.w + '×' + c.h; }).join('、')
    + ' 全部 ==physW×physH=2560×1600 ≠cssW×cssH=1280×800（=' + dpr2Ok
    + '——传 css 尺寸即红：DPR≠1 域缓存半分辨率放大糊源防回退）；还原 DPR1 缺省档 '
    + d1.map(function (c) { return c.id + ':' + c.w + '×' + c.h; }).join('、')
    + ' ==1280×800（=' + dpr1Ok + '——1:1 档物理==css 同值面）',
    dpr2Ok && hasTerrain && hasMenu && dpr1Ok);
})();

/* —— S4：身份令牌盘点 —— */
(function () {
  var WT = AG.Tokens.WORLD_THEMES;
  var tokOk = WT.length >= 3;
  var brightOk = true;
  function lum(hex) {
    var c = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  }
  WT.forEach(function (t) {
    if (!t.sky || !t.sky.stops || t.sky.stops.length < 2) tokOk = false;
    if (!t.celestial || !t.celestial.kind) tokOk = false;
    if (!t.ridges || t.ridges.length < 3) tokOk = false;
    if (!t.particles || !t.particles.kind || !t.particles.colors || t.particles.colors.length < 1) tokOk = false;
    if (!t.ui || !t.ui.accent || !t.ui.accentGlow) tokOk = false;
    /* 文字三级亮度递减（diag_art_tokens 语义延续） */
    if (!(lum(t.ui.textHi) > lum(t.ui.textMid) && lum(t.ui.textMid) > lum(t.ui.textLo))) brightOk = false;
  });
  /* 三主题互异（sky stops 序列两两不同） */
  var ids = WT.map(function (t) { return JSON.stringify(t.sky.stops); });
  var diffOk = ids[0] !== ids[1] && ids[0] !== ids[2] && ids[1] !== ids[2];
  check('S4a 暮光三主题令牌组在位不降级：' + WT.length + ' 套（sky.stops/celestial/ridges≥3/'
    + 'particles/ui 五色全在=' + tokOk + '）、textHi>textMid>textLo 亮度层级=' + brightOk
    + '、三主题 sky 序列两两互异=' + diffOk, tokOk && brightOk && diffOk);

  var P = AG.Tokens.POSTFX;
  var tg = P.tierGlow;
  var tierOk = tg && tg.kill > tg.direct && tg.direct > tg.near && tg.near > tg.graze && tg.graze >= tg.none;
  var wgKeys = Object.keys(P.weaponGlow);
  var wgVals = wgKeys.map(function (k) { return P.weaponGlow[k]; });
  var wgDiff = true;
  for (var a = 0; a < wgVals.length; a++) {
    for (var b = a + 1; b < wgVals.length; b++) {
      if (wgVals[a] === wgVals[b]) wgDiff = false;
    }
  }
  check('S4b POSTFX 分层表保留（光晕盘消费面）：tierGlow 严格递增（kill=' + tg.kill
    + '>direct=' + tg.direct + '>near=' + tg.near + '>graze=' + tg.graze + '≥none=' + tg.none
    + '）、weaponGlow ' + wgKeys.length + ' 弹种两两互异=' + wgDiff, tierOk && wgDiff);
})();

/* —— S5：强调语法（glowAlpha 复现 + 光晕盘在位） —— */
(function () {
  function ga(level, weaponId) {
    var fake = { juice: { lastLevel: level }, projectiles: weaponId ? [{ weapon: { id: weaponId } }] : [] };
    return AG.View.glowAlpha(fake);
  }
  var base = ga(null, null);
  var tierOk = ga('kill') > ga('direct') && ga('direct') > ga('near')
    && ga('near') > ga('graze') && ga('graze') > base;
  var ids = Object.keys(AG.Tokens.POSTFX.weaponGlow);
  var pairDiff = true;
  for (var a = 0; a < ids.length; a++) {
    for (var b = a + 1; b < ids.length; b++) {
      if (ga(null, ids[a]) === ga(null, ids[b])) pairDiff = false;
    }
  }
  var repOk = ga('kill', 'heavy') === ga('kill', 'heavy');
  check('S5a glowAlpha 分层复现：kill=' + ga('kill').toFixed(2) + '>direct=' + ga('direct').toFixed(2)
    + '>near=' + ga('near').toFixed(2) + '>graze=' + ga('graze').toFixed(2) + '>基线=' + base.toFixed(2)
    + '（=' + tierOk + '）、弹种 ' + ids.length + ' 两两互异=' + pairDiff + '、纯函数可复现=' + repOk,
    tierOk && pairDiff && repOk);

  /* S5b 光晕盘径向渐变在位 + 消费接线数值钉面（r2 C4 修正承载——
   * 「光晕盘 alpha 是否真实消费 glowAlpha(game)」的判别面：全帧计数对
   * alpha 恒定化注入零判别力〔S5b 只断言 createRadialGradient+lighter
   * 在场的既往形态被 C4 实证击穿〕——升级为分层期望值逐位钉面）。
   * 锚侧清相机窗（beginTurn 的 camPan 微运镜窗——updateCamera 每逻辑步
   * 覆写 cam 输出，渲染面只读；锚侧布置零窗=缺省合成结果）——光晕盘
   * 记录于恒等矩阵（世界空间坐标即逻辑坐标）。 */
  function projGlowStopAlpha(ops) {
    /* 弹体光晕盘特征：3-stop 渐变、中段 offset=0.4 色 'rgba(255, 200, 120, a)'
     * （drawProjectiles 弹体盘独有——其他径向渐变零此特征） */
    var found = null;
    ops.forEach(function (o) {
      if (o.op !== 'createRadialGradient') return;
      var s = o.stops || [];
      if (s.length === 3 && s[1][0] === 0.4
        && String(s[1][1]).indexOf('rgba(255, 200, 120, ') === 0) {
        found = String(s[1][1]).slice('rgba(255, 200, 120, '.length, -1);
      }
    });
    return found;
  }
  function explGlowAlpha(ops) {
    /* 爆炸光晕盘特征：首 stop 'rgba(255,255,240,1)'（drawEffects flash
     * 分支独有）；取该 gradient entry 之前最近的 globalAlpha 写入值
     * （=lt*(0.55+0.45*ga)——消费接线产物） */
    var gi = -1;
    for (var i = 0; i < ops.length; i++) {
      var o = ops[i];
      if (o.op === 'createRadialGradient' && o.stops && o.stops[0]
        && o.stops[0][1] === 'rgba(255,255,240,1)') { gi = i; break; }
    }
    for (var j = gi - 1; j >= 0; j--) {
      if (ops[j].op === 'alpha') return ops[j].a[0];
    }
    return null;
  }
  var projWeapon = function (id) {
    return { x: 400, y: 300, vx: 0, vy: 0, trail: [{ x: 396, y: 300 }],
      ownerIdx: 0, sub: false,
      weapon: { id: id, coreColor: 'rgb(255, 180, 90)', trailColor: 'rgba(255, 180, 90, ',
        radius: 5, blast: 56, dmg: 60, speedMul: 0.8, windMul: 0.4 } };
  };
  AG.Game.startGame(false);
  pump(2);
  g.camera.panT = 0; g.camera.panDur = 0;
  g.camera.killT = 0; g.camera.killDur = 0;
  g.camera.pulseT = 0; g.camera.pulseDur = 0;
  g.camera.zoom = 1; g.camera.x = 0; g.camera.y = 0;
  /* 场景 A：kill 级 + heavy 在飞 → ga=max(tierGlow.kill, weaponGlow.heavy)=0.90
   * → 弹体盘中段 alpha=min(1, 0.90×0.5)=0.450 */
  g.juice.lastLevel = 'kill';
  g.projectiles.push(projWeapon('heavy'));
  var ctxA = makeMainCtx();
  AG.View.render(g, ctxA);
  var opsA = mainOplog.slice();
  /* 场景 B：无级（基线 0.34）+ build 在飞（0.45）→ ga=0.45 → alpha=0.225 */
  g.juice.lastLevel = null;
  g.projectiles.length = 0;
  g.projectiles.push(projWeapon('build'));
  var ctxB = makeMainCtx();
  AG.View.render(g, ctxB);
  var opsB = mainOplog.slice();
  g.projectiles.length = 0;
  g.juice.lastLevel = null;
  var stopA = projGlowStopAlpha(opsA);
  var stopB = projGlowStopAlpha(opsB);
  var radialCount = opsA.filter(function (o) {
    return o.op === 'createRadialGradient' && o.id === true;
  }).length;
  var lighterCount = opsA.filter(function (o) {
    return o.op === 'composite' && o.a[0] === 'lighter';
  }).length;
  var projOk = stopA === '0.450' && stopB === '0.225' && stopA !== stopB;
  check('S5b-1 弹体光晕盘消费接线（数值钉面）：createRadialGradient（恒等矩阵）=' + radialCount
    + ' >0、lighter=' + lighterCount + ' >0（形态面）；kill+heavy 场景中段 stop alpha=' + stopA
    + ' ==0.450（glowAlpha=0.90×0.5）、基线+build 场景=' + stopB + ' ==0.225（glowAlpha=0.45×0.5）'
    + '、两场景互异（分层真实传递——alpha 恒定化注入即红）', radialCount > 0 && lighterCount > 0 && projOk);

  /* S5b-2 爆炸光晕盘消费接线：flash lt 精确布置（life/maxLife=0.11/0.22
   * →lt=0.5），kill 级 ga=0.85 → globalAlpha=0.5×(0.55+0.45×0.85)=0.46625；
   * 对照无级 ga=0.34 → 0.3515（分层差异落在绘制参数上——消费接线断开/
   * 恒定化即红）。 */
  function explFrame(level) {
    g.juice.lastLevel = level;
    g.effects.push({ kind: 'flash', x: 500, y: 400, size: 40, life: 0.11, maxLife: 0.22 });
    var c = makeMainCtx();
    AG.View.render(g, c);
    var ops = mainOplog.slice();
    g.effects.length = 0;
    g.juice.lastLevel = null;
    return explGlowAlpha(ops);
  }
  var alphaKill = explFrame('kill');
  var alphaBase = explFrame(null);
  var expKill = (0.11 / 0.22) * (0.55 + 0.45 * 0.85);
  var expBase = (0.11 / 0.22) * (0.55 + 0.45 * AG.Tokens.POSTFX.glowBase);
  var explOk = alphaKill !== null && alphaBase !== null
    && Math.abs(alphaKill - expKill) < 1e-9 && Math.abs(alphaBase - expBase) < 1e-9
    && alphaKill !== alphaBase;
  check('S5b-2 爆炸光晕盘消费接线（数值钉面）：kill 级 flash globalAlpha=' + alphaKill
    + ' ==' + expKill.toFixed(5) + '（lt×(0.55+0.45×tierGlow.kill)）、无级对照=' + alphaBase
    + ' ==' + expBase.toFixed(5) + '（glowBase 基线）、两场景互异（=' + (alphaKill !== alphaBase)
    + '——命中等级分层真实落在绘制参数上，恒定化注入即红）', explOk);
})();

/* —— S6：世界/界面两 pass 分层 + 镜头变换作用于世界变换 —— */
(function () {
  AG.Game.startGame(false);
  pump(3);
  /* 布置相机输出值（updateCamera 每逻辑步覆写——渲染面只读输出；锚侧
   * 直接布置=无窗时的缺省合成结果，diag_pixel_front P5 同款） */
  g.camera.panT = 0; g.camera.panDur = 0;
  g.camera.killT = 0; g.camera.killDur = 0;
  g.camera.pulseT = 0; g.camera.pulseDur = 0;
  g.camera.zoom = 1.1; g.camera.x = 20; g.camera.y = 0;
  var ctx = makeMainCtx();
  AG.View.render(g, ctx);
  g.camera.zoom = 1; g.camera.x = 0;
  /* 首个相机变换窗 = 世界段（世界 pass 的 applyCameraTransform——从首个
   * 非恒等矩阵 op 起到矩阵回到恒等止）：窗内 fillText == 0（文字全部在
   * 界面 pass——「世界是模型，界面是仪器」分层保留）。 */
  var firstNonId = -1, worldFillTexts = 0, worldScaleSeen = false, worldEnd = -1;
  for (var i = 0; i < mainOplog.length; i++) {
    var o = mainOplog[i];
    if (firstNonId < 0 && o.id === false) { firstNonId = i; }
    if (firstNonId >= 0) {
      if (o.id === true && i > firstNonId) { worldEnd = i; break; }
      if (o.op === 'fillText' || o.op === 'strokeText') worldFillTexts++;
      if (o.op === 'scale' && Math.abs(o.a[0] - 1.1) < 1e-9) worldScaleSeen = true;
    }
  }
  var uiTexts = mainOplog.filter(function (o) {
    return (o.op === 'fillText') && (worldEnd < 0 || mainOplog.indexOf(o) > worldEnd);
  }).length;
  check('S6a 世界段零文本（两 pass 分层保留）：zoom=1.1 帧首个相机变换窗（op@' + firstNonId
    + ' → 回恒等@' + worldEnd + '）内 fillText/strokeText=' + worldFillTexts
    + '（==0——世界拟真编码纯形态零文字）、界面段文本=' + uiTexts + ' >0',
    renderErr === null && firstNonId >= 0 && worldFillTexts === 0 && uiTexts > 0);
  check('S6b 镜头变换作用于世界变换（三窗+shake 同通道）：世界段 scale(1.1) 在案（='
    + worldScaleSeen + '——原生分辨率管线的运镜语法延续）', worldScaleSeen);
})();

/* —— R 组：HUD 现场节奏令牌 + 版本标识盘点（diag_pixel_front R 组迁移） —— */
(function () {
  var H = AG.Tokens.HUD;
  var tokOk = H && H.hudFadeIn > 0 && H.hudHold > 0 && H.hudFadeOut > 0
    && H.hudFadeIn < H.hudHold && H.hudFadeOut < H.hudHold
    && (H.hudFadeIn + H.hudHold + H.hudFadeOut) <= 3;
  check('R1 HUD 现场节奏令牌：hudFadeIn=' + H.hudFadeIn + ' / hudHold=' + H.hudHold
    + ' / hudFadeOut=' + H.hudFadeOut + '（>0、fadeIn<hold、fadeOut<hold、总窗 ≤3s）', tokOk);

  var motion = AG.Motion;
  var envOk = true, monoIn = true, monoOut = true;
  if (AG.View.hudLifecycle(-0.01, H).visible) envOk = false;
  if (AG.View.hudLifecycle(0, H).alpha !== 0) envOk = false;
  if (Math.abs(AG.View.hudLifecycle(H.hudFadeIn, H).alpha - 1) > 1e-9) envOk = false;
  if (AG.View.hudLifecycle(H.hudFadeIn + H.hudHold / 2, H).alpha !== 1) envOk = false;
  if (AG.View.hudLifecycle(H.hudFadeIn + H.hudHold + H.hudFadeOut, H).visible) envOk = false;
  var prev = -1;
  for (var t = 0; t <= H.hudFadeIn + 1e-9; t += H.hudFadeIn / 20) {
    var a = AG.View.hudLifecycle(t, H).alpha;
    if (a < prev - 1e-9) monoIn = false;
    prev = a;
  }
  prev = 2;
  var fo0 = H.hudFadeIn + H.hudHold;
  for (var t2 = fo0; t2 <= fo0 + H.hudFadeOut + 1e-9; t2 += H.hudFadeOut / 20) {
    var a2 = AG.View.hudLifecycle(t2, H).alpha;
    if (a2 > prev + 1e-9) monoOut = false;
    prev = a2;
  }
  check('R2 hudLifecycle 包络：端点（t=0→0、淡入末→1、驻留=1、总窗外 invisible）与单调特征'
    + '（淡入段单调不减=' + monoIn + '、淡出段单调不增=' + monoOut + '）', envOk && monoIn && monoOut);

  var V = AG.Tokens.VERSION;
  var label = AG.Tokens.versionLabel();
  /* 消费接线面：包装 tokens.versionLabel 计数——菜单帧渲染必须真实经
   * versionLabel() 消费（view.js 经 var tokens = AG.Tokens 共享同一对象，
   * 包装可观测）；若消费接线被切断改字面量硬编码同值，值断言无法区分而
   * 计数=0、本锚红——「单一事实源接线」与「值面」分离锚定。 */
  var vlCalls = 0;
  var vlOrig = AG.Tokens.versionLabel;
  AG.Tokens.versionLabel = function () { vlCalls++; return vlOrig(); };
  var semverOk = typeof V.semver === 'string' && /^\d+\.\d+\.\d+$/.test(V.semver)
    && typeof V.series === 'string' && V.series.length > 0
    && typeof V.iteration === 'string' && V.iteration.length > 0
    && label === 'v' + V.semver + ' · ' + V.series;
  var consumed = false;
  var ctx = makeMainCtx();
  g.toMenu();
  try { AG.View.render(g, ctx); } catch (e4) { /* 渲染异常在 S 组已守 */ }
  AG.Tokens.versionLabel = vlOrig; /* 还原：计数包装只覆盖本次渲染 */
  for (var o = 0; o < mainOplog.length; o++) {
    if (mainOplog[o].op === 'fillText' && mainOplog[o].a[0] === label) { consumed = true; break; }
  }
  check('R3 界面可见版本标识：VERSION.semver=' + V.semver + '（语义化格式）、series=' + V.series
    + ' / iteration=' + V.iteration + '、versionLabel()="' + label + '"、菜单帧主 ctx fillText 消费该值'
    + '（=' + consumed + '）、渲染经 versionLabel() 消费计数=' + vlCalls + '>0（单一事实源接线面——'
    + '字面量硬编码无法通过）',
    semverOk && consumed && vlCalls > 0);

  /* R3b 版本多源防回退+期望值钉面（diag_pixel_front R3b 语义迁移——
   * da 版本纪律承载）：①源面唯一性 / ②生效值读取 / ③变体格式扫描。 */
  var tokensSrc = fs.readFileSync(path.join(SRC, 'tokens.js'), 'utf8');
  var canonical = (tokensSrc.match(/var VERSION = \{/g) || []).length;
  var anyForm = (tokensSrc.match(/var\s+VERSION\s*[={]/g) || []).length;
  var vm = require('vm');
  var sbx = { AG: {} };
  vm.createContext(sbx);
  vm.runInContext(tokensSrc, sbx);
  var live = sbx.AG.Tokens;
  var expectOk = live && live.VERSION
    && live.VERSION.semver === '11.1.0'
    && live.VERSION.series === 'artillery-11'
    && live.VERSION.iteration === 'db';
  check('R3b 版本多源防回退+期望值钉面：js/tokens.js 内 var VERSION 规范形恰 1 处（=' + canonical
    + '）、变体格式扫描 var\\s+VERSION 恰 1 处（=' + anyForm + '）、node require 活模块生效值='
    + (live.VERSION ? live.VERSION.semver + '/' + live.VERSION.series + '/' + live.VERSION.iteration : 'n/a')
    + ' == 11.1.0/artillery-11/db（=' + !!expectOk + '）',
    canonical === 1 && anyForm === 1 && !!expectOk);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
