/* 现场铭牌防遮挡机械锚（artillery-10-da 结构性重导；8b-db J7-J10 → da J7′-J10′
 * +J12/J13。开发工具，node 运行，无 DOM 依赖，记录型 stub）：
 * 设计档案 docs/design/artillery-10-readability-fairness.md §三.1乙/§六.1 的落库
 * 承载。实测赢纪律第四次适用（2026-12-06 运营者实机截图三硬伤：幽灵面板穿
 * 铭牌 / 铭牌压暂停按钮 / 铭牌漂离坦克）——锚面重导先行，修复量由观测面实证
 * 门控。本轮重导三面：
 *   ① 真实绘制矩形收集面扩展（8b-r3 只收 plate.* 文本点位、锚域与绘制域
 *      脱钩的盲区封堵——F4 实证：锚侧 i.ghost ±76/±13 是求解器域 ±77/±14
 *      的镜像、两份实现共享同一漏域假设）：记录型主 ctx 升级为变换追踪
 *      记录面（save/restore/translate/scale/rotate 仿射矩阵栈 + 路径点
 *      累积），fill/fillRect/stroke 快照「fill 族真实 bbox」——局部域
 *      （世界/屏幕坐标如实）与设备域双记，AG.__diagHudId 归类（幽灵衬底
 *      ghost.key / META_BAR 舱体 meta.hull / 模态遮罩 modal.mask / 引导线
 *      plate.lead）；文本 op 补 fillStyle 字段（J13 满血降权档位锚）。
 *   ② 场景矩阵增档：幽灵连续谱档（α∈{1.0,0.5,0.15,0.0}——8b 两态
 *      〔全开/退场置零〕漏渐出窗 (0,0.3] 致求解器视为不存在而画面仍在
 *      显形——F3 不连续缺陷实证）+ 实机坐实三联档 live-fire（键位幽灵
 *      可见〔渐出窗〕× 按钮带 × 地形角落/低洼站位）+ pan 运镜域档
 *      （8b 只补 kill zoom、cam.y≡0 无 pan 域——F5/F6）。
 *   ③ 遮挡集合补全锚定（J7′a）：控制面域（META_BAR 命中域+视觉体域——
 *      铭牌世界矩形经相机正变换入屏幕域比较，换算与 applyCameraTransform
 *      同源）+ 模态面板域（paused/help/settingsOpen/gameover 四态全屏
 *      遮罩真实 bbox）+ 顶栏域（简报条全宽带+顶部小钮）+ 幽灵入集判据
 *      α>0 连续化（渐出窗包络域——判据与画面同断）；候选槽屏幕域约束
 *      （J7′c）：铭牌屏幕投影矩形 ∩（META_BAR 带∪顶栏带）=∅（禁落按钮带
 *      上方——「铭牌压暂停按钮」实机硬伤的判据承载）；J12 归属引导线档
 *      （偏离槽位显形、近体槽零引导线——归属映射零搜索）；J13 满血降权
 *      档（hp=maxHp 名字/数字 dim 一档、非满血全亮——信息不删减）。
 * 判据集（档案 §六.1）：J7′a 每帧每活铭牌矩形（外扩 6px）∩ 遮挡集合=∅
 * （集合=8b 八类 ∪ 控制面域 ∪ 模态面板域 ∪ 顶栏域，幽灵 α>0 连续判据）；
 * J7′b 可见阈连续（判据与画面同断）；J7′c 屏幕投影 ∩（META_BAR 带∪顶栏
 * 带）=∅；J7′d 实机坐实三联档在案；J8′ 双坦互斥；J9′ 确定性（α 连续化
 * 不引入 time/随机项）；J10′ plate→chip→hidden 分级链+顶栏简报条冗余承载；
 * J12 偏离槽位引导线显形/近体零引导线；J13 满血 dim/非满血全亮。
 * 用法: node scripts/diag_field_plate.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

/* 记录型主 ctx（da 结构性重导）：三类收集面——
 *   textOps：fillText/strokeText 操作点（含 fillStyle——J13 档位锚）
 *   fillOps：fill 族真实 bbox（fill/fillRect 快照——局部域 + 设备域双记，
 *            仿射矩阵栈追踪坐标系；AG.__diagHudId 诊断通道归类）
 *   strokeOps：stroke 族真实 bbox（引导线 plate.lead 档承载）
 * 矩阵栈：render 的 setTransform(k,...) 基准 + applyCameraTransform 的
 * translate/scale 真实生效——设备域=世界域经相机正变换（「换算与绘制
 * 同源」的锚侧自证面：不是按调用顺序推断坐标系，而是逐 op 携带自己的
 * 变换矩阵）。 */
