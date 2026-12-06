/* 炮火阵地 · 可破坏地形（1D 高度图：中点位移生成 + 弹坑挖掘 + 离屏位图缓存）
 * 碰撞面向屏外两侧各延伸 MARGIN px：满力远弹在边界外仍有地面可落，
 * 避免「飞出边界即失联」导致弹道物理不闭合（AI 解算依赖碰撞闭合）。
 * 主题池：草地/荒漠/雪原 ≥3 套配色 + 形态参数（粗糙度/起伏/基准高度），
 * 挖掘/堆土/贴地/压平/缓存绘制行为跨主题完全一致（差异只在配色与形状参数）。
 * 站位公平（artillery-10/db）：generate 支持种子参数（mulberry32 种子流，
 * 缺省 Math.random 派生语义不变——同 seed 逐位可复现）；双站台压平后向
 * yT=min(均值, 底线) 重锚定（开局风险对称 + 底线厚度——公平度量机械锚
 * scripts/diag_spawn_fairness.js 承载 F-A/F-B/F-C/F-E）。 */
AG.Terrain = (function () {
  var util = AG.Util;
  var W = 1280;
  var MARGIN = 100;
  var COLS = W + MARGIN * 2 + 1; /* 世界 x ∈ [-100, 1380] */

  /* 主题描述表：colors 为调色板、form 为形态参数。
   * 草地（首项）逐字保持既有参数——缺省生成与历史行为完全一致。 */
  var THEMES = [
    {
      id: 'grassland', name: '草地',
      colors: {
        top: '#5da24a',
        topLight: 'rgba(140, 210, 110, 0.9)',
        layers: ['#5da24a', '#4a7a3c', '#7a5a3a', '#5d4430', '#3c2d20'],
        dark: 'rgba(0,0,0,0.14)',
        light: 'rgba(255,255,255,0.05)'
      },
      form: { rough: 200, amp: 60, baseYLo: 560, baseYHi: 640 }
    },
    {
      id: 'desert', name: '荒漠',
      colors: {
        top: '#d9b36c',
        topLight: 'rgba(255, 231, 160, 0.95)',
        layers: ['#d9b36c', '#c29a55', '#a3793f', '#8a6337', '#6b4a2a'],
        dark: 'rgba(60,30,0,0.18)',
        light: 'rgba(255,240,200,0.08)'
      },
      form: { rough: 300, amp: 92, baseYLo: 600, baseYHi: 680 }
    },
    {
      id: 'snow', name: '雪原',
      colors: {
        top: '#e9f0f8',
        topLight: 'rgba(255, 255, 255, 0.95)',
        layers: ['#e9f0f8', '#c3d3e8', '#8fa3c0', '#6d7f9c', '#4c5a72'],
        dark: 'rgba(30,50,90,0.14)',
        light: 'rgba(255,255,255,0.10)'
      },
      form: { rough: 110, amp: 34, baseYLo: 540, baseYHi: 600 }
    }
  ];

  /* mulberry32 确定性 RNG（wild.js:41 同构先例——F12；与 Math.random 隔离：
   * 种子路径走种子流、缺省路径走 Math.random——两条路径语义在 generate 内分流） */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomTheme() {
    return THEMES[Math.floor(Math.random() * THEMES.length)];
  }
  /* 兼容面：stub 地形（无 theme 槽）回退草地——既有锚与外部地形对象不破 */
  function themeOf(t) {
    return t && t.theme ? t.theme : THEMES[0];
  }

  /* 世界 x → 数组列（已钳制） */
  function colAt(x) {
    return util.clamp(Math.round(x) + MARGIN, 0, COLS - 1);
  }

  /* —— 站位底线（F-B 表驱动机械式，非拍定数——weapons 表演化锚随动） ——
   * 单发坑心下沉逐弹按其实际作用机制复算、与 dig 圆几何同构：
   *   非下钻弹 = blast（触地引爆、圆心恰在表面——坑心列下沉 = 半径）；
   *   下钻弹（有 fuse）= max(blast×0.3, 6+60×fuse+blast)
   *     ——入口坑（下钻触地 dig blast×0.3）与嵌入引爆坑（下钻 6+60×fuse
   *     后 dig blast）是两个圆，坑心列下沉 = 两圆底最大值（非线性相加）。
   * 底线 = 770 − ⌈1.5×max(单发坑心下沉)⌉（770 = 坠渊判定阈 t.y>770，
   * game.js 惩罚面 F10——语义保持面）。
   * 「修正机会保留」推导：任何开局站台至少承受两次有效坑击才可达坠渊线
   * ——一发炸穿剥夺修正机会的形态被排除（坠渊成为累积博弈结果而非一发
   * 事故）。当前 weapons 表逐弹实测复算：max = 钻地弹 86（重锤 56 落选）
   * → 底线 641；641 边界站台一发钻地后坑心列 727<770 一发不穿、两发后
   * 813≥770 可达（实测背书：scripts/diag_spawn_fairness.js F-B 实测档；
   * 对照失真快照 686 时一发后 772≥770 一发即穿——快照值仅供人读、
   * 验收 oracle = 机械式自算本身，weapons 表演化时快照随动失效）。
   * 集束子弹（blast 22）< 主弹（26）、规则武器无坑（swap blast 0 /
   * echo 与宿主弹同参数面）——逐弹 max 复算天然覆盖，无需特判。
   * weapons 表缺失兜底（理论路径——产品/断言环境 weapons.js 恒先于
   * generate 调用加载）：按 90 上界取（> 当前表 max 86 的保守值，
   * 底线随之更抬——宁保守勿失真）。 */
  var ABYSS_Y = 770;
  var SINK_FALLBACK = 90;

  function singleShotSink(w) {
    if (!w || typeof w.blast !== 'number') return 0;
    if (w.fuse) return Math.max(w.blast * 0.3, 6 + 60 * w.fuse + w.blast);
    return w.blast;
  }

  function maxSingleShotSink() {
    var m = 0;
    var list = (AG.Weapons && AG.Weapons.LIST) ? AG.Weapons.LIST : [];
    var rule = (AG.Weapons && AG.Weapons.RULE_LIST) ? AG.Weapons.RULE_LIST : [];
    var i, s;
    for (i = 0; i < list.length; i++) { s = singleShotSink(list[i]); if (s > m) m = s; }
    for (i = 0; i < rule.length; i++) { s = singleShotSink(rule[i]); if (s > m) m = s; }
    return m > 0 ? m : SINK_FALLBACK;
  }

  function spawnFloorY() {
    return ABYSS_Y - Math.ceil(1.5 * maxSingleShotSink());
  }

  /* 生成一张地形：高度数组 + 离屏渲染缓存。theme 可省略（缺省草地）。
   * seed 可省略（缺省路径随机源 = Math.random——行为语义与历史逐位一致）；
   * 传入数字时内部随机全部走 mulberry32 种子流——同 seed 生成逐位可复现
   * （公平度量机械复跑地基：diag_spawn_fairness F-C；玩法随机不受影响
   * ——产品局不传 seed，悬念面保留）。 */
  function generate(seedFlattenXs, theme, seed) {
    var th = theme || THEMES[0];
    var h = new Array(COLS);
    /* 内部随机单源：缺省 = Math.random 派生（util.rand 同式逐位一致）；
     * 种子路径 = mulberry32 派生。生成器内不再直接消费 Math.random。 */
    var seeded = (seed !== undefined && seed !== null)
      ? mulberry32(seed >>> 0)
      : null;
    function rand(lo, hi) {
      return lo + (seeded ? seeded() : Math.random()) * (hi - lo);
    }
    var baseY = rand(th.form.baseYLo, th.form.baseYHi);

    /* 中点位移：在 2^k+1 控制点网格上生成（1025 点），再插值到全列——
     * 直接在非二幂列数上做位移会引用未定义节点（NaN）。 */
    var N = 1024; /* 2^10 */
    var g = new Array(N + 1);
    g[0] = baseY + rand(-th.form.amp, th.form.amp);
    g[N] = baseY + rand(-th.form.amp, th.form.amp);
    var step = N;
    var rough = th.form.rough;
    while (step > 1) {
      var half = step >> 1;
      for (var gx = half; gx < N; gx += step) {
        g[gx] = (g[gx - half] + g[gx + half]) / 2 + rand(-rough, rough);
      }
      step = half;
      rough *= 0.55;
    }

    /* 控制点网格平滑 ×2 */
    for (var pass = 0; pass < 2; pass++) {
      var prev = g[0];
      for (var x2 = 1; x2 <= N; x2++) {
        var cur = g[x2];
        g[x2] = (prev + cur * 2 + g[Math.min(x2 + 1, N)]) / 4;
        prev = cur;
      }
    }

    /* 线性插值到全列（世界 x 从 -MARGIN 到 W+MARGIN） */
    for (var i = 0; i < COLS; i++) {
      var src = (i / (COLS - 1)) * N;
      var i0 = Math.floor(src);
      var i1 = Math.min(i0 + 1, N);
      var t = src - i0;
      h[i] = util.clamp(g[i0] * (1 - t) + g[i1] * t, 300, 720);
    }

    /* 炮台落点附近压平 + 站位重锚定（跨主题同一算法；公平候选 B——档案
     * docs/design/artillery-10-readability-fairness.md §三.2B/§六.2）。
     * 第一步压平（现状语义保持：目标=落点自身随机高度、平台化——diag_terrain_themes
     * F1 组压平锚判据域不变）；第二步重锚定（F8 同位升级：压平目标自身高度时
     * 双站台高度差可达主题起伏全幅——改为度量双站台 surface y，目标
     * yT = min((y0+y1)/2, 底线)，双站台向 yT 锚定）：
     *   - lerp 权重 f = 1−|dx|/r0：中心列 f=1 精确收敛 yT（|y0′−y1′|≈0 ≤4px，
     *     F-A——残差仅浮点 ulp 量级）、边缘 f→0 连续过渡（陡坡地形不悬浮）；
     *   - 改动域半宽 r0=46 ≤ 2×r0 压平带先例域（F-E——非站台区地形自由度
     *     全额保留：炸穿坠落乐趣留在非站位区）；
     *   - yT 被 min(·, 底线) 钳制（max(y0′,y1′) ≤ 底线，F-B——开局站台至少
     *     承受两次有效坑击才可达坠渊线，底线推导见 spawnFloorY 注释）。 */
    if (seedFlattenXs) {
      var r0 = 46;
      for (var f = 0; f < seedFlattenXs.length; f++) {
        var cx = seedFlattenXs[f];
        var yFlat = h[colAt(cx)];
        for (var dx = -r0; dx <= r0; dx++) {
          var xi = colAt(cx + dx);
          var tFlat = 1 - Math.abs(dx) / r0;
          h[xi] = util.lerp(h[xi], yFlat, tFlat * 0.9);
        }
      }
      if (seedFlattenXs.length >= 2) {
        var yA = h[colAt(seedFlattenXs[0])];
        var yB = h[colAt(seedFlattenXs[1])];
        var yT = Math.min((yA + yB) / 2, spawnFloorY());
        for (var f2 = 0; f2 < seedFlattenXs.length; f2++) {
          var cx2 = seedFlattenXs[f2];
          for (var dx2 = -r0; dx2 <= r0; dx2++) {
            var xi2 = colAt(cx2 + dx2);
            var fW = 1 - Math.abs(dx2) / r0;
            h[xi2] = util.lerp(h[xi2], yT, fW);
          }
        }
      }
    }

    var terrain = {
      width: W,
      margin: MARGIN,
      heights: h,
      maxDepth: 760,
      theme: th,
      cache: null
    };
    terrain.groundY = function (px) {
      if (px < -MARGIN || px > W + MARGIN) return null;
      return h[colAt(px)];
    };
    terrain.cache = document.createElement('canvas');
    terrain.cache.width = W;
    terrain.cache.height = 800;
    paintAll(terrain);
    return terrain;
  }

  /* —— 离屏绘制（只画屏内 0..W；配色取自地形主题，缺省草地） ——
   * 列宽 W_PAD = 1 + 0.6/k 逻辑px（ctx 经 resizeTo setTransform 缩放时
   * k>1——0.6 物理px 重叠封住亚物理px 浮点缝隙；k=1 时 W_PAD=1.6——
   * 同列渐变重叠无色差，邻列混合 ≤0.6px 不可辨）。 */
  function paintColumn(terrain, ctx, xWorld) {
    var th = themeOf(terrain);
    var h = terrain.heights;
    var x = Math.round(xWorld);
    if (x < 0 || x > W) return;
    var top = h[colAt(xWorld)];
    var ct = ctx.getTransform ? ctx.getTransform() : null;
    var k = (ct && ct.a && ct.a > 0) ? ct.a : 1;
    var pad = k > 1.01 ? 1 + 0.6 / k : 1;
    ctx.clearRect(x, 0, pad, 800);
    if (top >= 800) return;
    /* 土层：按深度三段着色 */
    var grad = ctx.createLinearGradient(0, top, 0, 800);
    var layers = th.colors.layers;
    var stops = [0, 0.045, 0.12, 0.6, 1];
    for (var s = 0; s < layers.length; s++) {
      grad.addColorStop(stops[s], layers[s]);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(x, top, pad, 800 - top);
    /* 表层高光 */
    ctx.fillStyle = th.colors.topLight;
    ctx.fillRect(x, top, pad, 2);
    /* 深度噪点（伪随机，稳定） */
    var n = ((x * 73856093) >>> 0) % 97;
    if (n < 26 && top + 40 < 800) {
      ctx.fillStyle = th.colors.dark;
      ctx.fillRect(x, top + 34 + (n % 18) * 4, pad, 3);
    }
    if (n % 13 === 0 && top + 90 < 800) {
      ctx.fillStyle = th.colors.light;
      ctx.fillRect(x, top + 80 + (n % 11) * 6, pad, 2);
    }
  }

  function paintAll(terrain) {
    var ctx = terrain.cache.getContext('2d');
    for (var x = 0; x <= terrain.width; x++) {
      paintColumn(terrain, ctx, x);
    }
  }

  /* 挖掘弹坑：把命中圆覆盖列的表面向下推到圆底（1D 高度图经典简化） */
  function dig(terrain, cx, cy, r) {
    var h = terrain.heights;
    var x0 = Math.floor(cx - r) - 1;
    var x1 = Math.ceil(cx + r) + 1;
    var changed = false;
    for (var x = x0; x <= x1; x++) {
      var dx = x - cx;
      if (Math.abs(dx) >= r) continue;
      var yLow = cy + Math.sqrt(r * r - dx * dx);
      var col = colAt(x);
      if (yLow > h[col]) {
        h[col] = yLow;
        changed = true;
      }
    }
    if (changed) {
      var ctx = terrain.cache.getContext('2d');
      var px0 = Math.max(0, x0), px1 = Math.min(terrain.width, x1);
      for (var x2 = px0; x2 <= px1; x2++) {
        paintColumn(terrain, ctx, x2);
      }
    }
    return changed;
  }

  /* 堆土造台（工程弹，dig 的几何镜像）：把命中圆覆盖列的表面向上抬到圆顶
   * （yTop = cy - sqrt(r²-dx²)），仅当圆顶高于现有表面时抬升——
   * 幂等（同点重复堆土无变化返回 false）、边界安全（colAt 钳制屏外列）、
   * 跨主题一致（纯几何，与配色/形态参数无关）、缓存失效与 dig 同一纪律。 */
  function build(terrain, cx, cy, r) {
    var h = terrain.heights;
    var x0 = Math.floor(cx - r) - 1;
    var x1 = Math.ceil(cx + r) + 1;
    var changed = false;
    for (var x = x0; x <= x1; x++) {
      var dx = x - cx;
      if (Math.abs(dx) >= r) continue;
      var yTop = cy - Math.sqrt(r * r - dx * dx);
      var col = colAt(x);
      if (yTop < h[col]) {
        h[col] = yTop;
        changed = true;
      }
    }
    if (changed) {
      var ctx = terrain.cache.getContext('2d');
      var px0 = Math.max(0, x0), px1 = Math.min(terrain.width, x1);
      for (var x2 = px0; x2 <= px1; x2++) {
        paintColumn(terrain, ctx, x2);
      }
    }
    return changed;
  }

  /* —— 缓存随适配物理分辨率重建（artillery-9-s1 原生分辨率交付；
   * resize 低频事件承载）：cache 位图重建为 physW×physH、ctx.setTransform
   * 缩放（后续 paintColumn/dig/build 的 repaintRange 全部按逻辑坐标绘制，
   * 位图内部映射物理像素——世界变换内 drawImage(cache,0,0,W,H) 5 参形式
   * 占满逻辑面、物理像素 1:1 无缩放采样）。同尺寸零重建（幂等——缺省
   * 1:1 stub 环境与重复 resize 零开销）。列宽随缩放亚物理px 化时的
   * 0.5 物理px 重叠在 paintColumn 内承载（邻列混色 ≤半物理px，可接受）。 */
  function resizeTo(terrain, physW, physH) {
    if (!terrain || !terrain.heights) return false;
    var c = terrain.cache;
    if (!c || typeof c.getContext !== 'function') return false;
    var w = Math.max(1, Math.round(physW));
    var h = Math.max(1, Math.round(physH));
    if (c.width === w && c.height === h) return false;
    c.width = w;
    c.height = h;
    var ctx = c.getContext('2d');
    if (ctx && typeof ctx.setTransform === 'function') {
      ctx.setTransform(w / terrain.width, 0, 0, h / 800, 0, 0);
    }
    paintAll(terrain);
    return true;
  }

  /* —— 区段重绘（dig/build 缓存失效纪律的公开面：活局地质事件同款使用） —— */
  function repaintRange(terrain, x0, x1) {
    var ctx = terrain.cache.getContext('2d');
    var a = Math.max(0, Math.floor(x0)), b = Math.min(terrain.width, Math.ceil(x1));
    for (var x = a; x <= b; x++) {
      paintColumn(terrain, ctx, x);
    }
  }

  /* —— 活局地质事件几何核（与 dig/build 并列的地形操作；纯几何、确定性） ——
   * 边界安全：列访问全经 colAt 钳制（屏外列安全）、写入值钳 [300, maxDepth]
   * （防变形穿底/穿顶）；跨主题一致：不读 theme/配色，同输入 heights 同输出；
   * 缓存失效：与 dig/build 同一 repaintRange 纪律（cache 缺省时跳过重绘，
   * 兼容 stub 地形对象）。 */
  var DEFORM_LO = 300;

  function deform(terrain, cx, amp, radius, rings, ringDecay, dir) {
    var h = terrain.heights;
    var minRX = 1;
    var spanLo = Infinity, spanHi = -Infinity;
    var changed = false;
    for (var k = 0; k <= rings; k++) {
      var r = Math.max(minRX, radius * (1 + k * 0.8));
      var a = amp * Math.pow(ringDecay, k); /* 环带级联：幅度按固定衰减因子递减 */
      var x0 = Math.floor(cx - r) - 1;
      var x1 = Math.ceil(cx + r) + 1;
      for (var x = x0; x <= x1; x++) {
        var dx = x - cx;
        var t = Math.abs(dx) / r;
        if (t >= 1) continue;
        var col = colAt(x);
        var nh = util.clamp(h[col] + dir * a * (1 - t * t), DEFORM_LO, terrain.maxDepth);
        if (nh !== h[col]) {
          h[col] = nh;
          changed = true;
        }
      }
      spanLo = Math.min(spanLo, x0);
      spanHi = Math.max(spanHi, x1);
    }
    if (changed && terrain.cache) {
      repaintRange(terrain, spanLo, spanHi);
    }
    return changed;
  }

  /* 塌方沉降（活局事件「塌方」）：中心区段列高整体下压（y 增大），
   * 抛物剖面 + 环带级联邻域（可级联）。 */
  function settle(terrain, cx, depth, radius, rings, ringDecay) {
    return deform(terrain, cx, depth, radius, rings, ringDecay, +1);
  }

  /* 隆起造脊（活局事件「隆起」）：中心区段列高整体抬升（y 减小）生成新脊，
   * 与 settle 同一几何纪律（dir 取反）。 */
  function lift(terrain, cx, height, radius, rings, ringDecay) {
    return deform(terrain, cx, height, radius, rings, ringDecay, -1);
  }

  return {
    THEMES: THEMES,
    randomTheme: randomTheme,
    generate: generate,
    spawnFloorY: spawnFloorY,
    singleShotSink: singleShotSink,
    dig: dig,
    build: build,
    settle: settle,
    lift: lift,
    repaintRange: repaintRange,
    paintAll: paintAll,
    resizeTo: resizeTo,
    colAt: colAt
  };
})();
