/* 控制面装备舱语汇机械锚（8b-db J11；artillery-9-s1 载体迁移显式声明；
 * 开发工具，node 运行，无 DOM 依赖，记录型 stub）：
 * 设计档案 docs/design/artillery-8b-acceptance-defects.md §八 8.2 J11 的
 * 落库承载（META_BAR 视觉体装备舱语汇；命中注册面不动）。〔artillery-9-s1
 * 渲染管线重定标：像素层（pixelBuf/量化）退役，舱体视觉体从「像素层
 * quantize 前屏幕坐标段」迁移到主 ctx 屏幕坐标固定层（逻辑坐标）——
 * 块状像素形态保持（META_UNIT=4 逻辑px 单位=META_ICONS 低清单位）、
 * 配色从「量化色板内」迁移为「主题令牌派生色集合」（量化退役后无色板
 * ——令牌色即暮光语汇本体）；判据语义逐项迁移，命中注册面/footprint/
 * 双态/不淡出不变。〕逐项：
 *   CS-a 命中注册面不动：META_BAR 常量（y=640/size=98/gap=27/6 件注册）
 *     + metaBarButtons 实例化几何逐件核对（J3/J4/J5 判据域的常量承载面
 *     ——完整行为面归 diag_touch_reach T4/T5/T6 复跑）+ AI 回合 4 件形态
 *     （meta.wheel/meta.item 操作者面条件件隐藏时连续重排、间距恒 27）。
 *   CS-b footprint：每件视觉体（主 ctx 舱体绘制 op 包围盒，逻辑坐标）
 *     ≤64×52 逻辑px（=META_HULL 上界）；常态总 visual ≤ legacy
 *     6×98×98=57,624px² 的 45%（=25,930.8）——「墙」的成因是连续高对比
 *     大面，判据是上界非目标值（设计档案 §七再攻击 3 推导）。
 *   CS-c 语汇：舱体绘制 op 全落主 ctx 屏幕坐标固定层（y∈[638,742] 注册
 *     面域、矩阵近似恒等〔相机变换窗外的恒等矩阵——命中=绘制同坐标系〕）
 *     且零 fillText/strokeText（舱体纯图形纪律）；舱面色 ∈ 主题令牌派生
 *     色集合（dim 系 textLo×0.62/0.30/0.85 ∪ accent 系 accent×0.35/accent
 *     ——drawMetaBarHulls 配色表的锚侧同式重算）；主 ctx 按钮域零图形
 *     大色块（fill 族 bbox 审计——覆盖 ≥70% 按钮域即违约）。
 *   CS-d 显著性双态：驻留 dim 帧（buttonFx 清空）舱面色集合无主题
 *     accent 原色；交互帧（锚侧构造 hoverT=1——既有 buttonFx 面扩展）
 *     accent 原色点亮。渲染 op 可断言。
 *   CS-e 不整体淡出：dim 帧舱体绘制 op 计数 ≥6 件×[外框4+内里1]（渲染
 *     面在场——d2-C1 可发现性裁决不回退）+ 标签 fillText 6 条（可发现
 *     性承载面）。
 * 用法: node scripts/diag_control_surface.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

/* 主画布记录 ctx（界面 pass/舱体段：标签文本 op + 图形填充 op + 矩阵
 * 跟踪——近似恒等判定承载「屏幕坐标固定层」判别面〔T9.3 同款〕）。
 * r2 按 C3 处置扩展路径 bbox 追踪：fill()/stroke() 无坐标参数，回退形态
 * （legacy drawButton 的 roundRect(...)+ctx.fill() 路径填充）必须经路径
 * 构建 op（beginPath/moveTo/lineTo/arcTo/arc/rect/roundRect/closePath）
 * 推导 bbox 才可判域——view.js roundRect 内部实现为 moveTo+arcTo×4+
 * closePath，控制点对覆盖 [x,x+w]×[y,y+h] 精确。 */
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
  var m = [1, 0, 0, 1, 0, 0];
  var stack = [];
  function approxIdentity() {
    return Math.abs(m[0] - 1) < 0.05 && Math.abs(m[3] - 1) < 0.05
      && Math.abs(m[4]) < 0.5 && Math.abs(m[5]) < 0.5;
  }
  return new Proxy({}, {
    get: function (t, k) {
      if (k === '_ops') return mainOplog;
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return { addColorStop: function () {} }; };
      }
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
        if (k === 'beginPath') { mainPathBB = null; }
        else if (k === 'moveTo' || k === 'lineTo') { mainBBTouch(a[0], a[0], a[1], a[1]); }
        else if (k === 'arcTo') { mainBBTouch(a[0], a[0], a[1], a[1]); mainBBTouch(a[2], a[2], a[3], a[3]); }
        else if (k === 'arc') { mainBBTouch(a[0] - a[2], a[0] + a[2], a[1] - a[2], a[1] + a[2]); }
        else if (k === 'rect' || k === 'roundRect') { mainBBTouch(a[0], a[0] + a[2], a[1], a[1] + a[3]); }
        mainOplog.push({ op: k, a: a, bb: mainPathBB ? { x1: mainPathBB.x1, x2: mainPathBB.x2, y1: mainPathBB.y1, y2: mainPathBB.y2 } : null, id: approxIdentity() });
      };
    },
    set: function (t, k, v) {
      if (k === 'fillStyle' || k === 'strokeStyle') mainOplog.push({ op: k, a: [String(v)], id: approxIdentity() });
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
    var c = { width: 0, height: 0 };
    c.getContext = function () { return noopCtx; };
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

/* 舱体段 fillRect（逻辑坐标）：y ∈ [638,742] 注册面域档、块形（外框细条
 * 与内里大块全部计入） */
function hullOps(log) {
  return log.filter(function (o) {
    return o.op === 'fillRect' && o.a.length === 4
      && o.a[1] >= MB.y - 2 && o.a[1] <= (MB.y + MB.size) + 2
      && o.a[3] >= 1 && o.a[0] >= 0 && o.a[0] < 1280;
  });
}
function parseRgb(s) {
  var m = String(s).match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  return m ? [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)] : null;
}
/* 主题令牌派生舱面色集合（锚侧同式重算——drawMetaBarHulls 配色表） */
function hullPalette(th) {
  function hx(h) {
    var p = parseInt(h.slice(1), 16);
    return [(p >> 16) & 255, (p >> 8) & 255, p & 255];
  }
  function sc(c, k) { return 'rgb(' + Math.round(c[0] * k) + ',' + Math.round(c[1] * k) + ',' + Math.round(c[2] * k) + ')'; }
  var dim = hx(th.ui.textLo), acc = hx(th.ui.accent);
  return [sc(dim, 0.62), sc(dim, 0.30), sc(dim, 0.85), sc(acc, 0.35), sc(acc, 1)];
}

