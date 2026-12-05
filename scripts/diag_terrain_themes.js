/* 地形主题池的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，断言：
 *   P 组（主题池盘点）：
 *     P1 主题 ≥3，id/name 唯一；
 *     P2 主题描述表字段机械互异：任意两主题的 colors.top 调色板值不等
 *        且 form.rough / form.amp / form.baseYLo 形态参数值不等（配色+形态
 *        双维互异，防止「换名不换参」的伪主题）。
 *   G 组（跨主题生成一致性）：
 *     G1 逐主题 generate：heights 全有限且在钳制域 [300,720] 内；
 *     G2 groundY 屏内有限、屏外（超过 margin）返回 null——贴地查询行为跨主题一致；
 *     G3 生成即完成离屏缓存绘制、paintAll 重画不抛异常（缓存绘制面）。
 *   D 组（跨主题挖掘一致性——同参数挖掘）：
 *     D1 每主题同参数 dig(cx, h0-15, 30)：中心列挖深一致（h0→h0+15）、
 *        坑外不变、返回 true；
 *     D2 幂等：同位置二次 dig 返回 false（无重复加深）——跨主题一致。
 *   F 组（炮台落点压平跨主题一致）：
 *     F1 逐主题 generate([300,980])：落点 ±16px 窗口内起伏显著小于
 *        未压平地形同窗口起伏（压平行为跨主题一致生效）。
 *   S 组（每局随机选主题）：
 *     S1 randomTheme() 返回池内主题对象；pve 开局 terrain.theme 来自主题池。
 * 用法: node scripts/diag_terrain_themes.js */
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
global.window = global;
global.location = { search: '' };
global.requestAnimationFrame = function () {};
global.setInterval = function () { return 0; };
global.addEventListener = function () {};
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

var THEMES = AG.Terrain.THEMES;

/* —— P 组 —— */
(function () {
  check('P1 主题池 ≥3（实际 ' + THEMES.length + '）且 id/name 唯一', (function () {
    if (THEMES.length < 3) return false;
    var ids = {}, names = {};
    for (var i = 0; i < THEMES.length; i++) {
      if (ids[THEMES[i].id] || names[THEMES[i].name]) return false;
      ids[THEMES[i].id] = 1;
      names[THEMES[i].name] = 1;
    }
    return true;
  })());
  var pairwise = true;
  var detail = [];
  for (var i = 0; i < THEMES.length; i++) {
    for (var j = i + 1; j < THEMES.length; j++) {
      var a = THEMES[i], b = THEMES[j];
      var d = a.id + '/' + b.id;
      if (a.colors.top === b.colors.top) { pairwise = false; detail.push(d + ':top相同'); }
      if (a.form.rough === b.form.rough) { pairwise = false; detail.push(d + ':rough相同'); }
      if (a.form.amp === b.form.amp) { pairwise = false; detail.push(d + ':amp相同'); }
      if (a.form.baseYLo === b.form.baseYLo) { pairwise = false; detail.push(d + ':baseYLo相同'); }
    }
  }
  check('P2 主题描述表互异：任意两主题 colors.top + form.rough/amp/baseYLo 全不等'
    + (detail.length ? '（违例：' + detail.join('，') + '）' : ''), pairwise);
})();

/* —— G 组：生成一致性 —— */
(function () {
  var allOk = true;
  var detail = [];
  for (var i = 0; i < THEMES.length; i++) {
    var t = AG.Terrain.generate(null, THEMES[i]);
    if (t.theme !== THEMES[i]) { allOk = false; detail.push(THEMES[i].id + ':theme槽缺失'); }
    for (var c = 0; c < t.heights.length; c++) {
      var h = t.heights[c];
      if (isNaN(h) || h < 300 || h > 720) { allOk = false; detail.push(THEMES[i].id + ':heights越界'); break; }
    }
    var gy = t.groundY(640);
    if (gy === null || isNaN(gy)) { allOk = false; detail.push(THEMES[i].id + ':屏内groundY无效'); }
    if (t.groundY(-101) !== null || t.groundY(1381) !== null) {
      allOk = false; detail.push(THEMES[i].id + ':屏外未返回null');
    }
    try {
      AG.Terrain.paintAll(t); /* 缓存重画（含主题配色路径）不抛异常 */
    } catch (e) {
      allOk = false; detail.push(THEMES[i].id + ':paintAll抛异常');
    }
  }
  check('G1/G2/G3 逐主题：heights 全有限且∈[300,720]、groundY 屏内有效/屏外 null、缓存重画不抛'
    + (detail.length ? '（违例：' + detail.join('，') + '）' : ''), allOk);
})();

