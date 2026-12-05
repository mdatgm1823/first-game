/* 武器/道具池扩充的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，断言：
 *   C 组（池盘点）：
 *     C1 弹种 ≥5 且 id 唯一；道具 ≥2 且 id 唯一；
 *     C2 每个弹种条目独立持有 dmg/blast/ammo/speedMul/windMul 字段（数值型），
 *        标准弹 ammo=Infinity、其余限量有限 ≥1；五弹种 dmg 两两不等（独立性证据）；
 *     C3 resetAmmo 覆盖全部弹种 id、resetItems 覆盖全部道具 id（HUD 存量
 *        显示的数据源——HUD 文案直接读这些字段）；
 *     C4 HUD 渲染不抛异常：满存量/全耗尽/pve/双人 四种状态 view.render 均可画；
 *     C5（i2 扩展）机制弹种盘点：反弹弹 bounce.keep/count、重力弹
 *        gravityField.radius/life/force、工程弹 build.radius 表层机械可读，
 *        既有五弹种不带机制字段。
 *   K 组（键盘路径漏斗防线）：对每种限量弹种从满存量经 firePressed 逐一
 *      合法打空，再补一发被拒：无新弹丸、弹药不变、不为负。
 *   G 组（拖拽路径漏斗防线）：同上，经 aimDrag+releaseDrag 打空后补发被拒
 *      （发射尝试逐候选瞄准点重试——固定瞄准点会被随机地形隆起截断预览
 *      采样致合法不发射，候选耗尽仍无弹丸才 FAIL）；
 *   A 组（AI 路径漏斗防线）：demo 泵帧，对每种限量弹种——
 *      A1 满存量（=1）时 AI 实弹打出该弹种且扣至 0；
 *      A2 存量 0 后 AI 强制持该弹种继续发射：弹丸不含该弹种（回退标准弹）、
 *         该弹种存量保持 0 不为负（AI 路径不可能打出负弹药）。
 *   I 组（道具漏斗防线——与发射漏斗同等形状）：
 *     I1 useItem 合法使用：存量扣减、效果生效（修复回 HP / 护盾充能）、
 *        消耗本回合（相位进入 postfx）；
 *     I2 存量耗尽后 useItem 被拒：存量不变、回合不流失；
 *     I3 非本回合方 useItem(actor) 被拒（双人面防线同源）；
 *     I4 护盾实弹验证：护盾充能下被直击，实际掉血 = 无盾期望 × 0.5 且充能清零；
 *     I5 回血上限截断：HP 距上限不足 power 时回血恰为 maxHp 不溢出（clamp
 *        分支防回退锚——I1 的 60→90 数学上不经过该分支）。
 *   T 组（HUD 可见存量文本面）：经 view 公开纯函数 entAmmoText/itemsText
 *      （绘制与锚共用同一实现）断言文案逐字反映实体存量（满/扣减/∞），
 *      恒常量实现变红。
 * 用法: node scripts/diag_weapons_pool.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var ctxStub = new Proxy({}, {
  get: function (t, k) {
    /* 渐变面：线性/径向都返回可 addColorStop 的对象（i1 视觉管线天空
     * halo/弹丸 glow 必经 createRadialGradient——渲染面演进后的 stub 对齐） */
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

function freshPlayerGame() {
  AG.Game.startGame(false);
  var g = AG.Game.game;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  g.phase = 'aim';
  return g;
}

/* 泵完当前 flight（拦截 postfx→nextTurn，回合权停留） */
function pumpFlightIntercept(g) {
  for (var s = 0; s < 20000 && g.phase === 'flight'; s++) {
    capturedTick(1 / 60);
    if (g.projectiles.length === 0 && g.phase === 'flight') {
      g.phase = 'aim';
      break;
    }
  }
}