AG.Game.startGame(false);
pump(60);
var g = AG.Game.game;
var th = VIEW.themeOf(g);
var pal = hullPalette(th);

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
var dimOps = hullOps(mainOplog);
var dimStyles = {};
mainOplog.forEach(function (o) {
  if (o.op === 'fillStyle' && parseRgb(o.a[0]) && o.a[1] >= MB.y - 2 && o.a[1] <= (MB.y + MB.size) + 2) {
    /* 属性写无坐标——时序配对面在 CS-c 段处理；此处仅收集舱段附近样式 */
  }
  if (o.op === 'fillStyle' && parseRgb(o.a[0])) dimStyles[o.a[0]] = true;
});

/* ============ CS-b footprint（逻辑坐标） ============ */
(function () {
  /* 上界字面钉死（64×52=契约值；不消费 META_HULL——锚上界随被测常量
   * 同步漂移的自指缺陷，INJ-a 注入检验实证后修复：META_HULL.h→64 注入
   * 时锚读同一常量全绿沉默） */
  var BOUND_W = 64, BOUND_H = 52;
  var list = VIEW.metaBarButtons(g);
  var perOk = true, totalArea = 0, detail = [];
  for (var i = 0; i < list.length; i++) {
    var b = list[i];
    var hx = Math.round(b.x + (b.w - MH.w) / 2);
    var hy = Math.round(b.y + MH.topInset);
    var ops = dimOps.filter(function (o) {
      return o.a[0] >= hx - 1 && o.a[0] <= hx + MH.w
        && o.a[1] >= hy - 1 && o.a[1] <= hy + MH.h + 1;
    });
    if (ops.length === 0) { perOk = false; detail.push('#' + i + ':无op'); continue; }
    var x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity;
    ops.forEach(function (o) {
      x1 = Math.min(x1, o.a[0]); y1 = Math.min(y1, o.a[1]);
      x2 = Math.max(x2, o.a[0] + o.a[2]); y2 = Math.max(y2, o.a[1] + o.a[3]);
    });
    var wPx = x2 - x1, hPx = y2 - y1;
    if (wPx > BOUND_W || hPx > BOUND_H) perOk = false;
    detail.push('#' + i + ':' + wPx + '×' + hPx);
    totalArea += wPx * hPx;
  }
  var LEGACY = 6 * 98 * 98; /* 57,624px²（legacy 渐变大色块视觉体） */
  var BOUND = LEGACY * 0.45; /* 25,930.8（J11 上界——判据非目标值） */
  check('CS-b footprint：每件视觉体 ≤' + BOUND_W + '×' + BOUND_H + '（实测 '
    + detail.join(' ') + '=' + perOk + '）∧ 常态总 visual ' + totalArea
    + ' ≤ legacy ' + LEGACY + ' × 45% = ' + Math.round(BOUND) + '（='
    + (totalArea <= BOUND) + '，「墙」成因=连续高对比大面——判据上界）',
    perOk && totalArea <= BOUND);
})();

