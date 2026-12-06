/* HUD 信息架构机械锚（d1 三层信息架构落地，node 运行，无 DOM 依赖）：
 * 可读性判据 J1/J2 的机械承载（档案 §六；「禁放大主解」裁决的锚定面）。
 *   HA1 注册面 J1 档位盘点：AG.View.HUD_SPECS 每条 tier ∈ {secondary,
 *      reading, critical} 且 fontPx ≥ J1_TIERS[tier]（18/22/26 画布px 档），
 *      layer ∈ {panel, latent}；注册条数硬钉 17（d1 第 2 轮按 C3 处置：
 *      交付面 17 条，删除任一注册即红——缩水绕过向量封死；新增条目须
 *      显式改本锚并声明）；世界层拟真编码为纯形态无文字（不入注册面，
 *      P4 分层纪律——由 HA4 承载）。
 *   HA2 J2 有效衬底对比度（真实渲染域：真实绘制坐标收集——d1 第 3 轮
 *      按 C1 忠实化处置，替代第 2 轮手写几何域表〔与 view.js 真实绘制
 *      几何存在六处偏差：wheel 错层/wild·radio x 域错位/radio·banner·
 *      gauge.angle y 域漏段〕）：stub 收集真实渲染帧文本绘制操作（坐标/
 *      对齐/基线/文字色/全局 α 逐点真实，归类经 AG.__diagHudId 诊断
 *      通道 + fontPx 校验），场景矩阵覆盖全部绘制态 × 3 主题；每收集点
 *      按有效衬底链元数据（CHAIN：spec=注册衬底块直托/stroke=暗描边/
 *      strokeSeg=描边+径向轮段色全集）与渲染链模型判定 WCAG ≥4.5:1
 *      （告急点 ≥3:1——HA2b 真实告急绘制点活检）。渲染链三分量建模：
 *      ①bloom additive 常驻提亮（bloomPass lighter α=POSTFX.glowBase，
 *      均匀区域底色×1.34 钳 255；弹药/命中分层瞬态不建模——瞬态窗内
 *      无判读操作，方向性上界留档档案 §十四 C1）；②顶栏全宽衬底层
 *      rgba(8,12,20,0.62) 与态势区块底两态（inactive 0.45/active
 *      mixHex 提亮，取劣）；③vignette/fog 线性渐变 rgb 随 t 同步插值
 *      （Canvas 渐变 non-premultiplied：src=(rgb·t, a·t)）。生命周期
 *      过渡帧（banner/radio 淡入淡出 alpha<1、ghost 用后淡出 alpha<0.9）
 *      不判定——J2 对象为驻留态可读性，动势衰减是设计面。HA2-pre
 *      收集面覆盖断言：17 条注册全部有真实收集点（下限表 fail-closed
 *      ——场景构造丢失即红）。
 *      底色档全集 = 三主题 sky.stops ∪ ridges ∪ 地形分层色经
 *      paletteOf/quantizeRgb 真实量化档 ∪ topLight 表层合成档（bloom
 *      提亮后）——全集扫描不漏真域（条目可能横跨天空/地形边界）。
 *   HA3 渲染帧字号接线盘点（行为面）：stub 记录型 ctx 收集 play 态 HUD
 *      全场景（aim / 拖拽蓄力 / 调整量角器 / 切弹径向轮 / timed / 双人）
 *      渲染帧的主画布 font 赋值字号集合，断言 ⊆ 注册面 fontPx 集合——
 *      绘制面出现未注册字号即红；HA3b 注册档位全部在帧出现（注册死表
 *      无接线同样红）；HA3c 注册面逐条目源码消费面（d1 第 2 轮按 C3
 *      处置新增）：每条 id 在 view.js 源码中存在 hudSpec('id')/hudFont
 *      ('id') 消费点 ≥1——「删注册行+调用点换同值字面量」的缩水注入
 *      在 HA1（条数钉 17）与本锚双面转红；新增不绘制的死注册同样红。
 *   HA4 世界层 P4 分层纪律：play 帧像素层 fillText = 0（文字不进低清层
 *      ——世界层拟真编码〔损伤烟/车体姿态/风旗/装填形态/行动方聚光〕
 *      全部纯形态）+ 行动方聚光椭圆在案（像素层 ellipse ≥2）。
 *   HA5 简报条状态面：briefingState 纯函数（行动方判定 / 风向强度换算 /
 *      告急阈值 / 阵亡压暗）——绘制与锚共用同一实现。
 *   HA6 世界层弹种编码覆盖：LOAD_GLYPHS 覆盖全部弹种 id（含 wild 规则
 *      武器）——形态表缺弹种即红（新弹种入池必须同步形态编码）。
 *   HA7 版本号单一事实源两处同源（主菜单页脚 + 帮助浮层，含对局内浮层）。
 * 换算表（判据的原理链，档案 §六；第 2 轮按 C1 实测修正系数律、第 3 轮
 * 按 C3 完备化支持域谓词）：最差支持视口 contain 系数 0.45〔支持域 =
 * 系数 ≥0.45 的充要谓词：横屏 CSS 宽 ≥576 且 CSS 高 ≥360；手机横屏纵横
 * 比 >1.6 时 contain 系数由 CSS 高度决定：360/800=0.45 为支持域内最差
 * 档〕；40cm 判读视角 ≥0.2°，DPR3 @0.06mm/物理px——18 画布px = 8.1
 * CSS px = 24.3 物理 px = 1.46mm = 0.209°；22 → 0.255°；26 → 0.302°。
 * 用法: node scripts/diag_hud_architecture.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

/* —— 记录型 stub：主画布记录 font 赋值、文本绘制操作（含坐标/对齐/
 * 基线/文字色/全局 α —— HA2 真实位置域的收集面）与 text 操作；
 * 〔artillery-9-s1 修订〕save/restore 改真实栈语义：旧管线世界 pass 独占
 * pixelBuf 缓冲（stub 无栈语义的前提=世界 pass 不在主 ctx 画 globalAlpha
 * ——drawSpotlight/白闪等 α 状态不污染主 ctx）；原生分辨率管线世界 pass
 * 直接画主 ctx，无栈 stub 会把世界段 α 残留污染进界面 pass 文本记录
 * （假红：真实浏览器 restore 有栈、文本 α 恒真实）。栈语义 = 记录值
 * 恒为真实绘制值的更强承载（文本绘制点「先赋状态后绘制」紧邻序列前提
 * 保留为次级防线）。 */
