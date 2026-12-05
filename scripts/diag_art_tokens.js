/* 设计令牌系统「暮光战线 TWILIGHT FRONT」与氛围引擎的机械锚
 * （开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document（记录型：createElement 大画布计数 + ctx 渐变面），
 * 加载全部产品模块，断言：
 *   T 组（令牌表盘点——AC1）：
 *     T1 世界主题 ≥3 套、id/name 唯一，且与地形主题池 id 一一联动
 *        （AG.Terrain.THEMES 每个 id 都有世界主题，反之亦然）；
 *     T2 任意两套机械互异：sky.stops 序列 / ridges 层色序列 / ridges 速度因子
 *        序列 / 氛围粒子种类 / 天体 kind / UI accent 两两全不等；
 *     T3 文字亮度层级 ≥3 级：每套 textHi > textMid > textLo（Rec.709 亮度，
 *        相邻差 ≥0.04）；UI 强调色 accent 与 accentGlow 在位；
 *     T4 POSTFX 令牌：tierGlow 严格递增（kill>direct>near>graze≥none）、
 *        weaponGlow 五弹种两两互异、vignetteOuter 与雾参数在位。
 *   K 组（世界主题与地形主题同源联动——AC1）：
 *     K1 pve 开局 20 次（random 档）：worldThemeId === themeName ===
 *        terrain.theme.id（同一次选择喂两侧 = 同步随机）；
 *     K2 固定偏好联动：偏好 snow / desert 开局后世界主题与地形同 id；
 *     K3 菜单联动：toMenu 在固定偏好下菜单世界主题与地形剪影同 id。
 *   M 组（氛围引擎——AC2）：
 *     M1 三种氛围粒子漂移速度互异（同 wind 下 vx 两两不等）；
 *     M2 漂移随风力调制：三种类 atmosVel(+8).vx > atmosVel(-8).vx（方向/幅值
 *        随风力单调）且 atmosPos 实际位置随风力变化；
 *     M3 粒子位置可复现：同 seed 同参数多次调用位置全等（无状态纯函数）。
 *   R 组（三层视差——AC2）：
 *     R1 每套世界主题 ridges ≥3 层且速度因子两两不等；
 *     R2 同镜头偏移下三层位移量（ridgeOffset）两两不等；
 *     R3 ridgeY 随 camX 平移（camX≠0 时与 camX=0 的轮廓不同）。
 *   S 组（天空缓存复用——AC2）：
 *     S1 菜单态真实渲染两帧：第二帧零新建大画布（缓存复用，不逐帧新建）；
 *     S2 渲染全程零异常（menu 两帧 + 转场遮罩活跃一帧）。
 *   SD 组（天空动态层时间动态——goal「天空动态层」防回退锚）：
 *     SD1 星闪烁随时间呼吸（固定相位扫描非常数、值域 0.4..1.0）；
 *     SD2 云漂移随时间右移（同云 t=0→20s 位移 >0）且随风力调制
 *         （同时刻 wind=0 vs 12 位置可区分）；
 *     SD3 极光波动相位推进（固定 x 随时间符号穿越——把波动冻结为静态
 *         轮廓则符号恒定被抓捕；同时包络扫描非常数）。
 * 用法: node scripts/diag_art_tokens.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

/* 记录型 stub：createElement 大画布计数（缓存复用锚）+ ctx 渐变面 */
var bigCanvasCount = 0;
var ctxStub = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
      return function () { return { addColorStop: function () {} }; };
    }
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
      getContext: function () { return ctxStub; },
      addEventListener: function () {},
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 800 }; }
    };
  },
  createElement: function (tag) {
    var c = { width: 0, height: 0, getContext: function () { return ctxStub; } };
    if (String(tag).toLowerCase() === 'canvas') { /* 计数延迟到设宽时判（≥100 视为大画布） */
      var isBig = false;
      Object.defineProperty(c, 'width', {
        get: function () { return c._w || 0; },
        set: function (v) { c._w = v; if (v >= 100 && !isBig) { isBig = true; bigCanvasCount++; } }
      });
    }
    return c;
  }
};