/* —— C 组：池盘点 —— */
(function () {
  var wCount = AG.Weapons.count();
  var ids = AG.Weapons.LIST.map(function (w) { return w.id; });
  var uniq = ids.every(function (id, i) { return ids.indexOf(id) === i; });
  check('C1 弹种 ≥5（实际 ' + wCount + '）且 id 唯一', wCount >= 5 && uniq);
  var iCount = AG.Items.count();
  var iids = AG.Items.LIST.map(function (it) { return it.id; });
  var iuniq = iids.every(function (id, i) { return iids.indexOf(id) === i; });
  check('C1 道具 ≥2（实际 ' + iCount + '）且 id 唯一', iCount >= 2 && iuniq);

  var fieldsOk = true;
  var detail = [];
  for (var i = 0; i < AG.Weapons.LIST.length; i++) {
    var w = AG.Weapons.LIST[i];
    if (typeof w.dmg !== 'number' || typeof w.blast !== 'number'
      || typeof w.speedMul !== 'number' || typeof w.windMul !== 'number'
      || typeof w.ammo !== 'number') { fieldsOk = false; detail.push(w.id + ':字段缺失'); continue; }
    if (w.id === 'standard') {
      if (w.ammo !== Infinity) { fieldsOk = false; detail.push('standard:非无限'); }
    } else if (!(w.ammo >= 1 && isFinite(w.ammo))) {
      fieldsOk = false; detail.push(w.id + ':限量无效');
    }
  }
  var dmgs = AG.Weapons.LIST.map(function (w) { return w.dmg; });
  var dmgDistinct = dmgs.every(function (d, i) { return dmgs.indexOf(d) === i; });
  check('C2 每弹种独立 dmg/blast/ammo/speedMul/windMul（数值型；标准∞、其余限量≥1；dmg 两两不等）'
    + (detail.length ? '（违例：' + detail.join(',') + '）' : ''), fieldsOk && dmgDistinct);

  var itemFieldsOk = AG.Items.LIST.every(function (it) {
    return typeof it.count === 'number' && it.count >= 1 && isFinite(it.count)
      && typeof it.power === 'number' && typeof it.name === 'string';
  });
  check('C2 道具条目独立 count(限量)/power 字段', itemFieldsOk);

  /* C5（i2 池盘点扩展）：三机制弹种在位且机制参数逐位钉值（防值漂移）——
   *   bounce.keep 钉 0.62、bounce.count 钉 1（反弹恰一次）；
   *   gravityField.radius/life/force 钉 150/3.2/520（场半径/寿命/强度）；
   *   build.radius 钉 34（堆土邻域半径）；
   * 既有五弹种（索引 0-4）不带任何机制字段（机制语义不泄漏进既有弹种）。
   * 值锚与产品定义表同源——未来调参须同步更新本锚（值漂移在此变红）。 */
  var ids = AG.Weapons.LIST.map(function (w) { return w.id; });
  var bounceW = AG.Weapons.LIST[ids.indexOf('bounce')];
  var gravityW = AG.Weapons.LIST[ids.indexOf('gravity')];
  var buildW = AG.Weapons.LIST[ids.indexOf('build')];
  var mechOk = true;
  var mechDetail = [];
  if (!bounceW || !bounceW.bounce || bounceW.bounce.keep !== 0.62
    || bounceW.bounce.count !== 1) {
    mechOk = false; mechDetail.push('bounce:钉值漂移');
  }
  if (!gravityW || !gravityW.gravityField
    || gravityW.gravityField.radius !== 150
    || gravityW.gravityField.life !== 3.2
    || gravityW.gravityField.force !== 520) {
    mechOk = false; mechDetail.push('gravity:钉值漂移');
  }
  if (!buildW || !buildW.build || buildW.build.radius !== 34) {
    mechOk = false; mechDetail.push('build:钉值漂移');
  }
  for (var fi = 0; fi < 5; fi++) {
    var fw = AG.Weapons.get(fi);
    if (fw.bounce || fw.gravityField || fw.build) {
      mechOk = false; mechDetail.push(fw.id + ':机制字段泄漏');
    }
  }
  check('C5 机制弹种盘点：反弹弹 keep=' + (bounceW && bounceW.bounce ? bounceW.bounce.keep : 'n/a')
    + '/count=' + (bounceW && bounceW.bounce ? bounceW.bounce.count : 'n/a')
    + '、重力弹 radius=' + (gravityW && gravityW.gravityField ? gravityW.gravityField.radius : 'n/a')
    + '/life=' + (gravityW && gravityW.gravityField ? gravityW.gravityField.life : 'n/a')
    + '/force=' + (gravityW && gravityW.gravityField ? gravityW.gravityField.force : 'n/a')
    + '、工程弹 radius=' + (buildW && buildW.build ? buildW.build.radius : 'n/a')
    + ' 全部机械可读；既有五弹种无机制字段' + (mechDetail.length ? '（违例：' + mechDetail.join(',') + '）' : ''),
    mechOk);
})();

