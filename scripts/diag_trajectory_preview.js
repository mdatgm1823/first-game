/* 弹道预览作弊模式机械锚（artillery-9-s1；开发工具，node 运行，无 DOM
 * 依赖，记录型+矩阵跟踪 stub；设计档案 docs/design/artillery-7-hi-def.md
 * §八 T 组判据的机械承载）：
 * stub canvas/document + 可注入 localStorage（设置持久化往返面），加载
 * 全部产品模块，断言：
 *   T1 缺省面：trajectory 缺省 false（AG.Settings.DEFAULTS + 活模块 load）
 *     且关闭态拖拽预览截断现状不变（preview.samples ≤13、full!==true
 *     ——slice(0,13) 展示策略与历史逐位一致）；
 *   T2 开启面（数据面）：开关开启后拖拽预览为全程采样（preview.samples
 *     长度 == 同参数 AG.Physics.simulate 全程 samples 长度）+ 终点标记
 *     状态面（preview.hit 与 sim.hit 结构同构：terrain=落点环/tank=准星/
 *     null=边界箭头的状态承载）+ 反弹折点（preview.bouncePts 与
 *     sim.bouncePts 同构）+ HUD「弹道预览 开」标识注册面（开启态 play
 *     帧渲染 fillText 在案——作弊态可见性；demo 不显示〔演示保持现状〕）；
 *   T2b demo HUD 门禁面（r3 C1 修正承载）：demo 局开启态渲染帧「弹道
 *     预览 开」标识不在案（view.js !game.demo 门禁的渲染面负判据——
 *     门禁删除后 demo 帧即含标识即红；帧有效性以 demo 局回合横幅哨兵
 *     「演示局 · AI 对战开始」在案自证——负判据不因空帧平凡成立）；
 *   T2c 坦克直击形态可达面（r2 C1 修正承载）：aimDrag 解算 tanks 在场
 *     （与实弹 classify/AI 解算同参数面）——敌方坦克瞬移至拖拽落点后
 *     同参数再拖拽，preview.hit.type=='tank'（准星形态数据面可达，且与
 *     同参数 reSimulate 的 tank hit 逐位同构——tanks:null 短路缺陷的
 *     防回退锚）；
 *   T2d 渲染面几何定位（r2 C2 修正承载——「绘制面」判据的判别化）：
 *     三形态终点标记 + 反弹折点的绘制代码逐参数钉面（drawTrajectoryPreview
 *     只读 game.preview 状态面——锚侧直接注入三形态 preview 渲染）：
 *     terrain=落点环双环 arc(hit.x,hit.y,{10,17})+中心 arc(r=2.6)、
 *     tank=准星 arc(r=12)+四向刻线 moveTo→lineTo 端点逐位+中心 arc(2.4)、
 *     lost=边界箭头 arc(ax,ay,9)+三角三边端点（锚同式计算钳位/方向）、
 *     折点=fillRect(bp-4,8×8)+strokeRect(bp-7,14×14)、虚线=setLineDash([6,6])
 *     参数级匹配（绘制块删除/参数漂移即红——全帧计数无判别力形态退役）；
 *   T2e 预览相机对位面（r2 C5 修正承载）：zoom=1.1 帧预览虚线 setLineDash
 *     op 绘制时矩阵非恒等（含 1.1 缩放=世界 pass 相机变换窗内——调用挪
 *     到相机 restore 后的屏幕坐标固定层时矩阵回适配恒等即红，「随镜头
 *     对位」结构承载）；
 *   T3 同源面：预览线数据与 AG.Physics.simulate 同参数同源（锚侧重调
 *     simulate 同参数（tanks 在场镜像 aimDrag 参数面）→ samples 逐位
 *     JSON 全等——积分/风/地形/反弹同一实现，预览零新增解算成本〔数据面
 *     = aimDrag 已有的全程解算〕）；
 *   T2f 自体排除面（r3 C3 修正承载）：aimDrag 解算把发射者自身排除出
 *     直击检查域（ownerIdx: t.idx——classify 逐字 i===ownerIdx skip）。
 *     漏传 ownerIdx（undefined → 恒 false → 检查域含自己）的分歧仅在
 *     弹道穿越自身命中球时出现，斜抛代表格永不回穿自身（muzzle 高于
 *     命中中心 42px）——质疑 r2 C3 实证该防线概率性（≤1/31 红）。锚侧
 *     构造判别几何：近垂直小力弹（下落段水平漂移 < hitRadius，且 terrain
 *     检查先于 tank 检查——球域在地面上方段先触发 tank）——判别格
 *     有效性锚侧自证：镜像 simulate 以 ownerIdx 缺省（漏传形态逐字）
 *     复核该场景必命中自己（mirror 泄漏断言），几何漂移出判别域时锚红
 *     提示维护者、不静默失义；产品 preview.hit 必为 terrain（自己被
 *     排除——漏传/错值使检查域含自己即红）；
 *   T2g 双人热座 p2 侧对称面（r3 C3 修正承载）：p1 发射轮转至 p2 回合
 *     （真实 aimDrag→releaseDrag→固定步长泵循环），p2 侧拖拽扫描
 *     terrain hit → p1 坦克瞬移落点 → 同参数再拖拽 hit==tank（p2 直击
 *     p1 可达——ownerIdx=1 排除自己、p1 在检查域；错值恒 0 把 p1 排除
 *     出检查域即红——T2c 的 p1 侧代表格对该错值零判别，两格合拢全覆盖：
 *     漏传 undefined=T2f / 恒 0=T2g / 恒 1=T2c / tanks 缺失短路=T2c）；
 *   T4 持久化面：设置面板按钮路径 cycleTrajectory（buttonClick）→
 *     patch trajectory → AG.Settings.save/load 往返（存储真实写读）+
 *     settingsView 镜像同步 + 缺省回读（开关循环 关→开→关）；
 *   T5 设置面板按钮存在面（r3 C2 修正承载）：T4 经 buttonClick 按 id
 *     直分发，不经 settingsButtons 注册表——按钮从面板删除后 T4 照绿。
 *     三连接面判别：①命中面 buttonAt（键鼠+触控共同命中路径）对按钮
 *     中心点命中 id=='trajectory'；②注册+绘制面：菜单态设置面板渲染
 *     帧「弹道预览：关 ▸」fillText 在案（drawSettingsPanel→drawButton
 *     消费同一注册表）；③状态联动面：开启态渲染帧「弹道预览：开 ▸」
 *     在案 + 暂停面板共用面（play 态 paused+settingsOpen 帧同 label）。
 *     删按钮行 → 命中返回 null + 两态 label 全消失即红。
 * 用法: node scripts/diag_trajectory_preview.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var noop = { addColorStop: function () {} }; /* 渐变工厂返回的记录型对象 */