['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}
function luma(hex) {
  var p = parseInt(hex.slice(1), 16);
  return (0.2126 * ((p >> 16) & 255) + 0.7152 * ((p >> 8) & 255) + 0.0722 * (p & 255)) / 255;
}
function jseq(arr) { return JSON.stringify(arr); }

var WT = AG.Tokens.WORLD_THEMES;
var TT = AG.Terrain.THEMES;

/* —— T 组：令牌表盘点 —— */
(function () {
  check('T1 世界主题 ≥3（实际 ' + WT.length + '）、id/name 唯一，且与地形主题池 id 一一联动',
    (function () {
      if (WT.length < 3) return false;
      var ids = {}, names = {};
      for (var i = 0; i < WT.length; i++) {
        if (ids[WT[i].id] || names[WT[i].name]) return false;
        ids[WT[i].id] = 1;
        names[WT[i].name] = 1;
      }
      /* 一一联动：地形池每个 id 有世界主题，世界主题每个 id 有地形主题 */
      for (var a = 0; a < TT.length; a++) {
        if (!ids[TT[a].id]) return false;
        if (AG.Tokens.forTheme(TT[a].id).id !== TT[a].id) return false;
      }
      if (WT.length !== TT.length) return false;
      for (var b = 0; b < WT.length; b++) {
        var found = false;
        for (var c = 0; c < TT.length; c++) if (TT[c].id === WT[b].id) found = true;
        if (!found) return false;
      }
      return true;
    })());

  var pairwise = true;
  var detail = [];
  function diffAt(a, b, why) { pairwise = false; detail.push(a.id + '/' + b.id + ':' + why); }
  for (var i = 0; i < WT.length; i++) {
    for (var k = i + 1; k < WT.length; k++) {
      var a = WT[i], b = WT[k];
      if (jseq(a.sky.stops) === jseq(b.sky.stops)) diffAt(a, b, 'sky.stops相同');
      if (jseq(a.ridges.map(function (r) { return r.color; })) === jseq(b.ridges.map(function (r) { return r.color; }))) diffAt(a, b, 'ridge层色相同');
      if (jseq(a.ridges.map(function (r) { return r.factor; })) === jseq(b.ridges.map(function (r) { return r.factor; }))) diffAt(a, b, 'ridge因子相同');
      if (a.particles.kind === b.particles.kind) diffAt(a, b, '粒子种类相同');
      /* 天体主题化互异：kind+位置+大小+光晕色+咬口 参数序列两两不等
       * （暮色月与冻原月同为 moon 但参数机械可区分） */
      if (jseq([a.celestial.kind, a.celestial.x, a.celestial.y, a.celestial.r, a.celestial.haloColor, !!a.celestial.bite])
        === jseq([b.celestial.kind, b.celestial.x, b.celestial.y, b.celestial.r, b.celestial.haloColor, !!b.celestial.bite])) {
        diffAt(a, b, '天体参数相同');
      }
      if (a.ui.accent === b.ui.accent) diffAt(a, b, 'accent相同');
    }
  }
  check('T2 任意两套世界主题机械互异：sky stops / ridge 层色 / ridge 因子 / 粒子种类 / 天体 kind / accent 两两全不等'
    + (detail.length ? '（违例：' + detail.join('，') + '）' : ''), pairwise);

  var textOk = true;
  var td = [];
  for (var w = 0; w < WT.length; w++) {
    var ui = WT[w].ui;
    var hi = luma(ui.textHi), mid = luma(ui.textMid), lo = luma(ui.textLo);
    if (!(hi > mid && mid > lo && hi - mid >= 0.04 && mid - lo >= 0.04)) {
      textOk = false;
      td.push(WT[w].id + ':hi=' + hi.toFixed(2) + ' mid=' + mid.toFixed(2) + ' lo=' + lo.toFixed(2));
    }
  }
  check('T3 文字亮度层级 ≥3 级（每套 textHi>textMid>textLo，相邻差 ≥0.04）'
    + (td.length ? '（违例：' + td.join('，') + '）' : ''), textOk);

  var P = AG.Tokens.POSTFX;
  var tg = P.tierGlow;
  var tierOk = tg.kill > tg.direct && tg.direct > tg.near && tg.near > tg.graze && tg.graze >= tg.none;
  var wg = P.weaponGlow;
  var wvals = Object.keys(wg).map(function (kk2) { return wg[kk2]; });
  /* i2 池扩展：weaponGlow 覆盖全部弹种 id（与 LIST 对齐）且值两两互异——
   * 新弹种尾迹/弹体同进辉光管线（覆盖缺失即在此变红） */
  var wCoversAll = AG.Weapons.LIST.every(function (w) { return wg[w.id] !== undefined; });
  var wUnique = wvals.length === AG.Weapons.count() && new Set(wvals).size === AG.Weapons.count();
  check('T4 POSTFX 令牌：tierGlow 严格递增（kill=' + tg.kill + '>direct=' + tg.direct + '>near=' + tg.near + '>graze=' + tg.graze
    + '）、weaponGlow 覆盖全部 ' + AG.Weapons.count() + ' 弹种且互异、vignette/雾参数在位',
    tierOk && wUnique && wCoversAll && typeof P.vignetteOuter === 'string' && P.vignetteOuter.length > 0 && P.fogTopFrac > 0 && P.fogTopFrac < 1);
})();

/* —— K 组：世界主题与地形主题同源联动 —— */
(function () {
  var syncOk = true;
  for (var i = 0; i < 20; i++) {
    AG.Game.startGame(false);
    var g = AG.Game.game;
    if (!(g.worldThemeId === g.themeName && g.themeName === g.terrain.theme.id
      && AG.Tokens.forTheme(g.worldThemeId).id === g.worldThemeId)) {
      syncOk = false;
      break;
    }
  }
  check('K1 pve 开局 20 次（random 档）：worldThemeId === themeName === terrain.theme.id（同源同步随机）', syncOk);

  var prefOk = true;
  ['snow', 'desert', 'grassland'].forEach(function (pref) {
    AG.Game.game.settingsView.theme = pref;
    AG.Game.startGame(false);
    var g2 = AG.Game.game;
    if (!(g2.worldThemeId === pref && g2.themeName === pref && g2.terrain.theme.id === pref
      && AG.Tokens.forTheme(pref).name.length > 0)) prefOk = false;
  });
  AG.Game.game.settingsView.theme = 'random';
  check('K2 固定偏好联动：偏好 snow/desert/grassland 开局后世界主题与地形同 id', prefOk);

  var menuOk = true;
  AG.Game.game.settingsView.theme = 'snow';
  AG.Game.game.toMenu();
  var gm = AG.Game.game;
  if (!(gm.state === 'menu' && gm.worldThemeId === 'snow'
    && gm.menuTerrain && gm.menuTerrain.theme && gm.menuTerrain.theme.id === 'snow')) menuOk = false;
  AG.Game.game.settingsView.theme = 'random';
  check('K3 菜单联动：固定偏好下 toMenu 后菜单世界主题与地形剪影同 id（snow）', menuOk);
})();

/* —— M 组：氛围粒子（无状态纯函数） —— */
(function () {
  var kinds = ['firefly', 'sand', 'snow'];
  var v0 = kinds.map(function (k) { return AG.View.atmosVel(k, 3).vx; });
  var velDistinct = new Set(v0).size === 3;
  var windOk = kinds.every(function (k) {
    return AG.View.atmosVel(k, 8).vx > AG.View.atmosVel(k, -8).vx;
  });
  check('M1/M2 三种粒子漂移速度互异（vx@wind3=' + v0.map(function (v) { return v.toFixed(1); }).join('/')
    + '）且随风力单调调制（+8 > -8 全种类）', velDistinct && windOk);

  var posOk = true;
  var seed = { x: 400, y: 300, p: 1.1, f: 0.5 };
  kinds.forEach(function (k) {
    var pa = AG.View.atmosPos(k, seed, 10, 8);
    var pb = AG.View.atmosPos(k, seed, 10, -8);
    if (Math.abs(pa.x - pb.x) < 1 && Math.abs(pa.y - pb.y) < 1) posOk = false;
  });
  check('M2b atmosPos 实际位置随风力变化（wind ±8 同 seed 同时刻位置可区分，全种类）', posOk);

  var repOk = kinds.every(function (k) {
    var a = AG.View.atmosPos(k, seed, 7.3, 2);
    var b = AG.View.atmosPos(k, seed, 7.3, 2);
    return a.x === b.x && a.y === b.y && a.a === b.a;
  });
  check('M3 粒子位置可复现：同 seed 同参数多次调用全等（无状态纯函数）', repOk);
})();

/* —— R 组：三层视差 —— */
(function () {
  var ok = true;
  var detail = [];
  WT.forEach(function (th) {
    if (th.ridges.length < 3) { ok = false; detail.push(th.id + ':层数<3'); return; }
    var fs2 = th.ridges.map(function (r) { return r.factor; });
    if (new Set(fs2).size !== fs2.length) { ok = false; detail.push(th.id + ':因子相同'); return; }
    /* 同偏移下三层位移量两两不等 */
    var offs = fs2.map(function (f) { return AG.View.ridgeOffset(f, 50); });
    if (new Set(offs.map(function (o) { return o.toFixed(6); })).size !== 3) {
      ok = false;
      detail.push(th.id + ':位移量相同');
      return;
    }
    /* ridgeY 随 camX 平移 */
    var moved = th.ridges.some(function (r, l) {
      return AG.View.ridgeY(th, l, 640, 0) !== AG.View.ridgeY(th, l, 640, 50);
    });
    if (!moved) { ok = false; detail.push(th.id + ':ridgeY未随camX平移'); }
  });
  check('R1/R2/R3 每套主题 ridges ≥3 层、因子两两不等、同偏移三层位移两两不等、轮廓随 camX 平移'
    + (detail.length ? '（违例：' + detail.join('，') + '）' : ''), ok);
})();

/* —— SD 组：天空动态层时间动态（星闪烁 / 云漂移 / 极光波动，公开纯函数面） —— */
(function () {
  /* SD1 星闪烁：固定相位随时间呼吸——扫描值非常数且全部落在 0.4..1.0 */
  var twVals = [];
  var twRangeOk = true;
  for (var t = 0; t <= 10; t += 0.5) {
    var v = AG.View.starTwinkle(t, 1.3);
    twVals.push(v);
    if (v < 0.4 - 1e-9 || v > 1 + 1e-9) twRangeOk = false;
  }
  var twAlive = new Set(twVals.map(function (v) { return v.toFixed(4); })).size >= 3;
  check('SD1 星闪烁随时间呼吸：扫描 21 点非常数（互异值 ' + twVals.map(function (v) { return v.toFixed(2); }).slice(0, 4).join('/') + '… 共 '
    + new Set(twVals.map(function (v) { return v.toFixed(4); })).size + ' 个）、值域 0.4..1.0', twAlive && twRangeOk);

  /* SD2 云漂移：同云随时间右移 + 风力调制（CLOUDS[1] 起点 560，20s 内不绕回） */
  var cl = AG.View.cloudX; /* 命名短引用 */
  var x0 = cl({ x: 560, spd: 8 }, 0, 4);
  var x20 = cl({ x: 560, spd: 8 }, 20, 4);
  var driftMoved = x20 > x0 && (x20 - x0) > 100;
  var w0 = cl({ x: 560, spd: 8 }, 5, 0);
  var w12 = cl({ x: 560, spd: 8 }, 5, 12);
  var windMod = w12 - w0 > 10; /* drift 差 19.2 × 5s × 0.3 = 28.8px */
  check('SD2 云漂移随时间右移（t=0→20s 位移 ' + (x20 - x0).toFixed(1) + 'px >100）且随风调制（wind 0→12 同时刻偏移差 '
    + (w12 - w0).toFixed(1) + 'px >10）', driftMoved && windMod);

  /* SD3 极光波动：相位推进项使固定 x 的 wob 随时间跨零（符号穿越）；
   * 若把波动冻结为静态轮廓（去掉时间相位项）则固定 x 符号恒定 → 被抓捕。 */
  var au = { amp: 56 };
  var crossOk = true;
  var aliveOk = true;
  [0, 128, 320, 640].forEach(function (x) {
    var sawPos = false, sawNeg = false, first = null, allEq = true;
    for (var tt = 0; tt <= 60; tt += 0.25) {
      var wob = AG.View.auroraWob(au, 1, x, tt);
      if (wob > 0.5) sawPos = true;
      if (wob < -0.5) sawNeg = true;
      if (first === null) first = wob;
      else if (Math.abs(wob - first) > 1e-9) allEq = false;
    }
    if (!sawPos || !sawNeg) crossOk = false;
    if (allEq) aliveOk = false;
  });
  check('SD3 极光波动相位推进：固定 x 采样 4 点全部随时间跨零摆动（正/负皆现）且非常数', crossOk && aliveOk);
})();

/* —— S 组：天空缓存复用 + 渲染零异常（真实渲染路径） —— */
(function () {
  var g = AG.Game.game;
  if (g.state !== 'menu') g.toMenu();
  for (var i = 0; i < 3; i++) capturedTick(1 / 60);

  var boom = null;
  try {
    var c0 = bigCanvasCount;
    AG.View.render(g, ctxStub);          /* 首帧：惰性建天空缓存 + 管线缓冲 */
    var c1 = bigCanvasCount;
    AG.View.render(g, ctxStub);          /* 第二帧：缓存复用 */
    AG.View.render(g, ctxStub);          /* 第三帧：缓存复用 */
    check('S1 连续帧渲染零新建大画布：首帧新建 ' + (c1 - c0) + ' 张（天空+管线缓冲），第二/三帧新建 0',
      c1 - c0 > 0 && bigCanvasCount === c1);
    /* 转场活跃帧渲染（遮罩路径）零异常 */
    g.beginTransition('wipe');
    AG.View.render(g, ctxStub);
    check('S2 渲染全程零异常（menu 两帧 + 转场遮罩活跃帧）', boom === null);
  } catch (e) {
    boom = e;
    check('S1/S2 渲染零异常（异常：' + e.message + '）', false);
  }
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
