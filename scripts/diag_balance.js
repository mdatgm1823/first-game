/* 平衡性观测扩展（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载产品纯逻辑模块，离线跑大样本 AI 对战，
 * stdout 输出恰一行合法 JSON（分弹种使用次数 / 分弹种伤害期望 /
 * 各难度档互射胜率分布）并以 DIAG_OK 收尾（退出 0）。
 *
 * JSON 结构：
 * {
 *   "gamesPerDifficulty": N,
 *   "weaponUsage":        { "<weaponId>": 发射次数, ... },   // 分弹种使用次数
 *   "weaponShots":        { "<weaponId>": 发射次数, ... },   // （与 usage 同源，便于核对）
 *   "weaponDamageExpectation": { "<weaponId>": 每发对敌平均伤害, ... },
 *   "difficultyWinRates": {
 *     "<difficulty>": { "wins": 先手胜局, "losses": 后手胜局, "timeouts": 超时, "winRate": 先手胜率 }, ...
 *   }
 * }
 * 对战设置：每难度档 N 局，AI(该档) 先手 vs AI(veteran) 后手，规则与
 * diag_ai_stats.js 一致（同物理/伤害/地形挖掘/限量弹药/深渊）。
 * 用法: node scripts/diag_balance.js [每档局数，默认 20] */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var ctxStub = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient') return function () { return { addColorStop: function () {} }; };
    return function () {};
  }
});
global.window = global;
global.document = {
  createElement: function () {
    return { width: 0, height: 0, getContext: function () { return ctxStub; } };
  }
};

eval(fs.readFileSync(path.join(SRC, 'util.js'), 'utf8'));
eval(fs.readFileSync(path.join(SRC, 'weapons.js'), 'utf8'));
eval(fs.readFileSync(path.join(SRC, 'wild.js'), 'utf8'));
eval(fs.readFileSync(path.join(SRC, 'terrain.js'), 'utf8'));
eval(fs.readFileSync(path.join(SRC, 'ai.js'), 'utf8'));

var util = AG.Util;
var N = parseInt(process.argv[2] || '20', 10);
var DIFFS = AG.AI.DIFFICULTY_ORDER;