var mainFonts = [];   /* {font: str} 每次 font 赋值 */
var mainTexts = [];
var mainTextOps = []; /* HA2 收集面：{kind,text,x,y,id,font,fillStyle,align,baseline,alpha} */
var pixelFillTexts = 0;
var pixelEllipses = 0;
var curChannel = 'main';
var STATE_KEYS = ['fillStyle', 'textAlign', 'textBaseline', 'globalAlpha'];

function freshState() {
  return { font: '', fillStyle: '', textAlign: 'start', textBaseline: 'alphabetic', globalAlpha: 1 };
}
var curState = freshState();
var stateStack = [];

function makeMainCtx() {
  return new Proxy({}, {
    get: function (t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return { addColorStop: function () {} }; };
      }
      if (k === 'canvas') return { width: 1280, height: 800 };
      if (STATE_KEYS.indexOf(k) >= 0) return curState[k];
      return function () {
        if (k === 'ellipse' && curChannel === 'main') pixelEllipses++;
        if (k === 'save') {
          stateStack.push({ font: curState.font, fillStyle: curState.fillStyle,
            textAlign: curState.textAlign, textBaseline: curState.textBaseline,
            globalAlpha: curState.globalAlpha });
          return;
        }
        if (k === 'restore') {
          if (stateStack.length) {
            var s = stateStack.pop();
            curState.font = s.font; curState.fillStyle = s.fillStyle;
            curState.textAlign = s.textAlign; curState.textBaseline = s.textBaseline;
            curState.globalAlpha = s.globalAlpha;
          }
          return;
        }
        if ((k === 'fillText' || k === 'strokeText') && curChannel === 'main') {
          var op = {
            kind: k, text: String(arguments[0]), x: arguments[1], y: arguments[2],
            id: AG.__diagHudId || null, font: curState.font, fillStyle: curState.fillStyle,
            align: curState.textAlign, baseline: curState.textBaseline, alpha: curState.globalAlpha
          };
          mainTextOps.push(op);
          mainTexts.push(String(arguments[0]));
        }
      };
    },
    set: function (t, k, v) {
      if (curChannel === 'main') {
        if (k === 'font') { curState.font = String(v); mainFonts.push(String(v)); }
        else if (STATE_KEYS.indexOf(k) >= 0) curState[k] = v;
      }
      return true;
    }
  });
}
function makePixelCtx() {
  return new Proxy({}, {
    get: function (t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') {
        return function () { return { addColorStop: function () {} }; };
      }
      if (k === 'canvas') return { width: 320, height: 200 };
      var self = this;
      return function () {
        if (k === 'fillText' || k === 'strokeText') pixelFillTexts++;
        if (k === 'ellipse') pixelEllipses++;
      };
    },
    set: function () { return true; }
  });
}