(function () {
  var g = freshPlayerGame();
  var t0 = g.tanks[0];
  var ammoOk = AG.Weapons.LIST.every(function (w) {
    return t0.ammo[w.id] === w.ammo && AG.Entities.ammoLeft(t0, w) === w.ammo;
  });
  var itemsOk = AG.Items.LIST.every(function (it) {
    return t0.items[it.id] === it.count && AG.Entities.itemsLeft(t0, it) === it.count;
  });
  check('C3 resetAmmo 覆盖全部弹种 id 且 ammoLeft 一致；resetItems 覆盖全部道具 id',
    ammoOk && itemsOk);

  /* C4 HUD 渲染面：满存量 pve / 全耗尽 pve / 双人 满存量 / 道具充能，均不抛异常 */
  var renderOk = true;
  try {
    AG.View.render(g, ctxStub);
    AG.Weapons.LIST.forEach(function (w) { t0.ammo[w.id] = 0; });
    AG.Items.LIST.forEach(function (it) { t0.items[it.id] = 0; });
    AG.View.render(g, ctxStub);
    AG.Game.startGame('two');
    AG.View.render(g, ctxStub);
    g.tanks[0].shield = 1;
    AG.View.render(g, ctxStub);
  } catch (e) {
    renderOk = false;
    check('C4 HUD 渲染异常：' + e.message, false);
  }
  if (renderOk) check('C4 HUD 存量渲染不抛异常（满存量/全耗尽/双人/护盾充能）', true);
})();

/* —— K/G 组：键盘与拖拽路径打满→补发被拒 —— */
function drainViaKeyboard(wIdx) {
  var w = AG.Weapons.get(wIdx);
  var g = freshPlayerGame();
  var t0 = g.tanks[0];
  var full = AG.Entities.ammoLeft(t0, w);
  var shots = 0;
  while (AG.Entities.ammoLeft(t0, w) > 0) {
    /* 防误杀：排水是弹道补给测试，不是对局——顶满敌方 HP 避免提前胜负结算 */
    g.tanks[1].hp = 9999;
    g.tanks[1].dead = false;
    g.overTimer = 0;
    g.phase = 'aim';
    g.projectiles = [];
    g.selectWeapon(wIdx);
    if (t0.weaponIdx !== wIdx) t0.weaponIdx = wIdx; /* select 被拒时兜底（不应发生） */
    var n0 = g.projectiles.length;
    g.firePressed();
    if (g.projectiles.length === n0) return { fail: 'firePressed 未发射（存量 ' + AG.Entities.ammoLeft(t0, w) + '）' };
    shots++;
    pumpFlightIntercept(g);
  }
  g.phase = 'aim';
  g.projectiles = [];
  var left = AG.Entities.ammoLeft(t0, w);
  g.firePressed();
  var rejected = g.projectiles.length === 0 && g.phase === 'aim'
    && AG.Entities.ammoLeft(t0, w) === left && left === 0;
  return {
    ok: rejected,
    fail: 'keyboard 打空 ' + shots + ' 发后补发未被拒（left=' + left + ' proj=' + g.projectiles.length + '）',
    shots: shots, full: full
  };
}

/* 拖拽发射的候选瞄准点（相对炮台偏移，高弧线优先）：
 * 固定瞄准点会被随机地形隆起（荒漠 rough=300 尤甚）在炮口近处截断预览
 * 采样（simulate 前 ~0.1s 撞墙 → samples<3 → releaseDrag 依产品设计合法
 * 不发射）——锚逐候选重试直到真实出膛；全部候选耗尽仍无弹丸才报 FAIL
 * （此时更可能是拖拽路径真坏，而非地形巧合）。 */
var DRAG_AIMS = [
  { dx: 40, dy: -300 },
  { dx: 80, dy: -280 },
  { dx: 140, dy: -240 },
  { dx: 220, dy: -200 },
  { dx: 300, dy: -160 }
];

