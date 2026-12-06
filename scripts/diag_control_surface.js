/* 控制面装备舱语汇机械锚（8b-db J11；开发工具，node 运行，无 DOM 依赖，
 * 记录型 stub）：
 * 设计档案 docs/design/artillery-8b-acceptance-defects.md §八 8.2 J11 的
 * 落库承载（META_BAR 视觉体重构为像素层装备舱体；命中注册面不动）。逐项：
 *   CS-a 命中注册面不动：META_BAR 常量（y=640/size=98/gap=27/6 件注册）
 *     + metaBarButtons 实例化几何逐件核对（J3/J4/J5 判据域的常量承载面
 *     ——完整行为面归 diag_touch_reach T4/T5/T6 复跑）+ AI 回合 4 件形态
 *     （meta.wheel/meta.item 操作者面条件件隐藏时连续重排、间距恒 27）。
 *   CS-b footprint：每件视觉体（像素层舱体绘制 op 包围盒）≤64×52 画布px
 *     （=META_HULL 上界）；常态总 visual ≤ legacy 6×98×98=57,624px² 的
 *     45%（=25,930.8）——「墙」的成因是连续高对比大面，判据是上界非
 *     目标值（设计档案 §七再攻击 3 推导）。
 *   CS-c 语汇：舱体绘制 op 全部落在像素层通道（quantize 前屏幕坐标段
 *     ——低清 y 域 [160,185]=640..738÷PIXEL.scale）且零 fillText（文字
 *     不进低清层）；舱面色板成员（fillStyle 经 tokens.quantizeRgb 映射
 *     到自身——quantizePass 后色板成员的量化闭包判据）；主 ctx 640..738
 *     域零图形填充 op（大色块直绘不回退——文字标签除外）。
 *   CS-d 显著性双态：驻留 dim 帧（buttonFx 清空）舱面色集合无主题
 *     accent 量化色；交互帧（锚侧构造 hoverT=1——既有 buttonFx 面扩展）
 *     accent 量化色点亮。渲染 op 可断言。
 *   CS-e 不整体淡出：dim 帧舱体绘制 op 计数 ≥6 件×[外框4+内里1]（渲染
 *     面在场——d2-C1 可发现性裁决不回退）+ 标签 fillText 6 条（可发现
 *     性承载面）。
 * 用法: node scripts/diag_control_surface.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

/* 像素层记录 ctx（宽度 320 路由——低清世界缓冲；记录 fillRect/fillText
 * 与 fillStyle 属性写——舱体语汇/footprint/双态的观测面） */
var pixelOplog = [];
var pixelCtxSeen = null;
function makePixelCtx() {
  pixelOplog = [];
  var ctx = new Proxy({}, {
    get: function (t, k) {
      if (k === '_ops') return pixelOplog;
      if (k === 'canvas') return { width: 320, height: 200 };
      /* 渐变工厂返回记录型对象（世界层天空/极光渐变在像素层每帧绘制——
       * 拦截为返回 undefined 的裸记录函数会使 drawAurora 的
       * grad.addColorStop 炸 TypeError〔随机主题面——极光主题局偶发〕） */
      if (k === 'createLinearGradient' || k === 'createRadialGradient') {
        return function () {
          var entry = { op: k, a: [].slice.call(arguments), stops: [] };
          pixelOplog.push(entry);
          return { addColorStop: function (off, color) { entry.stops.push([off, String(color)]); } };
        };
      }
      return function () {
        var a = [].slice.call(arguments);
        pixelOplog.push({ op: k, a: a });
      };
    },
    set: function (t, k, v) {
      if (k === 'fillStyle' || k === 'strokeStyle') pixelOplog.push({ op: k, a: [String(v)] });
      return true;
    }
  });
  ctx._ops = pixelOplog;
  return ctx;
}
/* 主画布记录 ctx（界面 pass：标签文本 op + 图形填充 op——大色块直绘
 * 不回退的观测面）。r2 按 C3 处置扩展路径 bbox 追踪：fill()/stroke()
 * 无坐标参数，回退形态（legacy drawButton 的 roundRect(...)+ctx.fill()
 * 路径填充）必须经路径构建 op（beginPath/moveTo/lineTo/arcTo/arc/rect/
 * roundRect/closePath）推导 bbox 才可判域——view.js roundRect 内部实现
 * 为 moveTo+arcTo×4+closePath，控制点对覆盖 [x,x+w]×[y,y+h] 精确。 */
