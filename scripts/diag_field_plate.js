/* 现场铭牌防遮挡机械锚（8b-db J7-J10；开发工具，node 运行，无 DOM 依赖，
 * 记录型 stub）：
 * 设计档案 docs/design/artillery-8b-acceptance-defects.md §八 8.2 的落库
 * 承载（J7 零遮挡 / J8 铭牌互斥 / J9 确定性 / J10 回退分级）。观测面：
 *   J7 零遮挡：场景矩阵（模式 pve/two/wild × 瞄准角档 45/85 × 幽灵两态
 *     〔首回合全开/退场〕× 行动方两态 × 地形种子多局）逐帧逐坦断言——
 *     求解矩形（外扩 FIELD_PLATE.expand=6px）∩ 遮挡集合 = ∅（集合经
 *     AG.View.plateOcclusion 公开纯函数——与绘制共用同一实现，D1-C1R
 *     防线：锚不手写几何表）∧ 地形剪影逐 px 独立复核（真实 groundY 采样，
 *     heights 1px 列语义）∧ 真实绘制坐标复核（记录型 ctx 收集
 *     plate.name/plate.hp 文本操作点——AG.__diagHudId 诊断通道——文本点
 *     必须落在求解矩形内：绘制与解同源防漂移）。
 *   J8 铭牌互斥：双方求解矩形（各外扩 6px）两两不交。
 *   J9 确定性：同状态两次 plateLayout 逐位同解（状态纯函数——无 time/
 *     随机项；箭头 ±4 浮动等瞬态振荡不入集合〔取含浮动全域的固定矩形〕
 *     防求解抖动——豁免清单见 view.js plateOcclusion 注）。
 *   J10 回退分级：构造候选槽全阻塞场景（全域地形抬升至吞没全部候选槽
 *     判定域）→ 求解走完 plate→chip→hidden 三级链（plate 全败 + chip
 *     全败 → 抑制兜底 hidden）→ 顶栏简报条冗余承载断言（briefingState
 *     双侧 HP 与 tank.hp 逐位一致——信息不丢失）。
 *     chip 级可达性事实（锚注释声明）：真实遮挡物几何（最窄 16px 装填
 *     标识 / 18px 箭头 / 28px 幽灵行，高度均 ≥12px）下 plate 判定域是
 *     chip 判定域的严格超集（x 半宽 104>82、y 外扩 6 > 尺寸差 4）——
 *     chip 级当前为防御性回退位，真实触发依赖未来窄柱/高位遮挡形态；
 *     本锚以 hidden 末级构造实测分级链完整走查，chip 形状面（152×22）
 *     由 FIELD_PLATE 常量断言承载。
 * 用法: node scripts/diag_field_plate.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

/* 记录型主 ctx：收集 fillText/strokeText 操作（含 AG.__diagHudId 诊断
 * 通道归类）——真实绘制坐标收集面（D1-C1R 机制：锚侧以渲染帧真实
 * 坐标复核求解矩形，替代设计轮探针的源码几何模型）。 */
var textOps = [];
var curState = { textAlign: 'start', textBaseline: 'alphabetic', globalAlpha: 1 };
function makeRecordingCtx() {
  textOps = [];
  return new Proxy({}, {
    get: function (t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return { addColorStop: function () {} }; };
      }
      if (k === 'canvas') return { width: 1280, height: 800 };
      if (k === 'textAlign' || k === 'textBaseline' || k === 'globalAlpha') return curState[k];
      return function () {};
    },
    set: function (t, k, v) {
      if (k === 'textAlign' || k === 'textBaseline' || k === 'globalAlpha') curState[k] = v;
      return true;
    }
  });
}
/* fillText 拦截面独立于 Proxy get（方法调用需在 get 内区分写/调）——
 * 改用显式 hook：drawTankLabels 的文本操作经 hudSpec 设置 AG.__diagHudId，
 * 本 stub 在 fillText/strokeText 调用时快照（get 工厂闭包内联记录）。 */
function makeMainCtx() {
  textOps = [];
  var st = { align: 'start', baseline: 'alphabetic', alpha: 1 };
  return new Proxy({}, {
    get: function (t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return { addColorStop: function () {} }; };
      }
      if (k === 'canvas') return { width: 1280, height: 800 };
      if (k === 'textAlign') return st.align;
      if (k === 'textBaseline') return st.baseline;
      if (k === 'globalAlpha') return st.alpha;
      if (k === 'fillText' || k === 'strokeText') {
        return function (text, x, y) {
          textOps.push({
            kind: k, text: String(text), x: x, y: y,
            id: AG.__diagHudId || null,
            alpha: st.alpha, align: st.align, baseline: st.baseline
          });
        };
      }
      return function () {};
    },
    set: function (t, k, v) {
      if (k === 'textAlign') st.align = v;
      else if (k === 'textBaseline') st.baseline = v;
      else if (k === 'globalAlpha') st.alpha = v;
      return true;
    }
  });
}

var noopCtx = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return function () { return { addColorStop: function () {} }; };
    if (k === 'canvas') return { width: 320, height: 200 };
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
      getContext: function () { return noopCtx; },
      addEventListener: function () {},
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 800 }; }
    };
  },
  createElement: function () {
    return { width: 0, height: 0, getContext: function () { return noopCtx; } };
  }
};
Object.defineProperty(global, 'localStorage', { value: undefined });