function dragFireOnce(g, t0, wIdx) {
  for (var c = 0; c < DRAG_AIMS.length; c++) {
    g.phase = 'aim';
    g.projectiles = [];
    t0.weaponIdx = wIdx;
    var n0 = g.projectiles.length;
    g.aimDrag(t0.x + DRAG_AIMS[c].dx, t0.y + DRAG_AIMS[c].dy);
    g.releaseDrag();
    if (g.projectiles.length > n0) return true;
  }
  return false;
}

function drainViaDragOnce(wIdx) {
  var w = AG.Weapons.get(wIdx);
  var g = freshPlayerGame();
  var t0 = g.tanks[0];
  var shots = 0;
  while (AG.Entities.ammoLeft(t0, w) > 0) {
    /* 防误杀：顶满双方 HP——敌方防提前判胜、己方防散射子弹药自溅射致死
     * （死亡序列经 overTimer 走完后 actorGate 全拒，拖拽路径假红）。
     * 发射/存量判据与 HP 无关，顶 HP 只防误杀、不弱化漏斗防线。 */
    g.tanks[0].hp = 9999;
    g.tanks[0].dead = false;
    g.tanks[1].hp = 9999;
    g.tanks[1].dead = false;
    g.overTimer = 0;
    if (!dragFireOnce(g, t0, wIdx)) {
      /* stage='fire'：发射阶段失败（多为己方弹坑把炮台埋进陡壁——tank 每
       * 帧贴附 groundY，候选点预览采样全被截断），属地形巧合可局级重试。 */
      return { ok: false, stage: 'fire',
        fail: 'releaseDrag 全部候选瞄准点均未发射（存量 ' + AG.Entities.ammoLeft(t0, w) + '）' };
    }
    shots++;
    pumpFlightIntercept(g);
  }
  g.phase = 'aim';
  g.projectiles = [];
  var left = AG.Entities.ammoLeft(t0, w);
  t0.weaponIdx = wIdx;
  g.aimDrag(t0.x + 220, t0.y - 200);
  g.releaseDrag();
  var rejected = g.projectiles.length === 0 && g.phase === 'aim'
    && AG.Entities.ammoLeft(t0, w) === left && left === 0;
  return {
    ok: rejected, stage: 'refuse',
    fail: 'drag 打空 ' + shots + ' 发后补发未被拒（left=' + left + ' proj=' + g.projectiles.length + '）',
    shots: shots, full: w.ammo
  };
}

function drainViaDrag(wIdx) {
  var r = null;
  for (var tries = 0; tries < 3; tries++) {
    r = drainViaDragOnce(wIdx);
    if (r.ok === true || r.stage !== 'fire') return r;
    /* 发射阶段失败 × 随机地形巧合：换一局重试（至多 3 局）。真坏的拖拽
     * 路径（注入 releaseDrag 恒不发射）在任意随机地形下都失败——3 局全败
     * 照样红，判别力不弱化；补发拒绝类失败（stage='refuse'）不重试。 */
  }
  r.fail = '连续 3 局（随机地形重试）发射阶段均失败：' + r.fail;
  return r;
}

var LIMITED = [];
for (var wi = 0; wi < AG.Weapons.count(); wi++) {
  if (isFinite(AG.Weapons.get(wi).ammo)) LIMITED.push(wi);
}

LIMITED.forEach(function (wIdx) {
  var w = AG.Weapons.get(wIdx);
  var k = drainViaKeyboard(wIdx);
  check('K [' + w.name + '] 键盘路径满存量 ' + (k.full || w.ammo) + ' 发逐一打空后补发被拒、存量不为负',
    k.ok === true);
  if (!k.ok) console.log('     detail: ' + k.fail);
  var d = drainViaDrag(wIdx);
  check('G [' + w.name + '] 拖拽路径满存量 ' + (d.full || w.ammo) + ' 发逐一打空后补发被拒、存量不为负',
    d.ok === true);
  if (!d.ok) console.log('     detail: ' + d.fail);
});