var mainOplog = [];
var mainPathBB = null;
function mainBBTouch(x1, x2, y1, y2) {
  if (mainPathBB === null) mainPathBB = { x1: x1, x2: x2, y1: y1, y2: y2 };
  else {
    mainPathBB.x1 = Math.min(mainPathBB.x1, x1); mainPathBB.x2 = Math.max(mainPathBB.x2, x2);
    mainPathBB.y1 = Math.min(mainPathBB.y1, y1); mainPathBB.y2 = Math.max(mainPathBB.y2, y2);
  }
}
function makeMainCtx() {
  mainOplog = [];
  mainPathBB = null;
  return new Proxy({}, {
    get: function (t, k) {
      if (k === '_ops') return mainOplog;
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return { addColorStop: function () {} }; };
      }
      if (k === 'canvas') return { width: 1280, height: 800 };
      return function () {
        var a = [].slice.call(arguments);
        if (k === 'beginPath') { mainPathBB = null; }
        else if (k === 'moveTo' || k === 'lineTo') { mainBBTouch(a[0], a[0], a[1], a[1]); }
        else if (k === 'arcTo') { mainBBTouch(a[0], a[0], a[1], a[1]); mainBBTouch(a[2], a[2], a[3], a[3]); }
        else if (k === 'arc') { mainBBTouch(a[0] - a[2], a[0] + a[2], a[1] - a[2], a[1] + a[2]); }
        else if (k === 'rect' || k === 'roundRect') { mainBBTouch(a[0], a[0] + a[2], a[1], a[1] + a[3]); }
        mainOplog.push({ op: k, a: a, bb: mainPathBB ? { x1: mainPathBB.x1, x2: mainPathBB.x2, y1: mainPathBB.y1, y2: mainPathBB.y2 } : null });
      };
    },
    set: function (t, k, v) {
      if (k === 'fillStyle' || k === 'strokeStyle') mainOplog.push({ op: k, a: [String(v)] });
      return true;
    }
  });
}

var noopCtx = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return function () { return { addColorStop: function () {} }; };
    if (k === 'canvas') return { width: 320, height: 200 };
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
      getContext: function () { return noopCtx; },
      addEventListener: function () {},
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 800 }; }
    };
  },
  createElement: function () {
    var c = { width: 0, height: 0, _isPixel: false };
    c.getContext = function () {
      if (c._isPixel) return pixelCtxSeen;
      if (c.width === 320) { c._isPixel = true; pixelCtxSeen = makePixelCtx(); return pixelCtxSeen; }
      return noopCtx;
    };
    var realW = 0;
    Object.defineProperty(c, 'width', {
      get: function () { return realW; },
      set: function (v) { realW = v; }
    });
    return c;
  }
};
Object.defineProperty(global, 'localStorage', { value: undefined });

['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'rivals.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

var failures = [];
var passCount = 0;
function check(name, cond) {
  if (!cond) failures.push(name);
  else passCount++;
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}
function pump(n) { for (var i = 0; i < n; i++) capturedTick(1 / 60); }

var VIEW = AG.View;
var TOKENS = AG.Tokens;
var MB = VIEW.META_BAR;
var MH = VIEW.META_HULL;
var SCALE = TOKENS.PIXEL.scale;

/* 舱体段 fillRect（低清坐标）：y ∈ [640,738]÷scale 档、块形（外框细条
 * 与内里大块全部计入） */
function hullOps(log) {
  return log.filter(function (o) {
    return o.op === 'fillRect' && o.a.length === 4
      && o.a[1] >= MB.y / SCALE - 2 && o.a[1] <= (MB.y + MB.size) / SCALE + 2
      && o.a[3] >= 1 && o.a[0] >= 0 && o.a[0] < 320;
  });
}
function parseRgb(s) {
  var m = String(s).match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  return m ? [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)] : null;
}

AG.Game.startGame(false);
pump(60);
var g = AG.Game.game;
var th = VIEW.themeOf(g);
var pal = VIEW.paletteOf(th);