function playOne(diffFirst, diffSecond, tally) {
  var terrain = AG.Terrain.generate([150, 1130]);
  function mkTank(idx, x, facing) {
    var t = { idx: idx, x: x, y: 0, facing: facing, hp: 100, maxHp: 100, angle: 45, power: 55, weaponIdx: 0, ammo: {}, dead: false, flash: 0, barrel: { angle: 45, power: 55 } };
    AG.Entities.resetAmmo(t);
    t.y = terrain.groundY(t.x);
    return t;
  }
  var tanks = [mkTank(0, 180, 1), mkTank(1, 1100, -1)];
  var game = { terrain: terrain, tanks: tanks, wind: 0, round: 1 };
  var turn = 0;
  for (var r = 1; r <= 30; r++) {
    game.round = r;
    game.wind = util.rand(-10, 10);
    var self = tanks[turn], enemy = tanks[1 - turn];
    var diff = turn === 0 ? diffFirst : diffSecond;
    var plan = AG.AI.plan(game, self, enemy, diff);
    if (isNaN(plan.angle) || isNaN(plan.power)) return { winner: -2 };
    var wpn = AG.Weapons.get(plan.weaponIdx);
    self.barrel.angle = plan.angle; self.barrel.power = plan.power;
    self.angle = plan.angle; self.power = plan.power;
    AG.Entities.spendAmmo(self, wpn);
    /* 分弹种使用计数 */
    tally.usage[wpn.id] = (tally.usage[wpn.id] || 0) + 1;
    var enemyHpBefore = enemy.hp;
    var m = AG.AI.muzzlePos(self);
    var sim = AG.Physics.simulate({
      x: m.x, y: m.y, angle: plan.angle, power: plan.power, facing: self.facing,
      speedMul: wpn.speedMul, windMul: wpn.windMul, wind: game.wind,
      terrain: terrain, tanks: tanks, ownerIdx: self.idx,
      hitRadius: AG.Physics.tankHitRadius(wpn)
    });
    function explode(x, y, w, tallyWeapon) {
      AG.Terrain.dig(terrain, x, y, w.blast);
      for (var j = 0; j < tanks.length; j++) {
        var t = tanks[j];
        if (t.dead) continue;
        var d = util.dist(x, y, t.x, t.y - 10);
        var dmg = AG.Weapons.dmgAt(d, w);
        if (dmg <= 0.3) continue;
        t.hp -= dmg;
        if (t.idx !== self.idx && tallyWeapon) {
          /* 分弹种伤害期望：主弹伤害计入主弹种，集束子弹计入 cluster 子伤 */
          tally.dmg[tallyWeapon] = (tally.dmg[tallyWeapon] || 0) + dmg;
        }
      }
    }
    if (sim.hit) {
      if (wpn.cluster) {
        explode(sim.hit.x, sim.hit.y, wpn, wpn.id);
        var c = wpn.cluster;
        var subW = { dmg: c.dmg, blast: c.blast, radius: 3 };
        for (var s = 0; s < c.count; s++) {
          var sx = Math.max(-99, Math.min(1379, sim.hit.x + util.rand(-50, 50)));
          tally.usage['cluster_sub'] = (tally.usage['cluster_sub'] || 0) + 1;
          explode(sx, terrain.groundY(sx) || sim.hit.y, subW, 'cluster_sub');
        }
      } else {
        explode(sim.hit.x, sim.hit.y, wpn, wpn.id);
      }
    }
    void enemyHpBefore;
    for (var ti = 0; ti < tanks.length; ti++) {
      tanks[ti].y = terrain.groundY(tanks[ti].x);
      if (!tanks[ti].dead && tanks[ti].y > 770) {
        tanks[ti].hp -= 26;
        if (tanks[ti].hp <= 0) { tanks[ti].hp = 0; tanks[ti].dead = true; }
      }
    }
    if (tanks[0].dead || tanks[1].dead) {
      return { winner: tanks[0].dead ? (tanks[1].dead ? turn : 1) : 0 };
    }
    turn = 1 - turn;
  }
  return { winner: -1 };
}

var tally = { usage: {}, dmg: {} };
/* 全条目显式建账（含集束子弹单列）：0 使用也是观测结果，不缺席 */
AG.Weapons.LIST.forEach(function (w) {
  tally.usage[w.id] = 0;
  tally.dmg[w.id] = 0;
});
tally.usage['cluster_sub'] = 0;
tally.dmg['cluster_sub'] = 0;

var winRates = {};
DIFFS.forEach(function (diff) {
  var wins = 0, losses = 0, timeouts = 0, nan = 0;
  for (var i = 0; i < N; i++) {
    var res = playOne(diff, 'veteran', tally);
    if (res.winner === 0) wins++;
    else if (res.winner === 1) losses++;
    else if (res.winner === -1) timeouts++;
    else nan++;
  }
  winRates[diff] = {
    wins: wins,
    losses: losses,
    timeouts: timeouts,
    nan: nan,
    winRate: Math.round((wins / N) * 10000) / 10000
  };
});

/* 分弹种伤害期望：总伤 / 发射数（主弹口径；集束子弹单列 cluster_sub；
 * 0 使用条目期望记 0，不得出现 NaN/null） */
var damageExpectation = {};
Object.keys(tally.usage).forEach(function (id) {
  var total = tally.dmg[id] || 0;
  var exp = tally.usage[id] > 0 ? total / tally.usage[id] : 0;
  damageExpectation[id] = Math.round(exp * 100) / 100;
});

var report = {
  gamesPerDifficulty: N,
  weaponUsage: tally.usage,
  weaponDamageExpectation: damageExpectation,
  difficultyWinRates: winRates
};

var line = JSON.stringify(report);
/* 自检：恰一行合法 JSON（round-trip 解析必须成功且无 NaN 字段） */
JSON.parse(line);
if (line.indexOf('NaN') >= 0 || line.indexOf('Infinity') >= 0) {
  console.log('DIAG_FAIL: JSON 含非法数值');
  process.exit(1);
}
console.log(line);
console.log('DIAG_OK');