/* —— A 组：AI 路径漏斗防线 —— */
function waitForSync(g, maxTicks) {
  for (var s = 0; s < maxTicks; s++) {
    capturedTick(1 / 60);
    if (g.ai && g.ai.stage === 'aim' && g.aiPlan && g.state === 'play') return true;
    if (g.state !== 'play') return false;
  }
  return false;
}
function pumpToFlight(g, maxTicks) {
  for (var s = 0; s < maxTicks; s++) {
    capturedTick(1 / 60);
    if (g.phase === 'flight') return true;
  }
  return false;
}

LIMITED.forEach(function (wIdx) {
  var w = AG.Weapons.get(wIdx);
  var phaseA = false;
  var phaseB = false;
  var detailB = '';
  for (var attempt = 0; attempt < 8 && !(phaseA && phaseB); attempt++) {
    AG.Game.startGame(true);
    var g = AG.Game.game;
    for (var i = 0; i < 30; i++) capturedTick(1 / 60);
    if (!waitForSync(g, 4000)) continue;
    /* A1：强制持该弹种、存 1 发 → AI 实弹打出且扣至 0 */
    var shooter = g.tanks[g.turn];
    shooter.weaponIdx = wIdx;
    shooter.ammo[w.id] = 1;
    if (!pumpToFlight(g, 4000)) continue;
    var mine = g.projectiles.filter(function (p) { return p.weapon.id === w.id; });
    if (!(mine.length > 0 && shooter.ammo[w.id] === 0)) { detailB = 'A1未打出'; continue; }
    phaseA = true;
    /* 等下一次 AI sync（回合流转后任意 AI 行动方） */
    var guard = 0;
    while (!(g.ai && g.ai.stage === 'aim' && g.aiPlan) && guard++ < 20000) {
      capturedTick(1 / 60);
      if (g.state !== 'play') break;
    }
    if (!(g.ai && g.ai.stage === 'aim')) { detailB = 'B无sync'; continue; }
    /* A2：存量 0 后强制持该弹种 → 回退/拒发，绝无该弹种出膛 */
    var shooter2 = g.tanks[g.turn];
    shooter2.weaponIdx = wIdx;
    shooter2.ammo[w.id] = 0;
    if (!pumpToFlight(g, 4000)) { detailB = 'B未flight'; continue; }
    var bad = g.projectiles.filter(function (p) { return p.weapon.id === w.id; });
    if (bad.length === 0 && g.projectiles.length > 0 && shooter2.ammo[w.id] === 0) {
      phaseB = true;
    } else {
      detailB = 'B出膛违例弹 ' + bad.length;
    }
  }
  check('A [' + w.name + '] AI 路径：存 1 发时实弹打出并扣至 0', phaseA);
  check('A [' + w.name + '] AI 路径：存量 0 后继续发射不含该弹种且存量保持 0'
    + (detailB ? '（' + detailB + '）' : ''), phaseB);
});

/* —— A3 组：AI 弹种策略抽取新弹种的分支可达性（防回退锚）——
 * 受控 Math.random 序列（测试侧 stub + 恢复）+ 手工摆位控制 dist，
 * 经 AG.AI.plan 公开导出面逐分支强制命中：pickWeapon 的三条新弹种随机
 * 抽取分支（dist>560 bounce 0.18 / dist<900 gravity 0.14 / build 0.10）
 * 各被一次固定序列命中（plan.weaponIdx 抽中 5/6/7），全部序列给 0.9
 * （高于全部门槛）时回退标准弹 0——三分支被删/门槛改坏（不可达）时
 * 本组变红，AI 整局抽不到机制弹而全部行为锚沉默在此暴露。 */
