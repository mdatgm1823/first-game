/* 「糊」机械来源调查探针（开发工具，node 运行，无 DOM 依赖，零仓库修改只读面）：
 * p2 设计轮（first-game-artillery-7-p2）的糊源逐项实证，输出被
 * docs/design/artillery-7-hi-def.md §四 引用（数字可复跑核对）。
 * 分段：
 *   E1 色板量化对比坍缩（纯计算：paletteOf + 天空渐变量化条带 + 暗段拥挤度
 *      + 板色重复项 + 灰边归宿）
 *   E2 辉光链数值实验（真实链模型——见 E0；1D 盒式平均/双线性近似宿主平滑采样，
 *      显式声明 1D 模型前提：目的是行为量级判定，不是逐位复现宿主实现）
 *      E2b 孤立亮点过辉光链（平滑稀释后存活形态）
 *   E3 像素粒度换算表（scale × viewport contain 系数 × DPR × 40cm 视角）
 *      E3b DPR 策略验证（设备像素 1:1 域覆盖逐档核算——纯打印数字面，零机械
 *      断言力，机械断言承载由 d3 的 S2 锚 diag_render_native 接棒；档案 §五丙-2）
 *   E0 辉光链采样行为运行时核查（stub 全模块跑真实 render，逐 canvas 记录
 *      imageSmoothingEnabled 写操作——代码事实层证明链中间三步为宿主默认平滑）
 *   E4 世界层矢量绘制亚像素对齐率（单帧承载：段前清空统计缓冲后自 render 一帧
 *      统计 mod PIXEL.scale——E0 段帧不混入）
 *   E5 弹道预览现状面（aimDrag → preview.samples 截断 vs simulate 全程）
 *   E6 量化 pass CPU 量级（quantizeRgb 计时 × 缓冲面积，node 参照）
 * 用法: node scripts/probe_haze_sources.js
 * 不进 diag_suite（diag_*.js glob 不含 probe_ 前缀——调查工具不是回归锚）。
 * 历史注（第 2 轮修订）：初版 E2/E2b 以「全程点采样」为链模型，被第 2 轮
 * Challenger C1 以运行时证据推翻（glowA/glowB 各自 context 从未被设置
 * imageSmoothingEnabled——Canvas2D 规范默认 true=平滑插值），本版按真实链
 * 重写并新增 E0 运行时核查段；E4 stub 补 gradient 工厂（雪原主题极光路径
 * 曾因 stub 缺 createLinearGradient 返回值崩溃——随机主题脆弱性修复）。
 * 历史注（第 3 轮修订，pending C5/C6 处置）：E4 段前清空统计缓冲（pixelOplog
 * 只在 pixelBuf ctx 首建时清空，E0 段帧曾混入 E4 统计——678→1356 的两帧
 * 累积漂移根因，本版恢复单帧承载）；E3b 总结行改自逐档扫描机械生成（原
 * allOneToOne 判别集含例外档 → then 分支不可达死分支 + else「存在更多例外域」
 * 假陈述，与逐档行矛盾）、例外档行尾双右括号修复；「逐档断言」措辞全线降级
 * 为「逐档核算」（E3b 纯打印零机械断言力——档案/切片同步修订）。
 */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

function hexToRgb(hex) {
  var p = parseInt(hex.slice(1), 16);
  return [(p >> 16) & 255, (p >> 8) & 255, p & 255];
}