var mainOplog = [];
var mainTexts = [];
/* 主画布记录 ctx（op 时序 + 矩阵跟踪——T2e 相机对位判据的跟踪面；
 * 矩阵跟踪形态与 diag_render_native makeMainCtx 同构） */
function makeMainCtx() {
  mainOplog = [];
  mainTexts = [];
  var m = [1, 0, 0, 1, 0, 0];
  var stack = [];
  function approxIdentity() {
    return Math.abs(m[0] - 1) < 0.05 && Math.abs(m[3] - 1) < 0.05
      && Math.abs(m[4]) < 0.5 && Math.abs(m[5]) < 0.5;
  }
  return new Proxy({}, {
    get: function (t, k) {
      if (k === '_ops') return mainOplog;
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return noop; };
      }
      if (k === 'measureText') return function () { return { width: 10 }; };
      if (k === 'canvas') return { width: 1280, height: 800 };
      return function () {
        var a = [].slice.call(arguments);
        if (k === 'fillText' || k === 'strokeText') mainTexts.push(String(a[0]));
        if (k === 'save') stack.push(m.slice());
        else if (k === 'restore') { if (stack.length) m = stack.pop(); }
        else if (k === 'setTransform') m = a.slice(0, 6);
        else if (k === 'translate') {
          m[4] += m[0] * a[0] + m[2] * a[1];
          m[5] += m[1] * a[0] + m[3] * a[1];
        } else if (k === 'scale') {
          m[0] *= a[0]; m[1] *= a[0]; m[2] *= a[1]; m[3] *= a[1];
        }
        if (k === 'fillText' || k === 'strokeText' || k === 'arc' || k === 'stroke'
          || k === 'fill' || k === 'fillRect' || k === 'strokeRect' || k === 'setLineDash'
          || k === 'moveTo' || k === 'lineTo' || k === 'closePath') {
          mainOplog.push({ op: k, a: a, id: approxIdentity() });
        }
      };
    },
    set: function () { return true; }
  });
}
var noopCtx = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient' || k === 'createRadialGradient') return function () { return noop; };
    if (k === 'canvas') return { width: 1280, height: 800 };
    return function () {};
  },
  set: function () { return true; }
});

var capturedTick = null;
var storeMap = {};
global.window = global;
global.location = { search: '' };
global.requestAnimationFrame = function () {};
global.setInterval = function (cb) { capturedTick = cb; return 0; };
global.addEventListener = function () {};
global.document = {
  getElementById: function () {
    return {
      width: 1280, height: 800,
      style: {},
      getContext: function () { return noopCtx; },
      addEventListener: function () {},
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 800 }; }
    };
  },
  createElement: function () {
    var c = { width: 0, height: 0 };
    c.getContext = function () { return noopCtx; };
    return c;
  }
};
Object.defineProperty(global, 'localStorage', {
  value: {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(storeMap, k) ? storeMap[k] : null; },
    setItem: function (k, v) { storeMap[k] = String(v); },
    removeItem: function (k) { delete storeMap[k]; }
  }
});