(function () {
  var origRandom = Math.random;
  function withRandomSeq(seq, fn) {
    var i = 0;
    Math.random = function () {
      return i < seq.length ? seq[i++] : 0.9; /* 队列耗尽：安全高值不命中 */
    };
    try {
      return fn();
    } finally {
      Math.random = origRandom;
    }
  }
  function stagedPlan(dist) {
    var g = AG.Game.game;
    var self = g.tanks[0];
    var enemy = g.tanks[1];
    self.ammo = {};
    self.x = 200; self.y = 600; self.idx = 0;
    enemy.x = 200 + dist; enemy.y = 600; enemy.idx = 1;
    return AG.AI.plan(g, self, enemy, 'veteran');
  }
  AG.Game.startGame(true);
  var gA3 = AG.Game.game;
  var results = [];
  /* 反弹分支（dist=1000>560）：分支1/3/4 先各消费一个 0.5 不命中，第 4 次消费 0.1<0.18 命中 */
  results.push(['bounce 分支', withRandomSeq([0.5, 0.5, 0.5, 0.1], function () { return stagedPlan(1000).weaponIdx; })]);
  /* 重力分支（dist=700<900）：分支1/2/3/4/5 先各消费 0.5，第 6 次消费 0.1<0.14 命中 */
  results.push(['gravity 分支', withRandomSeq([0.5, 0.5, 0.5, 0.5, 0.5, 0.1], function () { return stagedPlan(700).weaponIdx; })]);
  /* 工程分支（dist=1000，分支6 前置假不消费）：分支1/3/4/5 各消费 0.5，第 5 次消费 0.05<0.10 命中 */
  results.push(['build 分支', withRandomSeq([0.5, 0.5, 0.5, 0.5, 0.05], function () { return stagedPlan(1000).weaponIdx; })]);
  /* 全不命中回退：序列给 0.9（>全部门槛）→ weaponIdx 回退标准弹 0 */
  results.push(['回退标准弹', withRandomSeq([], function () { return stagedPlan(1000).weaponIdx; })]);
  var reachOk = results[0][1] === 5 && results[1][1] === 6
    && results[2][1] === 7 && results[3][1] === 0;
  check('A3 AI 弹种策略分支可达性：受控随机序列逐分支强制命中 → '
    + results.map(function (r) { return r[0] + '=' + r[1]; }).join('/')
    + '（bounce→5、gravity→6、build→7、全不命中→0）',
    reachOk);
})();

/* —— B 组：新增弹种行为锚（分裂/延时引爆本身防回退） —— */
(function () {
  /* B1 三连散射：一次发射炮口分裂 3 发同弹种弹丸 */
  var g = freshPlayerGame();
  var t0 = g.tanks[0];
  g.tanks[1].hp = 9999;
  t0.weaponIdx = 3;
  g.phase = 'aim';
  g.projectiles = [];
  g.firePressed();
  var ids = g.projectiles.map(function (p) { return p.weapon.id; });
  var b1 = g.projectiles.length === 3 && ids.every(function (id) { return id === 'triple'; });
  check('B1 三连散射：单次发射分裂 3 发且弹种一致（实际 ' + g.projectiles.length + ' 发）', b1);
  pumpFlightIntercept(g);

  /* B2 钻地弹：触地后嵌入存活（延时引信）→ 地下引爆 → 弹坑加深 */
  g = freshPlayerGame();
  t0 = g.tanks[0];
  g.tanks[1].hp = 9999;
  t0.weaponIdx = 4;
  g.phase = 'aim';
  g.projectiles = [];
  var colAt = AG.Terrain.colAt;
  var preHeights = g.terrain.heights.slice();
  g.firePressed();
  var embedTick = -1;
  var boomTick = -1;
  var newFx = null;
  var tick = 0;
  for (tick = 0; tick < 20000; tick++) {
    capturedTick(1 / 60);
    if (embedTick < 0 && g.projectiles.length > 0 && g.projectiles[0].embedded) {
      embedTick = tick;
    }
    if (embedTick >= 0) {
      for (var e = 0; e < g.effects.length; e++) {
        if (g.effects[e].kind === 'flash') { newFx = g.effects[e]; boomTick = tick; }
      }
      if (newFx) break;
    }
  }
  var fuseTicks = boomTick - embedTick;
  var surfaceAtBoom = preHeights[colAt(Math.round(newFx.x))];
  var b2 = embedTick >= 0 && newFx
    && fuseTicks >= 12 && fuseTicks <= 90 /* 0.2s..1.5s：延时窗 */
    && newFx.y >= surfaceAtBoom + 8; /* 爆心在原地表之下（钻入段） */
  check('B2 钻地弹：嵌入延时引爆（引信 ' + (fuseTicks / 60).toFixed(2) + 's）且爆心低于原地表 '
    + (newFx ? (newFx.y - surfaceAtBoom).toFixed(0) + 'px' : 'n/a'), b2);
  /* 弹坑：爆炸邻域 heights 变化 */
  var craterCols = 0;
  for (var x = Math.round(newFx.x) - 60; x <= Math.round(newFx.x) + 60; x++) {
    if (x < -100 || x > 1380) continue;
    if (g.terrain.heights[colAt(x)] > preHeights[colAt(x)] + 1e-9) craterCols++;
  }
  check('B2 钻地弹爆炸形成弹坑（邻域 ' + craterCols + ' 列被挖深）', craterCols >= 10);
})();