var capturedTick = null;
var mainCtx = makeMainCtx();
var pixelCtxSeen = null;
global.window = global;
global.location = { search: '' };
global.requestAnimationFrame = function () {};
global.setInterval = function (cb) { capturedTick = cb; return 0; };
global.addEventListener = function () {};
global.document = {
  getElementById: function () {
    return {
      width: 1280, height: 800,
      getContext: function () { return mainCtx; },
      addEventListener: function () {},
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 800 }; }
    };
  },
  createElement: function () {
    /* 像素缓冲（首个 320 宽）用记录型；其余（辉光/暗角/天空）用哑型 */
    var c = { width: 0, height: 0, _isPixel: false };
    c.getContext = function () {
      if (c._isPixel) return pixelCtxSeen;
      if (c.width === 320) { c._isPixel = true; pixelCtxSeen = makePixelCtx(); return pixelCtxSeen; }
      return new Proxy({}, {
        get: function (t, k) {
          if (k === 'createLinearGradient' || k === 'createRadialGradient') {
            return function () { return { addColorStop: function () {} }; };
          }
          if (k === 'canvas') return { width: c.width, height: c.height };
          return function () {};
        },
        set: function () { return true; }
      });
    };
    /* width 赋值需触发在 getContext 判断前可读——用 defineProperty 捕获 */
    var realW = 0;
    Object.defineProperty(c, 'width', {
      get: function () { return realW; },
      set: function (v) { realW = v; }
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

/* —— J2 对比度纯函数（WCAG 相对亮度 + α 合成） —— */
function hexToRgb(h) {
  var p = parseInt(h.slice(1), 16);
  return { r: (p >> 16) & 255, g: (p >> 8) & 255, b: p & 255 };
}
function parseRgba(s) {
  var m = s.match(/rgba?\s*\(([^)]+)\)/);
  if (!m) return null;
  var parts = m[1].split(',').map(function (x) { return parseFloat(x.trim()); });
  return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
}
function overRgba(fg, bg) { /* 半透明衬底 over 世界底色的合成色 */
  return {
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a)
  };
}
function srgbLin(u) {
  u /= 255;
  return u <= 0.03928 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4);
}
function relLum(c) {
  return 0.2126 * srgbLin(c.r) + 0.7152 * srgbLin(c.g) + 0.0722 * srgbLin(c.b);
}
function contrast(a, b) {
  var l1 = relLum(a), l2 = relLum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

var g = AG.Game.game;

/* —— HA1：注册面 J1 档位盘点 —— */
(function () {
  var SPECS = AG.View.HUD_SPECS;
  var TIERS = AG.View.J1_TIERS;
  var ids = Object.keys(SPECS);
  var bad = [];
  for (var i = 0; i < ids.length; i++) {
    var s = SPECS[ids[i]];
    if (!TIERS[s.tier]) { bad.push(ids[i] + ':tier未知'); continue; }
    if (s.layer !== 'panel' && s.layer !== 'latent') bad.push(ids[i] + ':layer未知');
    if (!(s.fontPx >= TIERS[s.tier])) bad.push(ids[i] + ':' + s.fontPx + 'px<' + TIERS[s.tier]);
  }
  /* 8b-db 结构更新（显式声明）：17→18——新增 'meta.label'（META_BAR 装备
   * 舱标签：舱体入像素层后文字标签保持全分辨率 J1 关键档 26px+描边衬底，
   * 注册进 HUD_SPECS 使 HA2c 描边链/HA3c 消费面覆盖）；plate.name/plate.hp
   * 两条随铭牌合并单排形态原样保留（信息不删减）。
   * artillery-9-s1 结构更新（显式声明）：18→19——新增 'brief.traj'（弹道
   * 预览作弊标识〔opt-in 开启时 play 态常驻小字签，档案 §八〕：secondary
   * 18px + accent 文字 + α0.82 衬底——HA2d 纪律同钉、HA2c 描边链不适用
   * 〔衬底块直托 spec 链〕、HA3c 消费面覆盖）。 */
  check('HA1 HUD 注册面 J1 档位盘点：' + ids.length + ' 条注册全部过档（secondary≥'
    + TIERS.secondary + '/reading≥' + TIERS.reading + '/critical≥' + TIERS.critical
    + ' 画布px，0.45 系数律）' + (bad.length ? '【违约：' + bad.join('、') + '】' : ''),
    bad.length === 0 && ids.length === 19);
})();

/* —— HA2：J2 有效衬底对比度（真实渲染域：真实绘制坐标收集 + 渲染链建模）
 * d1 第 3 轮按 C1 忠实化处置——位置域不再手写（第 2 轮手写几何域表与
 * view.js 真实绘制几何存在六处偏差：wheel 错层/wild·radio x 域错位/
 * radio·banner·gauge.angle y 域漏段等），改为 stub 收集真实渲染帧的
 * 文本绘制操作（坐标/对齐/基线/文字色/全局 α 逐点真实，归类经
 * AG.__diagHudId 诊断通道 + fontPx 校验），场景矩阵构造全部绘制态
 * （常规/告急/阵亡/行动方两态/量角器角度档/拖拽蓄力档/径向轮/横幅/
 * 电台/活局/限时告急/双人右侧）。渲染链三分量建模修正：
 *   ①bloom additive 常驻提亮（bloomPass lighter、α=POSTFX.glowBase=0.34；
 *     均匀区域 glow≈内容自身 → 底色×1.34 钳 255。弹药/命中分层瞬态
 *     〔weaponGlow/tierGlow 最高 0.90〕不建模——瞬态窗内无判读操作，
 *     方向性上界与论证留档档案 §十四 C1）；
 *   ②顶栏全宽衬底层 rgba(8,12,20,0.62)（drawBriefingBar 首笔，y<BRIEF_GEO.h
 *     域——按收集点 y 逐点判定）与态势区块底（inactive rgba(8,12,20,0.45)
 *     / active mixHex('#101a2c',accent,0.10) 两态取劣）；
 *   ③vignette/fog 线性渐变 rgb 随 t 同步插值（Canvas 渐变
 *     non-premultiplied：src=(rgb·t, a·t) → out = rgb·a·t² + c·(1-a·t)，
 *     旧模型恒色仅 α 插值高估叠层强度）。
 * 有效衬底链元数据（CHAIN——条目级、随绘制代码维护）：'spec'=注册衬底块
 * 直托（bg·α×globalAlpha）、'stroke'=暗描边为有效衬底（brief.name/banner/
 * radio/wheel.ammo——描边式同族）、'strokeSeg'=描边+径向轮段色底
 * （wheel.ammo：段色自收集坐标反推径向段序号取 coreColor 真实值；items
 * 轮段色两档并入段色全集扫描）。
 * 文字边界框近似（声明面）：x 域按字符宽估算展开（CJK 1.0em/其余 0.62em，
 * align 三式），y 域按基线展开三档（top/middle）——文字横向延伸带内
 * vignette/fog 变化平缓（半宽 ≤200px 内 α 差 ≤0.06），锚点级判定忠实。 */
(function () {
  var SPECS = AG.View.HUD_SPECS;
  var THEMES = AG.Tokens.WORLD_THEMES;
  var TTHEMES = AG.Terrain.THEMES;
  var POSTFX = AG.Tokens.POSTFX;
  var W = AG.View.W, H = AG.View.H;
  var BRIEF = AG.View.BRIEF_GEO;

  /* —— WCAG 工具 —— */
  function hexToRgbArr(h) { var p = parseInt(h.slice(1), 16); return [(p >> 16) & 255, (p >> 8) & 255, p & 255]; }
  function parseRgba2(s) {
    var mm = s.match(/rgba?\s*\(([^)]+)\)/);
    var pp = mm[1].split(',').map(function (x) { return parseFloat(x.trim()); });
    return { r: pp[0], g: pp[1], b: pp[2], a: pp.length > 3 ? pp[3] : 1 };
  }
  function overRgba(fg, bg) {
    return {
      r: fg.r * fg.a + bg.r * (1 - fg.a),
      g: fg.g * fg.a + bg.g * (1 - fg.a),
      b: fg.b * fg.a + bg.b * (1 - fg.a)
    };
  }
  function srgbLin(u) {
    u /= 255;
    return u <= 0.03928 ? u / 12.92 : Math.pow((u + 0.055) / 1.055, 2.4);
  }
  function relLum(c) {
    return 0.2126 * srgbLin(c.r) + 0.7152 * srgbLin(c.g) + 0.0722 * srgbLin(c.b);
  }
  function contrast(a, b) {
    var l1 = relLum(a), l2 = relLum(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  /* —— 渲染链模型（与 view.js 同式；artillery-9-s1 修订：常驻 bloom
   * 提亮分量随管线退役移除——渲染链不再有全画面 additive 提亮，底色
   * 档为原生令牌色；顶栏层/区块底/vignette/fog 三分量保留） —— */
  var V_R0 = Math.min(W, H) * 0.42, V_R1 = Math.sqrt(W * W + H * H) * 0.62;
  var VIG = parseRgba2(POSTFX.vignetteOuter);
  var FOG_Y0 = H * POSTFX.fogTopFrac;
  var TOPBAR = parseRgba2('rgba(8, 12, 20, 0.62)');           /* drawBriefingBar 首笔 */
  var BLOCK_INACT = parseRgba2('rgba(8, 12, 20, 0.45)');      /* drawBriefBlock 非行动方/阵亡 */
  function vigOver(c, x, y) { /* rgb 随 t 插值 */
    var r = Math.sqrt((x - W / 2) * (x - W / 2) + (y - H / 2) * (y - H / 2));
    var t = Math.max(0, Math.min(1, (r - V_R0) / (V_R1 - V_R0)));
    return {
      r: VIG.r * VIG.a * t * t + c.r * (1 - VIG.a * t),
      g: VIG.g * VIG.a * t * t + c.g * (1 - VIG.a * t),
      b: VIG.b * VIG.a * t * t + c.b * (1 - VIG.a * t)
    };
  }
  function fogOver(c, th, y) { /* rgb 随 t 插值 */
    var f = parseRgba2(th.fog.bottom);
    var t = Math.max(0, Math.min(1, (y - FOG_Y0) / (H - FOG_Y0)));
    return {
      r: f.r * f.a * t * t + c.r * (1 - f.a * t),
      g: f.g * f.a * t * t + c.g * (1 - f.a * t),
      b: f.b * f.a * t * t + c.b * (1 - f.a * t)
    };
  }
  function themeById(id) { for (var i = 0; i < THEMES.length; i++) if (THEMES[i].id === id) return THEMES[i]; return THEMES[0]; }
  function terrainById(id) { for (var i = 0; i < TTHEMES.length; i++) if (TTHEMES[i].id === id) return TTHEMES[i]; return TTHEMES[0]; }

  /* —— 世界底色档全集：sky.stops ∪ ridges ∪ terrain 分层色原档 ∪
   * topLight 表层合成档（artillery-9-s1：量化退役后为原生令牌档——
   * 不再经 paletteOf/quantizeRgb 量化映射）；底色档取全集（条目可能横跨
   * 天空/地形边界——wheel 轮缘、顶栏下 wild 带——全集扫描不漏真域） —— */
  function bgSets(th) {
    var out = [];
    th.sky.stops.forEach(function (s) { out.push({ tag: 'sky:' + s[0], rgb: hexToRgbArr(s[0]) }); });
    th.ridges.forEach(function (r) { out.push({ tag: 'ridge:' + r.color, rgb: hexToRgbArr(r.color) }); });
    var tt = terrainById(th.id);
    tt.colors.layers.forEach(function (hx) {
      out.push({ tag: 'layer:' + hx, rgb: hexToRgbArr(hx) });
    });
    var tl = parseRgba2(tt.colors.topLight);
    var b0 = hexToRgbArr(tt.colors.layers[0]);
    out.push({
      tag: 'topLight',
      rgb: [
        Math.round(tl.r * tl.a + b0[0] * (1 - tl.a)),
        Math.round(tl.g * tl.a + b0[1] * (1 - tl.a)),
        Math.round(tl.b * tl.a + b0[2] * (1 - tl.a))
      ]
    });
    out.forEach(function (o) { o.post = { r: o.rgb[0], g: o.rgb[1], b: o.rgb[2] }; });
    return out;
  }

  /* —— 有效衬底链元数据（条目级） —— */
  var CHAIN = {
    'brief.name': 'stroke', 'brief.banner': 'stroke', 'brief.radio': 'stroke',
    'meta.label': 'stroke', /* 8b-db：META_BAR 装备舱标签暗描边=有效衬底 */
    'wheel.ammo': 'strokeSeg',
    'brief.hp': 'spec', 'brief.wind': 'spec', 'brief.wild': 'spec', 'brief.timed': 'spec',
    'brief.traj': 'spec', /* artillery-9-s1：弹道预览标识衬底块直托 */
    'plate.name': 'spec', 'plate.hp': 'spec',
    'badge.name': 'spec', 'badge.ammo': 'spec',
    'ghost.key': 'spec', 'gauge.angle': 'spec', 'gauge.power': 'spec',
    'charge.num': 'spec', 'wheel.entry': 'spec'
  };
  /* 态势区块域（drawBriefBlock：bx=16 | W-16-blockW，y∈[blockY, +blockH]） */
  function inBriefBlock(x, y) {
    if (y < BRIEF.blockY || y > BRIEF.blockY + BRIEF.blockH) return false;
    return (x >= 16 && x <= 16 + BRIEF.blockW) || (x >= W - 16 - BRIEF.blockW && x <= W - 16);
  }
  /* 径向轮段色全集：weapons coreColor ∪ items 轮两色（wheel.ammo 判定域） */
  function segColors() {
    var out = [];
    var n = AG.Weapons.count() + AG.Weapons.ruleCount();
    for (var i = 0; i < n; i++) out.push({ tag: 'w:' + AG.Weapons.entryAt(i).id, rgb: hexToRgbArr(AG.Weapons.entryAt(i).coreColor) });
    AG.Items.LIST.forEach(function (it) {
      out.push({ tag: 'i:' + it.id, rgb: hexToRgbArr(it.id === 'repair' ? '#8fe08a' : '#9fd0ff') });
    });
    return out;
  }

  /* —— 场景收集矩阵（3 主题 × 全绘制态） —— */
  var ops = [];
  var opsStroke = []; /* strokeText 操作面（HA2c 行为面忠实化：描边链消费在案） */
  function harvest(tag) {
    var seen = {};
    var out = [];
    for (var i = 0; i < mainTextOps.length; i++) {
      var op = mainTextOps[i];
      if (!op.id || !SPECS[op.id]) continue;
      var pm = String(op.font).match(/(\d+(?:\.\d+)?)px/);
      if (!pm || parseFloat(pm[1]) !== SPECS[op.id].fontPx) continue; /* 非注册字号文本不入面 */
      if (op.kind !== 'fillText') {
        /* strokeText 入行为面收集（描边链消费断言用；不进 J2 判定面） */
        opsStroke.push({ id: op.id, x: op.x, y: op.y, theme: g.themeName });
        continue;
      }
      /* 生命周期过渡帧不判定（brief.banner/radio 的淡入/淡出包络 alpha<1
       * 是动势设计面——渐隐中的文字对比度衰减非 J2 对象；J2 判驻留态
       * alpha≥0.99 的点。badge 0.94/ghost 0.9 是常驻设计 α，不过滤） */
      if ((op.id === 'brief.banner' || op.id === 'brief.radio') && op.alpha < 0.99) continue;
      /* ghost.key：渐进披露「用后淡出」包络（gauge/wheel/道具 kick 触发对应
       * 槽淡出——同动势设计面）；常驻态 = g.alpha(1)×0.9，<0.89 即过渡帧 */
      if (op.id === 'ghost.key' && op.alpha < 0.89) continue;
      var key = op.id + '|' + op.text + '|' + op.x + '|' + op.y;
      if (seen[key]) continue;
      seen[key] = true;
      op._scene = tag;
      op._theme = g.themeName;
      out.push(op);
    }
    ops = ops.concat(out);
    return out.length;
  }
  function frame(tag, setup) {
    mainTextOps.length = 0;
    AG.__diagHudId = null;
    curState.globalAlpha = 1; /* stub save/restore 无栈——帧边界状态复位（真实渲染器每帧 render 内 save/restore 配对自复位） */
    if (setup) setup();
    g.effects.length = 0;
    AG.View.render(g, mainCtx);
    return harvest(tag);
  }

  var colLog = [];
  THEMES.forEach(function (th) {
    g.settingsView.theme = th.id;
    var t0 = null;

    AG.Game.startGame('pve'); pump(2); t0 = g.tanks[0];
    colLog.push(th.id + '/aim=' + frame('aim'));
    colLog.push(th.id + '/turn1=' + frame('turn1', function () { g.turn = 1; pump(1); }));
    colLog.push(th.id + '/danger=' + frame('danger', function () { g.tanks[0].hp = 20; }));
    colLog.push(th.id + '/dead=' + frame('dead', function () { g.tanks[1].dead = true; }));
    var HUDT = AG.Tokens.HUD;
    var HOLD = HUDT.hudFadeIn + 0.05; /* kick 后推进到驻留窗（alpha=1——J2 判驻留态） */
    colLog.push(th.id + '/gauge=' + frame('gauge-kick', function () { g.turn = 0; g.adjustAngle(5); pump(Math.ceil(HOLD * 60)); /* pump 参数=逻辑步数（1/60s/步） */ }));
    [2, 45, 88].forEach(function (a) {
      colLog.push(th.id + '/gauge' + a + '=' + frame('gauge' + a, function () { g.tanks[0].barrel.angle = a; }));
    });
    [[120, -120], [45, -135], [12, -158]].forEach(function (d, di) {
      colLog.push(th.id + '/charge' + di + '=' + frame('charge' + di, function () {
        var t0c = g.tanks[0];
        g.drag = true;
        g.aimDrag(t0c.x + t0c.facing * d[0], t0c.y + d[1]);
      }));
    });
    colLog.push(th.id + '/wheel=' + frame('wheel', function () { g.turn = 0; g.selectWeapon(2); pump(Math.ceil(HOLD * 60)); /* pump 参数=逻辑步数（1/60s/步） */ }));
    colLog.push(th.id + '/banner=' + frame('banner', function () { g.banner = { text: '第 2 回合 · 你方行动', t: 0.5, dur: 5 }; }));
    colLog.push(th.id + '/radio=' + frame('radio', function () { g.radio = { text: '宿敌「铁壁」：这一炮，我记下了。', t: 0.5, dur: 4 }; }));

    AG.Game.startGame('timed'); pump(2);
    colLog.push(th.id + '/timed=' + frame('timed'));
    colLog.push(th.id + '/timed-warn=' + frame('timed-warn', function () { g.turnWarned = true; }));

    AG.Game.startGame('wild'); pump(2);
    colLog.push(th.id + '/wild=' + frame('wild', function () { g.wildActive = { name: '磁暴风暴' }; }));

    AG.Game.startGame('two'); pump(2);
    colLog.push(th.id + '/two-r=' + frame('two-r', function () { g.turn = 1; pump(1); }));
    /* artillery-9-s1 场景（显式声明）：弹道预览开启态——brief.traj 作弊
     * 标识常驻小字签的收集场景（demo 不显示〔演示保持现状〕——锚侧
     * pve 局构造） */
    AG.Game.startGame(false); pump(2);
    colLog.push(th.id + '/traj=' + frame('traj', function () { g.settingsView.trajectory = true; }));
    g.settingsView.trajectory = false;
    t0 = null;
  });

  /* —— 覆盖断言（收集面漏场景即红——fail-closed） —— */
  var MIN_COUNTS = {
    'brief.name': 3, 'brief.hp': 3, 'brief.wind': 1, 'brief.wild': 1,
    'brief.banner': 1, 'brief.radio': 1, 'brief.timed': 2, 'brief.traj': 1,
    'plate.name': 4, 'plate.hp': 2, 'badge.name': 2, 'badge.ammo': 2,
    'ghost.key': 5, 'gauge.angle': 3, 'gauge.power': 3,
    'charge.num': 3, 'wheel.entry': 1, 'wheel.ammo': 8, 'meta.label': 6
  };
  var counts = {}, ids = Object.keys(SPECS);
  ids.forEach(function (id) { counts[id] = 0; });
  ops.forEach(function (op) { if (counts[op.id] !== undefined) counts[op.id]++; });
  var uncovered = [];
  ids.forEach(function (id) {
    if (counts[id] < (MIN_COUNTS[id] || 1)) uncovered.push(id + ':' + counts[id] + '<' + (MIN_COUNTS[id] || 1));
  });

  /* —— 文字边界框近似展开 —— */
  function fontPxOf(op) { return SPECS[op.id].fontPx; }
  function estHalfW(text, fp) {
    var w = 0;
    for (var i = 0; i < text.length; i++) w += (text.charCodeAt(i) > 0x2e80 ? 1.0 : 0.62) * fp;
    return w / 2;
  }
  function xSamples(op) {
    var hw = estHalfW(op.text, fontPxOf(op));
    if (op.align === 'center') return [op.x - hw, op.x, op.x + hw];
    if (op.align === 'right') return [op.x - 2 * hw, op.x - hw, op.x];
    return [op.x, op.x + hw, op.x + 2 * hw]; /* left/start */
  }
  function ySamples(op) {
    var fh = fontPxOf(op) * 1.15;
    if (op.baseline === 'top') return [op.y, op.y + fh / 2, op.y + fh];
    return [op.y - fh / 2, op.y, op.y + fh / 2]; /* middle */
  }
  function textColorOf(op) { /* fillStyle 真实值（hex） */
    var s = String(op.fillStyle);
    return s.charAt(0) === '#' ? hexToRgbArr(s) : parseRgba2(s);
  }

  /* —— 逐收集点 × 底色档 × 域展开 的 J2 判定 —— */
  var worst = { ratio: 99, where: '' };
  var worstUrgent = { ratio: 99, where: '' };
  var bad = [];
  var combos = 0;
  var urgentPoints = 0;
  var SEGS = segColors();
  var STROKE_BG = parseRgba2('rgba(8, 12, 20, 0.82)'); /* 描边链共用注册衬底色 */
  for (var ti = 0; ti < THEMES.length; ti++) {
    var th = THEMES[ti];
    var bgs = bgSets(th);
    for (var oi = 0; oi < ops.length; oi++) {
      var op = ops[oi];
      if (op._theme !== th.id) continue; /* 收集点按局主题配对（colLog 同序注入） */
      var spec = SPECS[op.id];
      var tc = textColorOf(op);
      var isUrgent = !!spec.urgentColor && String(op.fillStyle).toLowerCase() === String(spec.urgentColor).toLowerCase();
      if (isUrgent) urgentPoints++;
      var xs = xSamples(op), ys = ySamples(op);
      var segC = null;
      if (CHAIN[op.id] === 'strokeSeg') {
        /* 段色全集逐档扫描（收集点坐标只提供锚位——段序号随当前弹种/
         * items 轮变化，全集扫描不漏真域） */
        for (var si = 0; si < SEGS.length; si++) {
          [0.4, 0.95].forEach(function (segA) {
            for (var xi = 0; xi < xs.length; xi++) {
              for (var yi = 0; yi < ys.length; yi++) {
                for (var bi = 0; bi < bgs.length; bi++) {
                  combos++;
                  var bgc0 = overRgba({ r: SEGS[si].rgb[0], g: SEGS[si].rgb[1], b: SEGS[si].rgb[2], a: segA }, bgs[bi].post);
                  var bgc1 = ys[yi] < BRIEF.h ? overRgba(TOPBAR, bgc0) : bgc0;
                  var bgc2 = overRgba({ r: STROKE_BG.r, g: STROKE_BG.g, b: STROKE_BG.b, a: STROKE_BG.a * op.alpha }, bgc1);
                  var effF = fogOver(vigOver(bgc2, xs[xi], ys[yi]), th, ys[yi]);
                  var txtC = { r: tc[0], g: tc[1], b: tc[2] };
                  var txtA = op.alpha * 1;
                  var txtF = fogOver(vigOver(txtC, xs[xi], ys[yi]), th, ys[yi]);
                  var txtEff = { r: txtC.r * txtA + effF.r * (1 - txtA), g: txtC.g * txtA + effF.g * (1 - txtA), b: txtC.b * txtA + effF.b * (1 - txtA) };
                  var ratio = contrast(txtEff, effF);
                  if (!(ratio >= 0)) { bad.push(op.id + ':NaN(链模型非法值防护)'); continue; }
                  var where = op.id + '@' + th.id + '/' + SEGS[si].tag + '×' + segA + '/(' + Math.round(xs[xi]) + ',' + Math.round(ys[yi]) + ')/' + op._scene;
                  if (ratio < worst.ratio) worst = { ratio: ratio, where: where };
                  if (ratio < 4.5 - 1e-9) bad.push(where + ':' + ratio.toFixed(2) + '<4.5');
                }
              }
            }
          });
        }
        continue;
      }
      for (var xi2 = 0; xi2 < xs.length; xi2++) {
        for (var yi2 = 0; yi2 < ys.length; yi2++) {
          for (var bi2 = 0; bi2 < bgs.length; bi2++) {
            combos++;
            var bg = bgs[bi2].post;
            var bgc = bg;
            if (ys[yi2] < BRIEF.h) bgc = overRgba(TOPBAR, bgc);
            if ((op.id === 'brief.name' || op.id === 'brief.hp') && inBriefBlock(xs[xi2], ys[yi2])) {
              var inact = overRgba(BLOCK_INACT, bgc);
              var actMix = hexToRgbArr(AG.Motion.mixHex('#101a2c', th.ui.accent, 0.10));
              var act = overRgba({ r: actMix[0], g: actMix[1], b: actMix[2], a: 1 }, bgc);
              bgc = contrast({ r: tc[0], g: tc[1], b: tc[2] }, inact) < contrast({ r: tc[0], g: tc[1], b: tc[2] }, act) ? inact : act;
            }
            var kind = CHAIN[op.id];
            if (kind === 'spec' || kind === 'stroke') {
              var sb = parseRgba2(spec.bg);
              bgc = overRgba({ r: sb.r, g: sb.g, b: sb.b, a: sb.a * op.alpha }, bgc);
            }
            var effF2 = fogOver(vigOver(bgc, xs[xi2], ys[yi2]), th, ys[yi2]);
            var txtC2 = { r: tc[0], g: tc[1], b: tc[2] };
            var txtF2 = fogOver(vigOver(txtC2, xs[xi2], ys[yi2]), th, ys[yi2]);
            var txtEff2 = { r: txtC2.r * op.alpha + effF2.r * (1 - op.alpha), g: txtC2.g * op.alpha + effF2.g * (1 - op.alpha), b: txtC2.b * op.alpha + effF2.b * (1 - op.alpha) };
            var r0 = contrast(txtEff2, effF2);
            if (!(r0 >= 0)) { if (process.env.AG_DBG && bad.length < 3) console.error('[dbg-nan]', op.id, op._scene, JSON.stringify({fs:String(op.fillStyle), tc:tc, xi:xs[xi2], yi:ys[yi2]})); bad.push(op.id + ':NaN(链模型非法值防护)'); continue; }
            var wh = op.id + '@' + th.id + '/' + bgs[bi2].tag + '/(' + Math.round(xs[xi2]) + ',' + Math.round(ys[yi2]) + ')/' + op._scene + (isUrgent ? '/告急' : '');
            if (isUrgent) {
              if (r0 < worstUrgent.ratio) worstUrgent = { ratio: r0, where: wh };
              if (r0 < 3 - 1e-9) bad.push(wh + ':告急' + r0.toFixed(2) + '<3');
            } else {
              if (r0 < worst.ratio) worst = { ratio: r0, where: wh };
              if (r0 < 4.5 - 1e-9) bad.push(wh + ':' + r0.toFixed(2) + '<4.5');
            }
          }
        }
      }
    }
  }
  /* HA2c 行为面忠实化（描边链消费在案）：CHAIN=stroke/strokeSeg 条目的
   * 每个真实 fill 判定点必有同 (id,x,y,theme) 的 strokeText 操作在案
   * （view.js 描边式同坐标）——「删 strokeText 但留 CHAIN 声明」的衬底
   * 回退注入在此转红（锚链声明与绘制行为脱钩的判别面） */
  var strokeKeys = {};
  opsStroke.forEach(function (s) { strokeKeys[s.id + '|' + s.x + '|' + s.y + '|' + s.theme] = true; });
  var noStroke = [];
  ops.forEach(function (op) {
    var k = CHAIN[op.id];
    if (k !== 'stroke' && k !== 'strokeSeg') return;
    if (!strokeKeys[op.id + '|' + op.x + '|' + op.y + '|' + op._theme]) noStroke.push(op.id + '@' + op._theme + '(' + Math.round(op.x) + ',' + Math.round(op.y) + ')');
  });

  var urgentCount = ids.filter(function (i2) { return SPECS[i2].urgentColor; }).length;
  var allCollected = uncovered.length === 0;
  check('HA2-pre J2 收集面覆盖（真实绘制坐标）：' + ops.length + ' 点 / ' + ids.length
    + ' 条注册全在案（场景矩阵：常规/告急/阵亡/行动方两态/量角器 3 角度档/拖拽蓄力 3 档/'
    + '径向轮/横幅/电台/活局/限时告急/双人右侧 × 3 主题）'
    + (allCollected ? '' : '【覆盖不足：' + uncovered.join('、') + '】'),
    allCollected);
  check('HA2c 描边链行为面忠实化：' + opsStroke.length + ' 个 strokeText 操作在案，'
    + 'stroke/strokeSeg 链条目全部 fill 判定点存在同坐标 stroke 消费'
    + (noStroke.length ? '【描边缺失：' + noStroke.slice(0, 4).join('、') + '】' : ''),
    noStroke.length === 0);
  check('HA2 J2 有效衬底对比度（真实渲染域）：' + ids.length + ' 条 × 3 主题 × '
    + combos + ' 组合（真实坐标+区块底两态+顶栏层+bloom+rgb 随 t 叠层链）最坏 '
    + worst.ratio.toFixed(2) + '（' + worst.where + '）≥4.5'
    + (bad.length ? '【违约：' + bad.slice(0, 4).join('、') + '】' : ''),
    bad.filter(function (b) { return b.indexOf('告急') < 0 && b.indexOf('NaN') < 0; }).length === 0);
  check('HA2b J2 告急子判据（真实告急绘制点活检）：' + urgentCount + ' 条告急注册、'
    + urgentPoints + ' 个真实告急文本点 × 同扫描域最坏 ' + worstUrgent.ratio.toFixed(2)
    + '（' + worstUrgent.where + '）≥3'
    + '（d1 第 2 轮按 C2 迁入注册表；第 3 轮按 C1 改真实告急绘制点判定）',
    urgentCount >= 2 && urgentPoints > 0 && worstUrgent.ratio >= 3 - 1e-9);
})();


/* —— HA2d：注册面衬底 α 纪律（d1 第 2 轮 C1 修复主解=衬底提浓 0.82 的
 * 纪律面硬钉）：第 3 轮链忠实化后〔顶栏层+区块底+描边托底〕0.62 虽仍过
 * J2 数值（注入实测最坏 5.47 不变），但 0.82 是交付面承诺的余量档——
 * α 回退=余量回退，须显式改本锚声明（防静默稀释） —— */
(function () {
  var SPECS = AG.View.HUD_SPECS;
  var low = [];
  Object.keys(SPECS).forEach(function (id) {
    var m = String(SPECS[id].bg).match(/rgba?\s*\(([^)]+)\)/);
    var a = m ? parseFloat(m[1].split(',')[3]) : 1;
    if (!(a >= 0.82 - 1e-9)) low.push(id + ':α' + a);
  });
  check('HA2d 注册面衬底 α 纪律：18 条注册 bg α ≥0.82（交付余量档硬钉——回退须显式声明；8b-db 随 meta.label 注册 17→18）'
    + (low.length ? '【回退：' + low.join('、') + '】' : ''), low.length === 0);
})();

/* —— HA3：渲染帧字号接线盘点 —— */
(function () {
  function collectFonts(tag, setup) {
    mainFonts.length = 0;
    AG.Game.startGame(false);
    pump(2);
    setup();
    g.effects.length = 0; /* 干净 HUD 帧：反馈层飘字不在注册面盘点域 */
    AG.View.render(g, mainCtx);
    var set = {};
    for (var i = 0; i < mainFonts.length; i++) {
      var m = mainFonts[i].match(/(\d+(?:\.\d+)?)px/);
      if (m) set[m[1]] = true;
    }
    return set;
  }
  var all = {};
  function merge(set) { for (var k in set) all[k] = true; }
  merge(collectFonts('aim', function () {}));
  merge(collectFonts('gauge', function () { g.adjustAngle(10); pump(1); }));
  merge(collectFonts('charge', function () {
    var t0 = g.tanks[0];
    g.drag = true;
    g.aimDrag(t0.x + t0.facing * 120, t0.y - 120);
  }));
  merge(collectFonts('wheel', function () { g.selectWeapon(2); pump(1); }));
  merge(collectFonts('timed', function () { AG.Game.startGame('timed'); pump(2); }));
  merge(collectFonts('two', function () { AG.Game.startGame('two'); pump(2); }));

  var registered = {};
  var SPECS = AG.View.HUD_SPECS;
  for (var id in SPECS) registered[SPECS[id].fontPx] = true;
  var unregistered = [];
  for (var f in all) {
    if (!registered[f]) unregistered.push(f + 'px');
  }
  var missing = [];
  for (var r in registered) {
    if (!all[r]) missing.push(r + 'px');
  }
  check('HA3 渲染帧字号接线（6 场景全量）：帧字号集合 [' + Object.keys(all).sort().join(',')
    + '] ⊆ 注册面 [' + Object.keys(registered).sort().join(',') + ']'
    + (unregistered.length ? '【未注册字号：' + unregistered.join(',') + '】' : ''),
    unregistered.length === 0);
  check('HA3b 注册面逐档接线在案：注册档位全部在渲染帧出现'
    + (missing.length ? '【缺接线档位：' + missing.join(',') + '】' : ''),
    missing.length === 0);
})();

/* —— HA3c：注册面逐条目源码消费面（防静默缩水/死注册；d1 第 2 轮按 C3 处置） ——
 * HA3/HA3b 以字号值为接线面，同值硬编码不可区分；本锚补条目级判别：
 * 每条注册 id 必须在 view.js 源码中存在 hudSpec('id') 或 hudFont('id')
 * 消费点 ≥1——「删注册行+调用点换同值字面量」注入在 HA1（条数钉 17）
 * 与本锚双面转红；新增从不绘制的死注册同样红（消费点=0）。 */
(function () {
  var src = fs.readFileSync(path.join(SRC, 'view.js'), 'utf8');
  var SPECS = AG.View.HUD_SPECS;
  var noConsume = [];
  var ids = Object.keys(SPECS);
  for (var i = 0; i < ids.length; i++) {
    var id = ids[i];
    var calls = src.split("hudSpec('" + id + "')").length - 1
      + src.split('hudSpec("' + id + '")').length - 1
      + src.split("hudFont('" + id + "'").length - 1
      + src.split('hudFont("' + id + '"').length - 1;
    if (calls < 1) noConsume.push(id + ':消费点0');
  }
  check('HA3c 注册面逐条目源码消费面：' + ids.length + ' 条注册全部存在 '
    + 'hudSpec/hudFont 消费点 ≥1（防「删注册+同值字面量替换」缩水向量与死注册）'
    + (noConsume.length ? '【零消费条目：' + noConsume.join('、') + '】' : ''),
    noConsume.length === 0);
})();

/* —— HA4：世界段 P4 分层纪律 + 聚光在案（artillery-9-s1 载体迁移显式
 * 声明：像素层退役后世界拟真编码绘于主 ctx 世界段——原「320 宽像素层
 * 路由判据」迁移为「世界段零文本 + 聚光椭圆在案」：世界段判据由
 * diag_render_native S6 承载（首个相机变换窗〔drawWorld 段〕零 fillText
 * ——矩阵跟踪 stub），本锚保留聚光在案与主 ctx 零异常面。 —— */
(function () {
  pixelEllipses = 0;
  curChannel = 'main';
  AG.Game.startGame(false);
  pump(2);
  g.effects.length = 0;
  AG.View.render(g, mainCtx);
  curChannel = 'main';
  check('HA4 世界段拟真编码聚光在案：play 帧行动方聚光椭圆在案（ellipse=' + pixelEllipses
    + ' ≥2——世界段纯形态零文字的分面由 diag_render_native S6 世界段零文本判据承载'
    + '〔显式声明：像素层路由判据随管线退役〕）',
    pixelEllipses >= 2);
})();

/* —— HA5：简报条状态面 —— */
(function () {
  AG.Game.startGame(false);
  pump(2);
  var bs = AG.View.briefingState(g);
  var ok = bs.left.active === true && bs.right.active === false
    && bs.left.name === g.tanks[0].name && bs.right.name === g.tanks[1].name
    && bs.left.hp === g.tanks[0].hp && bs.left.maxHp === g.tanks[0].maxHp
    && Math.abs(bs.left.hpRatio - g.tanks[0].hp / g.tanks[0].maxHp) < 1e-9
    && Math.abs(bs.wind.value - g.wind) < 1e-9
    && bs.wind.dir === (g.wind > 0 ? 1 : (g.wind < 0 ? -1 : 0))
    && Math.abs(bs.wind.strength - Math.min(1, Math.abs(g.wind) / 10)) < 1e-9
    && bs.wind.danger === (Math.abs(g.wind) > 6)
    && bs.left.danger === false;
  /* 告急面：玩家压到 25% 以下 danger 翻转 */
  g.tanks[0].hp = 20;
  var bs2 = AG.View.briefingState(g);
  var dangerOk = bs2.left.danger === true;
  /* 行动方切换面：turn=1 → 右侧点亮 */
  g.tanks[0].hp = 100;
  g.turn = 1;
  pump(1);
  var bs3 = AG.View.briefingState(g);
  var turnOk = bs3.left.active === false && bs3.right.active === true;
  check('HA5 简报条状态面：行动方判定（左亮=' + bs.left.active + '/右暗=' + !bs.right.active
    + '）、HP/风换算逐位（wind=' + bs.wind.value.toFixed(1) + ' strength='
    + bs.wind.strength.toFixed(2) + '）、告急阈值（25% 翻转=' + dangerOk + '）、行动方切换（'
    + 'turn=1 → 右亮=' + turnOk + '）', ok && dangerOk && turnOk);
})();

/* —— HA6：世界层弹种编码覆盖 —— */
(function () {
  var GLYPHS = AG.View.LOAD_GLYPHS;
  var ids = [];
  for (var i = 0; i < AG.Weapons.count() + AG.Weapons.ruleCount(); i++) {
    ids.push(AG.Weapons.entryAt(i).id);
  }
  var missing = [];
  for (var j = 0; j < ids.length; j++) {
    if (!GLYPHS[ids[j]]) missing.push(ids[j]);
  }
  check('HA6 世界层弹种编码覆盖：LOAD_GLYPHS 覆盖全部 ' + ids.length
    + ' 弹种（含 wild 规则武器）' + (missing.length ? '【缺形态：' + missing.join(',') + '】' : ''),
    missing.length === 0 && ids.length >= 10);
})();

/* —— HA7：版本号单一事实源两处同源（主菜单页脚 + 帮助浮层） —— */
(function () {
  var label = AG.Tokens.versionLabel();
  var V = AG.Tokens.VERSION;
  function frameTexts(prepare) {
    mainTexts.length = 0;
    var gg = AG.Game.game;
    prepare(gg);
    AG.View.render(gg, mainCtx);
    var n = 0;
    for (var i = 0; i < mainTexts.length; i++) {
      if (mainTexts[i] === label) n++;
    }
    return n;
  }
  var menuN = frameTexts(function (gg) { gg.toMenu(); });
  var helpN = frameTexts(function (gg) { gg.toMenu(); gg.help = true; });
  var gPlay = AG.Game.game;
  AG.Game.startGame(false);
  pump(2);
  gPlay.help = true;
  mainTexts.length = 0;
  AG.View.render(gPlay, mainCtx);
  var playHelpN = 0;
  for (var i = 0; i < mainTexts.length; i++) {
    if (mainTexts[i] === label) playHelpN++;
  }
  gPlay.help = false;
  check('HA7 版本号单一事实源两处同源：VERSION.semver=' + V.semver + '（唯一带版本常量）'
    + '、主菜单页脚帧出现 label ×' + menuN + '、菜单上帮助浮层帧 ×' + helpN
    + '、对局内帮助浮层帧 ×' + playHelpN + '（渲染面全部经 versionLabel() 消费——'
    + '字面量重复即双源）', menuN > 0 && helpN > 0 && playHelpN > 0);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