['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'rivals.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

var failures = [];
var passCount = 0;
function check(name, cond) {
  if (!cond) failures.push(name);
  else passCount++;
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}
function pump(n) { for (var i = 0; i < n; i++) capturedTick(1 / 60); }

var FP = AG.View.FIELD_PLATE;
function overlap(a, b) {
  return !(a.x2 < b.x1 || b.x2 < a.x1 || a.y2 < b.y1 || b.y2 < a.y1);
}
function expand(r, m) {
  return { x1: r.x1 - m, x2: r.x2 + m, y1: r.y1 - m, y2: r.y2 + m };
}
/* 地形剪影独立复核（与 view.js terrainHits 同式判据；消费真实 groundY——
 * heights 为 1px 列、勿按列宽假设采样）：表面最高点升入矩形域（或矩形
 * 整体埋入地表下）即交叠 */
function terrainHits(rect, terrain) {
  var minY = Infinity;
  for (var px = Math.ceil(rect.x1); px <= Math.floor(rect.x2); px++) {
    var hy = terrain.groundY(px);
    if (hy !== null && hy < minY) minY = hy;
  }
  return minY <= rect.y2;
}
function inRect(r, x, y) {
  return x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2;
}
/* r2 C2 处置：锚侧独立视口换算（applyCameraTransform 同式——相机锚点
 * (W/2, H·0.58) 映射屏幕同点，可视世界域 x = [cx ∓ (W/2)/zoom]、
 * y = [cy − (H·0.58)/zoom, cy + (H·0.42)/zoom]（相机锚非画布中心：
 * 上距 464、下距 336）；camera 缺省 = 全画布窗。与 view.js
 * plateViewport 双向覆盖：实现面漂移（删入窗检查）在此转红，换算面
 * 漂移在同源面转红——r3 按 C2 处置补强：场景矩阵全帧 zoom≡1/ty≡0
 * 时任意换算拆分给出恒等窗口（[cy−464,cy+336]=[cy'−400,cy'+400]=
 * [0,800]），换算面漂移在矩阵上不可观测；zoom≠1 非恒等窗观测档
 * （下方「视口非恒等窗」节）以 kill 聚焦真实事件路径补该判别面，
 * 对称拆分漂移注入（INJ-i）在此转红） */
function independentViewport(g) {
  var cam = (g && g.camera) ? g.camera : null;
  var zoom = (cam && cam.zoom > 0) ? cam.zoom : 1;
  var tx = (cam && cam.x) ? cam.x : 0;
  var ty = (cam && cam.y) ? cam.y : 0;
  var cx = 640 + tx, cy = 800 * 0.58 + ty;
  return {
    x1: cx - 640 / zoom, x2: cx + 640 / zoom,
    y1: cy - 464 / zoom, y2: cy + 336 / zoom
  };
}
function inViewport(r, vp) {
  return r.x1 >= vp.x1 && r.x2 <= vp.x2 && r.y1 >= vp.y1 && r.y2 <= vp.y2;
}
/* 锚侧独立遮挡换算（设计档案 §3.2 探针同款几何——消费 game 公开状态面
 * terrain.groundY / barrel.angle / fieldHudState / turn，独立于
 * plateOcclusion 同源实现：同源面漏遮挡行时独立面拦截，独立面漂移时
 * 同源面拦截——双向覆盖，D1-C1R 手写表教训的边界：换算锚定真实公开
 * 状态而非手写常量表，绘制笔迹域（无裕量）与同源面裕量域互补） */
function independentOcclusion(g, ti, s) {
  var tank = g.tanks[ti];
  var gyRaw = g.terrain.groundY(tank.x);
  var gy = gyRaw === null ? tank.y : gyRaw;
  var x = tank.x;
  var rects = [
    { tag: 'i.hull', x1: x - 24, x2: x + 24, y1: gy - 22, y2: gy },
    { tag: 'i.turret', x1: x - 9, x2: x + 9, y1: gy - 27, y2: gy - 18 }
  ];
  var f = tank.facing, ang = tank.barrel.angle * Math.PI / 180;
  var bx = x + f * Math.cos(ang) * 34, by = gy - 12 - Math.sin(ang) * 34;
  rects.push({ tag: 'i.barrel', x1: Math.min(x, bx) - 3, x2: Math.max(x, bx) + 3,
    y1: Math.min(gy - 14, by) - 3, y2: Math.max(gy - 14, by) + 3 });
  var isActive = g.turn === ti && g.state === 'play';
  if (isActive && !tank.dead) {
    rects.push({ tag: 'i.glyph', x1: x - 7, x2: x + 7, y1: gy - 40, y2: gy - 26 });
    rects.push({ tag: 'i.arrow', x1: x - 8, x2: x + 8, y1: gy - 86, y2: gy - 60 });
    if (s.badge && s.badge.visible && s.badge.x === tank.x) {
      rects.push({ tag: 'i.badge', x1: s.badge.x - 109, x2: s.badge.x + 109,
        y1: s.badge.y - 126, y2: s.badge.y - 90 });
    }
  }
  /* r2 C4 处置同款独立面：量角器度数文本衬底固定包络（全角度×全朝向
   * [cx±84]×[cy-70,cy+10]，cy=gauge.y-14——绘制条件与包络推导见 view.js
   * plateOcclusion 注；缺行=同源面漂移时独立面失守，双向覆盖纪律） */
  if (s.gauge && s.gauge.visible && s.gauge.alpha > 0.01) {
    var gcx = s.gauge.x, gcy = s.gauge.y - 14;
    rects.push({ tag: 'i.gauge', x1: gcx - 84, x2: gcx + 84, y1: gcy - 70, y2: gcy + 10 });
  }
  for (var gi = 0; gi < s.ghosts.length; gi++) {
    var gh = s.ghosts[gi];
    if (!gh.visible || gh.alpha <= 0.3) continue;
    /* 绘制域偏移（drawFieldHud 同式：gx=-facing·88、gy2=-132+索引×26） */
    var gx = gh.x - (gh.facing || 1) * 88;
    var gy2 = gh.y - 132 + gi * 26;
    rects.push({ tag: 'i.ghost', x1: gx - 76, x2: gx + 76, y1: gy2 - 13, y2: gy2 + 13 });
  }
  return rects;
}

/* ============ 常量形状面（J10 chip 形状承载 + 槽清单声明面） ============ */
(function () {
  check('J7-pre FIELD_PLATE 常量形状面：plate ' + FP.w + '×' + FP.h + '（单排：名字域 '
    + FP.nameW + '+色带 ' + FP.bandW + '+数字域）/ chip ' + FP.chipW + '×' + FP.chipH
    + ' / 外扩 ' + FP.expand + ' / 候选槽 ' + FP.slots.length + ' 枚（确定性优先序）',
    FP.w === 196 && FP.h === 30 && FP.chipW === 152 && FP.chipH === 22
      && FP.expand === 6 && FP.slots.length === 9);
  /* r2 按 C1 处置增：槽位两两不同（死槽位断言面——上轮 slots[4]/slots[6]
   * 逐位重复时本断言红：同坦求解循环内遮挡/互斥/地形在两次检查间不变，
   * 同矩形必同判——重复槽永不可达或必然同败，「9 枚声明」计数空心化；
   * length 断言对死重复照常绿，唯一性才是活清单判据） */
  var seen = {};
  var dup = 0;
  FP.slots.forEach(function (s) {
    var key = s.dx + ',' + s.dy;
    if (seen[key]) dup++;
    seen[key] = true;
  });
  check('J7-pre2 候选槽两两不同：' + FP.slots.length + ' 枚声明 / 不同位置 '
    + Object.keys(seen).length + '（死重复 ' + dup + '=0——死槽位使声明清单空心化'
    + '：重复槽永不可达或必然同败，产生不必要铭牌抑制）',
    dup === 0 && Object.keys(seen).length === FP.slots.length);
})();

/* ============ J7/J8/J9：场景矩阵 ============ */
(function () {
  console.log('—— J7/J8/J9 场景矩阵（模式×角档×幽灵两态×行动方两态×地形种子） ——');
  var stat = { plate: 0, chip: 0, hidden: 0, frames: 0 };
  var occHits = [];
  var terrainViol = [];
  var drawViol = [];
  var vpViol = [];
  var j8Viol = [];
  var j9Viol = 0;
  var RUNS = 24;
  for (var run = 0; run < RUNS; run++) {
    var mode = run % 3 === 0 ? 'wild' : (run % 3 === 1 ? 'two' : false);
    AG.Game.startGame(mode);
    var g = AG.Game.game;
    pump(2);
    /* 瞄准角档：缺省 45 / 高射 85（炮管扫掠两形态） */
    var ang = run % 2 === 0 ? 85 : 45;
    for (var t = 0; t < g.tanks.length; t++) {
      g.tanks[t].barrel.angle = g.tanks[t].angle = ang;
    }
    /* 幽灵两态：偶数局首回合全开（fresh α=1）、奇数局退场（α=0） */
    if (run % 2 === 1) {
      for (var k in g.fieldHud.ghosts) g.fieldHud.ghosts[k] = 0;
    }
    /* 行动方两态：偶数局 turn=0、奇数局 turn=1 */
    g.turn = run % 2;
    pump(1);
    /* 求解（两次——J9 确定性比对） */
    var a = JSON.stringify(AG.View.plateLayout(g));
    var b = JSON.stringify(AG.View.plateLayout(g));
    if (a !== b) j9Viol++;
    var lay = JSON.parse(a);
    /* 真实绘制坐标收集（渲染帧——渲染只读取，零逻辑推进） */
    var rc = makeMainCtx();
    AG.__diagHudId = null;
    AG.View.render(g, rc);
    stat.frames++;
    var namePts = textOps.filter(function (o) { return o.id === 'plate.name'; });
    var hpPts = textOps.filter(function (o) { return o.id === 'plate.hp'; });

    var sState = AG.View.fieldHudState(g);
    var vp = independentViewport(g);
    var vpSrc = AG.View.plateViewport(g);
    /* 数值容差同判（1e-6 画布px——JSON 字符串全等会被 H·0.58 的浮点尾数
     * 差〔-5.7e-14〕误报为换算漂移；换算面真实漂移是像素级、容差远小于） */
    var vpSame = ['x1', 'x2', 'y1', 'y2'].every(function (kk) {
      return Math.abs(vp[kk] - vpSrc[kk]) <= 1e-6;
    });
    if (!vpSame) {
      vpViol.push('run' + run + ':独立视口换算与同源 plateViewport 漂移');
      if (process.env.VP_DEBUG) console.log('  VP漂移 run' + run + ': ind=' + JSON.stringify(vp) + ' src=' + JSON.stringify(vpSrc));
    }
    for (var ti = 0; ti < lay.length; ti++) {
      var L = lay[ti];
      stat[L.mode]++;
      var tank = g.tanks[ti];
      if (L.mode === 'hidden') continue;
      var re = expand(L.rect, FP.expand);
      /* J7-vp 视口蕴含（r2 C2 处置；r3 按 C1 处置改本体域）：plate/chip
       * 解本体矩形 ⊆ 可视世界域（独立换算面 + 与同源 plateViewport 逐位
       * 一致——出屏槽位弃选，禁「mode=plate 而画面零呈现」的报告在场/
       * 画面缺在场错位。本体域=渲染面同域：本体入窗即画面完全呈现；
       * 外扩 6px 语义=遮挡裕量、不复用为视口域——扩展域入窗曾使本体
       * 完全可视的槽位被过严弃选〔seed=20261206 run15 实证〕） */
      if (!inViewport(L.rect, vp)) {
        vpViol.push('run' + run + '/t' + ti + '（可视 x ' + Math.round(Math.min(L.rect.x2, 1280) - Math.max(L.rect.x1, 0)) + '/' + L.w + 'px）');
        if (process.env.VP_DEBUG) console.log('  VP矩形违约 run' + run + '/t' + ti + ' rect=' + JSON.stringify(re) + ' vp=' + JSON.stringify(vp));
      }
      /* J7-a 遮挡集合交空（外扩 6px）——同源面 */
      var occ = AG.View.plateOcclusion(g, ti);
      for (var oi = 0; oi < occ.length; oi++) {
        if (overlap(re, occ[oi])) {
          occHits.push('run' + run + '/t' + ti + '×' + occ[oi].tag
            + '（槽心 ' + Math.round(L.rect.cx - tank.x) + ',' + Math.round(L.rect.cy) + '）');
        }
      }
      /* J7-a2 锚侧独立复核面（探针同款几何，无裕量笔迹域）——同源实现
       * 漂移（删遮挡行）注入在此转红 */
      var occ2 = independentOcclusion(g, ti, sState);
      for (var o2 = 0; o2 < occ2.length; o2++) {
        if (overlap(re, occ2[o2])) {
          occHits.push('run' + run + '/t' + ti + '×独立' + occ2[o2].tag);
        }
      }
      /* J7-b 地形剪影独立复核（真实 groundY 逐 px） */
      if (terrainHits(re, g.terrain)) terrainViol.push('run' + run + '/t' + ti);
      /* J7-c 真实绘制坐标复核：本坦名字文本点落在求解矩形内 */
      var nm = null;
      for (var ni = 0; ni < namePts.length; ni++) {
        if (inRect(L.rect, namePts[ni].x, namePts[ni].y)) { nm = namePts[ni]; break; }
      }
      if (!nm) drawViol.push('run' + run + '/t' + ti + ':plate.name 文本点不在解矩形内');
      var hp = null;
      for (var hi = 0; hi < hpPts.length; hi++) {
        if (inRect(L.rect, hpPts[hi].x, hpPts[hi].y)) { hp = hpPts[hi]; break; }
      }
      if (!hp) drawViol.push('run' + run + '/t' + ti + ':plate.hp 文本点不在解矩形内');
      /* J7-d 文本点与遮挡集合交空的双重复核：文本点本身不入任何遮挡矩形
       * （判读面逐点零覆盖——比矩形判定更严的抽样面） */
      for (var pi = 0; pi < occ.length; pi++) {
        if (inRect(occ[pi], nm.x, nm.y) || inRect(occ[pi], hp.x, hp.y)) {
          occHits.push('run' + run + '/t' + ti + ':文本点入' + occ[pi].tag);
        }
      }
    }
    /* J8 双坦互斥（双方均非 hidden 时） */
    if (lay[0].rect && lay[1].rect) {
      if (overlap(expand(lay[0].rect, FP.expand), expand(lay[1].rect, FP.expand))) {
        j8Viol.push('run' + run);
      }
    }
  }
  check('J7 零遮挡（场景矩阵 ' + stat.frames + ' 帧 × 双坦）：求解矩形外扩 ' + FP.expand
    + 'px ∩ 遮挡集合交空〔同源 plateOcclusion + 锚侧独立换算双面，集合含量角器'
    + '度数文本固定包络〕（违约 ' + occHits.length + '）∧ 地形剪影独立复核'
    + '（违约 ' + terrainViol.length + '）∧ 真实绘制坐标复核（违约 ' + drawViol.length
    + '）∧ 视口蕴含（解本体矩形 ⊆ 可视世界域，违约 ' + vpViol.length + '）'
    + '——plate ' + stat.plate + ' / chip ' + stat.chip + ' / hidden ' + stat.hidden,
    occHits.length === 0 && terrainViol.length === 0 && drawViol.length === 0
      && vpViol.length === 0 && stat.plate > 0);
  check('J8 铭牌互斥：双方求解矩形外扩 ' + FP.expand + 'px 两两不交（违约 ' + j8Viol.length + '）',
    j8Viol.length === 0);
  check('J9 确定性：' + stat.frames + ' 状态 × 双求解逐位同解（违约 ' + j9Viol + '——'
    + '状态纯函数，瞬态振荡不入集合防抖动）',
    j9Viol === 0);
})();

/* ============ J10：回退分级（全阻塞构造 + 顶栏简报条冗余承载） ============ */
(function () {
  console.log('—— J10 回退分级（候选槽全阻塞构造） ——');
  AG.Game.startGame(false);
  var g = AG.Game.game;
  pump(2);
  /* 常态对照：非全局回退（plate/chip 至少一路可达——分级链未尾级化）。
   * 不硬钉 plate：常态对照局为随机主题+地形+首回合幽灵全开，复合阻塞
   * 场景下 chip 是合法次级输出（场景矩阵的 plate 计数>0 由 J7 断言
   * 承载 plate 模式在场）；全局回退注入（槽清单压缩——INJ-a）在此红。 */
  var lay0 = AG.View.plateLayout(g);
  var normalOk = lay0.some(function (L) { return L.mode === 'plate' || L.mode === 'chip'; });
  /* 全阻塞构造（坦克谷底 + 邻域高峰）：全域 heights 设 100（高峰——
   * 高于最高候选槽顶带 gy-175，全部槽矩形埋入峰体 → terrainHits 的
   * minY ≤ y2 判据恒真），坦克脚下 ±3px 开谷（500）保持 gy 可达
   * （gy=500——槽位基准谷底，槽域 y2 最高 gy-141=359 > 峰顶 100 恒埋）。
   * 均匀全域抬升不可用（槽位相对 gy 上移、剪影恒悬空——自引用陷阱），
   * 阻塞机理必须是「比坦克脚下更高的邻近地形」。 */
  var hts = g.terrain.heights;
  var i2;
  for (i2 = 0; i2 < hts.length; i2++) hts[i2] = 100;
  for (var t2 = 0; t2 < g.tanks.length; t2++) {
    var cx = Math.round(g.tanks[t2].x);
    for (var d = -3; d <= 3; d++) {
      var col = cx + d + 100; /* terrain colAt=round(x)+MARGIN(100) */
      if (col >= 0 && col < hts.length) hts[col] = 500;
    }
  }
  var lay = AG.View.plateLayout(g);
  var allHidden = lay.every(function (L) { return L.mode === 'hidden'; });
  check('J10 全阻塞分级链：常态 plate 在案（' + normalOk + '）→ 谷底+邻域高峰'
    + '（峰顶 100 / 谷底 gy=' + Math.round(g.terrain.groundY(g.tanks[0].x))
    + '）构造候选槽全阻塞 → 双坦 hidden 兜底（'
    + lay.map(function (L) { return L.mode; }).join('/') + '——plate 全败+chip 全败'
    + '+抑制触发的三级链完整走查；chip 形状 ' + FP.chipW + '×' + FP.chipH
    + ' 常量面承载）',
    normalOk && allHidden);
  /* 信息不丢失：抑制态 HP 经顶栏简报条冗余承载（briefingState 双侧 HP
   * 与 tank.hp 逐位一致——简报条常驻独立于铭牌求解） */
  var bs = AG.View.briefingState(g);
  var briefOk = bs.left.hp === Math.max(0, Math.ceil(g.tanks[0].hp))
    && bs.right.hp === Math.max(0, Math.ceil(g.tanks[1].hp))
    && bs.left.maxHp === g.tanks[0].maxHp && bs.right.maxHp === g.tanks[1].maxHp;
  check('J10 信息不丢失：铭牌抑制态顶栏简报条冗余承载（brief.hp 左 ' + bs.left.hp
    + '/' + bs.left.maxHp + ' 右 ' + bs.right.hp + '/' + bs.right.maxHp
    + ' == tank.hp 逐位）',
    briefOk);
  /* 输出分类闭合：plateLayout 输出 mode 恒 ∈ 三枚举（求解器分类面——
   * 永不越枚举/无未分类形态） */
  var enums = ['plate', 'chip', 'hidden'];
  var closed = [lay0, lay].every(function (l) {
    return l.every(function (L) { return enums.indexOf(L.mode) >= 0; });
  });
  check('J10 输出分类闭合：plateLayout mode 恒 ∈ {plate, chip, hidden}（'
    + closed + '——分级枚举面）',
    closed);
})();

/* ============ r3 C2 处置：视口非恒等窗观测档（换算面判别力补强） ============
 * 场景矩阵全帧 zoom≡1/ty≡0（game.js updateCamera 的 cam.y 恒 0、矩阵无
 * kill 聚焦/冲击波注入）——「相机锚点-半径」任意对称拆分在 z=1/ty=0 下
 * 给出恒等窗口（[464−464/z,464+336/z]=[400−400/z,400+400/z]=[0,800]），
 * 换算面漂移（如 H·0.58→H·0.5 对称拆分）在矩阵上 vpSame 恒真、零判别
 * （r2 注入实验实证）。本档以 kill 聚焦真实事件路径构造 zoom≠1 帧
 * （updateCamera 驱动算出 zoom≈1.156——非手工摆值；ty≡0 是 updateCamera
 * 固定写面 cam.y=0，zoom 面已足以打破恒等窗口：对称拆分窗差 ≈8.6px
 * ≫ 容差 1e-6），承载三面：
 *   ① 换算面逐位一致（vpSame 在 zoom≠1 下真实判别——漂移注入 INJ-i
 *      在此转红，矩阵恒等窗口不再掩护换算面）；
 *   ② 判别力自检（对称拆分换算与本档窗的 y1/y2 差必须 >1px——本档
 *      不是恒等窗口的机械证明，防本档自身退化回零判别形态）；
 *   ③ J7-vp 蕴含在收缩窗上真实运行（矩阵从未在 zoom≠1 帧上观测过
 *      入窗判据——收缩窗使正上/右翼槽本体出窗弃选、择位改道左翼，
 *      zoom=1 对照态同坦同地形解正上槽——窗语义真实作用于求解的
 *      A/B 行为面）。
 * 附加面：plate 右翼出窗弃选 → chip 同 x 域同判的收缩窗下分级链完整
 * （x 域判据与宽度无关——弃选后顺延左侧槽位，J10 冗余分级不误触发）。 */
(function () {
  console.log('—— 视口非恒等窗（kill 聚焦 zoom≠1——换算面判别力 + 收缩窗蕴含） ——');
  AG.Game.startGame('two');
  var g = AG.Game.game;
  pump(2);
  g.tanks[1].x = 1100; g.tanks[1].facing = -1;
  g.tanks[1].barrel.angle = g.tanks[1].angle = 45;
  g.turn = 0;
  var k2;
  for (k2 in g.fieldHud.ghosts) g.fieldHud.ghosts[k2] = 0;
  var hts3 = g.terrain.heights;
  for (var i3 = 0; i3 < hts3.length; i3++) hts3[i3] = 600; /* 平坦——纯窗语义观测 */
  /* 清瞬态窗（pan/pulse 回零——kill 聚焦单变量在场），半程 kill 窗走
   * updateCamera 真实事件路径（startGame 后 camera 字段在、pump 逐帧衰减） */
  g.camera.panT = 0; g.camera.pulseT = 0;
  g.camera.killDur = AG.Tokens.MOTION.camKill.dur;
  g.camera.killT = g.camera.killDur * 0.5;
  g.camera.killFocusX = 1100;
  pump(1);
  var z = g.camera.zoom;
  var vpSrc = AG.View.plateViewport(g);
  var vpInd = independentViewport(g);
  var vpSame = ['x1', 'x2', 'y1', 'y2'].every(function (kk) {
    return Math.abs(vpSrc[kk] - vpInd[kk]) <= 1e-6;
  });
  check('VP-z 非恒等窗在案：kill 聚焦半程（focusX=1100）updateCamera 实测 zoom='
    + z.toFixed(4) + ' > 1.05（构造有效性——恒等窗下换算漂移零判别，'
    + '矩阵全帧 z≡1/ty≡0 的教训）',
    z > 1.05);
  /* ② 判别力自检：对称拆分（cy=H·0.5、y±(H·0.5)/zoom——r2 注入实验的
   * 漂移形态）与本档窗的 y 域差必须 >1px——本档判别力的机械证明 */
  var sym = {
    x1: vpSrc.x1, x2: vpSrc.x2,
    y1: 400 + g.camera.y - 400 / z, y2: 400 + g.camera.y + 400 / z
  };
  var symDiff = Math.max(Math.abs(sym.y1 - vpSrc.y1), Math.abs(sym.y2 - vpSrc.y2));
  check('VP-z 判别力自检：对称拆分 0.5/0.5 与实现面 0.58/0.42 在本档窗 y 域差 '
    + symDiff.toFixed(2) + 'px > 1px（本档非恒等窗口的机械证明——若实现漂移为'
    + '对称拆分，换算面逐位一致断言必红）',
    symDiff > 1);
  /* ① 换算面逐位一致（zoom≠1 下真实判别——非恒等窗档的唯一红判据承载） */
  check('VP-z 换算面逐位一致：plateViewport（同源）vs independentViewport'
    + '（锚侧同式换算）在 zoom≠1 帧四项 ≤1e-6（' + vpSame + '——H·0.58/0.42'
    + ' 非对称拆分真实生效；漂移注入 INJ-i 在此转红）',
    vpSame);
  /* ③ 蕴含（收缩窗）：每坦非 hidden 解本体 ⊆ 本档可视世界域 */
  var layN = AG.View.plateLayout(g);
  var vpViolN = 0;
  for (var ti3 = 0; ti3 < layN.length; ti3++) {
    if (layN[ti3].mode === 'hidden' || !layN[ti3].rect) continue;
    if (!inViewport(layN[ti3].rect, vpSrc)) vpViolN++;
  }
  check('VP-z 收缩窗蕴含：zoom≠1 帧每坦解本体 ⊆ 可视世界域 x=['
    + Math.round(vpSrc.x1) + ',' + Math.round(vpSrc.x2) + '] y=['
    + Math.round(vpSrc.y1) + ',' + Math.round(vpSrc.y2) + ']（违约 ' + vpViolN
    + '——J7-vp 首次在 zoom≠1 帧真实运行，矩阵恒等窗不再掩护入窗判据）',
    vpViolN === 0 && layN.every(function (L) { return L.mode === 'plate'; }));
  /* A/B 行为面：zoom=1 对照态（同坦同地形——killT=0 全画布窗）解正上槽
   * {0,-68}；zoom≠1 收缩窗下正上/右翼槽本体出窗弃选（窗右界 ≈1195.6 <
   * 正上槽本体右缘 1198）→ 改道左翼 {-148,-68}——窗语义真实作用于求解 */
  var dxN = layN.map(function (L) { return L.rect ? Math.round(L.rect.cx - g.tanks[L.tankIdx].x) : null; });
  g.camera.killT = 0; g.camera.killDur = 0;
  pump(1);
  var vp1 = AG.View.plateViewport(g);
  var lay1 = AG.View.plateLayout(g);
  var dx1 = lay1.map(function (L) { return L.rect ? Math.round(L.rect.cx - g.tanks[L.tankIdx].x) : null; });
  /* 构造有效性：窗右界确实小于正上槽本体右缘（出窗候选真实在场） */
  var edgeOk = vpSrc.x2 < g.tanks[1].x + FP.w / 2 && vpSrc.x2 < 1280;
  check('VP-z 收缩窗弃选 A/B：zoom≠1 择位 dx=[' + dxN.join(',') + '] vs zoom=1 '
    + 'dx=[' + dx1.join(',') + ']（窗右界 ' + Math.round(vpSrc.x2) + ' < 正上槽'
    + '本体右缘 ' + (g.tanks[1].x + FP.w / 2) + '——出窗候选弃选、择位改道左翼；'
    + 'zoom=1 态窗 [' + Math.round(vp1.x1) + ',' + Math.round(vp1.x2)
    + '] 正上槽入窗照常解——两态解逐位不同=窗语义非摆设）',
    edgeOk && JSON.stringify(dxN) !== JSON.stringify(dx1)
      && dxN[1] === -148 && dx1[1] === 0);
})();

/* ============ r2 质疑处置构造档（C1/C2/C4——行为面 A/B 实证） ============ */
(function () {
  console.log('—— r2 处置构造档（死槽位消除 / 出屏弃选 / 量角器让位） ——');
  function setH(g, w1, w2, v) {
    var h = g.terrain.heights;
    for (var x = w1; x <= w2; x++) { var c = x + 100; if (c >= 0 && c < h.length) h[c] = v; }
  }
  function ghosts0(g) { for (var k in g.fieldHud.ghosts) g.fieldHud.ghosts[k] = 0; }

  /* C1 死槽位消除（上轮 slots[4]/slots[6] 逐位重复 → slots[6]={148,-112}）：
   * 三柱地形（表面 y 400/350/430）构造「8 槽全阻塞、唯右翼高带可达」态
   * ——柱面推导：350 柱盖正上三带/左翼低带（y2 453/409/365 均 ≥350）、
   * 400 柱盖远左与左翼高带、430 柱盖右翼低带与远右（y2 463/453 均 ≥430
   * 且 >409 不触及同 dy=-112 的右翼高带）；修复前槽6 是 {148,-58} 死重复
   * （判定域=槽4 同矩形必同败）→ plate 全败+chip 全败（chip 判定域是
   * plate 域子集）→ hidden；修复后 {148,-112} 槽心 (tank.x+148, gy-112)
   * 判定域 [944,1152]×[367,409] 内三柱逐项不交 → plate。 */
  AG.Game.startGame('two');
  var g = AG.Game.game;
  pump(2);
  g.tanks[1].x = 900; g.tanks[1].facing = -1; g.tanks[1].barrel.angle = 45; g.turn = 0;
  ghosts0(g);
  setH(g, -100, 1480, 600);
  setH(g, 400, 780, 400);
  setH(g, 796, 943, 350);
  setH(g, 944, 1152, 430);
  setH(g, 894, 906, 500);
  var L = AG.View.plateLayout(g)[1];
  var c1Ok = L.mode === 'plate' && L.rect
    && Math.round(L.rect.cx - g.tanks[1].x) === 148 && Math.round(L.rect.cy - 500) === -112;
  check('C1 死槽位消除（构造档）：8 槽三柱全阻塞态 → 解出 plate（槽心 ('
    + (L.rect ? Math.round(L.rect.cx - g.tanks[1].x) : '?') + ','
    + (L.rect ? Math.round(L.rect.cy - 500) : '?') + ')——右翼高带 {148,-112}'
    + '；修复前槽6 与槽4 逐位重复（死槽位：同坦求解循环两次检查间集合不变、'
    + '同矩形必同判）此态 hidden——不必要的铭牌抑制）',
    c1Ok);

  /* C2 出屏弃选（上轮求解器无视口约束面 → 出生域右缘坦选出完全出屏槽）：
   * t1 x=1170（出生域右缘）+ 峰体阻塞全部左域/正上槽（表面 100）+ 右翼
   * 柱面 100 贴边 + 远右槽 [1282,1490] 完全出屏（可视 0/196px）——修复前
   * 此态 mode=plate rect=[1288,417..1484,447]（画面零呈现、J10 冗余分级
   * 不触发）；修复后入窗判据弃出屏槽 → hidden → 顶栏简报条冗余承载。 */
  AG.Game.startGame('two');
  g = AG.Game.game;
  pump(2);
  g.tanks[1].x = 1170; g.tanks[1].facing = -1; g.tanks[1].barrel.angle = 45; g.turn = 1;
  ghosts0(g);
  setH(g, -100, 1480, 600);
  setH(g, 656, 1268, 100);
  setH(g, 1214, 1281, 100);
  setH(g, 1167, 1173, 500);
  L = AG.View.plateLayout(g)[1];
  var vp = independentViewport(g);
  /* r3 按 C1 处置改本体域：出屏弃选判据=本体矩形入窗（构造态解
   * [1288,417..1484,447] 本体 x1=1288 > 窗右界 1280——本体完全出屏，
   * 判别力在粒度修正后保持） */
  var c2Ok = L.mode === 'hidden'
    || (L.rect && inViewport(L.rect, vp));
  /* 兜底承载：hidden 态顶栏简报条 HP 冗余在场（信息不丢失随抑制态成立） */
  var bs = AG.View.briefingState(g);
  var briefOk = bs.right.hp === Math.max(0, Math.ceil(g.tanks[1].hp));
  check('C2 出屏弃选（构造档）：出生域右缘 x=1170 + 峰体阻塞态 → '
    + L.mode + '（修复前 plate [1288,417..1484,447] 完全出屏可视 0/196px——'
    + '报告在场/画面零呈现错位；修复后入窗判据弃出屏槽，plate/chip 解恒 ⊆ '
    + '可视域 [' + Math.round(vp.x1) + ',' + Math.round(vp.x2) + ']）∧ 抑制态'
    + '简报条冗余承载（brief.right.hp=' + bs.right.hp + '）',
    c2Ok && (L.mode !== 'hidden' || briefOk));

  /* C4 量角器让位（上轮度数文本衬底整件豁免 → 瞄准窗内 bg 覆盖槽 0 铭牌）：
   * 非行动方 t1 x=640（无徽标/箭头/装填标识干扰——槽 0 判定域内仅炮管，
   * 45° 炮管 bbox [gy-40,gy-10] 与槽 0 域 [gy-89,gy-47] 不交）+ 量角器
   * kick 挂 t1（收尾窗跨相位展示态）→ 修复前解槽 0 且 bg 矩形〔drawFieldHud
   * 同式换算〕与槽 0 判定域真实相交（56×14.6px 覆盖——「信息不压载体」
   * 窗内违例形态实证）；修复后固定包络入集合封槽 0 → 改道槽 1（dy=-112，
   * 包络 y2=gy-4 与槽 1 域 y2=gy-91 不交）。85° 档 bg 更高〔dy2=gcy-55.8〕
   * 交叠承载同式实证。 */
  AG.Game.startGame('two');
  g = AG.Game.game;
  pump(2);
  g.tanks[1].x = 640; g.tanks[1].facing = 1;
  g.tanks[1].barrel.angle = g.tanks[1].angle = 45;
  g.turn = 0;
  ghosts0(g);
  setH(g, -100, 1480, 600);
  setH(g, 634, 646, 600);
  g.fieldHud.gauge.active = true; g.fieldHud.gauge.t = 0; g.fieldHud.gauge.tankIdx = 1;
  pump(1);
  var s = AG.View.fieldHudState(g);
  var gy = s.gauge.y;
  L = AG.View.plateLayout(g)[1];
  var rer = expand(L.rect, FP.expand);
  var occC4 = AG.View.plateOcclusion(g, 1);
  var genv = null;
  for (var gi2 = 0; gi2 < occC4.length; gi2++) if (occC4[gi2].tag === 'gauge') genv = occC4[gi2];
  var solGaugeHit = genv && overlap(rer, genv);
  /* bg 承载实证：drawFieldHud 同式换算度数文本 bg 矩形 × 槽 0 判定域 */
  var gcy = gy - 14;
  var rad45 = 45 * Math.PI / 180;
  var bg45 = {
    x1: s.gauge.x + s.gauge.facing * Math.cos(rad45) * 56 - 28,
    x2: s.gauge.x + s.gauge.facing * Math.cos(rad45) * 56 + 28,
    y1: gcy - Math.sin(rad45) * 56 - 14, y2: gcy - Math.sin(rad45) * 56 + 14
  };
  var slot0re = { x1: g.tanks[1].x - 104, x2: g.tanks[1].x + 104, y1: gy - 89, y2: gy - 47 };
  var bgHit = overlap(bg45, slot0re);
  var c4Ok = L.mode === 'plate' && L.rect && Math.round(L.rect.cy - gy) === -112
    && !solGaugeHit && bgHit;
  /* 85° 档：解槽仍让位（bg [gcy-69.8,gcy-41.8] 亦与槽 0 域交） */
  g.tanks[1].barrel.angle = g.tanks[1].angle = 85;
  g.fieldHud.gauge.t = 0;
  pump(1);
  L = AG.View.plateLayout(g)[1];
  var rer85 = expand(L.rect, FP.expand);
  var occ85 = AG.View.plateOcclusion(g, 1);
  var genv85 = null;
  for (var gi3 = 0; gi3 < occ85.length; gi3++) if (occ85[gi3].tag === 'gauge') genv85 = occ85[gi3];
  var rad85 = 85 * Math.PI / 180;
  var bg85 = {
    x1: s.gauge.x + s.gauge.facing * Math.cos(rad85) * 56 - 28,
    x2: s.gauge.x + s.gauge.facing * Math.cos(rad85) * 56 + 28,
    y1: gcy - Math.sin(rad85) * 56 - 14, y2: gcy - Math.sin(rad85) * 56 + 14
  };
  var c4bOk = L.mode === 'plate' && !overlap(rer85, genv85) && overlap(bg85, slot0re);
  check('C4 量角器让位（构造档）：45° 瞄准窗（量角器 kick 在场）→ 解槽 dy='
    + Math.round(L.rect ? L.rect.cy - gy : 0) + '（dy=-112 槽 1——度数文本 bg'
    + '改道承载）∧ 解域 ∩ 固定包络交空（' + !solGaugeHit + '）∧ bg 承载实证'
    + '（45° bg [' + Math.round(bg45.x1) + ',' + Math.round(bg45.y1) + '..'
    + Math.round(bg45.x2) + ',' + Math.round(bg45.y2) + '] × 槽 0 判定域相交='
    + bgHit + '——包络封槽 0 是真实冲突承载非多余封禁；修复前此态解槽 0 且 '
    + 'bg 覆盖铭牌 56×14.6px）∧ 85° 档同让位（' + c4bOk + '）',
    c4Ok && c4bOk);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