/* —— I 组：道具漏斗防线 —— */
(function () {
  /* I1 修复包合法使用 */
  var g = freshPlayerGame();
  var t0 = g.tanks[0];
  t0.hp = 60;
  g.useItem(0);
  var healOk = near(t0.hp, 90, 1e-9) && t0.items['repair'] === 0
    && g.phase === 'postfx' && g.postfxTimer > 0;
  check('I1 修复包合法使用：HP 60→90、存量扣至 0、消耗本回合（phase=postfx）', healOk);
  /* 拦截 postfx 保持回合权，测耗尽拒绝 */
  g.phase = 'aim';
  g.useItem(0);
  var rejRepair = t0.items['repair'] === 0 && g.phase === 'aim';
  check('I2 修复包耗尽后 useItem 被拒：存量不变、回合不流失', rejRepair);

  /* 护盾合法使用 + 充能 */
  g.useItem(1);
  var shieldOk = t0.shield === 1 && t0.items['shield'] === 0 && g.phase === 'postfx';
  check('I1 护盾合法使用：充能 shield=1、存量扣至 0、消耗本回合', shieldOk);
  g.phase = 'aim';
  g.useItem(1);
  check('I2 护盾耗尽后 useItem 被拒：存量不变、回合不流失',
    t0.items['shield'] === 0 && g.phase === 'aim' && t0.shield === 1);

  /* I3 双人面：非本回合方道具调用被拒（防线同源） */
  AG.Game.startGame('two');
  var g2 = AG.Game.game;
  for (var i2 = 0; i2 < 30; i2++) capturedTick(1 / 60);
  g2.phase = 'aim';
  var t1 = g2.tanks[1];
  g2.useItem(0, 1); /* P2 冒手 */
  check('I3 双人局 turn=0 时 useItem(0, actor=1) 被拒：存量不变、相位不变',
    t1.items['repair'] === 1 && g2.phase === 'aim');

  /* I4 护盾实弹验证：双人局 P1 开盾，P2 解算直击 → 实际掉血 = 无盾期望 × 0.5 */
  var shieldVerified = false;
  var detail4 = '';
  for (var attempt = 0; attempt < 6 && !shieldVerified; attempt++) {
    AG.Game.startGame('two');
    var g3 = AG.Game.game;
    for (var i3 = 0; i3 < 30; i3++) capturedTick(1 / 60);
    g3.phase = 'aim';
    var p1 = g3.tanks[0], p2 = g3.tanks[1];
    p1.shield = 0;
    g3.useItem(1); /* P1 开盾（消耗回合） */
    if (g3.phase !== 'postfx') { detail4 = '开盾失败'; continue; }
    /* 泵到 P2 回合 aim */
    var guard2 = 0;
    while (!(g3.turn === 1 && g3.phase === 'aim') && guard2++ < 20000) capturedTick(1 / 60);
    if (!(g3.turn === 1 && g3.phase === 'aim')) { detail4 = '未到P2回合'; continue; }
    var sol = AG.AI.solve(g3, p2, p1, AG.Weapons.get(0), g3.wind);
    if (!sol) { detail4 = '无解算'; continue; }
    p2.angle = p2.barrel.angle = sol.angle;
    p2.power = p2.barrel.power = sol.power;
    /* 记录旧 flash 粒子以识别新爆心 */
    var oldFx = [];
    for (var e = 0; e < g3.effects.length; e++) {
      if (g3.effects[e].kind === 'flash') oldFx.push(g3.effects[e]);
    }
    var hpBefore = p1.hp;
    g3.firePressed();
    if (g3.phase !== 'flight') { detail4 = 'P2未发射'; continue; }
    for (var s4 = 0; s4 < 20000 && g3.phase === 'flight'; s4++) capturedTick(1 / 60);
    var newFx = null;
    for (var e2 = 0; e2 < g3.effects.length; e2++) {
      var fx = g3.effects[e2];
      if (fx.kind === 'flash' && oldFx.indexOf(fx) === -1) newFx = fx;
    }
    if (!newFx) { detail4 = '无爆心'; continue; }
    var dist = AG.Util.dist(newFx.x, newFx.y, p1.x, p1.y - 10);
    var expected = AG.Weapons.dmgAt(dist, AG.Weapons.get(0));
    if (expected <= 0.5) { detail4 = '爆炸未波及(d=' + dist.toFixed(0) + ')'; continue; }
    var actualLoss = hpBefore - p1.hp;
    shieldVerified = near(actualLoss, expected * 0.5, 0.6) && p1.shield === 0;
    if (!shieldVerified) {
      detail4 = 'loss=' + actualLoss.toFixed(1) + ' exp/2=' + (expected * 0.5).toFixed(1)
        + ' shield=' + p1.shield;
    }
  }
  check('I4 护盾实弹验证：受击掉血 = 无盾期望 ×0.5 且充能清零'
    + (detail4 ? '（' + detail4 + '）' : ''), shieldVerified);

  /* I5 回血上限截断（clamp 分支）：HP 距上限不足 power（90/100，power=30）
   * 时回血被截断恰为 maxHp、不溢出——无上限回血实现（healed=power 直加）
   * 在此变红（I1 的 60→90 数学上不经过 clamp 分支，覆盖不到它）。 */
  var g5 = freshPlayerGame();
  var t5 = g5.tanks[0];
  t5.hp = 90;
  g5.useItem(0);
  var clampOk = t5.hp === t5.maxHp && t5.hp <= t5.maxHp && t5.items['repair'] === 0;
  check('I5 回血上限截断：HP 90（距上限 10 < 修复 30）回血后恰为 maxHp='
    + t5.maxHp + ' 不溢出（实际 ' + t5.hp + '）', clampOk);
})();