/* ============ E1：色板量化对比坍缩（纯计算） ============ */
(function e1() {
  global.window = global;
  global.location = { search: '' };
  global.requestAnimationFrame = function () {};
  global.addEventListener = function () {};
  global.AG = global.AG || {};
  eval(fs.readFileSync(path.join(SRC, 'tokens.js'), 'utf8'));
  var T = AG.Tokens;
  console.log('==== E1 色板量化对比坍缩 ====');
  T.WORLD_THEMES.forEach(function (th) {
    var pal = T.paletteOf(th);
    var seedCount = th.sky.stops.length + th.ridges.length + th.particles.colors.length + 5;
    var darkSeg = pal.slice(seedCount);
    /* 板色重复项（派生函数对重复种子的板位浪费） */
    var seen = {}, dupCount = 0;
    pal.forEach(function (c, i) { var k = c.join(','); if (seen[k] !== undefined) dupCount++; else seen[k] = i; });
    /* 天空渐变采样：stops 序列上线性插值，采样 800 点（画布全高尺度） */
    var stops = th.sky.stops;
    var N = 800, runs = [], curLen = 0, distinct = {};
    function lerpStops(t) {
      for (var i = 0; i < stops.length - 1; i++) {
        if (t <= stops[i + 1][1]) {
          var f = (t - stops[i][1]) / (stops[i + 1][1] - stops[i][1]);
          var a = hexToRgb(stops[i][0]), b = hexToRgb(stops[i + 1][0]);
          return [
            Math.round(a[0] + (b[0] - a[0]) * f),
            Math.round(a[1] + (b[1] - a[1]) * f),
            Math.round(a[2] + (b[2] - a[2]) * f)
          ];
        }
      }
      return hexToRgb(stops[stops.length - 1][0]);
    }
    var prevQ = null;
    for (var i = 0; i < N; i++) {
      var c = lerpStops(i / (N - 1));
      var q = T.quantizeRgb(c[0], c[1], c[2], pal);
      distinct[q.join(',')] = true;
      if (prevQ && q.join(',') === prevQ) curLen++;
      else { if (prevQ) runs.push(curLen); curLen = 1; prevQ = q.join(','); }
    }
    runs.push(curLen);
    var maxRun = Math.max.apply(null, runs);
    var avgRun = runs.reduce(function (a, b) { return a + b; }, 0) / runs.length;
    var rawDistinct = {};
    for (var j = 0; j < N; j++) { var c2 = lerpStops(j / (N - 1)); rawDistinct[c2.join(',')] = true; }
    function minPairDist(list) {
      var m = Infinity;
      for (var a = 0; a < list.length; a++) for (var b = a + 1; b < list.length; b++) {
        var d = (list[a][0] - list[b][0]) * (list[a][0] - list[b][0])
          + (list[a][1] - list[b][1]) * (list[a][1] - list[b][1])
          + (list[a][2] - list[b][2]) * (list[a][2] - list[b][2]);
        if (d < m) m = d;
      }
      return Math.sqrt(m);
    }
    var gray128 = T.quantizeRgb(128, 128, 128, pal);
    console.log('[' + th.id + '] 渐变连续色 ' + Object.keys(rawDistinct).length + ' → 量化后 '
      + Object.keys(distinct).length + ' 档；条带数 ' + runs.length + '，最宽条带 ' + maxRun
      + ' 画布px（avg ' + avgRun.toFixed(1) + '）；板色 ' + pal.length + ' 中重复 ' + dupCount
      + '（distinct ' + Object.keys(seen).length + '）');
    console.log('  种子段 ' + seedCount + ' + 暗变体段 ' + darkSeg.length
      + '；暗段两两最小距离 ' + minPairDist(darkSeg).toFixed(1) + ' vs 全板最小 ' + minPairDist(pal).toFixed(1)
      + '；灰边 rgb(128,128,128)→量化 ' + gray128.join(','));
  });
})();

/* ============ E2/E2b：辉光链数值实验（真实链模型） ============
 * 真实链（E0 运行时核查 + 全仓 imageSmoothingEnabled 设置点核查——仅
 * js/view.js:1690 pctx / 1705-1707 主 ctx 三处；glowA/glowB 各自 context
 * 从未设置 → Canvas2D 规范默认 true=平滑插值）：
 *   pixelBuf(320×200) → glowA(80×50)：g1.drawImage 缩小 4×（宿主平滑）
 *   glowA → glowB(40×25)：g2.drawImage 缩小 2×（宿主平滑）
 *   glowB → glowA：g1.drawImage 放大 2×（宿主平滑）
 *   glowA → pixelBuf：pctx.drawImage 放大 4×（smoothing=false 最近邻）
 *   + additive α（dstCtx=pctx，'lighter'，glowAlpha(game)）
 * 1D 模型前提（显式声明）：平滑步以盒式平均（缩小）/线性插值（放大）近似宿主
 * 实现（Chrome Skia mip+双线性，浏览器相关）——模型目的是行为量级判定
 * （稀释存活/柔光渗入/常驻提亮三性质），不是逐位复现宿主输出。 */
