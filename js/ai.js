/* 炮火阵地 · 内置 AI：网格搜索弹道解算（复用与玩家一致的物理纯函数）
 *  + 受控射击误差与简单策略（弹种选择、避自伤、近 miss 压制）。
 * 人格选项面（宿敌登场）：plan 第 5 参 persona 为纯函数选项面——
 *   缺省 / 中立 / AG.Rivals 缺位（离线统计加载面不含 rivals.js）时
 *   零偏移零道具决策，既有行为逐位一致（windMul/gravity 参数化先例）；
 *   误差注入参数恒由第 4 参难度决定，人格不触碰精度层（难度×人格正交）。 */
AG.AI = (function () {
  var util = AG.Util;

  /* —— 难度三档（作用于解算后误差注入：幅度与失手率随档位单调分级，精英最准） ——
   * veteran 逐字保持历史误差公式（缺省档 → 既有对局手感与统计分布不变）。 */
  var DIFFICULTIES = {
    rookie: {
      name: '新兵',
      errALo: 2.0, errAHi: 4.8, capA: 3.0, roundA: 0.16,
      errPLo: 3.0, errPHi: 7.0, capP: 3.5, roundP: 0.12,
      missP: 0.25, critP: 0.03,
      missMulA: 2.2, missMulP: 2.0, critMulA: 0.5, critMulP: 0.55
    },
    veteran: {
      name: '老兵',
      errALo: 0.8, errAHi: 2.6, capA: 1.8, roundA: 0.1,
      errPLo: 1.5, errPHi: 4.5, capP: 2.5, roundP: 0.08,
      missP: 0.12, critP: 0.1,
      missMulA: 2.1, missMulP: 2.0, critMulA: 0.45, critMulP: 0.5
    },
    elite: {
      name: '精英',
      errALo: 0.2, errAHi: 0.9, capA: 0.7, roundA: 0.04,
      errPLo: 0.4, errPHi: 1.8, capP: 1.0, roundP: 0.03,
      missP: 0.04, critP: 0.18,
      missMulA: 1.8, missMulP: 1.7, critMulA: 0.5, critMulP: 0.5
    }
  };
  var DIFFICULTY_ORDER = ['rookie', 'veteran', 'elite'];

  function normalizeDifficulty(d) {
    return DIFFICULTIES[d] ? d : 'veteran';
  }

  /* 当前对局实际生效的难度档（纯函数，供 game.updateAI 与机械锚共用）：
   * pve / timed（pve 规则叠加计时压力）与 wild（pve 规则 + 活局事件）局读取
   * 玩家所选难度；demo 与双人局恒为缺省 veteran——所选难度不得影响演示与
   * 双人热座。 */
  function activeDifficulty(game) {
    if (game && (game.mode === 'pve' || game.mode === 'timed' || game.mode === 'wild')) {
      return normalizeDifficulty(game.difficulty);
    }
    return 'veteran';
  }

  /* 炮口世界坐标（与 game.fire 共用的几何） */
  function muzzlePos(tank) {
    var a = tank.angle * Math.PI / 180;
    return {
      x: tank.x + tank.facing * Math.cos(a) * 30,
      y: tank.y - 12 - Math.sin(a) * 30
    };
  }

  /* 弹种策略：远程重锤 / 中近距集束覆盖 / 中距三连散射 / 压制钻地 /
   * 远中距反弹（弹跳越障）/ 中近距重力异常（干扰敌方后续弹道）/ 任意距工程堆土（造台护体）；
   * 只选有存量的条目，全部耗尽回退标准弹（0）不卡死。选弹带按本作坦克
   * 间距实际分布（740-1060px）覆盖全部条目——任一弹种不因距离带收得过窄
   * 而成为死内容。
   * weaponMul：人格行为偏移选项面（弹种触发概率乘数；null = 零偏移 =
   * 既有概率门槛逐位一致；乘后 clamp ≤ 0.95 防恒真）。 */
  function pickWeapon(self, enemy, terrain, weaponMul) {
    var dist = util.dist(self.x, self.y, enemy.x, enemy.y);
    var ent = AG.Entities;
    var heavy = AG.Weapons.get(1);
    var cluster = AG.Weapons.get(2);
    var triple = AG.Weapons.get(3);
    var bunker = AG.Weapons.get(4);
    var bounce = AG.Weapons.get(5);
    var gravity = AG.Weapons.get(6);
    var build = AG.Weapons.get(7);
    var heavyLeft = ent.ammoLeft(self, heavy);
    var clusterLeft = ent.ammoLeft(self, cluster);
    var tripleLeft = ent.ammoLeft(self, triple);
    var bunkerLeft = ent.ammoLeft(self, bunker);
    var bounceLeft = ent.ammoLeft(self, bounce);
    var gravityLeft = ent.ammoLeft(self, gravity);
    var buildLeft = ent.ammoLeft(self, build);
    /* 人格偏移门槛（零偏移时与既有字面概率逐位一致） */
    function gate(prob, idx) {
      var p = prob;
      if (weaponMul && weaponMul[idx] !== undefined) {
        p = Math.min(0.95, prob * weaponMul[idx]);
      }
      return Math.random() < p;
    }

    if (dist > 620 && heavyLeft > 0 && gate(0.32, 1)) return 1;
    if (dist < 940 && clusterLeft > 0 && gate(0.2, 2)) return 2;
    if (dist > 620 && dist < 1060 && tripleLeft > 0 && gate(0.26, 3)) return 3;
    if (bunkerLeft > 0 && gate(0.16, 4)) return 4;
    if (dist > 560 && bounceLeft > 0 && gate(0.18, 5)) return 5;
    if (dist < 900 && gravityLeft > 0 && gate(0.14, 6)) return 6;
    if (buildLeft > 0 && gate(0.10, 7)) return 7;
    if (heavyLeft > 0 && gate(0.12, 1)) return 1;
    return 0;
  }

  /* 单次弹道模拟评分（solve 内部用）：反弹弹按 weapon.bounce 模拟反弹段
   * （与实弹同一 bounceReflect 链路），解算命中的是「第二次触地点」。
   * 重力/风力走 AG.Wild 查询面（实弹同一来源——活局事件生效回合 AI 解算
   * 与实际弹道同一物理，同源纪律保持；非活局恒 1/G 逐位不变）。 */
  function evalShot(phys, muzzle, self, enemy, weapon, wind, terrain, tanks, angle, power, wildMul, gravMul) {
    var sim = phys.simulate({
      x: muzzle.x, y: muzzle.y,
      angle: angle, power: power,
      facing: self.facing,
      speedMul: weapon.speedMul,
      windMul: weapon.windMul * (wildMul || 1),
      wind: wind,
      gravity: AG.Physics.G * (gravMul || 1),
      terrain: terrain,
      tanks: tanks,
      ownerIdx: self.idx,
      hitRadius: phys.tankHitRadius(weapon),
      bounce: weapon.bounce || null
    });
    if (!sim.hit) return null;
    var score = scoreHit(sim.hit, enemy, self, weapon);
    if (score === null) return null;
    return { angle: angle, power: power, score: score, hit: sim.hit };
  }

  /* 解算（两阶段）：粗网格定位 → 邻域细化，再注入射击误差。
   * 只做粗网格时量化误差 ±50px 级，直击率过低导致互磨超时。
   * wind 参数来自调用方（game.wind——活局事件生效回合即事件后世界状态）。 */
  function solve(game, self, enemy, weapon, wind) {
    var phys = AG.Physics;
    var terrain = game.terrain;
    var tanks = game.tanks;
    var muzzle = muzzlePos(self);
    var best = null;
    /* 活局查询面单点读取（与实弹同一来源；非活局恒 1） */
    var wildMul = AG.Wild.windMulOf(game);
    var gravMul = AG.Wild.gravityMulOf(game);

    for (var angle = 16; angle <= 84; angle += 1.3) {
      for (var power = 20; power <= 100; power += 2) {
        var cand = evalShot(phys, muzzle, self, enemy, weapon, wind, terrain, tanks, angle, power, wildMul, gravMul);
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
        var fine = evalShot(phys, muzzle, self, enemy, weapon, wind, terrain, tanks, fa, fp, wildMul, gravMul);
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

  /* 制定一次射击计划（含解算后误差注入与「手感波动」）。
   * difficulty 可省略（缺省 veteran——历史调用面与统计分布不变）。
   * persona 可省略（人格选项面：缺省 / 中立 / AG.Rivals 缺位 → 零偏移
   * 零道具决策 = 既有行为逐位一致；误差注入参数恒由 difficulty 决定，
   * 人格不触碰精度层——难度×人格正交）。
   * 活局局：规则武器可被选中（AG.Wild.aiRuleWeapon——有使用判断，
   * 耗尽回退弹种策略/标准弹不卡死）。 */
  function plan(game, self, enemy, difficulty, persona) {
    var d = DIFFICULTIES[normalizeDifficulty(difficulty)];
    /* 人格选项面（中立防线：persona 缺省/中立 → P=null → 零偏移逐位一致） */
    var P = (AG.Rivals && persona !== undefined && persona !== null)
      ? AG.Rivals.personaOf(persona) : null;
    var weaponIdx = pickWeapon(self, enemy, game.terrain, P && P.weaponMul ? P.weaponMul : null);
    if (AG.Wild && AG.Wild.wildOn(game)) {
      var rw = AG.Wild.aiRuleWeapon(game, self, enemy);
      if (rw !== null) weaponIdx = rw;
    }
    var weapon = AG.Weapons.entryAt(weaponIdx);
    /* 规则武器回合不跑弹道解算（swap 不产生弹丸、echo 参数来自对手记录，
     * 发射时由 fire 漏斗特判接管）——解算只服务真实弹种 */
    var sol = weapon.rule ? null : solve(game, self, enemy, weapon, game.wind);

    /* 兜底：理论上总有高弧解；万一搜索全灭则用保守中弧 */
    var angle = sol ? sol.angle : 45;
    var power = sol ? sol.power : 60;

    /* 误差：基础误差 + 随游戏进程轻微爬升；偶发「失手」与「神来一笔」。
     * 各参数随难度档分级（幅度与失手率单调：精英 < 老兵 < 新兵）。 */
    var errA = util.rand(d.errALo, d.errAHi) + Math.min(d.capA, game.round * d.roundA);
    var errP = util.rand(d.errPLo, d.errPHi) + Math.min(d.capP, game.round * d.roundP);
    var luck = Math.random();
    if (luck < d.missP) {          /* 失手 */
      errA *= d.missMulA;
      errP *= d.missMulP;
    } else if (luck > 1 - d.critP) {  /* 神来一笔 */
      errA *= d.critMulA;
      errP *= d.critMulP;
    }
    angle += util.rand(-errA, errA);
    power *= 1 + util.rand(-errP, errP) / 100;
    angle = util.clamp(angle, 8, 88);
    power = util.clamp(power, 15, 100);

    /* 道具倾向（行为偏移二：纯函数选项面输出，中立恒 null——
     * 消费在 game.updateAI：执行道具效果并消耗本回合，存量 0 回退发射） */
    var itemChoice = (P && AG.Rivals.itemChoiceOf)
      ? AG.Rivals.itemChoiceOf(persona, self, game) : null;

    return {
      weaponIdx: weaponIdx,
      angle: angle,
      power: power,
      thinkTime: util.rand(0.5, 1.0),
      aimTime: util.rand(0.7, 1.1),
      itemChoice: itemChoice
    };
  }

  return {
    DIFFICULTIES: DIFFICULTIES,
    DIFFICULTY_ORDER: DIFFICULTY_ORDER,
    activeDifficulty: activeDifficulty,
    muzzlePos: muzzlePos,
    plan: plan,
    solve: solve
  };
})();