/* ============ CS-a 命中注册面不动 ============ */
(function () {
  var constOk = MB.y === 640 && MB.size === 98 && MB.gap === 27
    && MB.items.length === 6
    && MB.items[0].id === 'meta.pause' && MB.items[5].id === 'meta.mute';
  var list = VIEW.metaBarButtons(g);
  var instOk = list.length === 6;
  for (var i = 0; i < list.length; i++) {
    var b = list[i];
    if (b.w !== 98 || b.h !== 98 || b.y !== 640) instOk = false;
    if (i > 0 && list[i - 1].x + 98 + 27 !== b.x) instOk = false;
  }
  /* J4 拇指弧带/J5 安全区常量域（T4/T5/T6 行为面归 diag_touch_reach 复跑；
   * 此处钉常量承载） */
  var centerOk = list.every(function (b) { return b.y + b.h / 2 >= 440; })
    && list.every(function (b) { return b.y + b.h <= 753.3; });
  check('CS-a 命中注册面不动：META_BAR 常量（y=640/size=98/gap=27/6 件注册='
    + constOk + '）+ 实例化几何逐件（98×98@y640、相邻边缘距恒 27=' + instOk
    + '）+ J4/J5 常量域（中心 y≥440、y+h≤753.3=' + centerOk + '）——'
    + '命中注册面几何与 metaBarButtons 实例化语义零改动',
    constOk && instOk && centerOk);
  /* AI 回合 4 件形态：turn=1（AI 行动）→ meta.wheel/meta.item 条件件隐藏 */
  g.turn = 1;
  pump(1);
  var aiList = VIEW.metaBarButtons(g);
  var aiOk = aiList.length === 4
    && aiList.every(function (b) { return b.id !== 'meta.wheel' && b.id !== 'meta.item'; })
    && aiList.every(function (b, i2) { return i2 === 0 || aiList[i2 - 1].x + 98 + 27 === b.x; });
  g.turn = 0;
  pump(1);
  check('CS-a2 AI 回合 4 件形态：metaBarButtons ' + aiList.length + '/4（wheel/item '
    + '条件件隐藏、重排后间距恒 27=' + aiOk + '）',
    aiOk);
})();

/* ============ CS-b/c/d/e：dim 基线帧 ============ */
g.buttonFx = {};
g.mouse.overButton = null;
var mainCtx = makeMainCtx();
VIEW.render(g, mainCtx);
var dimOps = hullOps(pixelOplog);
var dimStyles = {};
pixelOplog.forEach(function (o) {
  if (o.op === 'fillStyle' && parseRgb(o.a[0])) dimStyles[o.a[0]] = true;
});

/* ============ CS-b footprint ============ */
(function () {
  /* 上界字面钉死（64×52=契约值；不消费 META_HULL——锚上界随被测常量
   * 同步漂移的自指缺陷，INJ-a 注入检验实证后修复：META_HULL.h→64 注入
   * 时锚读同一常量全绿沉默） */
  var BOUND_W = 64, BOUND_H = 52;
  var list = VIEW.metaBarButtons(g);
  var perOk = true, totalArea = 0, detail = [];
  for (var i = 0; i < list.length; i++) {
    var b = list[i];
    var hx = Math.round((b.x + (b.w - MH.w) / 2) / SCALE);
    var hy = Math.round((b.y + MH.topInset) / SCALE);
    var ops = dimOps.filter(function (o) {
      return o.a[0] >= hx - 1 && o.a[0] <= hx + MH.w / SCALE
        && o.a[1] >= hy - 1 && o.a[1] <= hy + MH.h / SCALE + 1;
    });
    if (ops.length === 0) { perOk = false; detail.push('#' + i + ':无op'); continue; }
    var x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity;
    ops.forEach(function (o) {
      x1 = Math.min(x1, o.a[0]); y1 = Math.min(y1, o.a[1]);
      x2 = Math.max(x2, o.a[0] + o.a[2]); y2 = Math.max(y2, o.a[1] + o.a[3]);
    });
    var wPx = (x2 - x1) * SCALE, hPx = (y2 - y1) * SCALE;
    if (wPx > BOUND_W || hPx > BOUND_H) perOk = false;
    detail.push('#' + i + ':' + wPx + '×' + hPx);
    totalArea += wPx * hPx;
  }
  var LEGACY = 6 * 98 * 98; /* 57,624px²（legacy 渐变大色块视觉体） */
  var BOUND = LEGACY * 0.45; /* 25,930.8（J11 上界——判据非目标值） */
  check('CS-b footprint：每件视觉体 ≤' + MH.w + '×' + MH.h + '（实测 '
    + detail.join(' ') + '=' + perOk + '）∧ 常态总 visual ' + totalArea
    + ' ≤ legacy ' + LEGACY + ' × 45% = ' + Math.round(BOUND) + '（='
    + (totalArea <= BOUND) + '，「墙」成因=连续高对比大面——判据上界）',
    perOk && totalArea <= BOUND);
})();

