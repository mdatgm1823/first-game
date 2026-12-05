/* 离线 AI 对战统计（开发工具，node 运行，无 DOM 依赖）：
 * stub 掉 canvas/document，加载产品纯逻辑模块（util/weapons/terrain/ai），
 * 让两个 AI 按完整游戏规则离线互射 N 局，输出胜负分布 / 局长 / 命中率。
 * 用途：验证「双方都可能赢」与 AI 决策质量的快速回归。
 * 用法: node scripts/diag_ai_stats.js [局数，默认 12] */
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
var N = parseInt(process.argv[2] || '12', 10);

function playOne() {
  var terrain = AG.Terrain.generate([150, 1130]);
  function mkTank(idx, x, facing) {
    var t = { idx: idx, x: x, y: 0, facing: facing, hp: 100, maxHp: 100, angle: 45, power: 55, weaponIdx: 0, ammo: {}, dead: false, flash: 0, barrel: { angle: 45, power: 55 } };
    AG.Entities.resetAmmo(t);
    t.y = terrain.groundY(t.x);
    return t;
  }
  var tanks = [mkTank(0, 180, 1), mkTank(1, 1100, -1)];
  var game = { terrain: terrain, tanks: tanks, wind: 0, round: 1 };
  var turn = 0, shots = [0, 0], hits = [0, 0];
  for (var r = 1; r <= 30; r++) {
    game.round = r;
    game.wind = util.rand(-10, 10);
    var self = tanks[turn], enemy = tanks[1 - turn];
    var plan = AG.AI.plan(game, self, enemy);
    if (isNaN(plan.angle) || isNaN(plan.power)) return { winner: -2, rounds: r, shots: shots, hits: hits };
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
    if (tanks[0].dead || tanks[1].dead) {
      return { winner: tanks[0].dead ? (tanks[1].dead ? turn : 1) : 0, rounds: r, shots: shots, hits: hits };
    }
    turn = 1 - turn;
  }
  return { winner: -1, rounds: 30, shots: shots, hits: hits };
}

var w0 = 0, w1 = 0, draw = 0, nan = 0, totR = 0, totShots = 0, totHits = 0;
for (var g = 0; g < N; g++) {
  var res = playOne();
  totR += res.rounds;
  totShots += res.shots[0] + res.shots[1];
  totHits += res.hits[0] + res.hits[1];
  if (res.winner === 0) w0++;
  else if (res.winner === 1) w1++;
  else if (res.winner === -2) nan++;
  else draw++;
}
console.log(N + ' rounds: first_mover_wins=' + w0 + ' second_mover_wins=' + w1
  + ' timeout=' + draw + ' nan=' + nan);
console.log('avg_rounds=' + (totR / N).toFixed(1) + ' shots=' + totShots
  + ' hits=' + totHits + ' hit_rate=' + (100 * totHits / Math.max(1, totShots)).toFixed(0) + '%');
if (w0 < 1 || w1 < 1) {
  console.log('DIAG_FAIL: 双方胜负未同时出现');
  process.exit(1);
}
if (nan > 0) {
  console.log('DIAG_FAIL: AI 计划出现 NaN');
  process.exit(1);
}
console.log('DIAG_OK');
