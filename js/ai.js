/* 炮火阵地 · 内置 AI：网格搜索弹道解算（复用与玩家一致的物理纯函数）
 *  + 受控射击误差与简单策略（弹种选择、避自伤、近 miss 压制）。 */
AG.AI = (function () {
  var util = AG.Util;

  /* 炮口世界坐标（与 game.fire 共用的几何） */
  function muzzlePos(tank) {
    var a = tank.angle * Math.PI / 180;
    return {
      x: tank.x + tank.facing * Math.cos(a) * 30,
      y: tank.y - 12 - Math.sin(a) * 30
    };
  }

  /* 弹种策略：远程且有重锤 → 概率用重锤；想要覆盖/压制 → 概率用集束 */
  function pickWeapon(self, enemy, terrain) {
    var dist = util.dist(self.x, self.y, enemy.x, enemy.y);
    var ent = AG.Entities;
    var heavy = AG.Weapons.get(1);
    var cluster = AG.Weapons.get(2);
    var heavyLeft = ent.ammoLeft(self, heavy);
    var clusterLeft = ent.ammoLeft(self, cluster);

    if (dist > 620 && heavyLeft > 0 && Math.random() < 0.45) return 1;
    if (dist < 460 && clusterLeft > 0 && Math.random() < 0.35) return 2;
    if (heavyLeft > 0 && Math.random() < 0.15) return 1;
    return 0;
  }

  /* 单次弹道模拟评分（solve 内部用） */
  function evalShot(phys, muzzle, self, enemy, weapon, wind, terrain, tanks, angle, power) {
    var sim = phys.simulate({
      x: muzzle.x, y: muzzle.y,
      angle: angle, power: power,
      facing: self.facing,
      speedMul: weapon.speedMul, windMul: weapon.windMul,
      wind: wind,
      terrain: terrain,
      tanks: tanks,
      ownerIdx: self.idx,
      hitRadius: phys.tankHitRadius(weapon)
    });
    if (!sim.hit) return null;
    var score = scoreHit(sim.hit, enemy, self, weapon);
    if (score === null) return null;
    return { angle: angle, power: power, score: score, hit: sim.hit };
  }

  /* 解算（两阶段）：粗网格定位 → 邻域细化，再注入射击误差。
   * 只做粗网格时量化误差 ±50px 级，直击率过低导致互磨超时。 */
  function solve(game, self, enemy, weapon, wind) {
    var phys = AG.Physics;
    var terrain = game.terrain;
    var tanks = game.tanks;
    var muzzle = muzzlePos(self);
    var best = null;

    for (var angle = 16; angle <= 84; angle += 1.3) {
      for (var power = 20; power <= 100; power += 2) {
        var cand = evalShot(phys, muzzle, self, enemy, weapon, wind, terrain, tanks, angle, power);
        if (cand && (best === null || cand.score > best.score)) {
          best = cand;
        }
      }
    }
    if (best === null) return null;

    /* 第二阶段：邻域细化 ±2° / ±4 力度 */
    for (var fa = best.angle - 2; fa <= best.angle + 2; fa += 0.5) {
      if (fa < 5 || fa > 88) continue;
      for (var fp = Math.max(5, best.power - 4); fp <= Math.min(100, best.power + 4); fp += 1) {
        var fine = evalShot(phys, muzzle, self, enemy, weapon, wind, terrain, tanks, fa, fp);
        if (fine && fine.score > best.score) {
          best = fine;
        }
      }
    }
    return best;
  }

  /* 命中评分：直击满伤害 > 近 miss 压制 > 打空地；自伤 → null。
   * 伤害期望为主导项，落点距敌距离做次级排序——
   * 全部解都无伤害期望时，选离敌人最近的落点（压迫感削地形）。 */
  function scoreHit(hit, enemy, self, weapon) {
    var dEnemy = util.dist(hit.x, hit.y, enemy.x, enemy.y - 10);
    var dSelf = util.dist(hit.x, hit.y, self.x, self.y - 10);
    var expected = AG.Weapons.dmgAt(dEnemy, weapon);
    if (hit.tank === enemy.idx) {
      expected = Math.max(expected, weapon.dmg); /* 直击按满伤计 */
    }
    var selfDmg = hit.tank === self.idx ? weapon.dmg : AG.Weapons.dmgAt(dSelf, weapon) * 0.8;
    if (selfDmg > 14) return null; /* 会炸掉自己太多的解不采用 */
    /* 集束弹附加期望 */
    if (weapon.cluster && expected > 0) {
      expected += weapon.cluster.count * weapon.cluster.dmg * 0.4;
    }
    /* 落点太近自己（blast 覆盖自己）重罚——宁可打向敌人方向也不自残 */
    var score = expected * 10 - dEnemy * 0.02;
    if (dSelf < weapon.blast * 0.7) score -= 60;
    return score;
  }

  /* 制定一次射击计划（含误差注入与「手感波动」） */
  function plan(game, self, enemy) {
    var weaponIdx = pickWeapon(self, enemy, game.terrain);
    var weapon = AG.Weapons.get(weaponIdx);
    var sol = solve(game, self, enemy, weapon, game.wind);

    /* 兜底：理论上总有高弧解；万一搜索全灭则用保守中弧 */
    var angle = sol ? sol.angle : 45;
    var power = sol ? sol.power : 60;

    /* 误差：基础误差 + 随游戏进程轻微爬升；偶发「失手」与「神来一笔」 */
    var errA = util.rand(0.8, 2.6) + Math.min(1.8, game.round * 0.1);
    var errP = util.rand(1.5, 4.5) + Math.min(2.5, game.round * 0.08);
    var luck = Math.random();
    if (luck < 0.12) {        /* 失手 */
      errA *= 2.1;
      errP *= 2.0;
    } else if (luck > 0.9) {  /* 神来一笔 */
      errA *= 0.45;
      errP *= 0.5;
    }
    angle += util.rand(-errA, errA);
    power *= 1 + util.rand(-errP, errP) / 100;
    angle = util.clamp(angle, 8, 88);
    power = util.clamp(power, 15, 100);

    return {
      weaponIdx: weaponIdx,
      angle: angle,
      power: power,
      thinkTime: util.rand(0.5, 1.0),
      aimTime: util.rand(0.7, 1.1)
    };
  }

  return {
    muzzlePos: muzzlePos,
    plan: plan,
    solve: solve
  };
})();
