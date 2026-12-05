/* 辉光后期管线的机械锚（开发工具，node 运行，无 DOM 依赖，记录型效果场断言）：
 * stub canvas/document（主画布 ctx 记录合成操作序列与 drawImage/fillRect 计数），
 * 加载全部产品模块，断言：
 *   P 组（管线在位——AC3）：
 *     P1 headless 单帧渲染零异常：menu / play / gameover 三态各渲染一帧
 *        （无多帧依赖，单帧内完成全部 pass）；
 *     P2 bloom additive 在场：menu 与 play 帧均出现 'lighter' 合成操作
 *        （辉光 pass 叠回主场景的记录面）；
 *     P3 主画布 drawImage ≥2（场景缓冲 blit + vignette 叠层）、fillRect ≥1
 *        （氛围雾叠层）——后期叠层在位；
 *     P4 缓冲复用：首帧惰性建管线缓冲后，连续两帧零新建大画布。
 *   G 组（强调元素发光参数——AC3）：
 *     G1 glowAlpha 随命中等级机械分层：kill > direct > near > graze > 静态基线；
 *     G2 glowAlpha 随在飞弹种可区分：重锤弹在飞 > 标准弹在飞 > 静态基线；
 *     G3 glowAlpha 纯函数可复现（同参数多次调用全等）。
 *   V 组（vignette / 氛围雾令牌在位）：POSTFX 参数面（值机械锚定）。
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
/* 离屏缓冲 ctx：记录型（bloomPass 的 'lighter' additive 叠加设在场景缓冲上） */
var offStats = { composite: [] };
var offCtx = new Proxy({}, {
  get: function (t, k) {
    if (k === '__stats') return offStats;
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
      return function () { return { addColorStop: function () {} }; };
    }
    if (k === 'canvas') return { width: 1280, height: 800 };
    return function () {};
  },
  set: function (t, k, v) {
    if (k === 'globalCompositeOperation') offStats.composite.push(v);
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
    var c = { width: 0, height: 0, getContext: function () { return offCtx; } };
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

/* —— P 组：管线在位（三态单帧 + 记录面 + 缓冲复用） —— */
(function () {
  var g = AG.Game.game;
  if (g.state !== 'menu') g.toMenu();
  for (var i = 0; i < 3; i++) capturedTick(1 / 60);

  resetStats();
  offStats.composite.length = 0;
  safeRender(g, 'menu');
  var m = { comp: offStats.composite.slice(), di: mainStats.drawImage, fr: mainStats.fillRect };

  AG.Game.startGame(false);
  for (var p = 0; p < 3; p++) capturedTick(1 / 60);
  resetStats();
  offStats.composite.length = 0;
  safeRender(g, 'play');
  var s = { comp: offStats.composite.slice(), di: mainStats.drawImage, fr: mainStats.fillRect };

  g.overTimer = 0.001;
  for (var w = 0; w < 3; w++) capturedTick(1 / 60);
  resetStats();
  safeRender(g, 'gameover');
  var s3 = { di: mainStats.drawImage, fr: mainStats.fillRect };

  check('P1 headless 单帧渲染零异常：menu/play/gameover 三态各一帧'
    + (renderErr ? '（异常：' + renderErr + '）' : ''), renderErr === null);
  check('P2 bloom additive 在场（辉光 pass 叠回场景缓冲的合成记录）：menu 帧 lighter@' + m.comp.indexOf('lighter')
    + '、play 帧 lighter@' + s.comp.indexOf('lighter'),
    m.comp.indexOf('lighter') >= 0 && s.comp.indexOf('lighter') >= 0);
  check('P3 主画布后期叠层在位：play 帧 drawImage（场景blit+vignette）=' + s.di + ' ≥2、fillRect（氛围雾）=' + s.fr
    + ' ≥1、gameover 帧 drawImage=' + s3.di + ' ≥2',
    s.di >= 2 && s.fr >= 1 && s3.di >= 2);

  /* P4 缓冲复用：此后连续两帧零新建大画布 */
  var c0 = bigCanvasCount;
  safeRender(g, 'reuse1');
  safeRender(g, 'reuse2');
  check('P4 连续两帧零新建大画布（管线缓冲复用，基线 ' + c0 + ' → 终 ' + bigCanvasCount + '）',
    renderErr === null && bigCanvasCount === c0);
})();

/* —— G 组：强调元素发光参数分层 —— */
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
    && P.fogTopFrac > 0.3 && P.fogTopFrac < 0.9 && P.glowScale >= 2 && P.glowBase > 0;
  var themesHaveFog = AG.Tokens.WORLD_THEMES.every(function (t) {
    return typeof t.fog.bottom === 'string' && t.fog.bottom.indexOf('rgba') === 0;
  });
  check('V vignette/氛围雾令牌在位：vignetteOuter=' + P.vignetteOuter + '、fogTopFrac=' + P.fogTopFrac
    + '、全主题 fog.bottom 在位', vOk && themesHaveFog);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
