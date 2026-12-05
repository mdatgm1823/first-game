/* AI 难度三档的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，断言：
 *   U 组（菜单入口接线——goal 声明「菜单入口+局内生效」的入口面锚）：
 *     U1 菜单按钮面含难度选择器（id=diff），label 含当前档名（缺省 老兵）；
 *     U2 buttonClick('diff') 循环切换：老兵→精英→新兵→老兵，label 随动，
 *        game.difficulty 字段同步（入口→局内状态的接线锚）。
 *   R 组（生效范围面）：
 *     R1 pve 局：activeDifficulty(game) === 所选难度（局内生效）；
 *     R2 demo 局 / 双人局：无论 game.difficulty 设为何值，
 *        activeDifficulty 恒为 veteran（demo 与双人局不受所选难度影响）。
 *   S 组（大样本单调分级）：
 *     S1 各档 AI 离线互射大样本统计：命中率单调分级 精英 > 老兵 > 新兵，
 *        且（精英 − 新兵）差值 ≥ 0.10（远超样本噪声阈值）；
 *     S2 各档至少各有一方取胜/未出现 NaN（难度不破坏对局闭合性）。
 *   L 组（真实对局冒烟）：pve 局分别以精英/新兵泵帧，AI 回合真实完成发射。
 *   W 组（难度接线锚——「局内生效」的唯一通路）：包装公开 API AG.AI.plan
 *      记录 updateAI 实际传入的第 4 参（难度档），泵帧真实 AI 回合断言：
 *      W1 pve 局传入档位随所选难度（elite）；W2 换档随动（rookie）；
 *      W3 demo 局（difficulty 被设为 elite）传入档位恒 veteran——
 *      传入常量或直读 game.difficulty 的接线破坏均在此变红。
 * 用法: node scripts/diag_difficulty.js [每档局数，默认 24] */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var ctxStub = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient') return function () { return { addColorStop: function () {} }; };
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

/* —— U 组：菜单入口接线 —— */
(function () {
  var g = AG.Game.game;
  if (g.state !== 'menu') { AG.Game.toMenu(); }
  g.difficulty = 'veteran'; /* 缺省档起点 */
  var btns = AG.View.buttons(g);
  var diffBtn = null;
  btns.forEach(function (b) { if (b.id === 'diff') diffBtn = b; });
  check('U1 菜单按钮面含难度选择器 diff，label 含缺省档名「老兵」',
    !!diffBtn && diffBtn.label.indexOf('老兵') >= 0);
  var seen = [g.difficulty];
  var labels = [diffBtn.label];
  for (var i = 0; i < 3; i++) {
    g.buttonClick('diff');
    seen.push(g.difficulty);
    AG.View.buttons(g).forEach(function (b) { if (b.id === 'diff') labels.push(b.label); });
  }
  var cycleOk = seen[0] === 'veteran' && seen[1] === 'elite'
    && seen[2] === 'rookie' && seen[3] === 'veteran';
  var labelOk = labels[1].indexOf('精英') >= 0 && labels[2].indexOf('新兵') >= 0
    && labels[3].indexOf('老兵') >= 0;
  check('U2 buttonClick(diff) 循环 [' + seen.join('→') + '] 且 label 随动（精英/新兵/老兵）',
    cycleOk && labelOk);
})();

/* —— R 组：生效范围面 —— */
(function () {
  AG.Game.startGame(false);
  var g = AG.Game.game;
  g.difficulty = 'elite';
  var pveOk = AG.AI.activeDifficulty(g) === 'elite';
  g.difficulty = 'rookie';
  var pveOk2 = AG.AI.activeDifficulty(g) === 'rookie';
  check('R1 pve 局 activeDifficulty 随所选难度（elite/rookie）', pveOk && pveOk2);

  AG.Game.startGame(true);
  var gd = AG.Game.game;
  gd.difficulty = 'elite';
  var demoOk = AG.AI.activeDifficulty(gd) === 'veteran';
  AG.Game.startGame('two');
  var gt = AG.Game.game;
  gt.difficulty = 'elite';
  var twoOk = AG.AI.activeDifficulty(gt) === 'veteran';
  check('R2 demo/双人局恒 veteran（所选难度不注入：demo=elite→' + AG.AI.activeDifficulty(gd)
    + '，two=elite→' + AG.AI.activeDifficulty(gt) + '）', demoOk && twoOk);
})();