(function e2() {
  console.log('==== E2 辉光链数值实验（真实链：平滑缩小×2 → 平滑放大 → 最近邻回叠 + additive α） ====');
  function boxDown(sig, f) { /* f 倍盒式平均下采样（宿主平滑缩小的 1D 近似） */
    var out = [], acc;
    for (var i = 0; i < sig.length; i += f) {
      acc = 0;
      for (var j = 0; j < f && i + j < sig.length; j++) acc += sig[i + j];
      out.push(acc / f);
    }
    return out;
  }
  function bilinearUp(sig, f) { /* f 倍线性插值上采样（宿主平滑放大的 1D 近似） */
    var out = [];
    for (var i = 0; i < sig.length * f; i++) {
      var src = i / f;
      var i0 = Math.floor(src);
      var a = sig[Math.min(sig.length - 1, i0)];
      var b = sig[Math.min(sig.length - 1, i0 + 1)];
      out.push(a + (b - a) * (src - i0));
    }
    return out;
  }
  function nearestUp(sig, f) { /* f 倍最近邻上采样（最后一跳 pctx smoothing=false） */
    var out = [];
    for (var i = 0; i < sig.length * f; i++) out.push(sig[Math.floor(i / f)]);
    return out;
  }
  function glowChain(sig) { /* 320 →(÷4 平滑)→ 80 →(÷2 平滑)→ 40 →(×2 平滑)→ 80 →(×4 最近邻)→ 320 */
    return nearestUp(bilinearUp(boxDown(boxDown(sig, 4), 2), 2), 4);
  }
  var ALPHA = 0.34; /* POSTFX.tierGlow.none 静态基线（无任何事件时也常驻） */
  var orig = [];
  for (var i = 0; i < 320; i++) orig.push(i < 160 ? 0 : 255);
  var blur = glowChain(orig);
  var composited = blur.map(function (v, idx) { return Math.min(255, orig[idx] + ALPHA * v); });
  var darkBleed = 0, darkMax = 0;
  for (var k = 0; k < 160; k++) if (blur[k] > 0.5) { darkBleed++; if (blur[k] > darkMax) darkMax = blur[k]; }
  var brightClip = 0;
  for (var k2 = 160; k2 < 320; k2++) if (orig[k2] === 255 && composited[k2] >= 255) brightClip++;
  console.log('阶跃边缘（0→255@160）：暗侧柔光渗入 ' + darkBleed + ' 画布px（峰值 '
    + darkMax.toFixed(1) + '，additive 后 ' + (darkMax * ALPHA).toFixed(1) + '——辉光的「雾感」'
    + '真实来源：平滑放大把边缘信息摊开成渐变带）；亮侧饱和溢出 ' + brightClip
    + ' 画布px 对比度坍缩为纯白（>190 亮度内容全部 clip）');
  var flat = [];
  for (var m = 0; m < 320; m++) flat.push(90);
  var fBlur = glowChain(flat);
  console.log('纯色区（无任何高亮元素，orig=90）：additive 后 = '
    + Math.round(90 + ALPHA * fBlur[100]) + ' —— 全画面常驻 +34% 均匀提亮'
    + '（链无关性质：平滑对常量恒等；无对比增益、有饱和挤压）');
  console.log('---- E2b 孤立亮点过辉光链 ----');
  function probeDot(pos) {
    var sig = [];
    for (var i = 0; i < 320; i++) sig.push(i === pos ? 255 : 0);
    var a = boxDown(sig, 4);
    var keptA = a.reduce(function (acc, v) { return acc + (v > 0 ? 1 : 0); }, 0);
    var b = boxDown(a, 2);
    var keptB = b.reduce(function (acc, v) { return acc + (v > 0 ? 1 : 0); }, 0);
    var out = nearestUp(bilinearUp(b, 2), 4);
    var lit = 0, peak = 0;
    for (var q = 0; q < out.length; q++) if (out[q] > 0.5) { lit++; if (out[q] > peak) peak = out[q]; }
    return { keptA: keptA, keptB: keptB, lit: lit, peak: peak };
  }
  [96, 100, 101].forEach(function (pos) {
    var r = probeDot(pos);
    console.log('亮点 @' + pos + '（' + pos + '%4==' + pos % 4 + '，' + pos + '%8==' + pos % 8
      + '）：一级存留 ' + r.keptA + '，二级存留 ' + r.keptB + '，回放点亮 ' + r.lit
      + ' 低清px（=' + r.lit * 4 + ' 画布px），辉光层峰值 ' + r.peak.toFixed(1)
      + '（=255×' + (r.peak / 255).toFixed(3) + '），additive 贡献 ' + (r.peak * ALPHA).toFixed(1)
      + (r.lit > 0 ? ' —— 平滑稀释后存活但能量锐减（柔斑非爆发）' : '（链中丢失）'));
  });
  console.log('判读：真实链是平滑链不是点采样链——孤立亮点（弹丸轨迹/火花）全部存活但'
    + '亮度稀释到 ≤13%，形态是柔和暗斑而非能量爆发；阶跃边缘产生暗侧渐变带（雾感）；'
    + '对大亮块则整体 +α 常驻提亮并饱和挤压。辉光链对「高光能量感」（第二职责）'
    + '系统性稀释、对「零失真」（第一职责）加雾——退役迁移光晕盘的依据不变。');
})();