/* ============ CS-c 语汇 ============ */
(function () {
  /* 像素层通道：舱体段 op 全部 fillRect（零 fillText/strokeText——文字
   * 不进低清层）；主 ctx 640..738 域零图形填充（大色块直绘不回退） */
  var pixelTexts = pixelOplog.filter(function (o) {
    return (o.op === 'fillText' || o.op === 'strokeText')
      && o.a.length >= 3 && o.a[2] >= MB.y / SCALE - 2 && o.a[2] <= (MB.y + MB.size) / SCALE + 2;
  });
  var mainFills = mainOplog.filter(function (o) {
    return o.op === 'fillRect' && o.a.length === 4
      && o.a[1] >= 600 && o.a[1] <= 760;
  });
  /* r2 按 C3 处置：主 ctx 按钮域 fill 族大色块审计（fillRect + 路径
   * 闭合 fill 双形态同判——上轮审计只数 fillRect op 且按「y 参数 ∈ 带」
   * 过滤，两重通道错配：legacy 回归形态 roundRect(...)+ctx.fill() 路径
   * 填充对 op 计数零判别力〔C3 注入实证：注入后 CS-c 全绿沉默〕；起点
   * 在带外的大块延伸（氛围雾 fillRect(0,496,1280,304) y 参数 496<600）
   * 对 y 带过滤零判别力——bbox 覆盖面才是行为判据）。判据：fill op 的
   * bbox 宽 < 90% 画布宽（全宽氛围层豁免——雾/转场暗场/遮罩为屏幕级
   * 渐变层非按钮直绘）且与任一按钮注册矩形交叠面积 ≥70% 即违约——
   * 「墙」的回归形态=按钮被整个大色块填充；世界 HUD 小件与 98×98
   * 按钮域的自然交叠占比恒 <31%（铭牌衬底 196×30=5880 < 6723、幽灵
   * 衬底 152×26=3952、徽标圆点 11×11=121、量角器 bg 56×28=1568——
   * 面积上界即豁免，注释声明）。fill 的 bbox 来自路径构建 op 追踪
   * （makeMainCtx r2 扩展）。 */
  var metaList = VIEW.metaBarButtons(g);
  var bigFills = [];
  mainOplog.forEach(function (o) {
    var bb = null;
    if (o.op === 'fillRect' && o.a.length === 4) {
      bb = { x1: o.a[0], y1: o.a[1], x2: o.a[0] + o.a[2], y2: o.a[1] + o.a[3] };
    } else if (o.op === 'fill' && o.bb) {
      bb = o.bb;
    }
    if (!bb || bb.x2 - bb.x1 >= 1280 * 0.9) return;
    for (var bi = 0; bi < metaList.length; bi++) {
      var b = metaList[bi];
      var iw = Math.min(bb.x2, b.x + b.w) - Math.max(bb.x1, b.x);
      var ih = Math.min(bb.y2, b.y + b.h) - Math.max(bb.y1, b.y);
      if (iw > 0 && ih > 0 && iw * ih >= 0.7 * b.w * b.h) { bigFills.push('#' + bi + '(' + o.op + ')'); if (process.env.CS_DEBUG) console.log('  CS大色块: op=' + o.op + ' bb=' + JSON.stringify(bb) + ' btn=' + JSON.stringify({ x: b.x, y: b.y, w: b.w, h: b.h })); break; }
    }
  });
  /* 舱面色板成员：时序配对判定——每个舱段 fillRect 取其前最近的
   * fillStyle 写（属性写无坐标，op 时序即配对面），经 quantizeRgb 映射
   * 到自身（量化闭包=quantizePass 后色板成员）。世界层其余绘制的
   * fillStyle（rgba 渐变/半透明面）不判——其色彩收敛由 quantizePass
   * 在管线内完成（diag_pixel_front Q6 面）。 */
  var nonPal = [];
  var lastStyle = null;
  pixelOplog.forEach(function (o) {
    if (o.op === 'fillStyle') lastStyle = o.a[0];
    else if (o.op === 'fillRect' && o.a.length === 4
      && o.a[1] >= MB.y / SCALE - 2 && o.a[1] <= (MB.y + MB.size) / SCALE + 2) {
      var rgb = parseRgb(lastStyle);
      if (!rgb) { nonPal.push(String(lastStyle)); return; }
      var q = TOKENS.quantizeRgb(rgb[0], rgb[1], rgb[2], pal);
      if (q[0] !== rgb[0] || q[1] !== rgb[1] || q[2] !== rgb[2]) nonPal.push(String(lastStyle));
    }
  });
  check('CS-c 语汇：舱体 op 全落像素层通道（dim 帧舱段 fillRect ' + dimOps.length
    + ' ≥30）∧ 舱段零 fillText（' + pixelTexts.length + '=0）∧ 主 ctx 按钮域'
    + '零图形填充（' + mainFills.length + '=0——大色块直绘不回退）∧ fill 族'
    + '大色块审计（fillRect+路径 fill 双形态、按钮域覆盖 ≥70% 违约 ' + bigFills.length
    + '=0）∧ 舱面色板成员（quantizeRgb 闭包违约 ' + nonPal.length + '=0）',
    dimOps.length >= 30 && pixelTexts.length === 0 && mainFills.length === 0
      && bigFills.length === 0 && nonPal.length === 0);
})();

