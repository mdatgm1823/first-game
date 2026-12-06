/* 站位公平机械锚（artillery-10/db；开发工具，node 运行，无 DOM 依赖）：
 * 生成器直接调用面（非 DOM，stub 先例同 diag_terrain_themes.js），
 * 种子化生成 N 局跨主题×多种子，逐局断言 F 系判据（设计档案
 * docs/design/artillery-10-readability-fairness.md §六.2）：
 *   W 组（F-B 表驱动自算面——验收 oracle = 机械式自算本身）：
 *     W1 锚内独立复算底线（单发坑心下沉逐弹按实际作用机制复算：非下钻弹
 *        =blast〔触地引爆、圆心恰在表面〕；下钻弹 =max(blast×0.3,
 *        6+60×fuse+blast)〔入口坑与嵌入引爆坑是两个圆、坑心列下沉=两圆底
 *        最大值——非线性相加〕）与 AG.Terrain.spawnFloorY() 双实现互证；
 *        快照对照（当前 weapons 表→max 86〔bunker〕→底线 641）仅供人读、
 *        非 oracle——weapons 表演化时快照随动失效、以自算为准（p1 第 2 轮
 *        C1 纪律：快照值失真比无锚更危险——首版写死 686 被实测推翻）。
 *     W2 dig 圆几何同构实测：真实生成地形（3 主题×8 列采样）复刻钻地两段式
 *        （game.js:772 入口 dig blast×0.3 + 嵌入下钻 60px/s 后 :541 引爆
 *        dig blast——弹种参数读 AG.Weapons.LIST 不写死）→ 坑心列下沉 ==
 *        机械式复算值（逐列逐主题全等）。
 *     W3 实弹运行时同构（防回退锚定面——第 2 轮 C3 处置）：W1/W2 是锚侧
 *        静态复刻公式、不消费 game.js 实现面——game.js 钻地机制演化（嵌入
 *        下钻速度 :734 / 嵌入起点 :778 / 入口坑比例 :772）时机械式与真实
 *        机制脱钩、锚值失真而全家锚全绿（注入向量全绿沉默判例）。W3 走
 *        真实发射路径：floor 边界平地局 + 贴地钻地弹实弹（firePressed →
 *        固定步长泵帧 → 入口坑 → 嵌入下钻 → 嵌入引爆）→ 实测坑心列下沉
 *        == 机械式复算值（weapons 表演化与 game.js 机制演化双面守卫——
 *        任一面漂移实弹读数即偏离机械式变红）。
 *   A 组（F-A 站位对称）：种子化生成 N 局（3 主题×多种子×多站位组）：
 *        双方站台 surface 高度差 |y0′−y1′| ≤ 4px（lerp 插值收敛残差量级
 *        ——中心列权重 f=1 精确收敛，残差仅浮点 ulp）。
 *   B 组（F-B 底线厚度）：同 N 局 max(y0′,y1′) ≤ 770−⌈1.5×max(单发坑心
 *        下沉)⌉（表驱动机械式——floor 消费锚内独立复算值，与实现面互证）；
 *        B2「修正机会保留」实测背书档：合成 heights 置 floor 边界 → 一发
 *        钻地两段式后坑心列 <770（一发不穿——任何开局站位至少承受两次
 *        有效坑击才可达坠渊线，「一发炸穿剥夺修正机会」形态被排除）；
 *        两发后 ≥770（坠渊是累积博弈结果而非一发事故——可达性保持）。
 *   C 组（F-C 可复现）：同种子两次生成 heights 逐位一致（种子化语义锚）；
 *        缺省无种子路径行为语义不变（Math.random 派生——两次生成逐列
 *        不同〔随机性保持〕且 heights ∈ [300,720] 生成域）。
 *   E 组（F-E 非站位区自由度）：同种子同主题 raw（无压平）vs anchored
 *        （压平+重锚定）——差列集合 ⊆ 站位 ±r0（46）域（≤2×r0 压平带
 *        先例域）；且差列非空（重锚定真实生效——零改动即锚退化负判据）；
 *        域外 heights 逐位一致（同种子下重锚定前形状完全相同——生成器
 *        分布保持）。
 * 用法: node scripts/diag_spawn_fairness.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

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
global.window = global;
global.location = { search: '' };
global.requestAnimationFrame = function () {};
var capturedTick = null; /* W3 实弹档：固定步长时钟手动泵帧（diag_bounce_weapon 先例） */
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
  createElement: function () {
    return { width: 0, height: 0, getContext: function () { return ctxStub; } };
  }
};