/* ============ E3：像素粒度换算表 ============ */
(function e3() {
  console.log('==== E3 像素粒度换算表（低清 1 块的物理尺寸） ====');
  var views = [
    ['桌面 1280×800 (1:1)', 1280, 800],
    ['桌面 1920×1080', 1920, 1080],
    ['手机横屏 800×360 (Android)', 800, 360],
    ['手机横屏 844×390 (iPhone)', 844, 390],
    ['iPhone 16 Pro 874×402', 874, 402]
  ];
  console.log('scale=4（现状 320×200） vs scale=2（对照 640×400） vs scale=1（原生 1280×800）：');
  views.forEach(function (v) {
    var s = Math.min(v[1] / 1280, v[2] / 800);
    var row = v[0] + ' contain=' + s.toFixed(4);
    [4, 2, 1].forEach(function (sc) {
      var blockCss = s * sc;
      var dpr3mm = blockCss * 3 * 0.06;
      var deg40 = (2 * Math.atan(dpr3mm / 2 / 400) * 180 / Math.PI);
      row += ' | s=' + sc + ': 块=' + blockCss.toFixed(2) + 'css(' + (blockCss * 3).toFixed(1)
        + 'phys@DPR3, ' + deg40.toFixed(3) + '°@40cm)';
    });
    console.log(row);
  });
  console.log('判读：scale=4 手机横屏块≈1.6–2.0css px；CSS contain 缩小采样'
    + '（image-rendering:auto=宿主平滑）把 4 画布px 块缘混成 ~1.8css px 渐变带——'
    + '移动端糊的直接来源；scale=1 无块化环节、重采样链不存在。');
})();

/* ============ E3b：DPR 策略验证（设备像素 1:1 域覆盖逐档核算） ============
 * 档案 §五丙-2 的 DPR 策略：dprEff = 设备 DPR（当 cssW×cssH×DPR² ≤ 面积上限
 * MAX_CANVAS_PIXELS=8.4M —— 1:1 设备像素域，宿主零插值）；否则
 * sqrt(上限/cssW×cssH)（面积兜底——例外域，宿主插值存在，显式声明）。
 * 上一轮「DPR 钳 ≤2」在 DPR>2 设备（iPhone 全系）产生宿主 1.5× 放大插值
 * （Challenger C2）——本策略下主诉域（移动端）全量 1:1。
 * 本段纯打印零机械断言力（任何结果 exit 0）——证据价值在逐档行数字，
 * 机械断言承载由 d3 的 S2 锚 diag_render_native 接棒（第 3 轮 C6③ 措辞对齐）。 */