/* —— S 组：大样本单调分级（离线互射，纯逻辑面） —— */
var util = AG.Util;
var N = parseInt(process.argv[2] || '24', 10);

function playOne(diff) {
  var terrain = AG.Terrain.generate([150, 1130]);
  function mkTank(idx, x, facing) {
    var t = { idx: idx, x: x, y: 0, facing: facing, hp: 100, maxHp: 100, angle: 45, power: 55, weaponIdx: 0, ammo: {}, dead: false, flash: 0, barrel: { angle: 45, power: 55 } };
    AG.Entities.resetAmmo(t);
    t.y = terrain.groundY(t.x);
    return t;
  }
  var tanks = [mkTank(0, 180, 1), mkTank(1, 1100, -1)];
  var game = { terrain: terrain, tanks: tanks, wind: 0, round: 1 };
  var turn = 0, shots = [0, 0], hits = [0, 0], nan = false;
  for (var r = 1; r <= 30; r++) {
    game.round = r;
    game.wind = util.rand(-10, 10);
    var self = tanks[turn], enemy = tanks[1 - turn];
    var plan = AG.AI.plan(game, self, enemy, diff);
    if (isNaN(plan.angle) || isNaN(plan.power)) { nan = true; break; }
    var wpn = AG.Weapons.get(plan.weaponIdx);
    self.barrel.angle = plan.angle; self.barrel.power = plan.power;
    self.angle = plan.angle; self.power = plan.power;
    AG.Entities.spendAmmo(self, wpn);
    shots[self.idx]++;
    var m = AG.AI.muzzlePos(self);
    var sim = AG.Physics.simulate({
      x: m.x, y: m.y, angle: plan.angle, power: plan.power, facing: self.facing,
      speedMul: wpn.speedMul, windMul: wpn.windMul, wind: game.wind,
      terrain: terrain, tanks: tanks, ownerIdx: self.idx,
      hitRadius: AG.Physics.tankHitRadius(wpn)
    });
    function explode(x, y, w) {
      AG.Terrain.dig(terrain, x, y, w.blast);
      for (var j = 0; j < tanks.length; j++) {
        var t = tanks[j];
        if (t.dead) continue;
        var d = util.dist(x, y, t.x, t.y - 10);
        var dmg = AG.Weapons.dmgAt(d, w);
        if (dmg <= 0.3) continue;
        t.hp -= dmg;
        if (t.idx !== self.idx) hits[self.idx]++;
        if (t.hp <= 0) { t.hp = 0; t.dead = true; }
      }
    }
    if (sim.hit) {
      if (wpn.cluster) {
        explode(sim.hit.x, sim.hit.y, wpn);
        var c = wpn.cluster;
        var subW = { dmg: c.dmg, blast: c.blast, radius: 3 };
        for (var s = 0; s < c.count; s++) {
          var sx = Math.max(-99, Math.min(1379, sim.hit.x + util.rand(-50, 50)));
          explode(sx, terrain.groundY(sx) || sim.hit.y, subW);
        }
      } else {
        explode(sim.hit.x, sim.hit.y, wpn);
      }
    }
    for (var ti = 0; ti < tanks.length; ti++) {
      tanks[ti].y = terrain.groundY(tanks[ti].x);
      if (!tanks[ti].dead && tanks[ti].y > 770) {
        tanks[ti].hp -= 26;
        if (tanks[ti].hp <= 0) { tanks[ti].hp = 0; tanks[ti].dead = true; }
      }
    }
    if (tanks[0].dead || tanks[1].dead) break;
    turn = 1 - turn;
  }
  return { shots: shots[0] + shots[1], hits: hits[0] + hits[1], nan: nan };
}

var stats = {};
['rookie', 'veteran', 'elite'].forEach(function (diff) {
  var shots = 0, hits = 0, nan = 0;
  for (var i = 0; i < N; i++) {
    var res = playOne(diff);
    shots += res.shots;
    hits += res.hits;
    if (res.nan) nan++;
  }
  stats[diff] = { shots: shots, hits: hits, rate: hits / Math.max(1, shots), nan: nan };
});