/* W3 实弹档消费 game.js（真实局路径）——加载序同 diag_bounce_weapon 先例
 * （rivals 缺位：game.js 全部 AG.Rivals 触点带在位 guard，零台词零扰动） */
['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}

var T = AG.Terrain;
var THEMES = T.THEMES;
var ABYSS_Y = 770;
var R0 = 46; /* 压平/重锚定带半宽（terrain.js 同源常量——F-E 带域判据） */

/* —— 锚内独立复算面（F-B 机械式自算——与实现面 AG.Terrain.spawnFloorY
 *    互证：两份独立实现同式，单份漂移即 W1 红） —— */
function sinkOf(w) {
  if (!w || typeof w.blast !== 'number') return 0;
  if (w.fuse) return Math.max(w.blast * 0.3, 6 + 60 * w.fuse + w.blast);
  return w.blast;
}
function floorOf(list, rule) {
  var m = 0;
  var i, s;
  for (i = 0; i < list.length; i++) { s = sinkOf(list[i]); if (s > m) m = s; }
  for (i = 0; i < rule.length; i++) { s = sinkOf(rule[i]); if (s > m) m = s; }
  return ABYSS_Y - Math.ceil(1.5 * m);
}
var ALL = AG.Weapons.LIST.concat(AG.Weapons.RULE_LIST);
var anchorFloor = floorOf(AG.Weapons.LIST, AG.Weapons.RULE_LIST);
var maxSink = 0;
ALL.forEach(function (w) { var s = sinkOf(w); if (s > maxSink) maxSink = s; });

/* 钻地两段式复刻（game.js:772/:541 同构——参数读 weapons 表不写死） */
function bunkerTwoStage(t, x, fuseW) {
  var s0 = t.groundY(x);
  T.dig(t, x, s0, fuseW.blast * 0.3);            /* 入口坑（触地引爆面） */
  var yDet = s0 + 6 + 60 * fuseW.fuse;           /* 嵌入下钻 60px/s × fuse */
  T.dig(t, x, yDet, fuseW.blast);                /* 嵌入引爆坑 */
  return t.groundY(x) - s0;                       /* 坑心列下沉 */
}

/* 站位组（tankSpots 先例域内：px∈[110,270]、ax∈[1010,1170]、间距≥640） */
var SPOT_SETS = [[180, 1100], [110, 1170], [270, 1010]];
var SEEDS = [];
for (var si = 0; si < 30; si++) SEEDS.push(1000 + si * 7919);

/* —— W 组：表驱动自算面 —— */
(function () {
  var implFloor = T.spawnFloorY();
  check('W1 底线表驱动双实现互证：锚内独立复算=' + anchorFloor
    + ' == AG.Terrain.spawnFloorY()=' + implFloor
    + '（快照对照：当前表逐弹复算 max=' + maxSink + '〔bunker 86、重锤 56 落选〕'
    + '→641——快照仅供人读非 oracle，weapons 表演化以自算为准）',
    anchorFloor === implFloor && implFloor === ABYSS_Y - Math.ceil(1.5 * maxSink)
    && maxSink === sinkOf(AG.Weapons.LIST[4]));

  /* W2: dig 圆几何同构实测（3 主题×8 列——p1 第 2 轮 C1 stub 复算域口径） */
  var allOk = true, detail = [];
  var bx = null;
  for (var k = 0; k < AG.Weapons.LIST.length; k++) {
    if (AG.Weapons.LIST[k].fuse) { bx = AG.Weapons.LIST[k]; break; }
  }
  for (var ti = 0; ti < THEMES.length && allOk; ti++) {
    var t = T.generate(null, THEMES[ti], 424242);
    for (var cx = 300; cx <= 930; cx += 90) {
      var t2 = T.generate(null, THEMES[ti], 424242); /* 同种子重建——列间独立 */
      var sunk = bunkerTwoStage(t2, cx, bx);
      /* 容差比较（生成地形 heights 经插值非整数——坑心列下沉=86±浮点 ulp；
       * 同构判据是数值同构非位级） */
      if (Math.abs(sunk - sinkOf(bx)) > 1e-6) {
        allOk = false;
        detail.push(THEMES[ti].id + '@' + cx + ':sink=' + sunk.toFixed(1));
        break;
      }
    }
  }
  check('W2 下钻弹单发坑心下沉与 dig 圆几何同构：3 主题×8 列复刻两段式'
    + '（入口 blast×0.3 + 嵌入 6+60×fuse 后 blast——参数读表 ' + bx.id
    + ' blast=' + bx.blast + ' fuse=' + bx.fuse + '）坑心列下沉全='
    + sinkOf(bx).toFixed(1) + '（违例：' + (detail.join('，') || '无') + '）', allOk);

  /* W3: 实弹运行时同构（防回退锚定面——第 2 轮 C3 处置）。真实 startGame
   * 局 + floor 边界平地（B2 同款 heights 直写）+ 贴地钻地弹实弹：弹上抛
   * 落回 → classify terrain → 入口坑 dig(blast×0.3)（:772）→ 嵌入起点
   * ev.y+6（:778）→ 嵌入段每子步 +60px/s×STEP（:734）→ fuse 走完嵌入位置
   * 引爆 dig(blast)（:541 路径）——量坑心列下沉 == sinkOf(bx)。game.js
   * 机制任一环节漂移（下钻速度/嵌入起点/入口比例）实弹读数即偏离机械式
   * 变红——机械式与真实机制同步被运行时守卫（weapons 表演化与机制演化
   * 双面：参数读表自动随动 + 机制漂移实弹实测拦截）。 */
  var bwIdx = 0;
  for (var k3 = 0; k3 < AG.Weapons.count(); k3++) {
    if (AG.Weapons.get(k3).fuse) { bwIdx = k3; break; }
  }
  AG.Game.startGame(false);
  var gW = AG.Game.game;
  for (var wW = 0; wW < 30; wW++) capturedTick(1 / 60); /* 消化开局转场（freshPlayerGame 先例） */
  var tcW = T.generate([600, 1100], THEMES[0], 424242);
  for (var cW = 0; cW < tcW.heights.length; cW++) tcW.heights[cW] = anchorFloor;
  gW.terrain = tcW;
  gW.tanks[0].x = 600;
  gW.tanks[0].y = tcW.groundY(600);
  gW.tanks[0].hp = 9999; /* 爆炸波及自伤兜底（harness 面，非被测语义） */
  gW.tanks[1].hp = 9999;
  gW.tanks[1].dead = false;
  gW.wind = 0;
  gW.overTimer = 0;
  gW.phase = 'aim';
  gW.tanks[0].weaponIdx = bwIdx;
  gW.tanks[0].angle = 88; gW.tanks[0].barrel.angle = 88; /* 近垂直上抛——落回发射列 */
  gW.tanks[0].power = 15; gW.tanks[0].barrel.power = 15;
  gW.projectiles = [];
  var launched = false;
  gW.firePressed();
  if (gW.phase === 'flight') launched = true;
  var lastX = gW.tanks[0].x;
  for (var sW = 0; sW < 4000 && gW.projectiles.length > 0; sW++) {
    capturedTick(1 / 60);
    if (gW.projectiles[0]) lastX = gW.projectiles[0].x; /* 嵌入段 p.x 恒定=坑心列 */
  }
  var sunkLive = launched ? tcW.groundY(lastX) - anchorFloor : -1;
  check('W3 实弹运行时同构：真实局贴地钻地弹（弹种 idx=' + bwIdx + ' 读表）发射→'
    + (launched ? '嵌入引爆' : '未发射') + '，坑心列（x=' + lastX.toFixed(1) + '）实测下沉 '
    + sunkLive.toFixed(2) + ' == 机械式 ' + sinkOf(bx).toFixed(1)
    + '（容差 ≤0.5px——嵌入下钻 1px/步离散步进；一发后坑心列 '
    + (anchorFloor + sunkLive).toFixed(1) + '<770 一发不穿——修正机会保留在实弹面复现）',
    launched && Math.abs(sunkLive - sinkOf(bx)) <= 0.5 && anchorFloor + sunkLive < ABYSS_Y);
})();

/* —— A/B 组：F-A 站位对称 + F-B 底线厚度（N 局逐局断言） —— */
(function () {
  var faOk = true, fbOk = true;
  var faDetail = [], fbDetail = [];
  var rounds = 0, maxD = 0, maxBot = -Infinity;
  for (var ti = 0; ti < THEMES.length; ti++) {
    for (var si = 0; si < SEEDS.length; si++) {
      var seed = SEEDS[si];
      for (var pi = 0; pi < SPOT_SETS.length; pi++) {
        var spots = SPOT_SETS[pi];
        var t = T.generate(spots, THEMES[ti], seed);
        var y0 = t.groundY(spots[0]);
        var y1 = t.groundY(spots[1]);
        var d = Math.abs(y0 - y1);
        var bot = Math.max(y0, y1);
        rounds++;
        if (d > maxD) maxD = d;
        if (bot > maxBot) maxBot = bot;
        if (d > 4) { faOk = false; faDetail.push(THEMES[ti].id + '/s' + seed + '/p' + pi + ':|Δ|=' + d.toFixed(2)); }
        if (bot > anchorFloor) { fbOk = false; fbDetail.push(THEMES[ti].id + '/s' + seed + '/p' + pi + ':bot=' + bot.toFixed(2)); }
      }
    }
  }
  check('F-A 站位对称：' + rounds + ' 局（3 主题×' + SEEDS.length + ' 种子×3 站位组）'
    + ' |y0′−y1′| ≤4px 全部成立（实测 max|Δ|=' + maxD
    + '；违例：' + (faDetail.slice(0, 3).join('，') || '无') + '）', faOk);
  check('F-B 底线厚度：同 ' + rounds + ' 局 max(y0′,y1′) ≤ ' + anchorFloor
    + '（=770−⌈1.5×' + maxSink + '⌉ 表驱动机械式）全部成立'
    + '（实测 max 站台 y=' + maxBot
    + '；违例：' + (fbDetail.slice(0, 3).join('，') || '无') + '）', fbOk);

  /* B2: 「修正机会保留」实测背书档——floor 边界站台一发不穿、两发可达 */
  var bx2 = null;
  for (var k2 = 0; k2 < AG.Weapons.LIST.length; k2++) {
    if (AG.Weapons.LIST[k2].fuse) { bx2 = AG.Weapons.LIST[k2]; break; }
  }
  var b2Ok = true, b2Detail = [];
  for (var tj = 0; tj < THEMES.length; tj++) {
    var tc = T.generate([180, 1100], THEMES[tj], 424242);
    var colAt = T.colAt;
    for (var c = 0; c < tc.heights.length; c++) tc.heights[c] = anchorFloor;
    var px = 600;
    var sunk1 = bunkerTwoStage(tc, px, bx2);
    var after1 = tc.groundY(px);
    var sunk2 = bunkerTwoStage(tc, px, bx2);
    var after2 = tc.groundY(px);
    if (!(after1 < ABYSS_Y && after1 === anchorFloor + sunk1)) {
      b2Ok = false; b2Detail.push(THEMES[tj].id + ':一发后=' + after1.toFixed(1) + '(sink=' + sunk1.toFixed(1) + ')');
    }
    if (!(after2 >= ABYSS_Y)) {
      b2Ok = false; b2Detail.push(THEMES[tj].id + ':两发后=' + after2.toFixed(1));
    }
  }
  check('B2 修正机会保留实测背书：floor=' + anchorFloor + ' 边界站台一发钻地后坑心列 '
    + (anchorFloor + Math.round(sinkOf(bx2))) + '<770 一发不穿、两发后 ≥770 可达坠渊'
    + '（任何开局站位至少承受两次有效坑击——一发炸穿剥夺修正机会的形态被排除；'
    + '违例：' + (b2Detail.join('，') || '无') + '）', b2Ok);
})();

/* —— C 组：F-C 可复现（同种子逐位一致 / 缺省路径随机性保持） —— */
(function () {
  var sameOk = true, detail = [];
  for (var ti = 0; ti < THEMES.length; ti++) {
    for (var si = 0; si < 5; si++) {
      var seed = 42 + si * 613;
      var h1 = T.generate([180, 1100], THEMES[ti], seed).heights;
      var h2 = T.generate([180, 1100], THEMES[ti], seed).heights;
      var same = h1.length === h2.length;
      if (same) {
        for (var c = 0; c < h1.length; c++) { if (h1[c] !== h2[c]) { same = false; break; } }
      }
      if (!same) { sameOk = false; detail.push(THEMES[ti].id + '/s' + seed); }
    }
  }
  check('F-C 可复现：3 主题×5 种子同种子两次生成 heights 逐位一致'
    + '（违例：' + (detail.join('，') || '无') + '）', sameOk);

  /* 缺省无种子路径：随机性保持（两次生成逐列不同）+ 生成域有效 */
  var rndKept = true, domOk = true;
  for (var tk = 0; tk < THEMES.length; tk++) {
    var d1 = T.generate([180, 1100], THEMES[tk]).heights;
    var d2 = T.generate([180, 1100], THEMES[tk]).heights;
    var diff = false;
    for (var c2 = 0; c2 < d1.length; c2++) { if (d1[c2] !== d2[c2]) { diff = true; break; } }
    if (!diff) rndKept = false;
    for (var c3 = 0; c3 < d1.length; c3++) {
      if (isNaN(d1[c3]) || d1[c3] < 300 || d1[c3] > 720) domOk = false;
    }
  }
  check('F-C 缺省无种子路径语义不变：Math.random 派生（两次生成逐列不同'
    + '——随机性未被意外钉死=' + rndKept + '）且 heights ∈ [300,720] 生成域'
    + '（=' + domOk + '）', rndKept && domOk);
})();

/* —— E 组：F-E 非站台区自由度（重锚定只动双站台 ±r0 带） —— */
(function () {
  var ok = true, detail = [];
  for (var ti = 0; ti < THEMES.length; ti++) {
    for (var si = 0; si < 3; si++) {
      var seed = 9000 + si * 3571;
      var spots = SPOT_SETS[si % SPOT_SETS.length];
      var raw = T.generate(null, THEMES[ti], seed).heights;
      var anc = T.generate(spots, THEMES[ti], seed).heights;
      var changed = 0, outside = 0;
      for (var c = 0; c < raw.length; c++) {
        if (raw[c] !== anc[c]) {
          changed++;
          var wx = c - 100;
          var inBand = false;
          for (var p = 0; p < spots.length; p++) {
            if (Math.abs(wx - spots[p]) <= R0) inBand = true;
          }
          if (!inBand) outside++;
        }
      }
      if (changed === 0 || outside > 0) {
        ok = false;
        detail.push(THEMES[ti].id + '/s' + seed + ':changed=' + changed + ' outside=' + outside);
      }
    }
  }
  check('F-E 非站台区自由度：3 主题×3 种子重锚定前后差列全部 ⊆ 站位±' + R0
    + '（≤2×r0 压平带先例域）且差列非空（重锚定真实生效；域外 heights 同种子'
    + '逐位一致——生成器分布保持；违例：' + (detail.join('，') || '无') + '）', ok);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
