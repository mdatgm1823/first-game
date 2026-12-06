/* 像素世界层机械锚（开发工具，node 运行，无 DOM 依赖，记录型+数据型 stub）：
 * stub canvas/document——宽 320（=1280/PIXEL.scale）的离屏 canvas 路由到
 * 「数据型像素 ctx」（维护虚拟像素缓冲：getImageData/putImageData 真数据
 * 路径 + fillText/transform/drawImage 记录面），主画布路由到记录型 ctx
 * （oplog 时序记录 smooth/drawImage/fillText/fillRect），加载全部产品模块，
 * 断言：
 *   P 组（像素管线在位——AC1/AC3）：
 *     P1 PIXEL 令牌组盘点：scale 整数 ≥2 且 W/H 整除（整数倍 blit 无半像素
 *        错位）、paletteSize ≥ 主题种子数、worldLayer/uiLayer/outline 规则在位；
 *     P2 低清缓冲尺寸：渲染后像素 canvas 实宽高 == W/scale × H/scale；
 *     P3 整数放大 blit：oplog 时序 imageSmoothingEnabled=false 先于
 *        pixelBuf→主画布 9 参 drawImage，且目标/源尺寸比 == scale（整数倍）；
 *     P4 世界/界面分层归属：play 帧像素 ctx 零 fillText（文字不进低清层）
 *        且世界元素绘制面在像素 ctx 发生（drawImage/fillRect/arc 计数>0）、
 *        HUD 文字 fillText 在主 ctx（界面层）发生；
 *     P5 镜头变换作用于像素层：布置 camera.zoom=1.1 后像素 ctx 的 scale
 *        调用较缺省帧恰多一次（值 1.1）、translate 序列出现（镜头三窗与
 *        shake 同通道作用于像素层）；缺省帧除 1/scale 基础缩放外零相机变换；
 *        界面 pass 主 ctx 同帧对位：zoom 帧恰一组 translate/scale/translate
 *        （现场 HUD 与像素层同一 cameraParams 应用——P5b gameover 贴签帧
 *        第二调用点同锚）；
 *     P6 渲染解耦逻辑锚（缺省模式行为不变）：全程不调 render、只泵固定
 *        步长 tick → 世界逻辑时钟照常推进、AI 回合照常出膛弹丸（逻辑行为
 *        与渲染完全解耦——像素层不触碰逻辑面）。
 *   Q 组（暮光调色板量化面——AC2）：
 *     Q1 paletteOf 确定性：三主题各两次派生 JSON 全等（同主题同色板）；
 *     Q2 色板尺寸 == PIXEL.paletteSize（三主题逐一）；
 *     Q3 三主题色板两两互异；
 *     Q4 主题令牌色量化闭包：sky.stops/ridges/particles/ui 全部种子色经
 *        quantizeRgb 映射到自身（种子在色板中——量化闭包包含令牌色集）；
 *     Q5 quantizeRgb 纯函数：同参数全等 + 等距输入 tie-break 确定一致；
 *     Q6 管线内量化执行（差分锚）：锚侧向虚拟像素缓冲铺非色板测试色 →
 *        真实 render 后全部不透明像素 ∈ 色板 + getImageData/putImageData
 *        渲染路径计数差分 >0（量化调用点在渲染管线内——锚侧零手动
 *        quantizePass 调用，管线断开即红）。
 *   R 组（HUD 现场节奏令牌 + 版本标识盘点——AC8）：
 *     R1 HUD 令牌：hudFadeIn/hudHold/hudFadeOut 在位、>0、fadeIn<hold、
 *        fadeOut<hold、生命周期总窗 ≤ 3s（现场元素不喧宾夺主）；
 *     R2 hudLifecycle 包络：端点（t=0 alpha=0、淡入段末 alpha=1、驻留=1、
 *        淡出段末→0、总窗外 invisible）与单调特征（淡入段单调不减/
 *        淡出段单调不增）；
 *     R3 版本标识：VERSION.semver 语义化格式、series/iteration 在位、
 *        versionLabel() 复合输出、菜单帧主 ctx fillText 消费该值（界面可见
 *        单一事实源面）+ 渲染经 versionLabel() 消费计数 >0（接线面——
 *        字面量硬编码同值无法通过）。
 * 用法: node scripts/diag_pixel_front.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

/* —— 像素 ctx（数据型+记录型）：宽 320 的离屏 canvas 专属 —— */
var pixelStats = { fillText: 0, drawImage: 0, fillRect: 0, arc: 0, transforms: [], getImageData: 0, putImageData: 0 };
var pixelVBuf = null;
function makePixelCtx() {
  pixelStats = { fillText: 0, drawImage: 0, fillRect: 0, arc: 0, transforms: [], getImageData: 0, putImageData: 0 };
  pixelVBuf = new Uint8ClampedArray(320 * 200 * 4);
  return new Proxy({}, {
    get: function (t, k) {
      if (k === '__stats') return pixelStats;
      if (k === 'getImageData') {
        return function (x, y, w, h) { pixelStats.getImageData++; return { data: pixelVBuf, width: w, height: h }; };
      }
      if (k === 'putImageData') return function () { pixelStats.putImageData++; };
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return { addColorStop: function () {} }; };
      }
      if (k === 'canvas') return { width: 320, height: 200 };
      if (k === 'setTransform' || k === 'translate' || k === 'scale') {
        return function () { pixelStats.transforms.push({ n: k, a: Array.prototype.slice.call(arguments) }); };
      }
      return function () {
        if (k === 'fillText' || k === 'strokeText') pixelStats.fillText++;
        else if (k === 'drawImage') pixelStats.drawImage++;
        else if (k === 'fillRect') pixelStats.fillRect++;
        else if (k === 'arc') pixelStats.arc++;
      };
    },
    set: function () { return true; }
  });
}