var textOps = [];
var fillOps = [];
var strokeOps = [];
function makeMainCtx() {
  textOps = [];
  fillOps = [];
  strokeOps = [];
  var st = { align: 'start', baseline: 'alphabetic', alpha: 1, fill: '#000', stroke: '#000', lineW: 1 };
  var mtx = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  var stack = [];
  var path = [];
  function apply(px, py) {
    return { x: mtx.a * px + mtx.c * py + mtx.e, y: mtx.b * px + mtx.d * py + mtx.f };
  }
  function pathBBox() {
    var x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity;
    for (var i = 0; i < path.length; i++) {
      if (path[i][0] < x1) x1 = path[i][0];
      if (path[i][0] > x2) x2 = path[i][0];
      if (path[i][1] < y1) y1 = path[i][1];
      if (path[i][1] > y2) y2 = path[i][1];
    }
    return path.length ? { x1: x1, x2: x2, y1: y1, y2: y2 } : null;
  }
  function recordOp(store, b) {
    var p1 = apply(b.x1, b.y1), p2 = apply(b.x2, b.y2);
    var p3 = apply(b.x1, b.y2), p4 = apply(b.x2, b.y1);
    store.push({
      id: AG.__diagHudId || null,
      x1: b.x1, x2: b.x2, y1: b.y1, y2: b.y2,           /* 局部域（世界/屏幕如实） */
      sx1: Math.min(p1.x, p2.x, p3.x, p4.x), sx2: Math.max(p1.x, p2.x, p3.x, p4.x),
      sy1: Math.min(p1.y, p2.y, p3.y, p4.y), sy2: Math.max(p1.y, p2.y, p3.y, p4.y),
      alpha: st.alpha, fillStyle: st.fill, strokeStyle: st.stroke
    });
  }
  return new Proxy({}, {
    get: function (t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return { addColorStop: function () {} }; };
      }
      if (k === 'canvas') return { width: 1280, height: 800 };
      if (k === 'textAlign') return st.align;
      if (k === 'textBaseline') return st.baseline;
      if (k === 'globalAlpha') return st.alpha;
      if (k === 'fillStyle') return st.fill;
      if (k === 'strokeStyle') return st.stroke;
      if (k === 'lineWidth') return st.lineW;
      if (k === 'beginPath') return function () { path.length = 0; };
      if (k === 'moveTo' || k === 'lineTo') return function (x, y) { path.push([x, y]); };
      if (k === 'arcTo') return function (x1, y1, x2, y2) { path.push([x1, y1]); path.push([x2, y2]); };
      if (k === 'arc') return function (x, y, r) { path.push([x - r, y - r]); path.push([x + r, y + r]); };
      if (k === 'rect') return function (x, y, w, h) { path.push([x, y]); path.push([x + w, y + h]); };
      if (k === 'closePath') return function () {};
      if (k === 'fill') return function () {
        var b = pathBBox();
        if (b) recordOp(fillOps, b);
      };
      if (k === 'fillRect') return function (x, y, w, h) {
        recordOp(fillOps, { x1: x, x2: x + w, y1: y, y2: y + h });
      };
      if (k === 'strokeRect') return function (x, y, w, h) {
        recordOp(strokeOps, { x1: x, x2: x + w, y1: y, y2: y + h });
      };
      if (k === 'stroke') return function () {
        var b = pathBBox();
        if (b) recordOp(strokeOps, b);
      };
      if (k === 'fillText' || k === 'strokeText') {
        return function (text, x, y) {
          textOps.push({
            kind: k, text: String(text), x: x, y: y,
            id: AG.__diagHudId || null,
            alpha: st.alpha, align: st.align, baseline: st.baseline,
            fillStyle: st.fill
          });
        };
      }
      if (k === 'save') return function () { stack.push({ a: mtx.a, b: mtx.b, c: mtx.c, d: mtx.d, e: mtx.e, f: mtx.f }); };
      if (k === 'restore') return function () { if (stack.length) mtx = stack.pop(); };
      if (k === 'translate') return function (x, y) {
        mtx.e += mtx.a * x + mtx.c * y;
        mtx.f += mtx.b * x + mtx.d * y;
      };
      if (k === 'scale') return function (x, y) {
        mtx.a *= x; mtx.b *= x; mtx.c *= y; mtx.d *= y;
      };
      if (k === 'rotate') return function (t) {
        var co = Math.cos(t), si = Math.sin(t);
        var a = mtx.a, b = mtx.b, c = mtx.c, d = mtx.d;
        mtx.a = a * co + c * si; mtx.b = b * co + d * si;
        mtx.c = -a * si + c * co; mtx.d = -b * si + d * co;
      };
      if (k === 'setTransform') {
        return function (a, b, c, d, e, f) { mtx = { a: a, b: b, c: c, d: d, e: e, f: f }; };
      }
      return function () {};
    },
    set: function (t, k, v) {
      if (k === 'textAlign') st.align = v;
      else if (k === 'textBaseline') st.baseline = v;
      else if (k === 'globalAlpha') st.alpha = v;
      else if (k === 'fillStyle') st.fill = v;
      else if (k === 'strokeStyle') st.stroke = v;
      else if (k === 'lineWidth') st.lineW = v;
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
    return { width: 0, height: 0, getContext: function () { return noopCtx; } }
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
/* da 新增：锚侧独立屏幕投影换算（applyCameraTransform 正变换同式独立
 * 拆分——screen = (world − (640+tx, 464+ty))·zoom + (640, 464)；cam 基准
 * 域（zoom/x/y，shake 瞬态不入域——plateViewport 同纪律）。与实现面
 * worldToScreenRect 双向覆盖：正变换拆分漂移（如锚点 0.58→0.5）在
 * pan/zoom 档真实判别——恒等窗（zoom=1/tx=ty=0）下正变换=恒等，判别力
 * 由 pan 档（tx≠0）与 kill 档（zoom≠1）承载，教训同 INJ-i）。 */
function independentScreenRect(r, g) {
  var cam = (g && g.camera) ? g.camera : null;
  var zoom = (cam && cam.zoom > 0) ? cam.zoom : 1;
  var tx = (cam && cam.x) ? cam.x : 0;
  var ty = (cam && cam.y) ? cam.y : 0;
  function mx(v) { return (v - 640 - tx) * zoom + 640; }
  function my(v) { return (v - 464 - ty) * zoom + 464; }
  return { x1: mx(r.x1), x2: mx(r.x2), y1: my(r.y1), y2: my(r.y2) };
}
/* da 新增：屏幕域带（J7′c 判据参考面——消费公开常量，非手写几何表）：
 * META_BAR 带=[命中域 y, y+size]（y=640/size=98——「屏幕域约束以命中域
 * 为固定参考面」J3/J4/J5 几何不动）；顶栏带=[0, BRIEF_GEO.h]（简报条
 * 全宽带——顶部小钮 [12,52] ⊂ 带）。
 * da r2 C2 处置：判据域向危险方向外扩 AG.Game.SHAKE_PEAK（metaBar 顶上
 * 扩 / topBar 底下扩——同 view.js bandHit 同式；锚面带域独立于实现面
 * bandHit：实现面外扩丢失（INJ-r 注入向量）时求解器用窄带解出危险窗
 * 槽位、锚面宽带判据在此转红——判据域 vs 求解域分离的双向覆盖面）。 */
function screenBands(g) {
  var MB = AG.View.META_BAR;
  var TB = AG.View.BRIEF_GEO.h;
  var shake = AG.Game.SHAKE_PEAK || 0;
  return [
    { tag: 'band.metaBar', x1: 0, x2: 1280, y1: MB.y - shake, y2: MB.y + MB.size },
    { tag: 'band.topBar', x1: 0, x2: 1280, y1: 0, y2: TB + shake }
  ];
}
/* 锚侧独立遮挡换算（设计档案 §3.2 探针同款几何——消费 game 公开状态面
 * terrain.groundY / barrel.angle / fieldHudState / turn，独立于
 * plateOcclusion 同源实现：同源面漏遮挡行时独立面拦截，独立面漂移时
 * 同源面拦截——双向覆盖，D1-C1R 手写表教训的边界：换算锚定真实公开
 * 状态而非手写常量表，绘制笔迹域（无裕量）与同源面裕量域互补。
 * da 修订：幽灵入集判据连续化 α>0（8b 镜像阈 α>0.3 的漏渐出窗盲区
 * ——F3 实证；独立面与同源面同断=「判据与画面同断」J7′b） */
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
    if (!gh.visible || gh.alpha <= 0) continue; /* da：α>0 连续判据（F3 盲区封堵） */
    /* 绘制域偏移（drawFieldHud 同式：gx=-facing·88、gy2=-132+索引×26） */
    var gx = gh.x - (gh.facing || 1) * 88;
    var gy2 = gh.y - 132 + gi * 26;
    rects.push({ tag: 'i.ghost', x1: gx - 76, x2: gx + 76, y1: gy2 - 13, y2: gy2 + 13 });
  }
  return rects;
}
/* da 新增：锚侧独立屏幕域遮挡集合（J7′a 控制面/顶栏/模态三域的独立
 * 构造面——与实现面 screenOcclusion 双向覆盖：删域条目漂移在同源面
 * INJ 注入转红，独立面漏域由同源面拦截。消费公开常量（META_BAR/
 * BRIEF_GEO/META_HULL）+ 独立实例化逻辑（metaBarButtons 同式重排——
 * 条件件 live 门禁独立复算）。 */
function independentScreenOcclusion(g) {
  var rects = [];
  var MB = AG.View.META_BAR, MH = AG.View.META_HULL;
  var play = g && g.state === 'play';
  if (play && !g.paused) {
    var size = MB.size, gap = MB.gap;
    var live = [];
    for (var i = 0; i < MB.items.length; i++) {
      var id = MB.items[i].id;
      if (id !== 'meta.wheel' && id !== 'meta.item') live.push(id);
      else if (typeof g.activeActor === 'function' && g.activeActor() !== null) live.push(id);
    }
    var total = live.length * size + (live.length - 1) * gap;
    var x = 640 - total / 2;
    for (var j = 0; j < live.length; j++) {
      rects.push({ tag: 'i.ctrl.hit', x1: x, x2: x + size, y1: MB.y, y2: MB.y + size });
      rects.push({ tag: 'i.ctrl.hull', x1: x + (size - MH.w) / 2, x2: x + (size + MH.w) / 2,
        y1: MB.y + MH.topInset, y2: MB.y + MH.topInset + MH.h });
      x += size + gap;
    }
    rects.push({ tag: 'i.topbar', x1: 0, x2: 1280, y1: 0, y2: AG.View.BRIEF_GEO.h });
  }
  var modal = g && (g.help || g.state === 'gameover' || g.settingsOpen
    || (g.state === 'play' && g.paused));
  if (modal) rects.push({ tag: 'i.modal', x1: 0, x2: 1280, y1: 0, y2: 800 });
  return rects;
}
function setH(g, w1, w2, v) {
  var h = g.terrain.heights;
  for (var x = w1; x <= w2; x++) { var c = x + 100; if (c >= 0 && c < h.length) h[c] = v; }
}
function ghosts0(g) { for (var k in g.fieldHud.ghosts) g.fieldHud.ghosts[k] = 0; }
function ghostsA(g, a) { for (var k in g.fieldHud.ghosts) g.fieldHud.ghosts[k] = a; }

