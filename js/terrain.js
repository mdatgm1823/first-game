/* 炮火阵地 · 可破坏地形（1D 高度图：中点位移生成 + 弹坑挖掘 + 离屏位图缓存）
 * 碰撞面向屏外两侧各延伸 MARGIN px：满力远弹在边界外仍有地面可落，
 * 避免「飞出边界即失联」导致弹道物理不闭合（AI 解算依赖碰撞闭合）。 */
AG.Terrain = (function () {
  var util = AG.Util;
  var W = 1280;
  var MARGIN = 100;
  var COLS = W + MARGIN * 2 + 1; /* 世界 x ∈ [-100, 1380] */

  /* 世界 x → 数组列（已钳制） */
  function colAt(x) {
    return util.clamp(Math.round(x) + MARGIN, 0, COLS - 1);
  }

  /* 生成一张地形：高度数组 + 离屏渲染缓存 */
  function generate(seedFlattenXs) {
    var h = new Array(COLS);
    var baseY = util.rand(560, 640);

    /* 中点位移：在 2^k+1 控制点网格上生成（1025 点），再插值到全列——
     * 直接在非二幂列数上做位移会引用未定义节点（NaN）。 */
    var N = 1024; /* 2^10 */
    var g = new Array(N + 1);
    g[0] = baseY + util.rand(-60, 60);
    g[N] = baseY + util.rand(-60, 60);
    var step = N;
    var rough = 200;
    while (step > 1) {
      var half = step >> 1;
      for (var gx = half; gx < N; gx += step) {
        g[gx] = (g[gx - half] + g[gx + half]) / 2 + util.rand(-rough, rough);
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

    /* 炮台落点附近压平 */
    if (seedFlattenXs) {
      for (var f = 0; f < seedFlattenXs.length; f++) {
        var cx = seedFlattenXs[f];
        var yFlat = h[colAt(cx)];
        var r0 = 46;
        for (var dx = -r0; dx <= r0; dx++) {
          var xi = colAt(cx + dx);
          var tFlat = 1 - Math.abs(dx) / r0;
          h[xi] = util.lerp(h[xi], yFlat, tFlat * 0.9);
        }
      }
    }

    var terrain = {
      width: W,
      margin: MARGIN,
      heights: h,
      maxDepth: 760,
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

  /* —— 离屏绘制（只画屏内 0..W） —— */
  function paintColumn(ctx, h, xWorld) {
    var x = Math.round(xWorld);
    if (x < 0 || x > W) return;
    var top = h[colAt(xWorld)];
    ctx.clearRect(x, 0, 1, 800);
    if (top >= 800) return;
    /* 土层：按深度三段着色 */
    var grad = ctx.createLinearGradient(0, top, 0, 800);
    grad.addColorStop(0, '#5da24a');   /* 草皮层 */
    grad.addColorStop(0.045, '#4a7a3c');
    grad.addColorStop(0.12, '#7a5a3a'); /* 泥土 */
    grad.addColorStop(0.6, '#5d4430');
    grad.addColorStop(1, '#3c2d20');   /* 深层岩土 */
    ctx.fillStyle = grad;
    ctx.fillRect(x, top, 1, 800 - top);
    /* 草皮高光 */
    ctx.fillStyle = 'rgba(140, 210, 110, 0.9)';
    ctx.fillRect(x, top, 1, 2);
    /* 深度噪点（伪随机，稳定） */
    var n = ((x * 73856093) >>> 0) % 97;
    if (n < 26 && top + 40 < 800) {
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(x, top + 34 + (n % 18) * 4, 1, 3);
    }
    if (n % 13 === 0 && top + 90 < 800) {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x, top + 80 + (n % 11) * 6, 1, 2);
    }
  }

  function paintAll(terrain) {
    var ctx = terrain.cache.getContext('2d');
    for (var x = 0; x <= terrain.width; x++) {
      paintColumn(ctx, terrain.heights, x);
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
        paintColumn(ctx, h, x2);
      }
    }
    return changed;
  }

  return {
    generate: generate,
    dig: dig,
    paintAll: paintAll,
    colAt: colAt
  };
})();