/* —— 主 ctx（记录型，oplog 时序） —— */
var mainOplog = [];
function makeMainCtx() {
  mainOplog = [];
  return new Proxy({}, {
    get: function (t, k) {
      if (k === '__oplog') return mainOplog;
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return { addColorStop: function () {} }; };
      }
      if (k === 'canvas') return { width: 1280, height: 800 };
      return function () {
        if (k === 'fillText' || k === 'strokeText') mainOplog.push({ op: 'text', v: String(arguments[0]) });
        else if (k === 'fillRect') mainOplog.push({ op: 'fillRect', a: Array.prototype.slice.call(arguments) });
        else if (k === 'drawImage') mainOplog.push({ op: 'drawImage', src: arguments[0], a: Array.prototype.slice.call(arguments) });
        else if (k === 'translate' || k === 'scale' || k === 'setTransform') {
          mainOplog.push({ op: 'transform', n: k, a: Array.prototype.slice.call(arguments) });
        }
      };
    },
    set: function (t, k, v) {
      if (k === 'imageSmoothingEnabled') mainOplog.push({ op: 'smooth', v: v });
      return true;
    }
  });
}

var capturedTick = null;
var pixelCanvasSeen = null;   /* 宽 320 的离屏 canvas 实体（尺寸锚） */
var mainCtx = makeMainCtx();
/* 通用离屏 no-op ctx（非像素缓冲离屏 canvas：sky/glow/vignette/terrain cache） */
var noopCtx = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
      return function () { return { addColorStop: function () {} }; };
    }
    if (k === 'canvas') return { width: 1280, height: 800 };
    return function () {};
  },
  set: function () { return true; }
});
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
    var c = {
      width: 0, height: 0, _ctx: null,
      getContext: function () { return this._ctx || noopCtx; }
    };
    if (String(tag).toLowerCase() === 'canvas') {
      var self = c;
      Object.defineProperty(c, 'width', {
        get: function () { return c._w || 0; },
        set: function (v) {
          c._w = v;
          if (v === 320) { self._ctx = makePixelCtx(); pixelCanvasSeen = self; }
        }
      });
    }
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
function hexToRgb(hex) {
  var p = parseInt(hex.slice(1), 16);
  return [(p >> 16) & 255, (p >> 8) & 255, p & 255];
}
function themeSeeds(th) {
  var out = [];
  var i;
  for (i = 0; i < th.sky.stops.length; i++) out.push(th.sky.stops[i][0]);
  for (i = 0; i < th.ridges.length; i++) out.push(th.ridges[i].color);
  for (i = 0; i < th.particles.colors.length; i++) out.push(th.particles.colors[i]);
  out.push(th.ui.accent, th.ui.accentGlow, th.ui.textHi, th.ui.textMid, th.ui.textLo);
  return out;
}