/* —— T 组：HUD 可见存量的文本内容面 ——
 * 绘制与锚共用 view 公开纯函数 entAmmoText / itemsText：
 * 文案必须逐字反映实体存量字段（恒常量实现在此变红）。 */
(function () {
  var t = { ammo: {}, items: {} };
  AG.Entities.resetAmmo(t);
  AG.Entities.resetItems(t);
  var std = AG.Weapons.get(0), heavy = AG.Weapons.get(1), bunker = AG.Weapons.get(4);
  check('T1 entAmmoText 满存量：标准弹「∞」、重锤「×3」、钻地「×2」（'
    + AG.View.entAmmoText(t, std) + '/' + AG.View.entAmmoText(t, heavy) + '/'
    + AG.View.entAmmoText(t, bunker) + '）',
    AG.View.entAmmoText(t, std) === '∞'
    && AG.View.entAmmoText(t, heavy) === '×3'
    && AG.View.entAmmoText(t, bunker) === '×2');
  AG.Entities.spendAmmo(t, heavy);
  AG.Entities.spendAmmo(t, bunker);
  check('T2 entAmmoText 随存量扣减：重锤 ×3→「'
    + AG.View.entAmmoText(t, heavy) + '」、钻地 ×2→「' + AG.View.entAmmoText(t, bunker) + '」',
    AG.View.entAmmoText(t, heavy) === '×2' && AG.View.entAmmoText(t, bunker) === '×1');

  var txt0 = AG.View.itemsText(t);
  AG.Entities.spendItem(t, AG.Items.get(0)); /* 用掉修复包 */
  var txt1 = AG.View.itemsText(t);
  check('T3 itemsText 反映实体存量：满「' + txt0 + '」→用修复后「' + txt1 + '」',
    txt0.indexOf('修复×1') >= 0 && txt0.indexOf('盾×1') >= 0
    && txt1.indexOf('修复×0') >= 0 && txt1.indexOf('盾×1') >= 0);
  check('T4 文案非恒常量：道具消耗前后文本不同（恒常量注入向量判别）', txt0 !== txt1);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
