/* 换位炮朝向修复机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，断言：
 *   S1 实机场景复现（2026-12-06 运营者实机报「换位后无法反向开炮」的机制重建）：
 *      wild 局 P1 左 AI 右开局 → P1 经唯一发射漏斗（firePressed→fire 的 swap
 *      分支）打出换位炮 → 断言互换后双方 facing 面向对手、双方 muzzleVelocity
 *      水平分量符号指向对手（可反向开炮——缺陷态互相背对时本段红）；
 *   S2 结算语义保持：HP/回合权属不变、弹药除 swap 自身消耗外全部条目原值
 *      （双方）、贴地 y 重算、本回合消耗成立（无弹丸、phase=postfx）——
 *      既有 swap 语义逐字不回退；
 *   S3 x 严格相等极构造防御：条件重赋值只在 x 不等时进入——极构造下换位
 *      结算照常完成（互换同一位置）且双方 facing 保持原值不崩；
 *   S4 AI 链恢复：AI 经 updateAI 真实链路（think→plan→aim→fire）打出换位炮
 *      （wild.js aiRuleWeapon 14% 拾取——Math.random 钉值确定复现）后，
 *      AI 解算面向对手（facing 与 muzzleVelocity 水平分量指向 P1）——
 *      AI 死锁面同修；
 *   S5 绘制消费面同步（C1 处置：全集锚定三重防线）：
 *      ① 源码面——view.js 全部 facing 绘制/行为消费点 marks 全集（炮管/
 *         遮挡求解器炮管 bbox/炮口准星短线/键位幽灵绘制偏移与命中集合域/
 *         蓄力环+量角器镜像 scale 双处/量角器端点与标签偏移/铭牌与 HUD
 *         状态面）逐字在位 + facing 出现机械计数封闭（全集锚定对全部格
 *         成立的机械承载）；
 *      ② 状态面——swap 后 AG.View.fieldHudState 纯函数状态面（gauge/
 *         badge/ghosts）与 plateOcclusion ghost 命中集合域矩形同步读到
 *         新 facing（-facing·88 偏移与绘制式同源）；
 *      ③ 观测面——AG.View.render 真实渲染链路捕获 drawAimGauge 炮口
 *         准星短线段，端点水平方向指向对手（源码子串锚对「子串在位、
 *         端点计算改坏」的空转注入无判别力——INJ-5 向量的观测面防线）；
 *      绘制层单点重赋值自动生效的三面实证。
 * 用法: node scripts/diag_facing_swap.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var MODULES = ['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js',
  'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js', 'game.js'];

var capturedTick = null;
(function loadEnv() {
  var ctxStub = new Proxy({}, {
    get: function (t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return function () { return { addColorStop: function () {} }; };
      if (k === 'canvas') return { width: 1280, height: 800 };
      return function () {};
    },
    set: function () { return true; }
  });
  global.window = global;
  global.location = { search: '' };
  global.requestAnimationFrame = function () {};
  global.addEventListener = function () {};
  global.setInterval = function (cb) { capturedTick = cb; return 0; };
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
  MODULES.forEach(function (f) {
    eval(fs.readFileSync(path.join(SRC, f), 'utf8'));
  });
})();

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}

/* 确定性随机源（诊断稳定性）：地形/站位/风力/事件 seed 派生全部确定——
 * mulberry32 固定种子，全脚本可复现（diag_rule_weapons 同构先例）。 */