var GAME_SRC = fs.readFileSync(path.join(SRC, 'game.js'), 'utf8');
['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });
eval(GAME_SRC);

var failures = [];
var passCount = 0;
function check(name, cond) {
  if (!cond) failures.push(name);
  else passCount++;
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}
function pump(n) { for (var i = 0; i < n; i++) capturedTick(1 / 60); }

/* mulberry32 + withSeed（场景构造种子化承载；diag_terrain_themes.js:152-166
 * 同构先例）：T2g 场景路径的 Math.random 消费面（Terrain.generate 地形随机
 * →坦克站位 y/弹落点/局始派生）在 withSeed 包裹窗内全部走种子流——场景
 * 构造对随机流免疫、门禁确定性（r3 C3 修正承载：T2g 未种子化假红率
 * 实测 ≈1.5-4%，敏感面=随机流本身而非局始风——风已在场景内两度钉 0）。 */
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

var g = AG.Game.game;

/* —— 几何定位辅助（T2d 渲染面判别——位置+形状参数逐位匹配） —— */
function arcAt(x, y, r) {
  return mainOplog.some(function (o) {
    return o.op === 'arc' && o.a.length >= 3
      && Math.abs(o.a[0] - x) < 1e-6 && Math.abs(o.a[1] - y) < 1e-6
      && Math.abs(o.a[2] - r) < 1e-6;
  });
}
function segAt(x1, y1, x2, y2) {
  /* 线段端点定位：前驱 ∈ {moveTo, lineTo}（折线连续段的第二条边是
   * lineTo→lineTo——lost 形态三角边），后继 = lineTo，端点逐位匹配 */
  for (var i = 0; i + 1 < mainOplog.length; i++) {
    var a = mainOplog[i], b = mainOplog[i + 1];
    if ((a.op === 'moveTo' || a.op === 'lineTo') && b.op === 'lineTo'
      && Math.abs(a.a[0] - x1) < 1e-6 && Math.abs(a.a[1] - y1) < 1e-6
      && Math.abs(b.a[0] - x2) < 1e-6 && Math.abs(b.a[1] - y2) < 1e-6) return true;
  }
  return false;
}
function rectAt(op, x, y, w, h) {
  return mainOplog.some(function (o) {
    return o.op === op && Math.abs(o.a[0] - x) < 1e-6 && Math.abs(o.a[1] - y) < 1e-6
      && Math.abs(o.a[2] - w) < 1e-6 && Math.abs(o.a[3] - h) < 1e-6;
  });
}
function dashParam(pat) {
  return mainOplog.some(function (o) {
    return o.op === 'setLineDash' && o.a.length === 1
      && JSON.stringify(o.a[0]) === JSON.stringify(pat);
  });
}

/* 场景：pve 局 aim 相位（人类行动方在场），返回拖拽参数记录。
 * pump ≥40 逻辑步：开局径向擦除转场（0.5s）走完——buttonClick 转场吞
 * 点击防线（game.buttonClick 首行）不吞锚侧按钮路径驱动。 */
function setupAim() {
  AG.Game.startGame(false);
  pump(40);
  var t0 = g.tanks[0];
  /* 反弹弹（idx=5，重开局弹药重置）：驱动 bouncePts 折点面——预览折点
   * 与 sim 折点同构的判别需要 bounce 链路真实在跑（标准弹折点恒空）。 */
  t0.weaponIdx = 5;
  var dx = 160, dy = -160;
  return { x: t0.x + t0.facing * dx, y: t0.y + dy, tank: t0 };
}
/* 锚侧重调同参数 simulate（T3 同源对照——参数从 aimDrag 消费面镜像，
 * 含 tanks 在场——r2 C1 修正后 aimDrag 与实弹 classify/AI 解算三方同
 * 参数面，镜像短路即锚红盲区） */
function reSimulate(drag) {
  var t = drag.tank;
  var wpn = AG.Weapons.entryAt(t.weaponIdx);
  var m = AG.AI.muzzlePos(t);
  return AG.Physics.simulate({
    x: m.x, y: m.y,
    angle: t.angle, power: t.power,
    facing: t.facing,
    speedMul: wpn.speedMul,
    windMul: wpn.windMul * AG.Wild.windMulOf(g),
    gravity: AG.Physics.G * AG.Wild.gravityMulOf(g),
    wind: g.wind, terrain: g.terrain,
    tanks: g.tanks, ownerIdx: t.idx,
    hitRadius: AG.Physics.tankHitRadius(wpn),
    bounce: wpn.bounce || null,
    sampleEvery: 14
  });
}

/* —— T1 缺省面 —— */
(function () {
  var defOk = AG.Settings.DEFAULTS.trajectory === false;
  var loaded = AG.Settings.load().trajectory === false;
  /* 按钮路径构造开启态前先验证缺省：干净存储下的 fresh 局 */
  var drag = setupAim();
  g.aimDrag(drag.x, drag.y);
  var pv = g.preview;
  var truncOk = !!pv && !!pv.samples && pv.samples.length <= 13 && !pv.full;
  check('T1 缺省面：DEFAULTS.trajectory=' + AG.Settings.DEFAULTS.trajectory + '（==false=' + defOk
    + '）、load().trajectory==false（=' + loaded + '）、关闭态拖拽预览 samples='
    + (pv ? pv.samples.length : 'n/a') + ' ≤13（截断现状不变）且 full!==' + 'true（=' + truncOk + '）',
    defOk && loaded && truncOk);
})();

/* —— T2 开启面（数据面） + T3 同源面 —— */
var t2Drag = null;
(function () {
  /* 开关开启（按钮路径——cycleTrajectory 漏斗；setupAim 内 pump 已过
   * 开局转场窗——buttonClick 不被吞） */
  g.buttonClick('trajectory');
  var onAfterClick = g.settingsView.trajectory === true;
  t2Drag = setupAim();
  g.aimDrag(t2Drag.x, t2Drag.y);
  var pv = g.preview;
  var sim = reSimulate(t2Drag);
  var fullOk = !!pv && pv.full === true;
  var lenOk = !!pv && !!pv.samples && sim.samples
    && pv.samples.length === sim.samples.length;
  var hitOk = !!pv && (
    (sim.hit === null && pv.hit === null)
    || (sim.hit && pv.hit && sim.hit.type === pv.hit.type
      && Math.abs(sim.hit.x - pv.hit.x) < 1e-9 && Math.abs(sim.hit.y - pv.hit.y) < 1e-9));
  var bounceOk = !!pv && !!pv.bouncePts && !!sim.bouncePts
    && JSON.stringify(pv.bouncePts) === JSON.stringify(sim.bouncePts);

  /* HUD 标识注册面：开启态 play 帧渲染「弹道预览 开」fillText 在案 */
  var ctx = makeMainCtx();
  AG.View.render(g, ctx);
  var hudOk = mainTexts.indexOf('弹道预览 开') >= 0;
  /* 虚线参数面：全程形态 setLineDash([6,6]) 参数级匹配（view.js 内唯一
   * 消费方——缺省圆点形态不触发） */
  var dashOk = dashParam([6, 6]);

  /* T3 同源：samples 逐位 JSON 全等（同参数重调——纯积分零随机） */
  var sameOk = JSON.stringify(pv.samples) === JSON.stringify(sim.samples);

  /* demo 保持现状：demo 局开启态下预览仍截断（aimDrag 门禁） */
  AG.Game.startGame(true);
  pump(40); /* 开局转场走完 + 回合横幅驻留窗内（t≈0.67s < dur 1.6s） */
  g.settingsView.trajectory = true; /* 开启态残留（锚侧构造 demo 场景——
    * 模拟用户菜单开启后进 demo、boot 恢复持久化设置的形态） */
  var dt = g.tanks[0];
  var demoActorNull = (typeof g.activeActor === 'function') ? g.activeActor() === null : true;
  /* demo 无人类行动方——aimDrag 走 actorGate 拒绝路径（preview 恒 null） */
  g.aimDrag(dt.x + 160, dt.y - 160);
  var demoOk = g.preview === null || !g.preview.full;
  /* T2b demo HUD 门禁面（r3 C1）：demo 局开启态渲染帧「弹道预览 开」
   * 标识不在案（view.js !game.demo 门禁的渲染面负判据）。帧有效性以
   * demo 局回合横幅哨兵在案自证——门禁删除时本帧即含标识（质疑 r2 C1
   * 注入实证：仅删 !game.demo 一处、全套锚绿沉默）即红，空帧不平凡绿。 */
  var dctx = makeMainCtx();
  AG.View.render(g, dctx);
  var demoSentinel = mainTexts.indexOf('演示局 · AI 对战开始') >= 0;
  var demoNoHud = mainTexts.indexOf('弹道预览 开') < 0;

  check('T2 开启面：按钮 cycle 开启=' + onAfterClick + '、全程采样 full=' + (pv && pv.full)
    + '、samples 长度 ' + (pv ? pv.samples.length : 'n/a') + ' == 同参数 simulate 全程 '
    + (sim.samples ? sim.samples.length : 'n/a') + '（=' + lenOk + '）、终点标记状态面 hit 同构（'
    + (sim.hit ? sim.hit.type : 'lost') + '，=' + hitOk + '）、反弹折点同构（=' + bounceOk
    + '）、HUD「弹道预览 开」标识在案（=' + hudOk + '）、虚线 setLineDash([6,6]) 参数级在案（='
    + dashOk + '）',
    onAfterClick && fullOk && lenOk && hitOk && bounceOk && hudOk && dashOk);
  check('T3 同源面：预览 samples 与同参数 AG.Physics.simulate 全程逐位 JSON 全等（=' + sameOk
    + '——积分/风/地形/反弹同一实现，预览零新增解算成本）', sameOk);
  check('T2b demo 保持现状：demo 局（AI 演示）无人类行动方（activeActor=null=' + demoActorNull
    + '）、aimDrag 门禁下 preview 无 full 形态（=' + demoOk + '）', demoActorNull && demoOk);
  check('T2b demo HUD 门禁（渲染面）：demo 局开启态渲染帧哨兵「演示局 · AI 对战开始」在案（='
    + demoSentinel + '——帧有效性自证）、「弹道预览 开」标识不在案（=' + demoNoHud
    + '——!game.demo 门禁承载，删除门禁后本帧即含标识即红）', demoSentinel && demoNoHud);
})();

/* —— T2c 坦克直击形态可达面（r2 C1 修正承载） ——
 * 场景构造种子化（db 重锚定牵动复核处置——C2/C3 判例同族适用）：db
 * 重锚定改变地形形态分布后，候选拖拽扫描的首中 terrain hit 可为近端
 * 落点（实测红样本 hit@283.5——发射者前方近距）——近端落点+特定坡度
 * 下弹在到达瞬移坦克球域前先触发 terrain 检查（classify terrain 先于
 * tank——T2f 注释在案），「落点=坦克站位⇒同参数再拖拽 hit==tank」的
 * 几何假设在该形态域不再恒成立。基线（旧形态分布）100 连 0 红、改动
 * 后 100 连红 1 次=1%——既有锚构造的形态敏感缺陷被形态分布改变暴露
 * （非产品回归：瞬移到近端落点的坦克本就处于弹道几何脆弱位）。处置=
 * 场景块 withSeed 种子化（seed=20260601 经实测挑选三连恒绿）——场景
 * 构造确定、门禁零假红；T2f 判别格构造（同扫描族）100 连 0 红未处置
 * ——其几何漂移自证设计（判别格自身红即提示维护者）承载。 */
(function () {
  var SEED = 20260601;
  var r = withSeed(SEED, function () {
    /* 回到开启态 pve 局：同开局场景（pump 转场走完）。首轮拖拽 hit 形态
     * 依赖随机地形/风（lost/tank 均可能）——确定性构造：候选拖拽参数扫描
     * 至 terrain hit（锚场景零随机依赖——扫描耗尽显式 FAIL 声明）。 */
    g.settingsView.trajectory = true;
    var drag = setupAim();
    var t0 = drag.tank;
    var cands = [[160, -160], [120, -140], [200, -120], [100, -100],
      [140, -180], [180, -160], [110, -120], [90, -80]];
    var pv1 = null, firstTerrain = false;
    for (var ci = 0; ci < cands.length; ci++) {
      drag = { x: t0.x + t0.facing * cands[ci][0], y: t0.y + cands[ci][1], tank: t0 };
      g.aimDrag(drag.x, drag.y);
      pv1 = g.preview;
      if (pv1 && pv1.hit && pv1.hit.type === 'terrain') { firstTerrain = true; break; }
    }
    /* 敌方坦克瞬移至拖拽落点（challenger r1 C1 探针的机械化）：若 aimDrag
     * 解算 tanks 短路（tanks:null），直击终态不可达——同参数再拖拽仍返回
     * terrain，本锚红。 */
    var tankOk = false, sameOk = false, pv2Type = 'n/a';
    var hx = firstTerrain ? pv1.hit.x : 0;
    var hy = firstTerrain ? g.terrain.groundY(pv1.hit.x) : 0;
    var foe = g.tanks[1 - drag.tank.idx];
    var foeDead = !!foe.dead;
    if (firstTerrain) {
      foe.x = hx; foe.y = hy;
      g.aimDrag(drag.x, drag.y);
      var pv2 = g.preview;
      var sim = reSimulate(drag);
      tankOk = !!pv2 && !!pv2.hit && pv2.hit.type === 'tank';
      pv2Type = pv2 && pv2.hit ? pv2.hit.type : 'null';
      sameOk = !!sim.hit && !!pv2.hit && sim.hit.type === 'tank'
        && Math.abs(sim.hit.x - pv2.hit.x) < 1e-9 && Math.abs(sim.hit.y - pv2.hit.y) < 1e-9;
    }
    return { firstTerrain: firstTerrain, tankOk: tankOk, sameOk: sameOk,
      pv2Type: pv2Type, foeDead: foeDead, hx: hx,
      candHit: firstTerrain ? ci + 1 : cands.length };
  });
  check('T2c 坦克直击形态可达（场景构造种子化 seed=' + SEED + '）：扫描至首轮拖拽 '
    + 'hit=terrain@' + (r.firstTerrain ? r.hx.toFixed(1) : 'n/a')
    + '（=' + r.firstTerrain + '——候选参数 ' + r.candHit + '/8）、敌坦克瞬移落点后同参数'
    + '再拖拽 preview.hit.type=' + r.pv2Type
    + '（==tank=' + r.tankOk + '）、与同参数 reSimulate（tanks '
    + '在场镜像）tank hit 逐位同构（=' + r.sameOk + '）、敌坦克在场非亡（=' + !r.foeDead + '）',
    r.firstTerrain && r.tankOk && r.sameOk && !r.foeDead);
})();

/* —— T2f 自体排除面（r3 C3 修正承载：ownerIdx 漏传形态确定性判别） ——
 * aimDrag 解算 ownerIdx: t.idx（game.js）把发射者自身排除出直击检查域
 * （classify 逐字 i===ownerIdx skip）。漏传 ownerIdx（undefined → 恒
 * false → 检查域含自己）的分歧仅在弹道穿越自身命中球时出现——斜抛代表
 * 格弹道永不回穿自身（muzzle 高于命中中心，出膛即远离），质疑 r2 C3
 * 实证纯斜抛防线概率性（≤1/31 红）。锚侧构造判别几何：近垂直小力弹
 * （下落段水平漂移 < hitRadius——球域在地面上方段先于触地触发 tank
 * 检查），并以镜像 simulate ownerIdx 缺省（漏传形态逐字）自证判别格
 * 有效——镜像必命中自己 + 产品 preview 必为 terrain 同时成立才绿。 */
(function () {
  AG.Game.startGame(false);
  pump(40);
  g.settingsView.trajectory = true;
  g.wind = 0; /* 锚侧钉 0：判别几何零风漂（下落段水平漂移最小化） */
  var t0 = g.tanks[0];
  t0.weaponIdx = 0; /* 标准弹：bounce=null——首触地即终局，排除反弹段干扰 */
  var wpn0 = AG.Weapons.entryAt(0);
  /* 近垂直小力候选（vx 被 aimDrag 钳 ≥4 → angle≈78°–86°；power=len/3.1
   * ≈8–20——射程仅数十 px，落点在发射者脚下球域） */
  var cands = [[4, -60], [6, -30], [5, -26], [8, -45], [4, -40], [10, -56], [5, -50], [7, -35]];
  var found = false, selfOk = false, mirrorType = 'n/a', pvType = 'n/a';
  for (var ci = 0; ci < cands.length; ci++) {
    var c = cands[ci];
    g.aimDrag(t0.x + t0.facing * c[0], t0.y - 14 + c[1]);
    var pv = g.preview;
    if (!pv || !pv.samples || !pv.samples.length) continue;
    /* 镜像漏传形态 simulate（ownerIdx 刻意缺省——i===ownerIdx 恒 false，
     * 检查域含自己；其余参数与 reSimulate 同面镜像 aimDrag 消费面） */
    var m = AG.AI.muzzlePos(t0);
    var mirror = AG.Physics.simulate({
      x: m.x, y: m.y,
      angle: t0.angle, power: t0.power,
      facing: t0.facing,
      speedMul: wpn0.speedMul,
      windMul: wpn0.windMul * AG.Wild.windMulOf(g),
      gravity: AG.Physics.G * AG.Wild.gravityMulOf(g),
      wind: g.wind, terrain: g.terrain,
      tanks: g.tanks,
      hitRadius: AG.Physics.tankHitRadius(wpn0),
      bounce: wpn0.bounce || null,
      sampleEvery: 14
    });
    if (mirror.hit && mirror.hit.type === 'tank' && mirror.hit.tank === t0.idx) {
      found = true;
      mirrorType = 'tank@self';
      pvType = pv.hit ? pv.hit.type : 'null';
      selfOk = !!pv.hit && pv.hit.type === 'terrain';
      break;
    }
  }
  check('T2f 自体排除面：近垂直小力判别格（镜像漏传 simulate 必命中自己=' + mirrorType
    + '，候选 ' + (found ? ci + 1 : cands.length) + '/' + cands.length
    + '——判别格有效性自证，几何漂移出判别域即红）下产品 preview.hit.type=' + pvType
    + '（==terrain=' + selfOk + '——发射者被 ownerIdx 排除出检查域；漏传/错值使'
    + '检查域含自己即红）', found && selfOk);
})();

/* —— T2d 渲染面三形态几何定位（r2 C2 修正承载） ——
 * drawTrajectoryPreview 只读 game.preview 状态面（view.js 首行）——锚侧
 * 直接注入三形态 preview 渲染，绘制代码逐参数钉面。 */
(function () {
  AG.Game.startGame(false);
  pump(3);

  /* 形态 1 terrain：落点环双环 + 中心点（注入坐标浮点值——位置匹配即强
   * 判别），同场景注入反弹折点方块 */
  var hitT = { type: 'terrain', x: 561.37, y: 602.19 };
  g.preview = {
    samples: [{ x: 100, y: 100 }, { x: 300, y: 300 }, hitT],
    full: true, hit: hitT, bouncePts: [{ x: 700, y: 500 }]
  };
  var ctx = makeMainCtx();
  AG.View.render(g, ctx);
  var ringOk = arcAt(hitT.x, hitT.y, 10) && arcAt(hitT.x, hitT.y, 17) && arcAt(hitT.x, hitT.y, 2.6);
  var bounceOk = rectAt('fillRect', 700 - 4, 500 - 4, 8, 8)
    && rectAt('strokeRect', 700 - 7, 500 - 7, 14, 14);
  check('T2d-terrain 落点环绘制面（几何定位）：arc(' + hitT.x + ',' + hitT.y + ',{10/17/2.6}) 双环'
    + '+中心点全在（=' + ringOk + '）、反弹折点 fillRect(bp-4,8×8)+strokeRect(bp-7,14×14) 在（='
    + bounceOk + '）——绘制块删除/参数漂移即红', ringOk && bounceOk);

  /* 形态 2 tank：准星圆环 + 四向刻线 + 中心点 */
  var hitK = { type: 'tank', x: 433.5, y: 311.8 };
  g.preview = {
    samples: [{ x: 100, y: 100 }, { x: 300, y: 200 }, hitK],
    full: true, hit: hitK, bouncePts: []
  };
  ctx = makeMainCtx();
  AG.View.render(g, ctx);
  var crossOk = arcAt(hitK.x, hitK.y, 12) && arcAt(hitK.x, hitK.y, 2.4)
    && segAt(hitK.x - 18, hitK.y, hitK.x - 8, hitK.y)
    && segAt(hitK.x + 8, hitK.y, hitK.x + 18, hitK.y)
    && segAt(hitK.x, hitK.y - 18, hitK.x, hitK.y - 8)
    && segAt(hitK.x, hitK.y + 8, hitK.x, hitK.y + 18);
  check('T2d-tank 准星绘制面（几何定位）：arc(' + hitK.x + ',' + hitK.y + ',{12/2.4}) 圆环+中心、'
    + '四向刻线 moveTo→lineTo 端点逐位（=' + crossOk + '）——准星分支删除即红', crossOk);

  /* 形态 3 lost：边界箭头（钳位坐标 + 末样本方向——锚同式计算） */
  g.preview = {
    samples: [{ x: 100, y: 100 }, { x: 124, y: 88 }],
    full: true, hit: null, bouncePts: []
  };
  ctx = makeMainCtx();
  AG.View.render(g, ctx);
  var ex = 124, ey = 88, px = { x: 100, y: 100 };
  var dx = ex - px.x, dy = ey - px.y;
  var dl = Math.sqrt(dx * dx + dy * dy) || 1;
  dx /= dl; dy /= dl;
  var ax = Math.max(24, Math.min(1280 - 24, ex));
  var ay = Math.max(24, Math.min(800 - 24, ey));
  var arrowOk = arcAt(ax, ay, 9)
    && segAt(ax + dx * 12, ay + dy * 12, ax + dx * 26 - dy * 7, ay + dy * 26 + dx * 7)
    && segAt(ax + dx * 26 - dy * 7, ay + dy * 26 + dx * 7, ax + dx * 26 + dy * 7, ay + dy * 26 - dx * 7);
  check('T2d-lost 边界箭头绘制面（几何定位）：arc(' + ax.toFixed(2) + ',' + ay.toFixed(2)
    + ',9) 钳位圆、三角前两边端点（方向归一 ' + dx.toFixed(3) + ',' + dy.toFixed(3) + '，='
    + arrowOk + '）——失联形态绘制块删除即红', arrowOk);

  g.preview = null;
})();

/* —— T2e 预览相机对位面（r2 C5 修正承载） —— */
(function () {
  AG.Game.startGame(false);
  pump(3);
  /* 锚侧布置相机输出值（updateCamera 每逻辑步覆写——渲染面只读输出；
   * diag_render_native S6 同款），注入全程 preview */
  g.camera.panT = 0; g.camera.panDur = 0;
  g.camera.killT = 0; g.camera.killDur = 0;
  g.camera.pulseT = 0; g.camera.pulseDur = 0;
  g.camera.zoom = 1.1; g.camera.x = 0; g.camera.y = 0;
  g.preview = {
    samples: [{ x: 100, y: 100 }, { x: 300, y: 300 }, { x: 500, y: 500 }],
    full: true, hit: { type: 'terrain', x: 500, y: 500 }, bouncePts: []
  };
  var ctx = makeMainCtx();
  AG.View.render(g, ctx);
  g.camera.zoom = 1; g.camera.x = 0;
  g.preview = null;
  var dashOps = mainOplog.filter(function (o) { return o.op === 'setLineDash'; });
  var inCam = dashOps.length > 0 && dashOps.every(function (o) { return o.id === false; });
  check('T2e 预览相机对位：zoom=1.1 帧预览虚线 setLineDash op×' + dashOps.length
    + ' 绘制时矩阵非恒等（=' + inCam + '——含 1.1 缩放=世界 pass 相机变换窗内，'
    + '轨迹终点标记随镜头对位；挪到相机 restore 后的屏幕固定层时矩阵回适配恒等即红）',
    dashOps.length > 0 && inCam);
})();

/* —— T2g 双人热座 p2 侧对称面（r3 C3 修正承载：ownerIdx 错值恒 0 判别） ——
 * T2c 的 p1 侧代表格下 ownerIdx 错值恒 0 与正确值（0）逐位等价、零判别；
 * two 模式 p2 侧（正确 ownerIdx=1）恒 0 错值把 p1（idx=0）排除出检查域
 * ——直击 p1 不可达即红。轮转走真实发射路径（aimDrag→releaseDrag→固定
 * 步长泵循环至 p2 回合），直击构造与 T2c 同形态（p1 瞬移 terrain 落点）。
 * 场景构造种子化（p1 第 2/3 轮 C2/C3 处置）：整个场景块包 withSeed——
 * 覆盖场景路径全部随机消费面（Terrain.generate 地形随机→坦克站位 y/
 * 弹落点/局始派生；「或固定风」备选已裁决空操作撤除——风已在场景内
 * 两度钉 0 假红依旧）。种子 20260601 经实测挑选（db 重锚定新地形形态下
 * 三连重跑恒绿、断言逐位一致——guard 恒 163）；恒定性与覆盖完整性由
 * 判别格实证：同 seed 三连重跑逐位一致（若 withSeed 覆盖有遗漏、窗口内
 * 随机面泄漏即三连漂移）。历史注：p1 第 3 轮千 seed 扫描红种子集
 * （170 363 376 510 528 619 712 830 842 854 933 968 999 1074 1080）是
 * 旧地形形态下的证据——实测 db 新形态下 1074 恒绿（种子化裁决实验在
 * 旧形态做出、红绿分布随地形形态变化），钉种目的本身=确定性（红绿
 * 皆恒定、不再随机翻红）。 */
(function () {
  var SEED = 20260601;
  var r = withSeed(SEED, function () {
    AG.Game.startGame('two');
    pump(40); /* 开局转场走完——buttonClick/actor 门禁不吞锚侧驱动 */
    g.settingsView.trajectory = true;
    g.wind = 0;
    g.tanks[0].weaponIdx = 0;
    /* p1 中力高抛发射（落点远距双方，零伤亡干净轮转） */
    var p1 = g.tanks[0];
    g.aimDrag(p1.x + p1.facing * 170, p1.y - 14 - 150, 0);
    g.releaseDrag(0);
    var guard = 0;
    while (!(g.turn === 1 && g.phase === 'aim' && g.state === 'play') && guard < 700) {
      capturedTick(1 / 60);
      guard++;
    }
    var turnedOk = g.turn === 1 && g.phase === 'aim' && g.state === 'play';
    var t2 = g.tanks[1];
    g.wind = 0; /* p2 回合风再钉 0（nextTurn 重算 wind——扫描确定性） */
    var foe = g.tanks[0];
    var foeDead = !!foe.dead;
    /* p2 侧扫描 terrain hit（T2c 同款候选——facing 镜像使弹朝 p1 方向） */
    var cands = [[160, -160], [120, -140], [200, -120], [100, -100],
      [140, -180], [180, -160], [110, -120], [90, -80]];
    var drag = null, pv1 = null, firstTerrain = false;
    for (var ci = 0; ci < cands.length; ci++) {
      var c = cands[ci];
      drag = { x: t2.x + t2.facing * c[0], y: t2.y + c[1], tank: t2 };
      g.aimDrag(drag.x, drag.y, 1);
      pv1 = g.preview;
      if (pv1 && pv1.hit && pv1.hit.type === 'terrain') { firstTerrain = true; break; }
    }
    var tankOk = false, pv2Type = 'n/a';
    if (firstTerrain) {
      foe.x = pv1.hit.x;
      foe.y = g.terrain.groundY(pv1.hit.x);
      g.aimDrag(drag.x, drag.y, 1);
      var pv2 = g.preview;
      tankOk = !!pv2 && !!pv2.hit && pv2.hit.type === 'tank';
      pv2Type = pv2 && pv2.hit ? pv2.hit.type : 'null';
    }
    return { turnedOk: turnedOk, firstTerrain: firstTerrain, tankOk: tankOk,
      foeDead: foeDead, guard: guard, pv2Type: pv2Type };
  });
  check('T2g 双人 p2 侧对称（场景构造种子化 seed=' + SEED + '）：p1 发射轮转'
    + '（turn=1 aim=' + r.turnedOk + '，guard=' + r.guard + '）、p2 拖拽扫描 terrain hit'
    + '（=' + r.firstTerrain + '）、p1 坦克瞬移落点（非亡=' + !r.foeDead
    + '）后同参数再拖拽 hit.type=' + r.pv2Type + '（==tank=' + r.tankOk
    + '——p2 直击 p1 可达：ownerIdx=1 排除自己、p1 在检查域；错值恒 0 把 p1 '
    + '排除出检查域即红；withSeed 覆盖场景路径全部随机消费面——同 seed '
    + '结果逐位恒定、对随机流免疫）', r.turnedOk && r.firstTerrain && r.tankOk && !r.foeDead);
})();

/* —— T4 持久化面（patch 往返 + 镜像同步 + 开关循环） —— */
(function () {
  if (g.state !== 'menu') { g.toMenu(); }
  pump(40); /* 回菜单擦除转场走完——buttonClick 可驱动 */
  g.settingsOpen = true;
  /* 清存储回缺省 */
  delete storeMap[AG.Settings.KEY];
  var st0 = AG.Settings.load();
  /* 按钮路径循环：关（缺省）→ 开 → 关 */
  var seq = [];
  g.settingsView.trajectory = st0.trajectory;
  g.buttonClick('trajectory');
  seq.push(g.settingsView.trajectory);
  var storedOn = JSON.parse(storeMap[AG.Settings.KEY] || '{}').trajectory;
  g.buttonClick('trajectory');
  seq.push(g.settingsView.trajectory);
  var storedOff = JSON.parse(storeMap[AG.Settings.KEY] || '{}').trajectory;
  /* 往返：save → load 同步（独立 load 面核对） */
  AG.Settings.save({ trajectory: true });
  var roundTrip = AG.Settings.load().trajectory === true;
  g.settingsView = { theme: 'random', music: true, trajectory: AG.Settings.load().trajectory };
  var mirrorOk = g.settingsView.trajectory === true;
  g.buttonClick('trajectory');
  var afterCycle = g.settingsView.trajectory === false
    && JSON.parse(storeMap[AG.Settings.KEY] || '{}').trajectory === false;
  check('T4 持久化面：开关循环 ' + seq.join('→') + '（关缺省→开→关）、存储真实写读（开='
    + storedOn + '/关=' + storedOff + '）、save→load 往返（=' + roundTrip + '）、settingsView '
    + '镜像同步（=' + mirrorOk + '）、按钮再循环回关并落存储（=' + afterCycle + '）',
    seq[0] === true && seq[1] === false && storedOn === true && storedOff === false
      && roundTrip && mirrorOk && afterCycle);
})();

/* —— T5 设置面板按钮存在面（r3 C2 修正承载） ——
 * T4 经 buttonClick 按 id 直分发（game.js switch），不经 settingsButtons
 * 注册表——按钮从面板删除后 T4 照绿（质疑 r2 C2 注入实证）。三连接面：
 * ①命中面 buttonAt（键鼠+触控共同命中路径：pointer→buttonAt→buttonClick）
 * 对按钮中心点命中 id=='trajectory'（注册在位+坐标可达）；②注册+绘制面：
 * 菜单态设置面板渲染帧「弹道预览：关 ▸」fillText 在案（drawSettingsPanel
 * →drawButton 消费同一注册表）；③状态联动+共用面：开启态渲染帧 label
 * 变体在案 + 暂停面板（play 态 paused+settingsOpen）同 label 在案。
 * 删按钮行 → 命中返回 null + 两态 label 全消失即红。 */
(function () {
  /* T4 终态即菜单态 settingsOpen=true、trajectory=false——直接接续 */
  var hit = AG.View.buttonAt(g, AG.View.W / 2, 604); /* trajectory 中心 y=578+26 */
  var hitOk = !!hit && hit.id === 'trajectory';
  var c1 = makeMainCtx();
  AG.View.render(g, c1);
  var labelOff = mainTexts.indexOf('弹道预览：关 ▸') >= 0;
  g.settingsView.trajectory = true;
  var c2 = makeMainCtx();
  AG.View.render(g, c2);
  var labelOn = mainTexts.indexOf('弹道预览：开 ▸') >= 0;
  /* 暂停面板共用面（主菜单/暂停面板共用 settingsButtons 同构——goal ④） */
  AG.Game.startGame(false);
  pump(40);
  g.settingsView.trajectory = true;
  g.togglePause();
  g.settingsOpen = true;
  var c3 = makeMainCtx();
  AG.View.render(g, c3);
  var pauseOk = mainTexts.indexOf('弹道预览：开 ▸') >= 0;
  check('T5 按钮存在面：buttonAt 中心点命中 trajectory（=' + hitOk + '）、菜单设置面板'
    + '关闭态 label「弹道预览：关 ▸」在案（=' + labelOff + '）、开启态 label 变体在案（='
    + labelOn + '）、暂停面板共用面同 label 在案（=' + pauseOk + '——注册/命中/绘制'
    + '三连接，删按钮行即红）', hitOk && labelOff && labelOn && pauseOk);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK（' + passCount + ' 组判据全绿）');