/* —— D 组：同参数挖掘跨主题一致 —— */
(function () {
  var allOk = true;
  var detail = [];
  for (var i = 0; i < THEMES.length; i++) {
    var t = AG.Terrain.generate(null, THEMES[i]);
    var colAt = AG.Terrain.colAt;
    var cx = 640;
    var h0 = t.heights[colAt(cx)];
    var pre = t.heights.slice();
    var cy = h0 - 15;
    var changed = AG.Terrain.dig(t, cx, cy, 30);
    var centerDeep = near(t.heights[colAt(cx)], h0 + 15, 1e-9);
    var outsideOk = t.heights[colAt(cx + 31)] === pre[colAt(cx + 31)]
      && t.heights[colAt(cx - 31)] === pre[colAt(cx - 31)];
    var again = AG.Terrain.dig(t, cx, cy, 30);
    if (!(changed === true && centerDeep && outsideOk)) {
      allOk = false; detail.push(THEMES[i].id + ':挖掘语义偏离');
    }
    if (again !== false) {
      allOk = false; detail.push(THEMES[i].id + ':二次挖掘非幂等');
    }
  }
  check('D1 同参数 dig：每主题中心列精确 h0→h0+15、坑外不变、返回 true'
    + (detail.length ? '（违例：' + detail.join('，') + '）' : ''), allOk);
  check('D2 幂等：同位置二次 dig 返回 false（跨主题一致）', allOk);
})();

/* —— F 组：炮台落点压平跨主题一致 ——
 * 确定性方法：固定种子 PRNG 临时替换 Math.random，同主题同种子生成
 * raw 与 flattened 两张地形——底层形状逐列一致，差异只可能来自压平
 * 后处理。断言：变化列只在落点 ±47px 邻域内、落点窗口起伏被压低、
 * 同一判据对每个主题成立（压平行为跨主题一致）。 */
function mulberry32(seed) {
  var s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    var t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function withSeed(seed, fn) {
  var orig = Math.random;
  Math.random = mulberry32(seed);
  try { return fn(); } finally { Math.random = orig; }
}
(function () {
  var allOk = true;
  var detail = [];
  function windowSpread(t, cx, half) {
    var lo = Infinity, hi = -Infinity;
    for (var dx = -half; dx <= half; dx++) {
      var y = t.groundY(cx + dx);
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    }
    return hi - lo;
  }
  var SPOTS = [300, 980];
  for (var i = 0; i < THEMES.length; i++) {
    var raw = withSeed(20260501, function () { return AG.Terrain.generate(null, THEMES[i]); });
    var flat = withSeed(20260501, function () { return AG.Terrain.generate(SPOTS, THEMES[i]); });
    /* 形状一致（同种子同主题）：未压平区域逐列相同 */
    for (var x = 0; x < raw.heights.length; x++) {
      var nearSpot = false;
      for (var s2 = 0; s2 < SPOTS.length; s2++) {
        if (Math.abs((x - 100) - SPOTS[s2]) <= 48) nearSpot = true;
      }
      if (!nearSpot && raw.heights[x] !== flat.heights[x]) {
        allOk = false; detail.push(THEMES[i].id + ':落点邻域外被改动@' + (x - 100));
        break;
      }
    }
    for (var s3 = 0; s3 < SPOTS.length; s3++) {
      var spRaw = windowSpread(raw, SPOTS[s3], 12);
      var spFlat = windowSpread(flat, SPOTS[s3], 12);
      /* 同形状对照：压平后窗口起伏严格不大于 raw，且显著收窄（≤0.5×+2px） */
      if (!(spFlat <= spRaw + 1e-9 && spFlat <= spRaw * 0.5 + 2)) {
        allOk = false;
        detail.push(THEMES[i].id + '@' + SPOTS[s3] + ':raw=' + spRaw.toFixed(1) + ' flat=' + spFlat.toFixed(1));
      }
    }
  }
  check('F1 确定性压平锚：变化列仅在落点 ±48px 内，落点窗口起伏 ≤ raw×0.5+2px（逐主题同种子对照）'
    + (detail.length ? '（违例：' + detail.join('，') + '）' : ''), allOk);
})();

/* —— S 组：每局随机选主题 —— */
(function () {
  var seen = {};
  for (var i = 0; i < 60; i++) {
    var th = AG.Terrain.randomTheme();
    var inPool = false;
    for (var j = 0; j < THEMES.length; j++) if (th === THEMES[j]) inPool = true;
    if (!inPool) { check('S1 randomTheme 返回池内主题', false); return; }
    seen[th.id] = 1;
  }
  var ids = Object.keys(seen).length;
  /* 判据 ids===3（全池覆盖）：结构性漏掉恰好一个主题的回归（如
   * THEMES[Math.floor(Math.random()*(THEMES.length-1))] 的 off-by-one）在
   * ids>=2 的松判据下全绿（锚一半/判据过松形态）；60 次采样下单主题漏采
   * 概率 (2/3)^60 ≈ 2.4e-11，收紧无假红代价。 */
  check('S1 randomTheme 60 次采样全部落在主题池且覆盖全池 ' + ids + '/3 主题', ids === 3);

  var themeSeen = false;
  for (var k = 0; k < 20; k++) {
    AG.Game.startGame(false);
    var g = AG.Game.game;
    var inPool = false;
    for (var j2 = 0; j2 < THEMES.length; j2++) if (g.terrain.theme === THEMES[j2]) inPool = true;
    if (inPool && g.themeName === g.terrain.theme.id) { themeSeen = true; break; }
  }
  check('S2 pve 开局 terrain.theme 来自主题池且 themeName 观测面一致', themeSeen);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