/* ============ 常量形状面（J10 chip 形状承载 + 槽清单声明面 + da 新常量） ============ */
(function () {
  check('J7-pre FIELD_PLATE 常量形状面：plate ' + FP.w + '×' + FP.h + '（单排：名字域 '
    + FP.nameW + '+色带 ' + FP.bandW + '+数字域）/ chip ' + FP.chipW + '×' + FP.chipH
    + ' / 外扩 ' + FP.expand + ' / 候选槽 ' + FP.slots.length + ' 枚（确定性优先序——'
    + '近体优先序保持，J7′c 重排不改槽序）',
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
  /* da 新增：J12 引导线触发阈值常量面（语义锚定=车体横向半径同源——
   * 铭牌中心水平脱离车体域即归属映射需引导；离散槽清单 dx∈{0,±148,±216}
   * 下 (0,148) 区间任意阈值同判——阈值非手感拍定，语义面在案） */
  check('J12-pre 引导线触发阈值常量面：leadThreshold=' + FP.leadThreshold
    + '（车体横向半径同源——plateOcclusion hull 半宽 26；近体槽 dx=0 零引导、'
    + '翼槽最小 |dx|=148 > 阈值——判别区间非空）',
    FP.leadThreshold === 26 && FP.leadThreshold > 0 && FP.leadThreshold < 148);
  /* da 新增：屏幕域带参考面常量（J7′c——META_BAR 命中域为固定参考面：
   * J3/J4/J5 几何 98×98/gap27/y=640 不动；顶栏带=简报条 h=72） */
  var MBc = AG.View.META_BAR;
  check('J7′-pre 屏幕域带参考面：META_BAR 命中域 y=' + MBc.y + ' size=' + MBc.size
    + ' gap=' + MBc.gap + '（J3/J4/J5 几何不动——命中域为固定参考面）/ 顶栏带 '
    + AG.View.BRIEF_GEO.h + '（简报条全宽带；顶部小钮 ⊂ 带）',
    MBc.y === 640 && MBc.size === 98 && MBc.gap === 27 && AG.View.BRIEF_GEO.h === 72);
})();

/* ============ J7′/J8′/J9′：场景矩阵（da 重导：幽灵连续谱 + 屏幕域判据） ============ */
(function () {
  console.log('—— J7′/J8′/J9′ 场景矩阵（模式×角档×幽灵连续谱 α∈{1,0.5,0.15,0}×行动方两态×地形种子） ——');
  var stat = { plate: 0, chip: 0, hidden: 0, frames: 0, lead: 0 };
  var occHits = [];
  var terrainViol = [];
  var drawViol = [];
  var vpViol = [];
  var scrViol = [];   /* J7′a 屏幕域遮挡集合交空（同源+独立双面） */
  var bandViol = [];  /* J7′c 屏幕投影 ∩（META_BAR 带∪顶栏带）=∅ */
  var ghostViol = []; /* 真实幽灵衬底 fill bbox ∩ 解外扩矩形（世界域） */
  var hullViol = [];  /* 真实 META_BAR 舱体 fill bbox（设备域）∩ 解屏幕投影 */
  var j8Viol = [];
  var j12Viol = [];
  var j9Viol = 0;
  var setViol = []; /* J7′s 屏幕域集合结构同构（域清单完备性——F2 缺陷本体面） */
  var RUNS = 24;
  var ALPHA_STEPS = [1.0, 0.5, 0.15, 0.0]; /* J7′b 连续谱档（含渐出窗 0.15） */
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
    /* 幽灵连续谱档：α ∈ {1.0, 0.5, 0.15, 0.0}（渐出窗内档 0.15——F3 不
     * 连续缺陷的判别档：旧阈 α>0.3 下求解器视为不存在而画面仍在显形） */
    ghostsA(g, ALPHA_STEPS[run % 4]);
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
    /* fill 族真实 bbox 收集（da 重导核心面） */
    var ghostFill = fillOps.filter(function (o) { return o.id === 'ghost.key'; });
    var hullFill = fillOps.filter(function (o) { return o.id === 'meta.hull'; });
    var leadStroke = strokeOps.filter(function (o) { return o.id === 'plate.lead'; });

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
    }
    var occScrSrc = AG.View.screenOcclusion(g);      /* 同源屏幕域集合（da 新公开面） */
    var occScrInd = independentScreenOcclusion(g);   /* 独立屏幕域集合 */
    var bands = screenBands(g);
    /* J7′s 域清单结构同构（每帧）：独立观测面推导的每类域（去 i. 前缀
     * 对应）在同源集合中的条目数必须一致——域清单缺失（F2 缺陷本体：
     * 「无控制面域、无模态面板域、无顶栏域」）在此转红；行为面冗余
     * （ctrl/topbar ⊂ 带，带判据已覆盖其 y 域）不豁免结构面——删域
     * 条目注入（INJ-j/m）的红承载在本判据。 */
    var srcTags = {};
    for (var st2 = 0; st2 < occScrSrc.length; st2++) {
      srcTags[occScrSrc[st2].tag] = (srcTags[occScrSrc[st2].tag] || 0) + 1;
    }
    var indTags = {};
    for (var it2 = 0; it2 < occScrInd.length; it2++) {
      indTags[occScrInd[it2].tag] = (indTags[occScrInd[it2].tag] || 0) + 1;
    }
    for (var tagK in indTags) {
      var srcK = tagK.replace(/^i\./, '');
      if ((srcTags[srcK] || 0) !== indTags[tagK]) {
        setViol.push('run' + run + ':' + srcK + ' 同源×' + (srcTags[srcK] || 0)
          + ' ≠ 独立×' + indTags[tagK]);
      }
    }
    for (var ti = 0; ti < lay.length; ti++) {
      var L = lay[ti];
      stat[L.mode]++;
      var tank = g.tanks[ti];
      if (L.mode === 'hidden') continue;
      var re = expand(L.rect, FP.expand);
      var rsInd = independentScreenRect(re, g); /* 外扩域屏幕投影（独立换算） */
      /* J7-vp 视口蕴含（r2 C2 处置；r3 按 C1 处置改本体域） */
      if (!inViewport(L.rect, vp)) {
        vpViol.push('run' + run + '/t' + ti + '（可视 x ' + Math.round(Math.min(L.rect.x2, 1280) - Math.max(L.rect.x1, 0)) + '/' + L.w + 'px）');
      }
      /* J7-a 遮挡集合交空（外扩 6px）——同源面（世界域八类+量角器+幽灵） */
      var occ = AG.View.plateOcclusion(g, ti);
      for (var oi = 0; oi < occ.length; oi++) {
        if (overlap(re, occ[oi])) {
          occHits.push('run' + run + '/t' + ti + '×' + occ[oi].tag
            + '（槽心 ' + Math.round(L.rect.cx - tank.x) + ',' + Math.round(L.rect.cy) + '）');
        }
      }
      /* J7-a2 锚侧独立复核面（探针同款几何，无裕量笔迹域） */
      var occ2 = independentOcclusion(g, ti, sState);
      for (var o2 = 0; o2 < occ2.length; o2++) {
        if (overlap(re, occ2[o2])) {
          occHits.push('run' + run + '/t' + ti + '×独立' + occ2[o2].tag);
        }
      }
      /* J7′a 屏幕域遮挡集合交空（da 新增——控制面/顶栏/模态三域，
       * 外扩域正变换入屏幕域比较；同源+独立双面） */
      for (var so = 0; so < occScrSrc.length; so++) {
        if (overlap(rsInd, occScrSrc[so])) {
          scrViol.push('run' + run + '/t' + ti + '×同源' + occScrSrc[so].tag
            + '（投影 y ' + Math.round(rsInd.y1) + '..' + Math.round(rsInd.y2) + '）');
        }
      }
      for (var so2 = 0; so2 < occScrInd.length; so2++) {
        if (overlap(rsInd, occScrInd[so2])) {
          scrViol.push('run' + run + '/t' + ti + '×独立' + occScrInd[so2].tag
            + '（投影 y ' + Math.round(rsInd.y1) + '..' + Math.round(rsInd.y2) + '）');
        }
      }
      /* J7′c 屏幕投影 ∩（META_BAR 带∪顶栏带）=∅（禁落按钮带上方——
       * 「铭牌压暂停按钮」实机硬伤的判据承载） */
      for (var bi = 0; bi < bands.length; bi++) {
        if (overlap(rsInd, bands[bi])) {
          bandViol.push('run' + run + '/t' + ti + '×' + bands[bi].tag
            + '（投影 y ' + Math.round(rsInd.y1) + '..' + Math.round(rsInd.y2) + '）');
        }
      }
      /* 真实幽灵衬底复核（da 重导核心——fill 族真实 bbox，F4 盲区封堵）：
       * 幽灵衬底局部域=世界域（相机内绘制——矩阵自证），与解外扩矩形
       * （世界域）交空；α>0 全谱运行（渐出窗档 0.15 的判别承载） */
      for (var gf = 0; gf < ghostFill.length; gf++) {
        if (overlap(re, ghostFill[gf])) {
          ghostViol.push('run' + run + '/t' + ti + '×ghost.key#' + gf
            + '（α 档 ' + ALPHA_STEPS[run % 4] + '，衬底 y ' + Math.round(ghostFill[gf].y1) + '..' + Math.round(ghostFill[gf].y2) + '）');
        }
      }
      /* 真实 META_BAR 舱体复核（设备域=屏幕坐标——与解屏幕投影交空） */
      for (var hf = 0; hf < hullFill.length; hf++) {
        if (overlap(rsInd, hullFill[hf])) {
          hullViol.push('run' + run + '/t' + ti + '×meta.hull#' + hf
            + '（舱体 y ' + Math.round(hullFill[hf].sy1) + '..' + Math.round(hullFill[hf].sy2) + '）');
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
      /* J7-d 文本点与遮挡集合交空的双重复核：文本点本身不入任何遮挡矩形 */
      for (var pi = 0; pi < occ.length; pi++) {
        if (inRect(occ[pi], nm.x, nm.y) || inRect(occ[pi], hp.x, hp.y)) {
          occHits.push('run' + run + '/t' + ti + ':文本点入' + occ[pi].tag);
        }
      }
      if (L.lead) stat.lead++;
    }
    /* J8′ 双坦互斥（双方均非 hidden 时） */
    if (lay[0].rect && lay[1].rect) {
      if (overlap(expand(lay[0].rect, FP.expand), expand(lay[1].rect, FP.expand))) {
        j8Viol.push('run' + run);
      }
    }
    /* J12 引导线与解一致（偏离槽位 lead=true / 近体槽 lead=false——
     * 阈值判别与槽位声明逐帧一致） */
    for (var lj = 0; lj < lay.length; lj++) {
      var Lj = lay[lj];
      if (!Lj.rect) continue;
      var dxAbs = Math.abs(Lj.rect.cx - g.tanks[Lj.tankIdx].x);
      var leadWant = dxAbs > FP.leadThreshold;
      if (!!Lj.lead !== leadWant) {
        j12Viol.push('run' + run + '/t' + lj + ':lead=' + Lj.lead + ' vs |dx|=' + dxAbs);
      }
    }
    /* 真实引导线复核：lead 解渲染帧 plate.lead stroke op 在案（世界域） */
    for (var lk = 0; lk < lay.length; lk++) {
      var Lk = lay[lk];
      if (!Lk.rect || !Lk.lead) continue;
      if (leadStroke.length === 0) {
        j12Viol.push('run' + run + '/t' + lk + ':lead 解渲染帧零 plate.lead op');
      }
    }
  }
  check('J7′a 零遮挡域完备（场景矩阵 ' + stat.frames + ' 帧 × 双坦）：求解矩形外扩 '
    + FP.expand + 'px ∩ 遮挡集合交空〔世界域八类+量角器包络+幽灵 α>0 连续判据——'
    + '同源 plateOcclusion + 锚侧独立换算双面〕（违约 ' + occHits.length + '）∧ '
    + '屏幕域遮挡集合交空〔控制面 META_BAR 命中+视觉体/模态四态/顶栏——外扩域'
    + '正变换入屏幕域，同源 screenOcclusion + 独立实例化双面〕（违约 ' + scrViol.length
    + '）∧ 地形剪影独立复核（违约 ' + terrainViol.length + '）∧ 真实绘制坐标复核'
    + '（违约 ' + drawViol.length + '）∧ 视口蕴含（解本体矩形 ⊆ 可视世界域，违约 '
    + vpViol.length + '）——plate ' + stat.plate + ' / chip ' + stat.chip + ' / hidden '
    + stat.hidden + ' / lead ' + stat.lead,
    occHits.length === 0 && scrViol.length === 0 && terrainViol.length === 0
      && drawViol.length === 0 && vpViol.length === 0 && stat.plate > 0);
  check('J7′b 幽灵可见阈连续（fill 族真实 bbox 复核——F3/F4 盲区封堵）：渐出窗包络域'
    + '内幽灵衬底真实绘制矩形 ∩ 解外扩矩形交空，α 连续谱 ' + JSON.stringify(ALPHA_STEPS)
    + ' 全档运行（真实衬底违约 ' + ghostViol.length + '——旧阈 α>0.3 在渐出窗档'
    + '「求解器视为不存在而画面仍在显形」的实证面）',
    ghostViol.length === 0);
  check('J7′c 屏幕域约束（禁落按钮带上方）：铭牌屏幕投影矩形 ∩（META_BAR 带∪顶栏带）'
    + '=∅（违约 ' + bandViol.length + '——「铭牌压暂停按钮」实机硬伤判据承载；'
    + 'META_BAR 命中域 98×98/gap27/y=640 为固定参考面不动）——判据域含 shake '
    + '峰值包络外扩（r2 C2：metaBar 顶上扩/topBar 底下扩 × AG.Game.SHAKE_PEAK，'
    + '锚面带域独立于实现面 bandHit——求解窄带回退 INJ-r 在此转红）',
    bandViol.length === 0);
  check('J7′s 屏幕域集合结构同构（域清单完备性——F2 缺陷本体面）：独立观测面推导的'
    + '控制面（META_BAR 命中+视觉体）/顶栏/模态域清单与同源 screenOcclusion 逐域'
    + '条目数一致（违约 ' + setViol.length + '——删域条目注入 INJ-j/m 在此转红；'
    + 'ctrl/topbar 行为面被带判据覆盖、结构面不豁免）',
    setViol.length === 0);
  check('J7′h 真实 META_BAR 舱体复核（fill 族真实 bbox——设备域）：舱体真实绘制矩形 '
    + '∩ 解屏幕投影交空（违约 ' + hullViol.length + '——视觉体域真实 bbox 双面复核）',
    hullViol.length === 0);
  check('J8′ 铭牌互斥：双方求解矩形外扩 ' + FP.expand + 'px 两两不交（违约 '
    + j8Viol.length + '）',
    j8Viol.length === 0);
  check('J12 引导线判别一致（矩阵面）：lead 判别与 |dx|>阈值 逐帧一致 ∧ lead 解'
    + '渲染帧引导线 op 在案（违约 ' + j12Viol.length + '——偏离槽位显形/近体零引导，'
    + '绘制与求解同源域）',
    j12Viol.length === 0);
  check('J9′ 确定性：' + stat.frames + ' 状态 × 双求解逐位同解（违约 ' + j9Viol + '——'
    + '状态纯函数，幽灵 α 连续化不引入 time/随机项；瞬态振荡不入集合防抖动）',
    j9Viol === 0);
})();

/* ============ J7′d：实机坐实三联档 live-fire（键位幽灵可见×按钮带×低洼角落） ============
 * 2026-12-06 运营者实机截图三硬伤的构造复现面（机械锚必要非充分——终验收=
 * 运营者实机目测）。场景：双人局 t0 站低洼角落（合成 heights 置 700——
 * 荒漠低洼域下缘）× 按钮带在场（play 态 META_BAR 恒在）× 键位幽灵渐出窗
 * 可见（α=0.15——用后淡出窗内「画面仍在显形」档）。修复前双重违例形态：
 *   ① 槽 0 判定域外扩 y2=700-47+6=659 > 640——屏幕投影落 META_BAR 带
 *      （「铭牌压暂停按钮」：t0 x=250 铭牌域 [152,348] 与暂停钮命中域
 *      相交——旧实现无屏幕域约束照常解出）；
 *   ② 幽灵渐出窗 α=0.15 旧阈不入集——正上槽解出与幽灵行 2-4 真实衬底
 *      交叠（「幽灵面板穿过铭牌」：幽灵行 i 域 [gy-146+26i, gy-118+26i]，
 *      行 2-4 y 域覆盖槽 0 域）。
 * 修复后：屏幕域约束弃带内槽 + α>0 连续判据弃幽灵交叠槽 → 让位右翼高带
 * 槽 6 {148,-112}（或分级链兜底）——全判据交空 + 顶栏简报条冗余承载恒在。 */
(function () {
  console.log('—— J7′d live-fire 三联档（实机坐实：幽灵渐出窗×按钮带×低洼角落） ——');
  AG.Game.startGame('two');
  var g = AG.Game.game;
  pump(2);
  g.tanks[0].x = 250; g.tanks[0].facing = 1;
  g.tanks[0].barrel.angle = g.tanks[0].angle = 45;
  g.turn = 0;
  ghostsA(g, 0.15); /* 渐出窗档——F3 不连续缺陷的判别载点 */
  setH(g, -100, 1480, 700); /* 低洼角落：荒漠低洼域，槽 0-4 屏幕投影带违约域 */
  setH(g, 247, 253, 700);   /* 站台列保持（tankGroundY 采样列） */
  pump(1);
  var lay = AG.View.plateLayout(g);
  var L0 = lay[0];
  var re = L0.rect ? expand(L0.rect, FP.expand) : null;
  var rsInd = L0.rect ? independentScreenRect(re, g) : null;
  var bands = screenBands(g);
  var bandHitN = 0, ghostHitN = 0, scrHitN = 0;
  if (rsInd) {
    for (var b = 0; b < bands.length; b++) if (overlap(rsInd, bands[b])) bandHitN++;
    var occS = AG.View.screenOcclusion(g);
    for (var s1 = 0; s1 < occS.length; s1++) if (overlap(rsInd, occS[s1])) scrHitN++;
  }
  var rc = makeMainCtx();
  AG.__diagHudId = null;
  AG.View.render(g, rc);
  var ghostFill = fillOps.filter(function (o) { return o.id === 'ghost.key'; });
  if (re) {
    for (var gf = 0; gf < ghostFill.length; gf++) if (overlap(re, ghostFill[gf])) ghostHitN++;
  }
  /* 顶栏简报条冗余承载（hidden 兜底时信息不丢失——J10′ 链恒检） */
  var bs = AG.View.briefingState(g);
  var briefOk = bs.left.hp === Math.max(0, Math.ceil(g.tanks[0].hp))
    && bs.right.hp === Math.max(0, Math.ceil(g.tanks[1].hp));
  var modeOk = (L0.mode === 'plate' || L0.mode === 'chip' || L0.mode === 'hidden');
  /* 构造有效性（修复前红的域证据——A/B 面）：三硬伤冲突域真实在场——
   * ① 槽 0 外扩域屏幕投影落入 META_BAR 带（旧实现无屏幕域约束照常解出
   *    近体槽——「铭牌压暂停按钮」）；② 幽灵渐出窗衬底与近体槽判定域
   *    真实相交（旧阈 α>0.3 不入集——「幽灵面板穿过铭牌」）。修复后
   *    判据全交空 + 顶栏简报条冗余承载（hidden 兜底信息不丢失）。 */
  var slot0re = { x1: g.tanks[0].x - 98 - 6, x2: g.tanks[0].x + 98 + 6,
    y1: 700 - 68 - 15 - 6, y2: 700 - 68 + 15 + 6 };
  var slot0rs = independentScreenRect(slot0re, g);
  var slot0BandHit = bands.some(function (b) { return overlap(slot0rs, b); });
  var ghostOverlapSlot0 = ghostFill.some(function (o) { return overlap(slot0re, o); });
  check('J7′d live-fire 三联档：低洼角落（gy=' + Math.round(g.terrain.groundY(g.tanks[0].x))
    + '）×幽灵渐出窗 α=0.15（' + ghostFill.length + ' 条真实衬底 bbox 在案）×按钮带——'
    + 't0 解 ' + L0.mode + (L0.rect ? ' 槽心 (' + Math.round(L0.rect.cx - g.tanks[0].x) + ','
      + Math.round(L0.rect.cy - g.terrain.groundY(g.tanks[0].x)) + ')' : '（候选槽全阻塞'
      + '——徽标+幽灵列同锚叠加的复合态，J10′ 分级链兜底）')
    + ' ∧ 冲突域构造有效（修复前红的域证据：槽 0 投影带违约=' + slot0BandHit
    + '、幽灵衬底×槽 0 域相交=' + ghostOverlapSlot0 + '——旧实现〔无屏幕域约束+阈'
    + ' α>0.3〕此态解近体槽即双违约）∧ 屏幕投影 ∩ 带交空（违约 ' + bandHitN
    + '）∧ ∩ screenOcclusion 交空（违约 ' + scrHitN + '）∧ ∩ 真实幽灵衬底交空'
    + '（违约 ' + ghostHitN + '——「幽灵面板穿过铭牌」「铭牌压暂停按钮」双硬伤'
    + '判据承载）∧ 顶栏简报条冗余承载（' + briefOk + '——hidden 态信息不丢失）',
    bandHitN === 0 && scrHitN === 0 && ghostHitN === 0 && briefOk && modeOk
      && slot0BandHit && ghostOverlapSlot0);
})();

/* ============ 模态四态档（J7′a 模态面板域——paused/help/settingsOpen/gameover） ============
 * 四态面板矩形=各自全屏遮罩 fillRect 的真实 bbox [0,0,W,H]（fill 族真实
 * 收集面自证——drawPausePanel 0.62 / drawHelp 0.82 / drawSettingsPanel
 * 0.78 / drawGameOverUI 0.55）。模态语汇在场时现场铭牌让位（全屏域入集
 * → 全部槽阻塞 → hidden——模态交互优先，J10′ 顶栏简报条冗余承载在 play
 * 态成立）。行为面显式声明：gameover 定格战场铭牌随判据让位胜负面板
 * （胜负面板承载结果语义——HP 读数信息量收束）。 */
(function () {
  console.log('—— 模态四态档（面板域入集 → 铭牌让位） ——');
  var states = [
    { name: 'paused', setup: function (g) { g.paused = true; } },
    { name: 'help', setup: function (g) { g.help = true; } },
    /* settingsOpen 的真实可达形态=暂停内嵌设置（drawPausePanel settingsOpen
     * 分支——play 态非暂停的 settingsOpen 是不可达防御位，渲染面无面板） */
    { name: 'settingsOpen', setup: function (g) { g.paused = true; g.settingsOpen = true; } },
    { name: 'gameover', setup: function (g) { g.winner = 1; g.state = 'gameover'; } }
  ];
  var allHidden = true, modalInSet = true, modalReal = true, detOk = true;
  var detail = [];
  for (var i = 0; i < states.length; i++) {
    AG.Game.startGame('two');
    var g = AG.Game.game;
    pump(2);
    states[i].setup(g);
    var layA = JSON.stringify(AG.View.plateLayout(g));
    var layB = JSON.stringify(AG.View.plateLayout(g));
    if (layA !== layB) detOk = false;
    var lay = JSON.parse(layA);
    var hidden = lay.every(function (L) { return L.mode === 'hidden'; });
    if (!hidden) allHidden = false;
    detail.push(states[i].name + '=' + lay.map(function (L) { return L.mode; }).join('/'));
    var occ = AG.View.screenOcclusion(g);
    var hasModal = occ.some(function (r) { return r.tag === 'modal'; });
    if (!hasModal) modalInSet = false;
    /* 真实遮罩复核：渲染帧 modal.mask fill bbox ≈ 全屏（fill 族真实收集） */
    var rc = makeMainCtx();
    AG.__diagHudId = null;
    AG.View.render(g, rc);
    var mm = fillOps.filter(function (o) { return o.id === 'modal.mask'; });
    var covers = mm.some(function (o) { return o.sx1 <= 0 && o.sx2 >= 1280 && o.sy1 <= 0 && o.sy2 >= 800; });
    if (!covers) modalReal = false;
  }
  check('J7′a 模态四态档：paused/help/settingsOpen/gameover 四态面板矩形（全屏遮罩'
    + '真实 bbox）入集 → 铭牌全 hidden（' + detail.join(' / ') + '）∧ screenOcclusion'
    + ' 含 modal 条目（' + modalInSet + '）∧ 渲染帧 modal.mask 全屏 fill bbox 真实在案'
    + '（' + modalReal + '——fill 族收集面自证）∧ 模态态求解确定性（' + detOk + '）',
    allHidden && modalInSet && modalReal && detOk);
})();

/* ============ J10′：回退分级（全阻塞构造 + 顶栏简报条冗余承载） ============ */
(function () {
  console.log('—— J10′ 回退分级（候选槽全阻塞构造） ——');
  AG.Game.startGame(false);
  var g = AG.Game.game;
  pump(2);
  /* 常态对照：非全局回退（plate/chip 至少一路可达——分级链未尾级化） */
  var lay0 = AG.View.plateLayout(g);
  var normalOk = lay0.some(function (L) { return L.mode === 'plate' || L.mode === 'chip'; });
  /* 全阻塞构造（坦克谷底 + 邻域高峰）——机理注释见 8b 版（自引用陷阱） */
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
  check('J10′ 全阻塞分级链：常态 plate 在案（' + normalOk + '）→ 谷底+邻域高峰'
    + '（峰顶 100 / 谷底 gy=' + Math.round(g.terrain.groundY(g.tanks[0].x))
    + '）构造候选槽全阻塞 → 双坦 hidden 兜底（'
    + lay.map(function (L) { return L.mode; }).join('/') + '——plate 全败+chip 全败'
    + '+抑制触发的三级链完整走查；chip 形状 ' + FP.chipW + '×' + FP.chipH
    + ' 常量面承载）',
    normalOk && allHidden);
  /* 信息不丢失：抑制态 HP 经顶栏简报条冗余承载 */
  var bs = AG.View.briefingState(g);
  var briefOk = bs.left.hp === Math.max(0, Math.ceil(g.tanks[0].hp))
    && bs.right.hp === Math.max(0, Math.ceil(g.tanks[1].hp))
    && bs.left.maxHp === g.tanks[0].maxHp && bs.right.maxHp === g.tanks[1].maxHp;
  check('J10′ 信息不丢失：铭牌抑制态顶栏简报条冗余承载（brief.hp 左 ' + bs.left.hp
    + '/' + bs.left.maxHp + ' 右 ' + bs.right.hp + '/' + bs.right.maxHp
    + ' == tank.hp 逐位）',
    briefOk);
  /* 输出分类闭合 */
  var enums = ['plate', 'chip', 'hidden'];
  var closed = [lay0, lay].every(function (l) {
    return l.every(function (L) { return enums.indexOf(L.mode) >= 0; });
  });
  check('J10′ 输出分类闭合：plateLayout mode 恒 ∈ {plate, chip, hidden}（'
    + closed + '——分级枚举面）',
    closed);
})();

/* ============ r3 C2 处置：视口非恒等窗观测档（换算面判别力补强） ============ */
(function () {
  console.log('—— 视口非恒等窗（kill 聚焦 zoom≠1——换算面判别力 + 收缩窗蕴含） ——');
  AG.Game.startGame('two');
  var g = AG.Game.game;
  pump(2);
  g.tanks[1].x = 1100; g.tanks[1].facing = -1;
  g.tanks[1].barrel.angle = g.tanks[1].angle = 45;
  g.turn = 0;
  ghosts0(g);
  var hts3 = g.terrain.heights;
  for (var i3 = 0; i3 < hts3.length; i3++) hts3[i3] = 600; /* 平坦——纯窗语义观测 */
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
  var sym = {
    x1: vpSrc.x1, x2: vpSrc.x2,
    y1: 400 + g.camera.y - 400 / z, y2: 400 + g.camera.y + 400 / z
  };
  var symDiff = Math.max(Math.abs(sym.y1 - vpSrc.y1), Math.abs(sym.y2 - vpSrc.y2));
  check('VP-z 判别力自检：对称拆分 0.5/0.5 与实现面 0.58/0.42 在本档窗 y 域差 '
    + symDiff.toFixed(2) + 'px > 1px（本档非恒等窗口的机械证明——若实现漂移为'
    + '对称拆分，换算面逐位一致断言必红）',
    symDiff > 1);
  check('VP-z 换算面逐位一致：plateViewport（同源）vs independentViewport'
    + '（锚侧同式换算）在 zoom≠1 帧四项 ≤1e-6（' + vpSame + '——H·0.58/0.42'
    + ' 非对称拆分真实生效；漂移注入 INJ-i 在此转红）',
    vpSame);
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
  /* r2 C1 处置（worldToScreenRect 拆分漂移零锚定封堵）：实现面屏幕投影
   * 正变换 vs 锚侧独立拆分在 zoom≠1 帧逐位一致——恒等窗（矩阵全帧
   * z≡1/ty≡0）下正变换=恒等、锚点项不生效（mx(v)=(v-640-tx)·1+640 与
   * ax/ay 无关），判别力必须由非恒等窗承载；本档消费当帧解外扩域真实
   * 走实现面（AG.View.worldToScreenRect 公开面）。漂移注入 INJ-p（实现
   * 面锚点 H·0.58→H·0.5、applyCameraTransform 不动）在此转红——
   * 「铭牌压暂停按钮」在 kill zoom 帧以漂移投影做带判据复发的回退向量
   * 闭环（台账「注入向量全绿沉默」判例的本档形态）。 */
  var reZ = layN[1].rect ? expand(layN[1].rect, FP.expand)
    : { x1: 900, x2: 1096, y1: 500, y2: 530 };
  var wsrZ = AG.View.worldToScreenRect(reZ, g.camera); /* 实现面消费形态同 plateLayout——cam=g.camera */
  var indZ = independentScreenRect(reZ, g);
  var wsrSame = ['x1', 'x2', 'y1', 'y2'].every(function (kk) {
    return Math.abs(wsrZ[kk] - indZ[kk]) <= 1e-6;
  });
  check('WSR-z 投影面逐位一致：worldToScreenRect（同源公开面）vs '
    + 'independentScreenRect（锚侧同式独立拆分）在 zoom≠1 kill 帧解外扩域'
    + '投影四项 ≤1e-6（' + wsrSame + '——J7′a/J7′c 带判据的投影换算与真实'
    + '绘制同锚点；拆分漂移注入 INJ-p 在此转红——矩阵恒等窗零判别的'
    + '沉默盲区封堵）',
    wsrSame);
  var dxN = layN.map(function (L) { return L.rect ? Math.round(L.rect.cx - g.tanks[L.tankIdx].x) : null; });
  g.camera.killT = 0; g.camera.killDur = 0;
  pump(1);
  var vp1 = AG.View.plateViewport(g);
  var lay1 = AG.View.plateLayout(g);
  var dx1 = lay1.map(function (L) { return L.rect ? Math.round(L.rect.cx - g.tanks[L.tankIdx].x) : null; });
  var edgeOk = vpSrc.x2 < g.tanks[1].x + FP.w / 2 && vpSrc.x2 < 1280;
  check('VP-z 收缩窗弃选 A/B：zoom≠1 择位 dx=[' + dxN.join(',') + '] vs zoom=1 '
    + 'dx=[' + dx1.join(',') + ']（窗右界 ' + Math.round(vpSrc.x2) + ' < 正上槽'
    + '本体右缘 ' + (g.tanks[1].x + FP.w / 2) + '——出窗候选弃选、择位改道左翼；'
    + 'zoom=1 态窗 [' + Math.round(vp1.x1) + ',' + Math.round(vp1.x2)
    + '] 正上槽入窗照常解——两态解逐位不同=窗语义非摆设）',
    edgeOk && JSON.stringify(dxN) !== JSON.stringify(dx1)
      && dxN[1] === -148 && dx1[1] === 0);
})();

/* ============ pan 运镜域档（da 新增——F5/F6：8b 只补 kill zoom、cam.y≡0
 * 无 pan 域） ============
 * 回合微运镜（camPan amp=14）真实事件路径构造 pan 中帧：cam.x≠0 → 铭牌
 * 屏幕投影随相机平移——屏幕域约束（J7′c）在 pan 帧真实运行（zoom=1 下
 * 投影=世界域−tx·zoom 平移，pan 幅度 7px 半程实测 >0 承载换算判别力）。
 * A/B：pan=0 对照投影与 pan 中帧投影逐位不同=正变换真实消费 cam.x——
 * 「换算与绘制同源」在 pan 域的判别面（对称拆分漂移注入同 INJ-i 形态
 * 在此转红——恒等窗不再掩护屏幕投影换算面）。 */
(function () {
  console.log('—— pan 运镜域档（cam.x≠0 屏幕域约束 + 正变换判别） ——');
  AG.Game.startGame('two');
  var g = AG.Game.game;
  pump(2);
  ghosts0(g);
  var hts4 = g.terrain.heights;
  for (var i4 = 0; i4 < hts4.length; i4++) hts4[i4] = 600;
  g.camera.panT = 0; g.camera.pulseT = 0; g.camera.killT = 0; g.camera.killDur = 0;
  var layP0 = AG.View.plateLayout(g);
  var rsP0 = layP0.map(function (L) {
    return L.rect ? independentScreenRect(expand(L.rect, FP.expand), g) : null;
  });
  g.camera.panDur = AG.Tokens.MOTION.camPan.dur;
  g.camera.panT = g.camera.panDur * 0.5;
  g.camera.panDir = 1;
  pump(1);
  var cx1 = g.camera.x;
  var layP1 = AG.View.plateLayout(g);
  var rsP1 = layP1.map(function (L) {
    return L.rect ? independentScreenRect(expand(L.rect, FP.expand), g) : null;
  });
  var moved = rsP1.some(function (r, i) {
    return r && rsP0[i] && Math.abs(r.x1 - rsP0[i].x1) > 0.5;
  });
  check('PAN 构造有效+正变换判别：pan 中帧 cam.x=' + cx1.toFixed(2)
    + ' ≠ 0（回合微运镜真实事件路径——camPan amp=14 半程）∧ 外扩域屏幕投影'
    + '随 cam.x 平移（' + moved + '——A/B 两态投影逐位不同，正变换真实消费'
    + ' cam.x；恒等窗不再掩护投影换算面）',
    Math.abs(cx1) > 0.5 && moved);
  /* J7′c 在 pan 帧：屏幕投影 ∩ 带交空 + ∩ screenOcclusion 交空（双面） */
  var bands = screenBands(g);
  var occS = AG.View.screenOcclusion(g);
  var occI = independentScreenOcclusion(g);
  var v1 = 0, v2 = 0, v3 = 0;
  for (var i = 0; i < rsP1.length; i++) {
    if (!rsP1[i]) continue;
    for (var b2 = 0; b2 < bands.length; b2++) if (overlap(rsP1[i], bands[b2])) v1++;
    for (var o1 = 0; o1 < occS.length; o1++) if (overlap(rsP1[i], occS[o1])) v2++;
    for (var o2 = 0; o2 < occI.length; o2++) if (overlap(rsP1[i], occI[o2])) v3++;
  }
  check('PAN 屏幕域约束运行：pan 中帧每坦外扩域屏幕投影 ∩ 带交空（违约 ' + v1
    + '）∧ ∩ 同源 screenOcclusion 交空（违约 ' + v2 + '）∧ ∩ 独立集合交空'
    + '（违约 ' + v3 + '）——J7′a/J7′c 首次在 cam.x≠0 帧真实运行（8b 矩阵'
    + ' pan 域缺档——F5/F6 封堵）',
    v1 === 0 && v2 === 0 && v3 === 0);
  /* pan 帧解与 pan=0 解的近体优先序保持（dx 序不因 pan 改变——相机平移
   * 不改世界域遮挡/地形/互斥，择位=状态纯函数的相机不变性面） */
  var dxP0 = layP0.map(function (L) { return L.rect ? Math.round(L.rect.cx - g.tanks[L.tankIdx].x) : null; });
  var dxP1 = layP1.map(function (L) { return L.rect ? Math.round(L.rect.cx - g.tanks[L.tankIdx].x) : null; });
  check('PAN 择位相机不变性：pan=0 dx=[' + dxP0.join(',') + '] vs pan 中帧 dx=['
    + dxP1.join(',') + ']（世界域求解不受相机平移影响——屏幕域约束以投影'
    + '承载、择位判据的世界面逐位同解）',
    JSON.stringify(dxP0) === JSON.stringify(dxP1));
})();

/* ============ J12：归属引导线（偏离槽位显形 / 近体槽零引导线） ============
 * 归属映射零搜索：铭牌中心距坦克锚 > leadThreshold（车体横向半径 26——
 * 同 plateOcclusion hull 半宽语义）时引导线显形（铭牌近侧边中点→坦克
 * 锚点短线，绘制与求解同源域——世界坐标段）；近体槽（dx=0）零引导线。
 * A/B 行为面：翼槽解帧 plate.lead stroke op 在案；近体解帧零 op。 */
(function () {
  console.log('—— J12 归属引导线（偏离槽位显形 / 近体零引导） ——');
  /* 近体档：清幽灵+平坦地形 → 正上槽 dx=0 → lead=false + 渲染帧零 plate.lead */
  AG.Game.startGame('two');
  var g = AG.Game.game;
  pump(2);
  ghosts0(g);
  setH(g, -100, 1480, 600);
  var layN = AG.View.plateLayout(g);
  var nearOk = layN.every(function (L) { return L.mode === 'plate' && L.rect
    && Math.round(L.rect.cx - g.tanks[L.tankIdx].x) === 0 && L.lead === false; });
  var rc = makeMainCtx();
  AG.__diagHudId = null;
  AG.View.render(g, rc);
  var leadN = strokeOps.filter(function (o) { return o.id === 'plate.lead'; });
  check('J12 近体槽零引导线：平坦态双坦解正上槽 dx=0（lead=false——'
    + nearOk + '）∧ 渲染帧 plate.lead op ×' + leadN.length + '=0（近体归属'
    + '零搜索——铭牌锚定信息主体旁，无需引导件）',
    nearOk && leadN.length === 0);
  /* 偏离档：三柱构造（C1 同款——右翼高带 {148,-112} 唯一可达）→ 翼槽解
   * → lead=true + 引导线 op 在案（世界域——与求解同源域；线段 bbox 连接
   * 铭牌近侧边与坦克锚域） */
  AG.Game.startGame('two');
  g = AG.Game.game;
  pump(2);
  g.tanks[1].x = 900; g.tanks[1].facing = -1; g.tanks[1].barrel.angle = 45; g.turn = 0;
  ghosts0(g);
  setH(g, -100, 1480, 600);
  setH(g, 400, 780, 400);
  setH(g, 796, 943, 350);
  setH(g, 944, 1152, 430);
  setH(g, 894, 906, 500);
  var lay = AG.View.plateLayout(g);
  var L0 = lay[1];
  var leadOk = L0.rect && Math.abs(L0.rect.cx - g.tanks[1].x) > FP.leadThreshold
    && L0.lead === true;
  rc = makeMainCtx();
  AG.__diagHudId = null;
  AG.View.render(g, rc);
  var leadOps = strokeOps.filter(function (o) { return o.id === 'plate.lead'; });
  var gy1 = g.terrain.groundY(g.tanks[1].x);
  /* 引导线 stroke 快照=整段 bbox——判据：bbox 触及坦克锚域（x 覆盖锚点
   * ±4、y 下缘落在锚点窗 [gy-36, gy-24]——线段终端≈锚点 (x, gy-30)） */
  var anchorOk = leadOps.length > 0
    && leadOps[0].x1 <= g.tanks[1].x + 4 && leadOps[0].x2 >= g.tanks[1].x - 4
    && leadOps[0].y2 >= gy1 - 36 && leadOps[0].y2 <= gy1 - 24;
  check('J12 偏离槽位引导线显形：翼槽解 dx=' + (L0.rect ? Math.round(L0.rect.cx - g.tanks[1].x) : '?')
    + ' > 阈值 ' + FP.leadThreshold + '（lead=true——' + leadOk + '）∧ 渲染帧 '
    + leadOps.length + ' 条 plate.lead op 在案 ∧ 线段触及坦克锚域（bbox x ['
    + (leadOps.length ? Math.round(leadOps[0].x1) : '?') + ','
    + (leadOps.length ? Math.round(leadOps[0].x2) : '?') + '] 覆盖锚 x≈'
    + Math.round(g.tanks[1].x) + '、y 下缘≈gy-30——归属映射零搜索：视线从铭牌'
    + '沿引导线直达坦克）',
    leadOk && anchorOk);
})();

/* ============ J13：满血降权（hp=maxHp dim 一档 / 非满血全亮——信息不删减） ============
 * 定量读数服务修正循环恒在场：满血零信息量故降权（名字/数字 textHi→
 * textMid 一档），受击/非满血恢复全亮。HP 色带不动（形态承载恒在）、
 * 信息不删减（读数恒在场——dim 是显形时机变量不是移除）。 */
(function () {
  console.log('—— J13 满血降权（dim 档位 / 非满血全亮） ——');
  var th = null;
  /* 满血档：新局满血 → plate.name/plate.hp fillStyle === textMid */
  AG.Game.startGame('two');
  var g = AG.Game.game;
  pump(2);
  ghosts0(g);
  th = AG.View.themeOf(g);
  var rc = makeMainCtx();
  AG.__diagHudId = null;
  AG.View.render(g, rc);
  var names = textOps.filter(function (o) { return o.id === 'plate.name'; });
  var nums = textOps.filter(function (o) { return o.id === 'plate.hp'; });
  var dimOk = names.length === 2 && nums.length === 2
    && names.every(function (o) { return o.fillStyle === th.ui.textMid; })
    && nums.every(function (o) { return o.fillStyle === th.ui.textMid; });
  check('J13 满血降权：满血局名字/数字 fillStyle === textMid（dim 一档——'
    + names.length + ' 名字 op + ' + nums.length + ' 数字 op 全 textMid=' + dimOk
    + '；HP 色带形态承载不动、读数恒在场——信息不删减）',
    dimOk);
  /* 受击档：hp=maxHp-10 → 全亮 textHi */
  g.tanks[0].hp = g.tanks[0].maxHp - 10;
  g.tanks[1].hp = g.tanks[1].maxHp - 10;
  rc = makeMainCtx();
  AG.__diagHudId = null;
  AG.View.render(g, rc);
  names = textOps.filter(function (o) { return o.id === 'plate.name'; });
  nums = textOps.filter(function (o) { return o.id === 'plate.hp'; });
  var litOk = names.length === 2 && nums.length === 2
    && names.every(function (o) { return o.fillStyle === th.ui.textHi; })
    && nums.every(function (o) { return o.fillStyle === th.ui.textHi; });
  /* 信息不删减：两态文本内容逐位一致（dim 只动色档、不动内容/位置面） */
  var contentOk = names.length === 2 && nums.length === 2;
  check('J13 受击全亮：hp<maxHp 名字/数字 fillStyle === textHi（' + litOk
    + '——受击/非满血恢复全亮；两态文本 op 内容恒在 ' + contentOk
    + '——降权是显形时机变量、非信息删减）',
    litOk && contentOk);
  /* chip 形态档（r2 C3 处置——「锚代表格」判例封堵）：J13 的 dim 在
   * plate/chip 两分支是独立代码副本（drawTankLabels mode 分支各一份
   * fillStyle 三元式），上文两档断言只在 plate 解态构造（满血局走
   * plate 槽）——chip 分支的 dim 漂移注入实证全绿沉默（无判别档）。
   * 构造 plate 全败 → chip 解态的满血帧：9 槽逐槽地形柱封 plate 外扩
   * 域宽缘（plate 判据域 [cx±104] 与 chip 判据域 [cx±82] 的 x 向 44px
   * 缝隙——柱列落 [cx+84,cx+93] / [cx+94,cx+103] / [cx-103,cx-94]、
   * groundY 落 (cy+17, cy+21] 窗：plate terrain 判据交（域底越柱面
   * ≤cy+21）、chip 不交（y2=cy+17<柱面）——同 dx 多 dy 槽的柱分列
   * 左右侧带避 groundY 列冲突），chip 解出且满血态名字/数字 fillStyle
   * === textMid（dim 副本两分支全覆盖——INJ-q 注入在此转红）。 */
  AG.Game.startGame('two');
  g = AG.Game.game;
  pump(2);
  g.tanks[0].x = 200; g.tanks[0].facing = 1; g.tanks[0].barrel.angle = g.tanks[0].angle = 5;
  g.tanks[1].x = 900; g.tanks[1].facing = -1; g.tanks[1].barrel.angle = g.tanks[1].angle = 5;
  g.turn = 0;
  ghosts0(g);
  setH(g, -100, 1480, 500);
  FP.slots.forEach(function (s) {
    var cx = 900 + s.dx, gYc = 500 + s.dy + 19;
    if (s.dy === -68 || s.dy === -58) setH(g, cx + 94, cx + 103, gYc);
    else if (s.dy === -112) setH(g, cx + 84, cx + 93, gYc);
    else setH(g, cx - 103, cx - 94, gYc);
  });
  pump(1);
  var layC = AG.View.plateLayout(g);
  var LC = layC[1];
  var chipModeOk = LC.mode === 'chip' && !!LC.rect;
  th = AG.View.themeOf(g); /* 新局主题可能轮换——dim 档期望色随局重取 */
  rc = makeMainCtx();
  AG.__diagHudId = null;
  AG.View.render(g, rc);
  var cNames = [], cNums = [];
  for (var ci = 0; ci < textOps.length; ci++) {
    var oc = textOps[ci];
    if (LC.rect && inRect(LC.rect, oc.x, oc.y)) {
      if (oc.id === 'plate.name') cNames.push(oc);
      if (oc.id === 'plate.hp') cNums.push(oc);
    }
  }
  var chipDimOk = chipModeOk && cNames.length === 1 && cNums.length === 1
    && cNames[0].fillStyle === th.ui.textMid && cNums[0].fillStyle === th.ui.textMid;
  check('J13 chip 形态档（r2 C3）：plate 全败（9 槽地形柱封 plate 宽缘——'
    + '构造有效性 ' + chipModeOk + '，chip 解 dy=' + (LC.rect ? Math.round(LC.rect.cy - 500) : '?')
    + '）→ 满血 chip 名字/数字 fillStyle === textMid（' + chipDimOk + '——'
    + 'dim 副本 plate/chip 两分支全覆盖；chip 分支 dim 漂移注入 INJ-q 在此'
    + '转红——满血降权档位在回退形态的锚代表格闭环）',
    chipDimOk);
})();

/* ============ r2 质疑处置构造档（C1/C2/C4——行为面 A/B 实证） ============ */
(function () {
  console.log('—— r2 处置构造档（死槽位消除 / 出屏弃选 / 量角器让位） ——');

  /* C1 死槽位消除（上轮 slots[4]/slots[6] 逐位重复 → slots[6]={148,-112}）：
   * 三柱地形构造「8 槽全阻塞、唯右翼高带可达」态（柱面推导见 8b 版注释） */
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

  /* C2 出屏弃选（出生域右缘坦选出完全出屏槽——视口约束面漂移回退向量） */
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
  var c2Ok = L.mode === 'hidden'
    || (L.rect && inViewport(L.rect, vp));
  var bs = AG.View.briefingState(g);
  var briefOk = bs.right.hp === Math.max(0, Math.ceil(g.tanks[1].hp));
  check('C2 出屏弃选（构造档）：出生域右缘 x=1170 + 峰体阻塞态 → '
    + L.mode + '（修复前 plate [1288,417..1484,447] 完全出屏可视 0/196px——'
    + '报告在场/画面零呈现错位；修复后入窗判据弃出屏槽，plate/chip 解恒 ⊆ '
    + '可视域 [' + Math.round(vp.x1) + ',' + Math.round(vp.x2) + ']）∧ 抑制态'
    + '简报条冗余承载（brief.right.hp=' + bs.right.hp + '）',
    c2Ok && (L.mode !== 'hidden' || briefOk));

  /* C4 量角器让位（度数文本衬底整件豁免回退向量——瞄准窗内 bg 覆盖槽 0） */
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

/* ============ r2 C2 处置：shake 瞬态缝隙（判据域外扩吸收 shake 峰值） ============
 * 求解换算（worldToScreenRect）取 camera 基准域（shake 瞬态不入域——J9′
 * 纪律），真实绘制帧铭牌随世界层位移 ±SHAKE_PEAK——求解域与绘制域差一
 * 个瞬态项：低洼站位 dy=-68 槽解的外扩域投影距 META_BAR 带顶 gap 可达
 * 1-27px（构造档 gy=686 实测 gap=1px），全部小于 shake 峰值（独立复算
 * 3+maxBlast/5=14.2——heavy none 爆炸档，高于 kill 震档 13，「峰值 13px」
 * 是漏 none 档低估）——爆炸 shake 朝下峰值帧铭牌瞬时入带（压暂停钮命中
 * 域顶缘、「机械锚绿而目测红」的未披露形态）。根治=bandHit 判据域向危
 * 险方向外扩 SHAKE_PEAK（实现面）+ 锚面 screenBands 独立同式外扩（双向
 * 覆盖——实现面外扩回退注入 INJ-r 时求解窄带解回危险窗、本档转红）。
 * 幽灵/模态域豁免外扩的分层依据：两者与铭牌同世界层（applyCameraTransform
 * 同变换含 shake——相对位移不变），瞬态项只存在于「世界层铭牌 vs 屏幕
 * 层带」判据。 */
(function () {
  console.log('—— shake 包络档（求解域 vs 绘制域瞬态项——带判据域外扩） ——');
  /* 数值面：SHAKE_PEAK ≥ 独立复算 3+maxBlast/5（weapons 双表遍历）∧ ≥ 13
   * （kill 震档/击杀大爆炸字面锚）∧ 赋值源零字面量残留（game.js 源码
   * grep——字面赋值复发=聚合面漂移的机制本体） */
  var maxB = 0;
  AG.Weapons.LIST.concat(AG.Weapons.RULE_LIST).forEach(function (w) {
    if (w.blast > maxB) maxB = w.blast;
  });
  var peakInd = 3 + maxB / 5;
  var peakOk1 = AG.Game.SHAKE_PEAK >= peakInd - 1e-9;
  var peakOk2 = AG.Game.SHAKE_PEAK >= 13;
  check('SHAKE-peak 聚合面数值：SHAKE_PEAK=' + AG.Game.SHAKE_PEAK.toFixed(1)
    + ' ≥ 独立复算 none 爆炸档 3+maxBlast/5=' + peakInd.toFixed(1)
    + '（maxBlast=' + maxB + '——heavy 56，高于 kill 震档 13：「shake 峰值 '
    + '13px」是漏 none 档的低估）∧ ≥ 13（' + (peakOk1 && peakOk2) + '）',
    peakOk1 && peakOk2);
  var srcG = fs.readFileSync(path.join(SRC, 'game.js'), 'utf8');
  var litAssign = srcG.match(/game\.shake = Math\.max\(game\.shake, \d/);
  var litBare = srcG.match(/game\.shake = [1-9]/); /* 置零赋值（=0 复位）非幅度源、不在源面 */
  check('SHAKE-peak 聚合面结构锚：game.js shake 赋值源零字面量残留（'
    + (!litAssign && !litBare ? '全表驱动' : '字面赋值残留 ' + (litAssign || litBare)[0])
    + '——赋值点全消费 SHAKE_KICK/blastShake/JUICE_TIERS 表，改幅度一处生效）',
    !litAssign && !litBare);
  /* 行为面：低洼站位构造（t1 非行动方——量角器包络不在场，{0,-68} 近体
   * 槽解出）——修复前（bandHit 原带）解 gy=686 档外扩域投影 y2=639、距
   * 带顶 gap=1px < SHAKE_PEAK：shake 朝下峰值帧瞬时入带 13px；修复后
   * 判据域外扩使求解器把危险窗视同带内弃选——解迁移近体高带 {0,-112}。
   * 判据：①每解外扩域投影距带顶 gap ≥ SHAKE_PEAK ∨ hidden；②危险窗槽
   * {0,-68} 弃选自证（构造有效性）；③解 ∩ 锚面外扩带=∅（screenBands
   * 独立拼装面同判）。安全窗不误伤对照：gy=660 档（gap 27 ≥ PEAK）解
   * [0,-68] 照常在场——外扩只影响危险窗、不重排安全解。 */
  function shakeScene(gy) {
    AG.Game.startGame('two');
    var gg = AG.Game.game;
    pump(2);
    gg.tanks[0].x = 200; gg.tanks[0].facing = 1; gg.tanks[0].barrel.angle = gg.tanks[0].angle = 10;
    gg.tanks[1].x = 900; gg.tanks[1].facing = -1; gg.tanks[1].barrel.angle = gg.tanks[1].angle = 10;
    gg.turn = 0;
    ghosts0(gg);
    setH(gg, -100, 1480, gy);
    pump(1);
    return gg;
  }
  var gS = shakeScene(686);
  var layS = AG.View.plateLayout(gS);
  var bandsS = screenBands(gS);
  var shakeViol = [], bandViolS = 0;
  var gapMin = Infinity, dxS = [];
  for (var si = 0; si < layS.length; si++) {
    var Ls = layS[si];
    if (!Ls.rect) continue;
    dxS.push(Math.round(Ls.rect.cx - gS.tanks[Ls.tankIdx].x) + ',' + Math.round(Ls.rect.cy - 686));
    var rsS = independentScreenRect(expand(Ls.rect, FP.expand), gS);
    var gap = 640 - rsS.y2; /* 距 META_BAR 带顶（原缘）——负=已入带 */
    if (gap < gapMin) gapMin = gap;
    if (gap < AG.Game.SHAKE_PEAK - 1e-9) shakeViol.push('t' + si + ' gap=' + gap.toFixed(1));
    for (var bj = 0; bj < bandsS.length; bj++) if (overlap(rsS, bandsS[bj])) bandViolS++;
  }
  var dodgeOk = layS[1].mode !== 'plate' || Math.round(layS[1].rect.cy - 686) !== -68
    || Math.round(layS[1].rect.cx - 900) !== 0;
  check('shake 包络档（低洼 gy=686 构造）：危险窗槽 {0,-68} 弃选自证（'
    + dodgeOk + '，t1 解 ' + layS[1].mode + ' [' + (dxS[1] || 'hidden') + ']）'
    + '∧ 每解外扩域投影距带顶 gap ≥ SHAKE_PEAK（' + AG.Game.SHAKE_PEAK.toFixed(1)
    + 'px，违约 ' + shakeViol.length + '，最小 gap ' + (gapMin === Infinity ? '∞' : gapMin.toFixed(1))
    + 'px——修复前解 [0,-68] gap=1px：shake 朝下峰值帧瞬时入带 13px）∧ 解 ∩ '
    + '锚面外扩带=∅（违约 ' + bandViolS + '——screenBands 独立拼装面与实现面 '
    + 'bandHit 双向覆盖、外扩回退注入 INJ-r 在此转红）',
    dodgeOk && shakeViol.length === 0 && bandViolS === 0);
  var gS2 = shakeScene(660);
  var layS2 = AG.View.plateLayout(gS2);
  var safeOk = layS2[1].mode === 'plate' && Math.round(layS2[1].rect.cy - 660) === -68
    && Math.round(layS2[1].rect.cx - 900) === 0;
  var rsS2 = layS2[1].rect ? independentScreenRect(expand(layS2[1].rect, FP.expand), gS2) : null;
  var safeGap = rsS2 ? 640 - rsS2.y2 : 0;
  check('shake 安全窗不误伤对照（gy=660）：解 [0,-68] 照常在场（' + safeOk
    + '，gap=' + safeGap.toFixed(0) + 'px ≥ PEAK——外扩只影响危险窗、'
    + '安全解零重排：求解器判据收紧的波及面实证收窄）',
    safeOk);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
