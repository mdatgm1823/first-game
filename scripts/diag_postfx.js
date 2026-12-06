/* 辉光强调面的机械锚（开发工具，node 运行，无 DOM 依赖，记录型效果场断言）：
 * stub canvas/document（主画布 ctx 记录合成操作序列与 drawImage/fillRect 计数），
 * 加载全部产品模块，断言：
 *   P 组（强调面在位——AC3）：
 *     P1 headless 单帧渲染零异常：menu / play / gameover 三态各渲染一帧
 *        （无多帧依赖，单帧内完成全部 pass）；
 *     P2 光晕盘 lighter 在场：play 帧构造在飞弹丸后渲染出现 'lighter'
 *        合成操作（artillery-9-s1 常驻 bloom 链退役——「强调/能量感」
 *        职责迁移到手绘径向光晕盘〔radial-gradient 圆盘 + lighter 合成，
 *        零缓冲零读回零缩放〕的合成记录面；menu 帧无事件强调元素——
 *        常驻提亮退役后 menu 帧零 lighter 是新常态，一并锚定防常驻回退）；
 *     P3 主画布叠层在位：play 帧 drawImage（世界缓存+vignette）≥2、
 *        fillRect（氛围雾/顶栏）≥1；gameover 帧 drawImage ≥2；
 *     P4 缓冲复用：首帧惰性建缓存（天空/vignette/地形）后，连续两帧
 *        零新建大画布。
 *   G 组（强调元素发光参数——AC3）：glowAlpha 纯函数分层语义保留
 *     （artillery-9-s1 POSTFX.tierGlow/weaponGlow 表保留、消费面迁移为
 *     光晕盘参数——逐字绿迁移）：
 *     G1 glowAlpha 随命中等级机械分层：kill > direct > near > graze > 静态基线；
 *     G2 glowAlpha 随在飞弹种可区分：重锤弹在飞 > 标准弹在飞 > 静态基线；
 *     G3 glowAlpha 纯函数可复现（同参数多次调用全等）。
 *   V 组（vignette / 氛围雾令牌在位）：POSTFX 参数面（值机械锚定；
 *     〔artillery-9-s1〕glowScale 随辉光链退役删除——子句移除，
 *     tierGlow/weaponGlow 分层表保留由 S4/glowAlpha G 组承载）。
 * 用法: node scripts/diag_postfx.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var bigCanvasCount = 0;

/* 主画布 ctx：记录型（composite 序列 + drawImage/fillRect 计数） */
var mainStats = { composite: [], drawImage: 0, fillRect: 0 };
var mainCtx = new Proxy({}, {
  get: function (t, k) {
    if (k === '__stats') return mainStats;
    if (k === 'drawImage') {
      return function () { mainStats.drawImage++; };
    }
    if (k === 'fillRect') {
      return function () { mainStats.fillRect++; };
    }
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
      return function () { return { addColorStop: function () {} }; };
    }
    if (k === 'canvas') return { width: 1280, height: 800 };
    return function () {};
  },
  set: function (t, k, v) {
    if (k === 'globalCompositeOperation') mainStats.composite.push(v);
    return true;
  }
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
      getContext: function () { return mainCtx; },
      addEventListener: function () {},
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 800 }; }
    };
  },
  createElement: function (tag) {
    var c = { width: 0, height: 0, getContext: function () { return mainCtx; } };
    if (String(tag).toLowerCase() === 'canvas') {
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
function resetStats() {
  mainStats.composite.length = 0;
  mainStats.drawImage = 0;
  mainStats.fillRect = 0;
}

var renderErr = null;
function safeRender(g, tag) {
  try {
    AG.View.render(g, mainCtx);
  } catch (e) {
    renderErr = renderErr || (tag + ': ' + e.message);
  }
}

/* —— P 组：强调面在位（三态单帧 + 记录面 + 缓存复用） —— */
var playComp = null;
(function () {
  var g = AG.Game.game;
  if (g.state !== 'menu') g.toMenu();
  /* 钉草地主题（输出确定性——随机主题面下雪原极光幕 drawAurora 的
   * lighter 合成会使「menu 帧零 lighter」判据假红：极光是天空动态层的
   * 合法 lighter 面、非事件强调面——判据对象是后者） */
  g.worldThemeId = 'grassland';
  g.menuTerrain = AG.Terrain.generate(null, AG.Terrain.THEMES[0]);
  for (var i = 0; i < 3; i++) capturedTick(1 / 60);

  resetStats();
  safeRender(g, 'menu');
  var m = { comp: mainStats.composite.slice(), di: mainStats.drawImage, fr: mainStats.fillRect };

  AG.Game.startGame(false);
  for (var p = 0; p < 3; p++) capturedTick(1 / 60);
  /* 锚侧构造在飞弹丸（光晕盘的事件强调面载体——heavy 弹 weaponGlow=0.90
   * 最强档；记录面断言渲染路径真实消费 glowAlpha + lighter 合成） */
  g.projectiles.push({
    x: 400, y: 300, vx: 0, vy: 0, trail: [{ x: 396, y: 300 }],
    ownerIdx: 0, sub: false,
    weapon: { id: 'heavy', coreColor: 'rgb(255, 180, 90)', trailColor: 'rgba(255, 180, 90, ',
      radius: 5, blast: 56, dmg: 60, speedMul: 0.8, windMul: 0.4 }
  });
  resetStats();
  safeRender(g, 'play');
  var s = { comp: mainStats.composite.slice(), di: mainStats.drawImage, fr: mainStats.fillRect };
  playComp = s;

  g.projectiles.length = 0;
  g.overTimer = 0.001;
  for (var w = 0; w < 3; w++) capturedTick(1 / 60);
  resetStats();
  safeRender(g, 'gameover');
  var s3 = { di: mainStats.drawImage, fr: mainStats.fillRect };

  check('P1 headless 单帧渲染零异常：menu/play/gameover 三态各一帧'
    + (renderErr ? '（异常：' + renderErr + '）' : ''), renderErr === null);
  check('P2 光晕盘 lighter 在场（弹体径向光晕盘合成的记录面）：play 帧（含在飞弹丸）'
    + 'lighter@' + s.comp.indexOf('lighter') + ' ≥0、menu 帧零 lighter@' + m.comp.indexOf('lighter')
    + '（==-1——常驻 bloom 提亮退役，无事件强调元素帧零 lighter 防常驻回退）',
    s.comp.indexOf('lighter') >= 0 && m.comp.indexOf('lighter') < 0);
  check('P3 主画布叠层在位：play 帧 drawImage（世界缓存+vignette）=' + s.di + ' ≥2、fillRect（雾/顶栏）=' + s.fr
    + ' ≥1、gameover 帧 drawImage=' + s3.di + ' ≥2',
    s.di >= 2 && s.fr >= 1 && s3.di >= 2);

  /* P4 缓存复用：此后连续两帧零新建大画布 */
  var c0 = bigCanvasCount;
  safeRender(g, 'reuse1');
  safeRender(g, 'reuse2');
  check('P4 连续两帧零新建大画布（天空/地形/vignette 缓存复用，基线 ' + c0 + ' → 终 ' + bigCanvasCount + '）',
    renderErr === null && bigCanvasCount === c0);
})();

/* —— G 组：强调元素发光参数分层（glowAlpha 分层语义保留——逐字绿迁移） —— */
(function () {
  function ga(level, weaponId) {
    var fake = {
      juice: { lastLevel: level },
      projectiles: weaponId ? [{ weapon: { id: weaponId } }] : []
    };
    return AG.View.glowAlpha(fake);
  }
  var base = ga(null, null);
  var g1ok = ga('kill') > ga('direct') && ga('direct') > ga('near')
    && ga('near') > ga('graze') && ga('graze') > base;
  check('G1 glowAlpha 随命中等级分层：kill=' + ga('kill').toFixed(2) + ' > direct=' + ga('direct').toFixed(2)
    + ' > near=' + ga('near').toFixed(2) + ' > graze=' + ga('graze').toFixed(2) + ' > 基线=' + base.toFixed(2), g1ok);

  var heavy = ga(null, 'heavy');
  var std = ga(null, 'standard');
  var g2ok = heavy > std && std > base;
  check('G2 glowAlpha 随在飞弹种可区分：heavy=' + heavy.toFixed(2) + ' > standard=' + std.toFixed(2)
    + ' > 基线=' + base.toFixed(2), g2ok);

  var a1 = ga('kill', 'heavy'), a2 = ga('kill', 'heavy');
  check('G3 glowAlpha 纯函数可复现（同参数全等）', a1 === a2);
})();

/* —— V 组：vignette / 氛围雾令牌在位 —— */
(function () {
  var P = AG.Tokens.POSTFX;
  var vOk = typeof P.vignetteOuter === 'string' && P.vignetteOuter.indexOf('rgba') === 0
    && P.fogTopFrac > 0.3 && P.fogTopFrac < 0.9 && P.glowBase > 0;
  var themesHaveFog = AG.Tokens.WORLD_THEMES.every(function (t) {
    return typeof t.fog.bottom === 'string' && t.fog.bottom.indexOf('rgba') === 0;
  });
  /* tierGlow/weaponGlow 表保留（artillery-9-s1 令牌表面——光晕盘消费面） */
  var tables = P.tierGlow && P.tierGlow.kill > P.tierGlow.direct
    && P.weaponGlow && P.weaponGlow.heavy > P.weaponGlow.standard;
  check('V vignette/氛围雾令牌在位：vignetteOuter=' + P.vignetteOuter + '、fogTopFrac=' + P.fogTopFrac
    + '、全主题 fog.bottom 在位、tierGlow/weaponGlow 分层表保留（' + !!tables + '）',
    vOk && themesHaveFog && tables);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