(function () {
  var r = stats.rookie.rate, v = stats.veteran.rate, e = stats.elite.rate;
  var gap = e - r;
  check('S1 命中率单调分级：新兵 ' + (r * 100).toFixed(1) + '% < 老兵 ' + (v * 100).toFixed(1)
    + '% < 精英 ' + (e * 100).toFixed(1) + '%（每档 ' + N + ' 局）',
    e > v && v > r);
  check('S1 精英−新兵差值 ' + (gap * 100).toFixed(1) + 'pp ≥ 10pp 噪声阈值（每档 ' + N + ' 局）',
    gap >= 0.10);
  check('S2 各档均无 NaN 计划', stats.rookie.nan === 0 && stats.veteran.nan === 0 && stats.elite.nan === 0);
})();

/* —— L 组：真实对局冒烟（难度经 game 公开面注入 AI 回合） —— */
(function () {
  var okAll = true;
  ['elite', 'rookie'].forEach(function (diff) {
    AG.Game.startGame(false);
    var g = AG.Game.game;
    g.difficulty = diff;
    for (var i = 0; i < 30; i++) capturedTick(1 / 60);
    g.phase = 'aim';
    /* P1 先发射，把回合交给 AI（pve 首回合是人类回合） */
    g.firePressed();
    /* 等 AI 回合真实完成发射（think→aim→fire） */
    var aiFired = false;
    for (var s = 0; s < 6000 && !aiFired; s++) {
      capturedTick(1 / 60);
      if (g.turn === 1 && g.projectiles.length > 0) aiFired = true;
    }
    if (!aiFired) okAll = false;
  });
  check('L1 pve 局以 精英/新兵 泵帧：AI 回合均真实完成发射（所选难度局内生效）', okAll);
})();

/* —— W 组：难度接线锚（updateAI → plan 第 4 参的局内生效通路） ——
 * 经产品公开 API 包装观察（用后还原原函数，不改动产品行为）：
 * 记录真实 updateAI 循环实际传给 plan 的难度档。 */
(function () {
  var origPlan = AG.AI.plan;
  var seenDiff = [];
  AG.AI.plan = function (game, self, enemy, difficulty) {
    seenDiff.push(difficulty);
    return origPlan(game, self, enemy, difficulty);
  };
  function pumpAiPlanDiff(diff) {
    seenDiff.length = 0;
    AG.Game.startGame(false);
    var g = AG.Game.game;
    g.difficulty = diff;
    for (var i = 0; i < 30; i++) capturedTick(1 / 60);
    g.phase = 'aim';
    g.firePressed(); /* P1 先手交回合给 AI */
    for (var s = 0; s < 6000 && seenDiff.length === 0; s++) capturedTick(1 / 60);
    return seenDiff.slice();
  }
  var eliteSeen = pumpAiPlanDiff('elite');
  var rookieSeen = pumpAiPlanDiff('rookie');
  /* demo 局：把所选难度设为 elite——若接线直读 game.difficulty 则会泄漏进演示局 */
  seenDiff.length = 0;
  AG.Game.startGame(true);
  var gd = AG.Game.game;
  gd.difficulty = 'elite';
  for (var s2 = 0; s2 < 6000 && seenDiff.length === 0; s2++) capturedTick(1 / 60);
  var demoSeen = seenDiff.slice();
  AG.AI.plan = origPlan; /* 还原：后续无人依赖包装 */

  var allOf = function (arr, d) { return arr.length > 0 && arr.every(function (x) { return x === d; }); };
  check('W1 pve 局泵帧：updateAI 实际传入 plan 的档位 = elite（接线在位，'
    + 'seen=[' + eliteSeen.join(',') + ']）', allOf(eliteSeen, 'elite'));
  check('W2 换档随动：rookie 局传入档位 = rookie（seen=[' + rookieSeen.join(',') + ']）',
    allOf(rookieSeen, 'rookie'));
  check('W3 demo 局（difficulty=elite）传入档位恒 veteran——所选难度不注入演示局'
    + '（seen=[' + demoSeen.join(',') + ']）', allOf(demoSeen, 'veteran'));
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