/* ============ CS-d 显著性双态 ============ */
(function () {
  var accentQ = TOKENS.quantizeRgb(
    parseInt(th.ui.accent.slice(1, 3), 16),
    parseInt(th.ui.accent.slice(3, 5), 16),
    parseInt(th.ui.accent.slice(5, 7), 16), pal);
  var accentStr = 'rgb(' + accentQ[0] + ',' + accentQ[1] + ',' + accentQ[2] + ')';
  var dimHasAccent = pixelOplog.some(function (o) { return o.op === 'fillStyle' && o.a[0] === accentStr; });
  /* 交互帧：hoverT=1（既有 buttonFx 面扩展——锚侧构造） */
  g.buttonFx = { 'meta.pause': { hoverT: 1, pressT: 0 } };
  pixelOplog.length = 0;
  VIEW.render(g, makeMainCtx());
  var litHasAccent = pixelOplog.some(function (o) { return o.op === 'fillStyle' && o.a[0] === accentStr; });
  g.buttonFx = {};
  check('CS-d 显著性双态：驻留 dim 帧无 accent 量化色（' + accentStr + ' 命中='
    + dimHasAccent + '→false）∧ 交互帧（hoverT=1）accent 点亮（命中=' + litHasAccent
    + '→true——既有 buttonFx hoverT/pressT 面扩展，渲染 op 可断言）',
    !dimHasAccent && litHasAccent);
})();

/* ============ CS-e 不整体淡出 ============ */
(function () {
  /* dim 帧复采（CS-d 交互帧后回到基线） */
  g.buttonFx = {};
  pixelOplog.length = 0;
  var mctx = makeMainCtx();
  VIEW.render(g, mctx);
  var ops = hullOps(pixelOplog);
  var labels = mainOplog.filter(function (o) {
    return o.op === 'fillText' && o.a.length >= 3 && o.a[2] >= 640 && o.a[2] <= 738;
  });
  var labelOk = ['暂停', '弹种', '道具', '重开', '帮助', '声音'].every(function (l) {
    return labels.some(function (o) { return o.a[0] === l; });
  });
  check('CS-e 不整体淡出：dim 帧（无交互）舱体绘制 op ' + ops.length + ' ≥30'
    + '（渲染面在场——d2-C1 可发现性裁决不回退）∧ 标签 fillText 6/6（'
    + labelOk + '）',
    ops.length >= 30 && labelOk);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