/* —— P 组：像素管线在位 —— */
(function () {
  var PX = AG.Tokens.PIXEL;
  var scaleOk = PX.scale >= 2 && PX.scale === Math.floor(PX.scale)
    && 1280 % PX.scale === 0 && 800 % PX.scale === 0;
  check('P1 PIXEL 令牌组盘点：scale=' + PX.scale + '（整数 ≥2 且 1280/800 整除）、paletteSize='
    + PX.paletteSize + '、worldLayer=' + PX.worldLayer + ' / uiLayer=' + PX.uiLayer
    + ' / outline=' + PX.outline,
    scaleOk && PX.paletteSize >= 14 && PX.worldLayer === 'pixel'
      && PX.uiLayer === 'screen' && typeof PX.outline === 'string' && PX.outline.length > 0);

  var g = AG.Game.game;
  var renderErr = null;
  try {
    AG.Game.startGame(false);
    for (var i = 0; i < 3; i++) capturedTick(1 / 60);
    AG.View.render(g, mainCtx);
  } catch (e) { renderErr = e; }

  check('P2 低清缓冲尺寸：像素 canvas 实宽高 ' + (pixelCanvasSeen ? pixelCanvasSeen._w + 'x' + pixelCanvasSeen.height : 'n/a')
    + ' == 1280/' + PX.scale + ' × 800/' + PX.scale + '（=320×200）',
    renderErr === null && pixelCanvasSeen !== null
      && pixelCanvasSeen._w === 1280 / PX.scale && pixelCanvasSeen.height === 800 / PX.scale);

  /* P3 整数放大 blit：smooth=false 先于 pixelBuf drawImage，放大倍率==scale */
  var smoothIdx = -1, blitIdx = -1, blitArgs = null;
  for (var o = 0; o < mainOplog.length; o++) {
    var e2 = mainOplog[o];
    if (e2.op === 'smooth' && e2.v === false && smoothIdx < 0) smoothIdx = o;
    if (e2.op === 'drawImage' && e2.src && e2.src === pixelCanvasSeen && blitIdx < 0) {
      blitIdx = o;
      blitArgs = e2.a;
    }
  }
  var ratio = blitArgs ? blitArgs[7] / blitArgs[3] : 0; /* dw/sw（drawImage 9 参形） */
  check('P3 整数放大 blit：oplog 时序 smooth=false@' + smoothIdx + ' 先于 pixelBuf blit@' + blitIdx
    + '、放大倍率 ' + ratio + ' == scale（9 参 320×200 → 1280×800）',
    renderErr === null && smoothIdx >= 0 && blitIdx > smoothIdx
      && blitArgs !== null && blitArgs.length === 9 && ratio === PX.scale);

  var ps = pixelStats;
  var hudTexts = mainOplog.filter(function (x) { return x.op === 'text'; });
  check('P4 世界/界面分层归属：play 帧像素 ctx fillText=0（文字不进低清层）、世界绘制在像素 ctx 发生'
    + '（drawImage=' + ps.drawImage + '>0、arc=' + ps.arc + '>0）、'
    + 'HUD 文字在主 ctx 发生（text 行=' + hudTexts.length + '>0）',
    renderErr === null && ps.fillText === 0 && ps.drawImage > 0
      && ps.arc > 0 && hudTexts.length > 0);

  /* P5 镜头变换作用于像素层（差分捕获单帧记录）：
   * 干净缺省帧（pan 窗清零）除 1/scale 基础缩放外零相机变换；
   * zoom=1.1 + x=20 帧像素 ctx 出现 scale(1.1) 与 translate×2。 */
  /* 布置相机输出值（updateCamera 每帧把窗口包络写入 cam.zoom/x/y，
   * 渲染面只读输出——锚侧直接布置输出=无窗时的缺省合成结果） */
  g.camera.panT = 0;
  g.camera.panDur = 0;
  g.camera.killT = 0;
  g.camera.killDur = 0;
  g.camera.pulseT = 0;
  g.camera.pulseDur = 0;
  g.camera.zoom = 1;
  g.camera.x = 0;
  g.camera.y = 0;
  var markA = pixelStats.transforms.length;
  var markMainA = mainOplog.length;
  try { AG.View.render(g, mainCtx); } catch (e5) { renderErr = renderErr || e5; }
  var clean = pixelStats.transforms.slice(markA);
  var cleanScales = clean.filter(function (x) { return x.n === 'scale'; });
  var cleanTranslates = clean.filter(function (x) { return x.n === 'translate'; });
  /* 主 ctx（界面 pass）同帧差分：干净帧零相机变换（cp 全缺省时
   * applyCameraTransform 不应用——量角器/按钮变换不在此帧出现） */
  var cleanMainT = mainOplog.slice(markMainA).filter(function (x) { return x.op === 'transform'; });
  var markB = pixelStats.transforms.length;
  var markMainB = mainOplog.length;
  g.camera.zoom = 1.1;
  g.camera.x = 20;
  try { AG.View.render(g, mainCtx); } catch (e3) { renderErr = renderErr || e3; }
  g.camera.zoom = 1;
  g.camera.x = 0;
  var zoomed = pixelStats.transforms.slice(markB);
  var hasZoomScale = zoomed.some(function (x) { return x.n === 'scale' && Math.abs(x.a[0] - 1.1) < 1e-9; });
  var zoomTranslates = zoomed.filter(function (x) { return x.n === 'translate'; }).length;
  /* 主 ctx zoom 帧：界面 pass（现场 HUD+坦克贴签）应用同一 cp——恰一组
   * translate(W/2, H*0.58) + scale(1.1,1.1) + translate(-W/2-20, -H*0.58) */
  var zoomedMainT = mainOplog.slice(markMainB).filter(function (x) { return x.op === 'transform'; });
  function hasT(arr, n, approx) {
    for (var i = 0; i < arr.length; i++) {
      if (arr[i].n !== n) continue;
      var ok = true;
      for (var j = 0; j < approx.length; j++) {
        if (Math.abs(arr[i].a[j] - approx[j]) > 1e-9) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }
  var uiPivot = hasT(zoomedMainT, 'translate', [640, 464]);
  var uiScale = hasT(zoomedMainT, 'scale', [1.1, 1.1]);
  var uiBack = hasT(zoomedMainT, 'translate', [-660, -464]);
  check('P5 镜头变换作用于像素层：干净缺省帧仅 1/scale 基础缩放（scale=' + cleanScales.length
    + ' 值 ' + (cleanScales[0] ? cleanScales[0].a[0] : 'n/a') + '、translate=' + cleanTranslates.length
    + '——缺省行为不变）；zoom=1.1 帧 scale(1.1) 在位=' + hasZoomScale + '、translate=' + zoomTranslates
    + '（镜头三窗与 shake 同通道作用于像素层）；界面 pass 主 ctx 同帧对位：干净帧 transform='
    + cleanMainT.length + '（=0）、zoom 帧恰一组 translate(640,464)+scale(1.1,1.1)+translate(-660,-464)'
    + '（组数=' + zoomedMainT.length + '、pivot=' + uiPivot + '、scale=' + uiScale + '、back=' + uiBack
    + '——现场 HUD 与像素层同一 cameraParams 对位）',
    renderErr === null && cleanScales.length === 1 && Math.abs(cleanScales[0].a[0] - 1 / PX.scale) < 1e-9
      && cleanTranslates.length === 0 && hasZoomScale && zoomTranslates === 2
      && cleanMainT.length === 0 && zoomedMainT.length === 3
      && uiPivot && uiScale && uiBack);

  /* P5b gameover 贴签帧：对位函数第二调用点（定格战场贴签随镜头变换与
   * 像素层对位——胜负面板之下的战场不脱轨）。zoom 布置在泵步之后——
   * updateCamera 每逻辑步覆写 cam.zoom/x/y（渲染面只读输出）。 */
  g.overTimer = 0.02;
  capturedTick(1 / 60);
  capturedTick(1 / 60); /* overTimer 归零 → state='gameover' */
  var goOk = g.state === 'gameover';
  g.camera.zoom = 1.1;
  g.camera.x = 20;
  var markMainC = mainOplog.length;
  try { AG.View.render(g, mainCtx); } catch (e7) { renderErr = renderErr || e7; }
  g.camera.zoom = 1;
  g.camera.x = 0;
  var goMainT = mainOplog.slice(markMainC).filter(function (x) { return x.op === 'transform'; });
  check('P5b gameover 贴签帧界面 pass 对位：state=gameover（=' + goOk + '）、主 ctx 出现 scale(1.1,1.1)（='
    + hasT(goMainT, 'scale', [1.1, 1.1]) + '，transform 组数=' + goMainT.length + '——贴签与像素层同变换）',
    renderErr === null && goOk && hasT(goMainT, 'scale', [1.1, 1.1]));

  /* P6 渲染解耦逻辑锚：零 render 只泵 tick——逻辑照常走 */
  AG.Game.startGame(true); /* demo 局：AI 全自动 */
  var timeBefore = g.time;
  var renderCalls = 0;
  var viewRender = AG.View.render;
  AG.View.render = function () { renderCalls++; return viewRender.apply(AG.View, arguments); };
  for (var p6 = 0; p6 < 600; p6++) capturedTick(1 / 60); /* 泵 10s：AI 解算+发射 */
  AG.View.render = viewRender;
  check('P6 渲染解耦逻辑锚：600 逻辑步零 render 调用（=' + renderCalls + '）且世界时钟推进 '
    + timeBefore.toFixed(2) + '→' + g.time.toFixed(2) + '、AI 回合弹丸出膛累计 shots='
    + (g.stats.shots[0] + g.stats.shots[1]) + '（缺省模式行为不变——像素层不触碰逻辑面）',
    renderCalls === 0 && g.time > timeBefore + 5 && (g.stats.shots[0] + g.stats.shots[1]) > 0);
})();

/* —— Q 组：暮光调色板量化面 —— */
(function () {
  var WT = AG.Tokens.WORLD_THEMES;
  var PX = AG.Tokens.PIXEL;
  var detOk = true, sizeOk = true;
  for (var i = 0; i < WT.length; i++) {
    var p1 = JSON.stringify(AG.Tokens.paletteOf(WT[i]));
    var p2 = JSON.stringify(AG.Tokens.paletteOf(WT[i]));
    if (p1 !== p2) detOk = false;
    if (JSON.parse(p1).length !== PX.paletteSize) sizeOk = false;
  }
  check('Q1/Q2 paletteOf 确定性纯函数：三主题两次派生全等、色板尺寸 == PIXEL.paletteSize='
    + PX.paletteSize, detOk && sizeOk);

  var p0 = JSON.stringify(AG.Tokens.paletteOf(WT[0]));
  var p1s = JSON.stringify(AG.Tokens.paletteOf(WT[1]));
  var p2s = JSON.stringify(AG.Tokens.paletteOf(WT[2]));
  check('Q3 三主题色板两两互异', p0 !== p1s && p0 !== p2s && p1s !== p2s);

  var closureOk = true;
  var cDetail = [];
  for (var w = 0; w < WT.length; w++) {
    var pal = AG.Tokens.paletteOf(WT[w]);
    var seeds = themeSeeds(WT[w]);
    for (var s = 0; s < seeds.length; s++) {
      var rgb = hexToRgb(seeds[s]);
      var q = AG.Tokens.quantizeRgb(rgb[0], rgb[1], rgb[2], pal);
      if (q[0] !== rgb[0] || q[1] !== rgb[1] || q[2] !== rgb[2]) {
        closureOk = false;
        cDetail.push(WT[w].id + ':' + seeds[s]);
      }
    }
  }
  check('Q4 主题令牌色量化闭包：sky.stops/ridges/particles/ui 全部种子色经 quantizeRgb 映射到自身'
    + (cDetail.length ? '（违例：' + cDetail.join('，') + '）' : ''), closureOk);

  var pal = AG.Tokens.paletteOf(WT[0]);
  var q1 = AG.Tokens.quantizeRgb(123, 45, 200, pal);
  var q2 = AG.Tokens.quantizeRgb(123, 45, 200, pal);
  /* 等距输入构造：取色板前两色的中点（到两色距离相等——tie-break 取索引小者，
   * 多次调用必须一致） */
  var cA = pal[0], cB = pal[1];
  var mid = [Math.round((cA[0] + cB[0]) / 2), Math.round((cA[1] + cB[1]) / 2), Math.round((cA[2] + cB[2]) / 2)];
  var t1 = AG.Tokens.quantizeRgb(mid[0], mid[1], mid[2], pal);
  var t2 = AG.Tokens.quantizeRgb(mid[0], mid[1], mid[2], pal);
  check('Q5 quantizeRgb 纯函数：同参数全等、等距 tie-break 输出确定一致（∈色板）',
    JSON.stringify(q1) === JSON.stringify(q2) && JSON.stringify(t1) === JSON.stringify(t2)
      && pal.some(function (c) { return c[0] === t1[0] && c[1] === t1[1] && c[2] === t1[2]; }));

  /* Q6 管线内量化执行（差分锚——渲染管线连接点）：锚侧向虚拟像素缓冲铺
   * 非色板测试色 → 真实 render 一帧 → 缓冲全部不透明像素 ∈ 色板（铺色被
   * 渲染路径内的 quantizePass 改写——量化调用点从管线删除则铺色残留、
   * 本锚红）；getImageData/putImageData 渲染路径计数差分 >0（管线连接点
   * 在位）。锚侧零手动 quantizePass 调用——「锚侧自调验证函数本身」的
   * 幂等掩蔽与管线断开的沉默缺口均封死。 */
  var gq = AG.Game.game;
  AG.Game.startGame(false);
  var th = AG.View.themeOf(gq);
  var palq = AG.View.paletteOf(th);
  AG.View.render(gq, mainCtx); /* 建立像素缓冲（首帧，buffer 早已在位——P 组） */
  var cands = [[250, 250, 250], [10, 200, 60], [200, 30, 90], [255, 140, 0], [80, 80, 200]]
    .filter(function (c) {
      for (var k = 0; k < palq.length; k++) {
        if (palq[k][0] === c[0] && palq[k][1] === c[1] && palq[k][2] === c[2]) return false;
      }
      return true;
    });
  var painted = 0;
  if (cands.length >= 3 && pixelVBuf) {
    for (var col = 0; col < 320; col++) {
      var tc = cands[col % 3];
      for (var row = 0; row < 200; row++) {
        var o = (row * 320 + col) * 4;
        pixelVBuf[o] = tc[0]; pixelVBuf[o + 1] = tc[1]; pixelVBuf[o + 2] = tc[2]; pixelVBuf[o + 3] = 255;
        painted++;
      }
    }
  }
  var gidMark = pixelStats.getImageData;
  var pidMark = pixelStats.putImageData;
  var q6Err = null;
  try { AG.View.render(gq, mainCtx); } catch (e6) { q6Err = e6; }
  var gidDelta = pixelStats.getImageData - gidMark;
  var pidDelta = pixelStats.putImageData - pidMark;
  var nonPal = 0;
  for (var vi = 0; vi < pixelVBuf.length; vi += 4) {
    if (pixelVBuf[vi + 3] === 0) continue;
    var hit = false;
    for (var k2 = 0; k2 < palq.length; k2++) {
      if (palq[k2][0] === pixelVBuf[vi] && palq[k2][1] === pixelVBuf[vi + 1] && palq[k2][2] === pixelVBuf[vi + 2]) { hit = true; break; }
    }
    if (!hit) nonPal++;
  }
  check('Q6 管线内量化执行：锚侧铺非色板测试色 ' + painted + ' 像素（3 色）→ 真实 render 后缓冲'
    + '非色板残留=' + nonPal + '（==0——铺色经渲染管线内 quantizePass 量化）、getImageData 渲染路径'
    + '计数差分=' + gidDelta + '>0、putImageData=' + pidDelta + '>0（量化管线连接点在位）',
    q6Err === null && painted === 320 * 200 && nonPal === 0 && gidDelta > 0 && pidDelta > 0);
})();

/* —— R 组：HUD 现场节奏令牌 + 版本标识盘点 —— */
(function () {
  var H = AG.Tokens.HUD;
  var tokOk = H && H.hudFadeIn > 0 && H.hudHold > 0 && H.hudFadeOut > 0
    && H.hudFadeIn < H.hudHold && H.hudFadeOut < H.hudHold
    && (H.hudFadeIn + H.hudHold + H.hudFadeOut) <= 3;
  check('R1 HUD 现场节奏令牌：hudFadeIn=' + H.hudFadeIn + ' / hudHold=' + H.hudHold
    + ' / hudFadeOut=' + H.hudFadeOut + '（>0、fadeIn<hold、fadeOut<hold、总窗 ≤3s）', tokOk);

  var envOk = true, monoIn = true, monoOut = true;
  if (AG.View.hudLifecycle(-0.01, H).visible) envOk = false;
  if (AG.View.hudLifecycle(0, H).alpha !== 0) envOk = false;
  if (Math.abs(AG.View.hudLifecycle(H.hudFadeIn, H).alpha - 1) > 1e-9) envOk = false;
  if (AG.View.hudLifecycle(H.hudFadeIn + H.hudHold / 2, H).alpha !== 1) envOk = false;
  if (AG.View.hudLifecycle(H.hudFadeIn + H.hudHold + H.hudFadeOut, H).visible) envOk = false;
  var prev = -1;
  for (var t = 0; t <= H.hudFadeIn + 1e-9; t += H.hudFadeIn / 20) {
    var a = AG.View.hudLifecycle(t, H).alpha;
    if (a < prev - 1e-9) monoIn = false;
    prev = a;
  }
  prev = 2;
  var fo0 = H.hudFadeIn + H.hudHold;
  for (var t2 = fo0; t2 <= fo0 + H.hudFadeOut + 1e-9; t2 += H.hudFadeOut / 20) {
    var a2 = AG.View.hudLifecycle(t2, H).alpha;
    if (a2 > prev + 1e-9) monoOut = false;
    prev = a2;
  }
  check('R2 hudLifecycle 包络：端点（t=0→0、淡入末→1、驻留=1、总窗外 invisible）与单调特征'
    + '（淡入段单调不减=' + monoIn + '、淡出段单调不增=' + monoOut + '）', envOk && monoIn && monoOut);

  var V = AG.Tokens.VERSION;
  var label = AG.Tokens.versionLabel();
  /* 消费接线面：包装 tokens.versionLabel 计数——菜单帧渲染必须真实经
   * versionLabel() 消费（view.js 经 var tokens = AG.Tokens 共享同一对象，
   * 包装可观测）；若消费接线被切断改字面量硬编码同值，值断言无法区分而
   * 计数=0、本锚红——「单一事实源接线」与「值面」分离锚定。 */
  var vlCalls = 0;
  var vlOrig = AG.Tokens.versionLabel;
  AG.Tokens.versionLabel = function () { vlCalls++; return vlOrig(); };
  var semverOk = typeof V.semver === 'string' && /^\d+\.\d+\.\d+$/.test(V.semver)
    && typeof V.series === 'string' && V.series.length > 0
    && typeof V.iteration === 'string' && V.iteration.length > 0
    && label === 'v' + V.semver + ' · ' + V.series;
  var consumed = false;
  var g = AG.Game.game;
  g.toMenu();
  try { AG.View.render(g, mainCtx); } catch (e4) { /* 渲染异常在 P 组已守 */ }
  AG.Tokens.versionLabel = vlOrig; /* 还原：计数包装只覆盖本次渲染 */
  for (var o = 0; o < mainOplog.length; o++) {
    if (mainOplog[o].op === 'text' && mainOplog[o].v === label) { consumed = true; break; }
  }
  check('R3 界面可见版本标识：VERSION.semver=' + V.semver + '（语义化格式）、series=' + V.series
    + ' / iteration=' + V.iteration + '、versionLabel()="' + label + '"、菜单帧主 ctx fillText 消费该值'
    + '（=' + consumed + '）、渲染经 versionLabel() 消费计数=' + vlCalls + '>0（单一事实源接线面——'
    + '字面量硬编码无法通过）',
    semverOk && consumed && vlCalls > 0);

  /* R3b 多源防回退+期望值钉面（da 版本纪律承载，结构性锚合法更新显式声
   * 明——原 R3 为格式/自指断言不钉期望值与唯一性，台账 r0-C1 多源形态
   * 断言全绿沉默判例 + p1-r2 C1 格式敏感逃逸判例的双重防线）：
   *   ① 源面唯一性：js/tokens.js 内 /var VERSION = \{/ 恰 1 处（多源
   *      形态——旧值行并存/合并事故——防回退；规范源码形态计数，变体
   *      格式 `var VERSION={` 不计入本计数但被 ③ 生效值读取拦截）；};
   *   ② 生效值读取：node 直接 require 活模块读 VERSION 期望值逐位
   *      （7.3.0/artillery-7/da——var 重声明后者覆盖的 JS 语义下活模块
   *      生效值即最终值；格式变体重声明被 ② 拦截而无论源码形态）；
   *   ③ 变体格式扫描：/var\s+VERSION\s*[={]/ 全文件恰 1 处（含无空格
   *      变体——p1-r2 C1 逃逸向量形态）。 */
  var tokensSrc = fs.readFileSync(path.join(SRC, 'tokens.js'), 'utf8');
  var canonical = (tokensSrc.match(/var VERSION = \{/g) || []).length;
  var anyForm = (tokensSrc.match(/var\s+VERSION\s*[={]/g) || []).length;
  /* 生效值读取：vm 干净沙箱真实执行 tokens.js（var 重声明后者覆盖的 JS
   * 语义下沙箱生效值即最终值——格式变体重声明被真实执行拦截，无论源码
   * 形态；tokens.js 依赖全局 AG 垫片，vm context 提供）。 */
  var vm = require('vm');
  var sbx = { AG: {} };
  vm.createContext(sbx);
  vm.runInContext(tokensSrc, sbx);
  var live = sbx.AG.Tokens;
  var expectOk = live && live.VERSION
    && live.VERSION.semver === '7.3.0'
    && live.VERSION.series === 'artillery-7'
    && live.VERSION.iteration === 'da';
  check('R3b 版本多源防回退+期望值钉面：js/tokens.js 内 var VERSION 规范形恰 1 处（=' + canonical
    + '）、变体格式扫描 var\\s+VERSION 恰 1 处（=' + anyForm + '）、node require 活模块生效值='
    + (live.VERSION ? live.VERSION.semver + '/' + live.VERSION.series + '/' + live.VERSION.iteration : 'n/a')
    + ' == 7.3.0/artillery-7/da（=' + !!expectOk + '）',
    canonical === 1 && anyForm === 1 && !!expectOk);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