/* ============ CS-c 语汇 ============ */
(function () {
  /* 舱体 op 全落主 ctx 屏幕坐标固定层：y∈[638,742] 域 + 矩阵近似恒等
   * （相机变换窗外的恒等矩阵——命中=绘制同坐标系）；舱段零 fillText/
   * strokeText（纯图形纪律）；主 ctx 按钮域零图形大色块（fill 族 bbox
   * 审计——覆盖 ≥70% 按钮域即违约，舱体本体 64×52=34.6% 豁免）。 */
  /* 舱体视觉体零 fillText/strokeText——纯图形纪律（时序窗判据：舱段
   * fillRect op 的连续序列窗 [首,末] 内无文本 op）。文字标签（y=718，
   * 全分辨率 J1 关键档）是合法界面件、时序在 drawMetaBar（舱体段之后）
   * 不入窗（CS-e 单独盘点 6/6）；高地形局键位幽灵标签的 y 可能落进舱段
   * y 域〔幽灵锚坦克 gy-132+i×26，gy 可至 720〕——y 域过滤对其零判别力，
   * 时序窗才是行为判据（舱体绘制在 render 中先于现场 HUD 文本）。 */
  var hullIdxs = [];
  mainOplog.forEach(function (o, oi) {
    if (o.op === 'fillRect' && o.a.length === 4
      && o.a[1] >= MB.y + MH.topInset - 2 && o.a[1] <= MB.y + MH.topInset + MH.h + 2
      && o.a[0] >= 0 && o.a[0] < 1280) hullIdxs.push(oi);
  });
  var pixelTexts = [];
  if (hullIdxs.length > 0) {
    var wLo = hullIdxs[0], wHi = hullIdxs[hullIdxs.length - 1];
    for (var wi = wLo; wi <= wHi; wi++) {
      var wo = mainOplog[wi];
      if ((wo.op === 'fillText' || wo.op === 'strokeText') && wo.a.length >= 3) pixelTexts.push(wo);
    }
  }
  /* fill 族大色块审计（fillRect + 路径 fill 双形态同判——C3 注入检验
   * 判例：路径填充对 fillRect op 计数零判别力；起点在带外的大块延伸
   * （氛围雾 fillRect(0,496,1280,304)）对 y 带过滤零判别力——bbox 覆盖
   * 面才是行为判据）。全宽氛围层豁免（≥90% 画布宽为屏幕级渐变层）。 */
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
  /* 舱体 op 矩阵恒等判别（舱段 fillRect 在相机变换外——恒等矩阵） */
  var nonIdentity = dimOps.filter(function (o) { return o.id !== true; });
  /* 舱面色 ∈ 主题令牌派生色集合（时序配对：每个舱段 fillRect 取其前
   * 最近的 fillStyle 写——量化退役后判据从「色板闭包」迁移为「令牌
   * 派生集合成员」；舱外 rgba 渐变/半透明面不判）。 */
  var nonPal = [];
  var lastStyle = null;
  mainOplog.forEach(function (o) {
    if (o.op === 'fillStyle') lastStyle = o.a[0];
    else if (o.op === 'fillRect' && o.a.length === 4
      && o.a[1] >= MB.y - 2 && o.a[1] <= (MB.y + MB.size) + 2) {
      var rgb = parseRgb(lastStyle);
      if (!rgb || pal.indexOf(String(lastStyle)) < 0) nonPal.push(String(lastStyle));
    }
  });
  check('CS-c 语汇：舱体 op 全落主 ctx 屏幕坐标固定层（dim 帧舱段 fillRect ' + dimOps.length
    + ' ≥30、恒等矩阵 ' + nonIdentity.length + '=0）∧ 舱段零 fillText（' + pixelTexts.length
    + '=0）∧ fill 族大色块审计（fillRect+路径 fill 双形态、按钮域覆盖 ≥70% 违约 '
    + bigFills.length + '=0）∧ 舱面色 ∈ 主题令牌派生集合（违约 ' + nonPal.length + '=0）',
    dimOps.length >= 30 && nonIdentity.length === 0 && pixelTexts.length === 0
      && bigFills.length === 0 && nonPal.length === 0);
})();