(function e3b() {
  console.log('==== E3b DPR 策略验证（设备像素 1:1 域覆盖逐档核算——纯打印数字面） ====');
  var MAX_CANVAS_PIXELS = 8.4e6;
  function dprEff(w, h, dpr) {
    return w * h * dpr * dpr <= MAX_CANVAS_PIXELS ? dpr : Math.sqrt(MAX_CANVAS_PIXELS / (w * h));
  }
  var devices = [
    ['iPhone 横屏 844×390@DPR3', 844, 390, 3],
    ['iPhone 16 Pro 874×402@DPR3', 874, 402, 3],
    ['iPhone SE 横屏 667×375@DPR2', 667, 375, 2],
    ['Android 横屏 800×360@DPR3', 800, 360, 3],
    ['Android 横屏 800×360@DPR2', 800, 360, 2],
    ['iPad 1024×768@DPR2', 1024, 768, 2],
    ['桌面 1280×800@DPR1', 1280, 800, 1],
    ['桌面 1280×800@DPR2', 1280, 800, 2],
    ['桌面 1920×1080@DPR1', 1920, 1080, 1],
    ['桌面 1920×1080@DPR2', 1920, 1080, 2],
    ['桌面 4K 3840×2160@DPR1', 3840, 2160, 1],
    ['iMac 5K 视口 2560×1440@DPR2', 2560, 1440, 2]
  ];
  var exceptions = [];
  devices.forEach(function (d) {
    var eff = dprEff(d[1], d[2], d[3]);
    var physW = Math.round(d[1] * eff), physH = Math.round(d[2] * eff);
    var fullArea = d[1] * d[2] * d[3] * d[3];
    var oneToOne = eff === d[3];
    if (!oneToOne) exceptions.push(d[0]);
    console.log((oneToOne ? '  1:1 ' : '  例外 ') + d[0] + ' → dprEff=' + eff.toFixed(3)
      + '，物理 ' + physW + '×' + physH + '（全量面积 ' + (fullArea / 1e6).toFixed(2) + 'M px'
      + (oneToOne ? ' ≤ 上限 8.4M——设备像素零插值' : ' > 上限——宿主 ' + (d[3] / eff).toFixed(2)
        + '× 放大插值，仍优于现状 320×200 低清缓冲的宿主放大') + '）');
  });
  console.log('对照（上一轮钳 ≤2 策略）：iPhone 844×390@DPR3 物理缓冲 1688×780 vs 设备'
    + ' 2532×1170 = 宿主 1.5× 放大插值（移动端主诉域锐利不闭合——C2 修正依据）；'
    + '新策略同档 dprEff=3 全量 1:1。');
  /* 汇总行自逐档扫描机械生成（无预设结论、无死分支——与逐档行恒一致） */
  console.log('汇总（自上方逐档扫描机械生成）：1:1 域 ' + (devices.length - exceptions.length)
    + '/' + devices.length + ' 档（宿主零插值）；例外域 ' + exceptions.length + ' 档：'
    + (exceptions.join('、') || '无'));
})();

/* ============ stub 环境（统一 tracking context） ============
 * 每个 createElement('canvas') 登记独立条目：width/height 设置史 + 该 context
 * 的 imageSmoothingEnabled 写操作（E0 判读面）；width===320 的 context 另挂
 * pixelOplog（E4 矢量统计面）+ getImageData/putImageData（quantizePass 特性
 * 检测需要）；全部 context 提供 gradient 工厂（雪原主题极光路径需要
 * createLinearGradient 返回值——初版 stub 缺失导致的随机崩溃已修）。 */
var capturedTick = null;
var pixelOplog = [];
var canvasRegistry = [];
function makeTrackingCtx(entry, isPixel) {
  if (isPixel) pixelOplog = [];
  var vbuf = new Uint8ClampedArray(320 * 200 * 4);
  return new Proxy({}, {
    get: function (t, k) {
      if (k === '__oplog') return pixelOplog;
      if (k === 'getImageData') {
        return function (x, y, w, h) { return { data: vbuf, width: w, height: h }; };
      }
      if (k === 'putImageData') return function () { entry.putImageData++; };
      if (k === 'canvas') return { width: entry.w, height: entry.h };
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return { addColorStop: function () {} }; };
      }
      return function () {
        if (isPixel) pixelOplog.push({ op: String(k), a: Array.prototype.slice.call(arguments) });
      };
    },
    set: function (t, k, v) {
      if (k === 'imageSmoothingEnabled') entry.smoothingWrites.push(v);
      return true;
    }
  });
}
function makeCanvas() {
  var entry = { w: 0, h: 0, ctx: null, smoothingWrites: [], putImageData: 0 };
  canvasRegistry.push(entry);
  var c = {};
  Object.defineProperty(c, 'width', {
    get: function () { return entry.w; },
    set: function (v) { entry.w = v; entry.ctx = null; }
  });
  Object.defineProperty(c, 'height', {
    get: function () { return entry.h; },
    set: function (v) { entry.h = v; }
  });
  c.getContext = function () {
    if (!entry.ctx) entry.ctx = makeTrackingCtx(entry, entry.w === 320);
    return entry.ctx;
  };
  c.addEventListener = function () {};
  c.getBoundingClientRect = function () { return { left: 0, top: 0, width: entry.w || 1280, height: entry.h || 800 }; };
  return c;
}
var mainEntry = { w: 1280, h: 800, ctx: null, smoothingWrites: [], putImageData: 0 };
var mainCtx = makeTrackingCtx(mainEntry, false);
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
  createElement: function (tag) {
    return String(tag).toLowerCase() === 'canvas' ? makeCanvas() : {};
  }
};
Object.defineProperty(global, 'localStorage', { value: undefined });

