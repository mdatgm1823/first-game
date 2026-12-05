/* 炮火阵地 · 活局战场 Living Arena（世界侧活局事件 + 玩家侧规则武器的公共面）
 * ① 事件池 ≥4 类，覆盖三类解算变量（geo 地质 / meteo 气象 / gravity 重力）；
 * ② 确定性调度：mulberry32 种子流（种子可复现——同种子两次开局事件序列逐回合
 *    一致），与玩法随机（Math.random）完全分离；事件应用纯函数（Δheights 只依赖
 *    输入 heights + 参数）；事件 tick 挂回合切换（固定步长时钟逻辑步内推进）；
 * ③ 对称生效：事件调度只读回合数，不读 HP/弹药/回合权属——不偏向落后者、
 *    不做橡皮筋；对双方对称变形（悬念来自新题而非补偿）；
 * ④ 调度规则：每回合至多一事件 + 全局冷却 + 相邻组互斥（同组事件不连续出现）；
 * ⑤ 查询面：windMulOf/gravityMulOf 供实弹 / AI 解算 / 预览共用同一来源
 *    （同源物理纪律：AI 知道的物理 = 实际发生的物理）。 */
AG.Wild = (function () {
  var util = AG.Util;

  /* —— 事件池（数值即定义表；params 表层参数化，取值区间由调度器种子流采样） —— */
  var EVENTS = [
    {
      id: 'landslide', name: '塌方', group: 'geo',
      params: { depth: [26, 52], radius: [70, 110], rings: 2, ringDecay: 0.55, life: 1 }
    },
    {
      id: 'uplift', name: '隆起', group: 'geo',
      params: { height: [30, 58], radius: [60, 95], rings: 1, ringDecay: 0.6, life: 1 }
    },
    {
      id: 'storm', name: '风暴锁向', group: 'meteo',
      params: { mul: [1.8, 2.4], baseLo: 3.0, baseHi: 6.0, life: 1 }
    },
    {
      id: 'lowgrav', name: '低重力窗', group: 'gravity',
      params: { mul: [0.4, 0.55], life: 1 }
    }
  ];

  /* 调度参数（数值即定义表） */
  var SCHED = {
    firstRound: 2,  /* 最早出现回合（第 1 回合无事件——开局稳定面） */
    cooldown: 2     /* 出事件后的全局冷却回合数 */
  };

  /* mulberry32 确定性 RNG（种子流；与 Math.random 隔离——玩法随机不受影响） */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createScheduler(seed) {
    return {
      seed: seed >>> 0,
      rng: mulberry32(seed >>> 0),
      log: [],            /* 逐回合事件记录（观测面/机械锚：id/回合序/参数全等断言） */
      lastGroup: null,    /* 互斥：上一事件 group（相邻回合同组禁） */
      cooldownLeft: 0,    /* 冷却计数（出事件后 SCHED.cooldown 回合内不再出） */
      lastTickRound: null /* 每 round 恰一次 tick（beginTurn 每回合切两次——turn0/turn1） */
    };
  }

  /* URL ?wildSeed= 种子（纯数字才采信；缺省 null → 调用方随机派生） */
  function seedFromLocation() {
    try {
      var q = new URLSearchParams(window.location.search);
      var raw = q.get('wildSeed');
      if (raw === null || !/^\d+$/.test(raw)) return null;
      return parseInt(raw, 10) >>> 0;
    } catch (e) {
      return null;
    }
  }

  /* 区间采样（种子流出；闭区间浮点） */
  function sampleR(rng, lo, hi) {
    return lo + rng() * (hi - lo);
  }

  function eventById(id) {
    for (var i = 0; i < EVENTS.length; i++) {
      if (EVENTS[i].id === id) return EVENTS[i];
    }
    return null;
  }

  /* 定义表参数 → 采样实例（确定性：同 rng 状态同输出） */
  function sampleParams(rng, ev) {
    var p = ev.params;
    var out = {};
    for (var k in p) {
      if (!p.hasOwnProperty(k)) continue;
      var v = p[k];
      if (typeof v === 'object' && v !== null && v.length === 2) {
        out[k] = sampleR(rng, v[0], v[1]);
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  /* 事件应用（世界侧确定性变形；对称：不触碰 HP/弹药/回合权属）。
   * 地质事件中心取屏内区段（40..W-40）；风暴锁向只锁定本回合 game.wind 的
   * 方向与基础幅度（下回合恢复随机），幅度放大经 windMul 乘子通道复用既有
   * 风力→弹道选项面（实弹/AI/预览同一来源）；低重力窗经 wildActive 查询面生效。 */
  function applyEvent(game, ev, p, rng) {
    if (ev.id === 'landslide') {
      var cx1 = 40 + rng() * (game.terrain.width - 80);
      AG.Terrain.settle(game.terrain, cx1, p.depth, p.radius, p.rings, p.ringDecay);
      return { cx: Math.round(cx1 * 100) / 100 };
    }
    if (ev.id === 'uplift') {
      var cx2 = 40 + rng() * (game.terrain.width - 80);
      AG.Terrain.lift(game.terrain, cx2, p.height, p.radius, p.rings, p.ringDecay);
      return { cx: Math.round(cx2 * 100) / 100 };
    }
    if (ev.id === 'storm') {
      var dir = rng() < 0.5 ? -1 : 1;
      game.wind = dir * sampleR(rng, p.baseLo, p.baseHi);
      return { wind: Math.round(game.wind * 1000) / 1000 };
    }
    return {};
  }

  /* 回合开始 tick（beginTurn 内调用；固定步长时钟逻辑步）：
   * 每 round 恰一次（beginTurn 在同 round 的双方回合各被调一次——以
   * lastTickRound 去重；同 round 重复 beginTurn 保持事件效果与横幅不丢）。
   * 冷却递减 → 候选过滤（冷却/相邻组互斥）→ 种子流选事件 → 采样参数 →
   * 应用 → 记录。每回合至多一事件。
   * 风暴锁向「本回合方向锁定」横跨同 round 全部 turn：nextTurn 每 turn 切换
   * 无条件重随机 game.wind（玩法随机），去重路径在此恢复锁定风值（不新增
   * 种子流采样——调度序列与事件序列不受影响）；事件回合结束（新 round tick）
   * wildActive 置空，风力恢复 nextTurn 的随机常态。 */
  function tickTurn(game, sched, round) {
    if (sched.lastTickRound === round) {
      if (game.wildActive && game.wildActive.id === 'storm') {
        game.wind = game.wildActive.wind;
      }
      return game.wildActive;
    }
    sched.lastTickRound = round;
    game.wildActive = null; /* 上一回合事件过期（低重力窗恢复重力常态等） */
    if (round < SCHED.firstRound) return null;
    if (sched.cooldownLeft > 0) {
      sched.cooldownLeft -= 1;
      return null;
    }
    var cand = [];
    for (var i = 0; i < EVENTS.length; i++) {
      if (EVENTS[i].group !== sched.lastGroup) cand.push(EVENTS[i]);
    }
    if (cand.length === 0) return null;
    var ev = cand[Math.floor(sched.rng() * cand.length)];
    var p = sampleParams(sched.rng, ev);
    var applied = applyEvent(game, ev, p, sched.rng);
    sched.lastGroup = ev.group;
    sched.cooldownLeft = SCHED.cooldown;
    var entry = {
      round: round, id: ev.id, name: ev.name, group: ev.group, params: p
    };
    if (applied.cx !== undefined) entry.cx = applied.cx;
    if (applied.wind !== undefined) entry.wind = applied.wind;
    sched.log.push(entry);
    game.wildActive = { id: ev.id, name: ev.name, group: ev.group, params: p, round: round };
    if (ev.id === 'storm') game.wildActive.wind = game.wind; /* 锁定风原值（去重路径恢复用） */
    if (AG.ConsoleWild) {
      AG.ConsoleWild.log('回合 ' + round + ' 事件=' + ev.name
        + ' params=' + JSON.stringify(p)
        + (applied.cx !== undefined ? ' cx=' + applied.cx : '')
        + (applied.wind !== undefined ? ' wind=' + applied.wind : ''));
    }
    return game.wildActive;
  }

  /* —— 活局状态查询面（实弹 / AI 解算 / 预览共用同一来源） —— */

  /* 活局局判定：wild 模式（玩家活局）或活局 demo 循环 */
  function wildOn(game) {
    return !!game && (game.mode === 'wild' || game.wildDemo === true);
  }

  /* 风力倍率通道（风暴锁向，复用 windMul 乘子面）：生效回合返回事件 mul
   * （幅度放大），其余恒 1——缺省路径与既有行为逐位一致（windMul||1 语义）。
   * 方向与基础幅度锁定由 applyEvent 写入 game.wind（wildActive.wind 存原值，
   * 同 round 后续 turn 的去重 tick 恢复——全回合锁定）；事件回合结束后
   * wildActive 置空，风力恢复 nextTurn 的随机常态。 */
  function windMulOf(game) {
    return wildOn(game) && game.wildActive && game.wildActive.id === 'storm'
      ? game.wildActive.params.mul : 1;
  }

  /* 重力倍率通道（低重力窗）：生效回合返回事件 mul，其余恒 1 */
  function gravityMulOf(game) {
    return wildOn(game) && game.wildActive && game.wildActive.id === 'lowgrav'
      ? game.wildActive.params.mul : 1;
  }

  /* —— AI 规则武器策略（活局局专属；有使用判断，耗尽回退标准弹不卡死） ——
   * 回响炮：对手上一回合命中（解算准）才征用其参数——「对手上回合命中才回响」；
   * 换位炮：低概率点缀（互换对双方对称，创造新题而非补偿）。 */
  function aiRuleWeapon(game, self, enemy) {
    var ent = AG.Entities;
    var swap = AG.Weapons.RULE_LIST[0];
    var echo = AG.Weapons.RULE_LIST[1];
    if (ent.ammoLeft(self, echo) > 0
      && game.lastShot && game.lastShot[enemy.idx]
      && game.lastShotHit && game.lastShotHit[enemy.idx]
      && Math.random() < 0.6) {
      return 8 + 1; /* echo */
    }
    if (ent.ammoLeft(self, swap) > 0 && Math.random() < 0.14) {
      return 8; /* swap */
    }
    return null;
  }

  return {
    EVENTS: EVENTS,
    SCHED: SCHED,
    createScheduler: createScheduler,
    seedFromLocation: seedFromLocation,
    tickTurn: tickTurn,
    wildOn: wildOn,
    windMulOf: windMulOf,
    gravityMulOf: gravityMulOf,
    aiRuleWeapon: aiRuleWeapon,
    eventById: eventById
  };
})();