/* ============ CS-d 显著性双态 ============ */
(function () {
  function hx(h) {
    var p = parseInt(h.slice(1), 16);
    return 'rgb(' + ((p >> 16) & 255) + ',' + ((p >> 8) & 255) + ',' + (p & 255) + ')';
  }
  var accentStr = hx(th.ui.accent);
  var dimHasAccent = mainOplog.some(function (o) { return o.op === 'fillStyle' && o.a[0] === accentStr; });
  /* 交互帧：hoverT=1（既有 buttonFx 面扩展——锚侧构造） */
  g.buttonFx = { 'meta.pause': { hoverT: 1, pressT: 0 } };
  var mctx = makeMainCtx();
  VIEW.render(g, mctx);
  var litHasAccent = mainOplog.some(function (o) {
    return o.op === 'fillStyle' && o.a[0] === accentStr;
  });
  g.buttonFx = {};
  check('CS-d 显著性双态：驻留 dim 帧无 accent 原色（' + accentStr + ' 命中='
    + dimHasAccent + '→false）∧ 交互帧（hoverT=1）accent 点亮（命中=' + litHasAccent
    + '→true——既有 buttonFx hoverT/pressT 面扩展，渲染 op 可断言）',
    !dimHasAccent && litHasAccent);
})();

/* ============ CS-e 不整体淡出 ============ */
(function () {
  /* dim 帧复采（CS-d 交互帧后回到基线） */
  g.buttonFx = {};
  var mctx2 = makeMainCtx();
  VIEW.render(g, mctx2);
  var ops = hullOps(mainOplog);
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
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join('、'));
  process.exit(1);
}
console.log('DIAG_OK');