['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

/* ============ E0：辉光链采样行为运行时核查 ============ */
(function e0() {
  console.log('==== E0 辉光链采样行为运行时核查（逐 canvas imageSmoothingEnabled 写操作） ====');
  var g = AG.Game.game;
  AG.Game.startGame(false);
  g.worldThemeId = 'grassland'; /* 钉主题：E0/E4 输出确定性 */
  for (var i = 0; i < 20; i++) capturedTick(1 / 60);
  AG.View.render(g, mainCtx);
  canvasRegistry.forEach(function (e, i) {
    var id = 'canvas_' + e.w + 'x' + e.h + '#' + i;
    var role = e.w === 320 ? '（pixelBuf 世界缓冲）'
      : e.w === 80 ? '（glowA 辉光一级——bloomPass 链中间步 dstCtx）'
      : e.w === 40 ? '（glowB 辉光二级）'
      : e.w === 1280 ? '（vignette/主画布同尺寸）' : '';
    console.log('  ' + id + role + ': imageSmoothingEnabled 写操作 ' + e.smoothingWrites.length
      + ' 次' + (e.smoothingWrites.length ? '（' + e.smoothingWrites.join('/') + '）'
        : ' —— 从未设置 → Canvas2D 规范默认 true（平滑插值）'));
  });
  console.log('  主 ctx: imageSmoothingEnabled 写操作 ' + mainEntry.smoothingWrites.length
    + ' 次（' + mainEntry.smoothingWrites.join('/') + '）——render blit 前后设置');
  console.log('判读：辉光链中间三步（pixelBuf→glowA→glowB→glowA）运行在 glowA/glowB 各自'
    + ' context 上，从未被设置 imageSmoothingEnabled → 默认平滑插值；仅最后回叠一跳'
    + '（dstCtx=pctx）与主画布 blit 是最近邻。真实链=平滑缩小×2 → 平滑放大 → 最近邻'
    + '回叠 + additive α（E2 数值模型的代码事实依据）。');
})();

/* ============ E4：世界层矢量绘制亚像素对齐率（单帧承载） ============
 * 统计缓冲 pixelOplog 只在 pixelBuf ctx 首建时清空（makeTrackingCtx isPixel
 * 分支；ensurePostfx 的 if (pixelBuf) return 使缓冲全程复用）——E0 段已 render
 * 过一帧，若不段前清空，E4 统计的是 E0+E4 两帧累积（上一轮输出 678→本轮 1356
 * 的翻倍漂移根因，第 3 轮 C5）。本版段前清空：E4 统计恰为本段自 render 的
 * 单帧。 */
(function e4() {
  console.log('==== E4 世界层矢量绘制亚像素对齐率（单帧承载：段前清空后自 render 一帧统计） ====');
  var g = AG.Game.game;
  g.worldThemeId = 'grassland';
  for (var i = 0; i < 20; i++) capturedTick(1 / 60);
  pixelOplog.length = 0; /* 单帧承载：E0 段帧不混入本段统计 */
  AG.View.render(g, mainCtx);
  var vecOps = { fillRect: true, arc: true, moveTo: true, lineTo: true, quadraticCurveTo: true, ellipse: true };
  var total = 0, misaligned = 0, samples = [];
  pixelOplog.forEach(function (o) {
    if (!vecOps[o.op]) return;
    var coords = [];
    if (o.op === 'arc' || o.op === 'ellipse') coords = [o.a[0], o.a[1]];
    else if (o.op === 'fillRect') coords = [o.a[0], o.a[1]];
    else if (o.op === 'moveTo' || o.op === 'lineTo') coords = [o.a[0], o.a[1]];
    coords.forEach(function (c) {
      if (typeof c !== 'number') return;
      total++;
      var off = Math.abs(c % 4);
      if (off > 1e-9 && Math.abs(off - 4) > 1e-9) {
        misaligned++;
        if (samples.length < 6) samples.push(o.op + '(' + o.a.slice(0, 2).map(function (v) {
          return typeof v === 'number' ? v.toFixed(2) : v;
        }).join(',') + ')');
      }
    });
  });
  var imgBlits = pixelOplog.filter(function (o) { return o.op === 'drawImage'; }).length;
  console.log('矢量坐标点 ' + total + ' 个中非 4 对齐 ' + misaligned + '（'
    + (misaligned / Math.max(1, total) * 100).toFixed(1) + '%）；整图 blit ' + imgBlits + ' 次');
  console.log('样本：' + samples.join(' ; '));
  console.log('判读：亚像素矢量绘制在低清缓冲产生 canvas 2D 固有抗锯齿灰边（像素艺术要求整数'
    + '网格对齐，矢量管线天然做不到）→ 灰边被量化坍缩为最近板色（E1 灰边归宿）→ 块状脏边。');
})();

/* ============ E5：弹道预览现状面 ============ */
(function e5() {
  console.log('==== E5 弹道预览现状面 ====');
  var g = AG.Game.game;
  var t = g.tanks[0];
  var wpn = (g.weapons && g.weapons[t.weaponIdx]) || null;
  g.aimDrag(t.x + t.facing * 212, t.y - 212, 0);
  var previewLen = g.preview && g.preview.samples ? g.preview.samples.length : 0;
  var m = AG.AI.muzzlePos(t);
  var full = AG.Physics.simulate({
    x: m.x, y: m.y, angle: t.angle, power: t.power, facing: t.facing,
    speedMul: wpn ? wpn.speedMul : 1,
    windMul: (wpn ? wpn.windMul : 1) * AG.Wild.windMulOf(g),
    gravity: AG.Physics.G * AG.Wild.gravityMulOf(g),
    wind: g.wind, terrain: g.terrain, tanks: null, ownerIdx: t.idx,
    hitRadius: AG.Physics.tankHitRadius(wpn || { radius: 5 }),
    sampleEvery: 14
  });
  var fullLen = full.samples ? full.samples.length : 0;
  console.log('aimDrag 后 preview.samples=' + previewLen + ' 点（game.js slice(0,13) 截断）；'
    + '同参数全程 simulate=' + fullLen + ' 点，截断比 ' + previewLen + '/' + fullLen
    + ' ≈ ' + (fullLen ? (previewLen / fullLen * 100).toFixed(0) : 0) + '%');
  console.log('全程解算终态已在：' + (full.hit ? full.hit.type + ' @(' + (full.hit.x || 0).toFixed(0)
    + ',' + (full.hit.y || 0).toFixed(0) + ')' + (full.hit.type === 'lost' ? '（lost=失联终态，'
      + '非地形/坦克命中——终态信息本身已在）' : '（命中点）') : '无终态'));
  console.log('判读：完整弹道解算（风/地形/反弹全程，含终态判定）在拖拽期每帧已全量执行，'
    + '完整预览只是展示截断策略——作弊模式数据面零新增解算成本。');
})();

/* ============ E6：量化 pass CPU 量级 ============ */
(function e6() {
  console.log('==== E6 量化 pass CPU 量级（node 桌面参照，移动端另乘设备系数） ====');
  var T = AG.Tokens;
  var pal = T.paletteOf(T.WORLD_THEMES[0]);
  var t0 = Date.now();
  var acc = 0;
  for (var i = 0; i < 320 * 200; i++) {
    var q = T.quantizeRgb(i & 255, (i >> 3) & 255, (i >> 6) & 255, pal);
    acc += q[0];
  }
  console.log('无缓存最坏情形 320×200 全查表：' + (Date.now() - t0) + 'ms（acc=' + (acc % 7) + '）');
  var t2 = Date.now();
  for (var j = 0; j < 640 * 400; j++) {
    var q2 = T.quantizeRgb(j & 255, (j >> 3) & 255, (j >> 6) & 255, pal);
    acc += q2[0];
  }
  console.log('无缓存最坏情形 640×400（scale=2 假设）：' + (Date.now() - t2) + 'ms（面积 ×4）');
  console.log('现实情形有 key 缓存，查表成本更低；但 getImageData/putImageData 每帧 256KB(320×200)'
    + '→1MB(640×400) 的 CPU↔GPU 缓冲往返在移动端是数量级更重的项（读回阻塞渲染管线）。');
})();
console.log('==== 调查探针完 ====');