var realRandom = (function () {
  var a = 424242 >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();
Math.random = realRandom;

function freshWildGame() {
  global.location.search = '?wild=1&wildSeed=4242';
  AG.Game.startGame('wild');
  var g = AG.Game.game;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  g.phase = 'aim';
  return g;
}

/* swap 结算 shared 断言：双方 muzzleVelocity 水平分量符号指向对手。
 * 这是缺陷机制面（muzzleVelocity 直接消费 facing：vx = facing·cos(a)·v）
 * 的直接观测面——朝向错误即水平分量背向对手（无法反向开炮）。 */
function aimVecOk(t, opp) {
  var v = AG.Physics.muzzleVelocity(t.angle, t.power, t.facing, 1);
  return Math.sign(v.vx) === Math.sign(opp.x - t.x);
}

/* —— S1 实机场景复现：P1 左 AI 右 → 换位炮 → 双方面向对手可反向开炮 —— */
(function () {
  var g = freshWildGame();
  var t0 = g.tanks[0], t1 = g.tanks[1];
  /* 场景构造事实（实机重建第 1 步）：P1 左侧开局阵营 facing=+1、AI 右侧 -1、
   * 换位炮已入池（wild 局 resetRuleAmmo） */
  check('S1 场景构造：wild 局 P1 左 AI 右开局（P1 facing=+1 在左、AI facing=-1 在右）、'
    + '换位炮双方入池 ammo=1',
    t0.x < t1.x && t0.facing === 1 && t1.facing === -1
    && t0.ammo['swap'] === 1 && t1.ammo['swap'] === 1);
  var x0 = t0.x, x1 = t1.x;
  /* 经唯一发射漏斗打出换位炮（玩家路径 firePressed → fire 的 swap 分支） */
  g.selectWeapon(8);
  g.firePressed();
  check('S1 结算成立：双方 x 互换且贴地 y 重算（换位炮本体语义——位置真实翻转）',
    t0.x === x1 && t1.x === x0
    && t0.y === g.terrain.groundY(t0.x) && t1.y === g.terrain.groundY(t1.x));
  /* 期望态（实机重建第 5 步）：炮管服从战场真实位置——P1 至右侧 → facing=-1、
   * AI 至左侧 → facing=+1；双方 muzzleVelocity 水平分量指向对手（可反向开炮）。
   * 缺陷态（facing 保持开局阵营值）：双方互相背对——本断言红。 */
  check('S1 面向对手：互换后 P1（右侧）facing=-1、AI（左侧）facing=+1',
    t0.facing === -1 && t1.facing === 1);
  check('S1 弹道指向：双方 muzzleVelocity 水平分量符号指向对手（互相可反向开炮——'
    + 'P1 vx=' + AG.Physics.muzzleVelocity(t0.angle, t0.power, t0.facing, 1).vx.toFixed(1)
    + ' / AI vx=' + AG.Physics.muzzleVelocity(t1.angle, t1.power, t1.facing, 1).vx.toFixed(1) + '）',
    aimVecOk(t0, t1) && aimVecOk(t1, t0));
})();

/* —— S2 结算语义保持：HP/弹药存量/回合权属不变（既有 swap 语义逐字不回退） —— */
(function () {
  var g = freshWildGame();
  var t0 = g.tanks[0], t1 = g.tanks[1];
  var hp0 = t0.hp, hp1 = t1.hp, turn0 = g.turn;
  var keys = Object.keys(t0.ammo);
  var before = {}, before1 = {};
  keys.forEach(function (k) { before[k] = t0.ammo[k]; before1[k] = t1.ammo[k]; });
  g.selectWeapon(8);
  g.firePressed();
  check('S2 语义保持：双方 HP 与回合权属不变、弹药除 swap 自身消耗外全部条目原值（双方）',
    t0.hp === hp0 && t1.hp === hp1 && g.turn === turn0
    && keys.every(function (k) {
      return k === 'swap' ? t0.ammo[k] === before[k] - 1 : t0.ammo[k] === before[k];
    })
    && keys.every(function (k) { return t1.ammo[k] === before1[k]; }));
  check('S2 本回合消耗成立：swap 1→0、无弹丸、phase=postfx（发射面既有行为不变）',
    t0.ammo['swap'] === 0 && g.projectiles.length === 0 && g.phase === 'postfx');
})();

/* —— S3 x 严格相等极构造防御：条件重赋值不进赋值分支、原值保持不崩 —— */
(function () {
  var g = freshWildGame();
  var t0 = g.tanks[0], t1 = g.tanks[1];
  /* 极构造：双方 x 严格相等（换位=互换同一位置）——公式字面防御面 */
  t0.x = 640; t1.x = 640;
  var f0 = t0.facing, f1 = t1.facing; /* +1 / -1 */
  g.selectWeapon(8);
  g.firePressed();
  check('S3 极构造结算：x 严格相等时换位照常完成（x 互换=不变、swap 消耗、无弹丸、phase=postfx、不崩）',
    t0.x === 640 && t1.x === 640 && t0.ammo['swap'] === 0
    && g.projectiles.length === 0 && g.phase === 'postfx');
  check('S3 极构造防御：facing 保持原值（P1=+1、AI=-1 不进重赋值分支）',
    t0.facing === f0 && t1.facing === f1 && t0.facing === 1 && t1.facing === -1);
})();

/* —— S4 AI 链恢复：AI 经 updateAI 真实链路打出换位炮后解算面向恢复 —— */
(function () {
  /* 受控 AI 回合驱动（diag_rule_weapons 7b 先例同构）：置 game.turn=1 +
   * 注入 ai 态，Math.random 钉 0.01（aiRuleWeapon swap 分支 <0.14 确定命中、
   * echo 分支无对手记录短路），泵帧驱动 updateAI 真实走 think→plan→aim→fire。 */
  var g = freshWildGame();
  var t0 = g.tanks[0], t1 = g.tanks[1];
  var x0 = t0.x, x1 = t1.x;
  Math.random = function () { return 0.01; };
  g.turn = 1;
  g.phase = 'aim';
  g.ai = { stage: 'think', t: 0, plan: null };
  var driven = false;
  for (var s = 0; s < 60 * 30 && g.state === 'play' && g.turn === 1; s++) {
    capturedTick(1 / 60);
  }
  Math.random = realRandom;
  driven = g.turn === 0; /* 回合切走 = AI 回合完整结束 */
  check('S4 AI 链发射：AI 经 updateAI→fire 唯一漏斗实际打出换位炮（换位发生、AI swap 1→0、'
    + '无弹丸、回合完整切走=' + driven + '）',
    driven && t1.ammo['swap'] === 0 && t0.ammo['swap'] === 1
    && t0.x === x1 && t1.x === x0 && g.projectiles.length === 0);
  /* 面向恢复：AI 现居左侧 → facing=+1、解算 muzzleVelocity 水平分量指向右侧 P1；
   * P1 同步面向 AI——AI 主动换位不再产生死锁局（wild.js:211 拾取面同修）。 */
  check('S4 面向恢复：AI swap 后解算面向对手（AI facing=+1、P1 facing=-1、双方弹道水平分量'
    + '指向对手——AI 换位后下一回合可正常开炮）',
    t1.facing === 1 && t0.facing === -1 && aimVecOk(t1, t0) && aimVecOk(t0, t1));
})();

/* —— S5 绘制消费面同步：view 消费点全集零改动 + 状态面/集合域/观测面同步读到新 facing —— */
(function () {
  /* ① 源码面：消费点 marks 全集（C1 处置——第 1 轮 7 条差集缺口补全集；
   * 子串与 view.js 逐字一致，未来 view 重构消费面须随锚面重导显式声明）。
   * 全集=12 处代码消费（2052/2072 同式双处由 scale 计数断言另锚）。 */
  var viewSrc = fs.readFileSync(path.join(SRC, 'view.js'), 'utf8');
  var marks = [
    ['炮管绘制（drawTank barrel）', 'tank.facing * Math.cos(a) * 34'],
    ['遮挡求解器炮管 bbox（plateOcclusion f）', 'var f = tank.facing'],
    ['炮口准星短线（drawAimGauge f）', 'var f = active.facing'],
    ['键位幽灵绘制偏移（drawFieldHud gx）', 'g.x - g.facing * 88'],
    ['键位幽灵命中集合域（plateOcclusion gx）', 'gh.x - (gh.facing || 1) * 88'],
    ['量角器刻度端点', 's.gauge.facing * Math.cos(rad)'],
    ['量角器力度标签偏移', 's.gauge.facing * 14'],
    ['HUD 状态面 gauge', 'facing: ga.tank.facing'],
    ['HUD 状态面 badge', 'x: t.x, y: ty, facing: t.facing'],
    ['HUD 状态面 ghosts', 'facing: gt.facing']
  ];
  var missing = marks.filter(function (m) { return viewSrc.indexOf(m[1]) < 0; });
  check('S5 消费点在位：view.js 全部 facing 绘制/行为消费点源码零改动（'
    + marks.map(function (m) { return m[0]; }).join('/') + '）',
    missing.length === 0);
  /* 蓄力环+量角器镜像 scale 同式双处（2052/2072）——单处保留单处误删的
   * 回构形态由出现计数拦截 */
  var scaleCount = viewSrc.split('ctx.scale(s.gauge.facing, 1)').length - 1;
  check('S5 镜像 scale 双处：蓄力环+量角器 ctx.scale(s.gauge.facing, 1) 出现计数='
    + scaleCount + '（==2——两处镜像任一缺失即红）',
    scaleCount === 2);
  /* 全集机械计数封闭：view.js facing 出现 20 次=12 处代码消费（HUD 状态面
   * 3 行各「键名+值」2 次=6、其余 9 处各 1）+3 处注释+2 处状态面初始化
   * 默认值——任何新增/删减 facing 出现处本断言红（全集锚定对全部格成立
   * 的机械承载——marks 代表格差集缺陷形态 [第 1 轮 C1] 的防复发线） */
  var facingCount = viewSrc.split('facing').length - 1;
  check('S5 全集审计：view.js facing 出现机械计数封闭（计数=' + facingCount
    + '，==20：12 处代码消费+3 注释+2 初始化默认值）',
    facingCount === 20);

  /* ② 状态面/集合域：swap 结算后 fieldHudState 纯函数状态面同步读到新
   * facing；plateOcclusion ghost 命中集合域矩形（-facing·88 偏移+半宽 77
   * +y 行位）与绘制式同源偏移（绘制层消费同一 tank.facing 单点——重赋值
   * 自动生效的实证） */
  var g = freshWildGame();
  var t0 = g.tanks[0], t1 = g.tanks[1];
  g.adjustAngle(5, 0);           /* kick 量角器面板（tankIdx=0） */
  for (var i = 0; i < 6; i++) capturedTick(1 / 60); /* 淡入段推进（alpha>0.01） */
  g.phase = 'aim';
  g.selectWeapon(8);
  g.firePressed();               /* 换位结算（ghostTankIdx=0 锚定 P1） */
  var face0 = t0.facing;         /* 结算后新 facing（S1 已断言 =-1） */
  g.phase = 'aim';               /* 观测相位恢复（仅状态面可读性——facing 已在结算点重赋值） */
  var st = AG.View.fieldHudState(g);
  var ghostsOk = st.ghosts.length > 0
    && st.ghosts.every(function (gh) { return gh.facing === face0; });
  check('S5 状态面同步：swap 后 fieldHudState 的 gauge.facing=' + st.gauge.facing
    + ' / badge.facing=' + st.badge.facing + ' / ghosts 全条目 facing 与 P1 新 facing（'
    + face0 + '）一致（蓄力环镜像/键位幽灵偏移自动跟随）',
    st.gauge.visible && st.gauge.facing === face0
    && st.badge.visible && st.badge.facing === face0
    && ghostsOk);
  /* 幽灵偏移语义直读：偏移锚 x = gt.x - facing·88——facing 翻转即幽灵域翻到
   * 炮管同侧（可读性资产不因换位破位） */
  var ghostX = st.ghosts.length > 0 ? st.ghosts[0].x - st.ghosts[0].facing * 88 : NaN;
  check('S5 幽灵域翻转：键位幽灵偏移锚随新 facing 翻到炮管同侧（x 锚=' + ghostX + '，'
    + 'facing=' + face0 + ' 时偏移方向与炮管一致）',
    st.ghosts.length > 0 && Math.sign(st.ghosts[0].facing) === Math.sign(face0));
  /* ghost 命中集合域行为锚（C1 处置——view.js:997 第 8 消费点的观测面）：
   * plateOcclusion（导出面）ghost 矩形域 = 绘制式同源（x 偏 -facing·88、
   * 半宽 77、y 偏 -132+行索引×26）——集合域偏移恒定化/域几何改坏注入
   * （INJ-4/INJ-6）在此红 */
  var occ = AG.View.plateOcclusion(g, 0, st);
  var occGhosts = occ.filter(function (r) { return r.tag === 'ghost'; });
  var visIdx = [];
  st.ghosts.forEach(function (gh, gi) {
    if (gh.visible && gh.alpha > 0) visIdx.push({ gh: gh, gi: gi });
  });
  var occOk = occGhosts.length === visIdx.length && occGhosts.length > 0
    && occGhosts.every(function (r, j) {
      var e = visIdx[j];
      var cx = e.gh.x - e.gh.facing * 88, cy = e.gh.y - 132 + e.gi * 26;
      return Math.abs((r.x1 + r.x2) / 2 - cx) < 0.5
        && Math.abs((r.x2 - r.x1) / 2 - 77) < 0.5
        && Math.abs((r.y1 + r.y2) / 2 - cy) < 0.5
        && Math.abs((r.y2 - r.y1) / 2 - 14) < 0.5;
    });
  check('S5 集合域同步：plateOcclusion ghost 矩形域随新 facing 与绘制式同源偏移（'
    + occGhosts.length + ' 条：中心 x=锚-facing·88、半宽 77、y=锚-132+行×26）',
    occOk);

  /* ③ 观测面：render 真实渲染链路捕获 drawAimGauge 炮口准星短线段
   * （view.js:2717 直读 active.facing 计算端点 40/56——「子串在位、端点
   * 计算改坏」的空转注入 [INJ-5] 源码锚全绿、本观测面红） */
  var g2 = freshWildGame();
  var p0 = g2.tanks[0], p1 = g2.tanks[1];
  g2.phase = 'aim';
  g2.selectWeapon(8);
  g2.firePressed();
  g2.phase = 'aim';              /* 观测相位恢复（drawAimGauge 只看 state/demo/dead） */
  p0.barrel.angle = 45;          /* 诊断构造控制瞄准角（cos>0 符号确定——swap 结算不动 angle） */
  var style = { strokeStyle: '', lineWidth: 1, globalAlpha: 1 };
  var segs = [], cur = null;
  var recCtx = new Proxy({}, {
    get: function (t, k) {
      if (k === 'canvas') return { width: 1280, height: 800 };
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern')
        return function () { return { addColorStop: function () {} }; };
      if (k === 'measureText') return function () { return { width: 10 }; };
      if (k === 'moveTo') return function (x, y) { cur = { x0: x, y0: y, x1: NaN, y1: NaN }; };
      if (k === 'lineTo') return function (x, y) { if (cur && isNaN(cur.x1)) { cur.x1 = x; cur.y1 = y; } };
      if (k === 'stroke') return function () {
        if (cur && !isNaN(cur.x1)) { cur.style = { lineWidth: style.lineWidth, globalAlpha: style.globalAlpha }; segs.push(cur); cur = null; }
      };
      return function () {};
    },
    set: function (t, k, v) { style[k] = v; return true; }
  });
  AG.View.render(g2, recCtx);
  var ang = p0.barrel.angle * Math.PI / 180, f0 = p0.facing;
  var hits = segs.filter(function (sg) {
    return sg.style.lineWidth === 2.5 && Math.abs(sg.style.globalAlpha - 0.8) < 1e-9
      && Math.abs(sg.x0 - (p0.x + f0 * Math.cos(ang) * 40)) < 0.5
      && Math.abs(sg.x1 - (p0.x + f0 * Math.cos(ang) * 56)) < 0.5
      && Math.abs(sg.y0 - (p0.y - 12 - Math.sin(ang) * 40)) < 0.5
      && Math.abs(sg.y1 - (p0.y - 12 - Math.sin(ang) * 56)) < 0.5;
  });
  check('S5 准星短线观测面：render 链捕获 drawAimGauge 线段（' + segs.length
    + ' 段中匹配 ' + hits.length + '）且端点水平方向指向对手（x0 偏移 '
    + (hits.length ? (hits[0].x0 - p0.x).toFixed(1) : '∅') + '、对手在'
    + (Math.sign(p1.x - p0.x) > 0 ? '右' : '左') + '侧——f 快照化/端点改坏注入红）',
    hits.length === 1
    && Math.sign(hits[0].x0 - p0.x) === Math.sign(p1.x - p0.x)
    && Math.sign(hits[0].x1 - p0.x) === Math.sign(p1.x - p0.x));
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
