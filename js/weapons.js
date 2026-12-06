/* 炮火阵地 · 弹种定义与实体（炮台 / 弹丸 / 粒子 / 飘字） */
AG.Weapons = (function () {
  var util = AG.Util;

  /* 五种弹：标准（无限）/ 重锤（低速重弹、受风小、大伤害大弹坑、限量）/
   * 集束（命中后分裂散射、二次爆炸、限量、受风大）/
   * 三连散射（炮口扇形分裂 3 发、限量）/ 钻地（嵌入地表延时引爆、限量、受风极小）。
   * 每条目独立 dmg/blast/ammo/speedMul/windMul（fire 唯一漏斗按条目扣减）。 */
  var LIST = [
    {
      id: 'standard',
      name: '标准炮弹',
      desc: '伤害均衡，弹药无限',
      dmg: 34, blast: 36, ammo: Infinity,
      speedMul: 1.0, windMul: 1.0,
      coreColor: '#ffd27d', trailColor: 'rgba(255, 179, 71,',
      radius: 5
    },
    {
      id: 'heavy',
      name: '重锤弹',
      desc: '慢速重弹，受风小，伤害巨大',
      dmg: 55, blast: 56, ammo: 3,
      speedMul: 0.8, windMul: 0.5,
      coreColor: '#b9c4d0', trailColor: 'rgba(160, 190, 220,',
      radius: 8
    },
    {
      id: 'cluster',
      name: '集束弹',
      desc: '命中后分裂 5 枚子弹二次爆炸',
      dmg: 18, blast: 26, ammo: 2,
      speedMul: 1.12, windMul: 1.35,
      cluster: { count: 5, dmg: 13, blast: 22, vSpread: 170, vUp: 210, speedMul: 0.9, windMul: 1.2 },
      coreColor: '#9fe08a', trailColor: 'rgba(140, 220, 120,',
      radius: 4
    },
    {
      id: 'triple',
      name: '三连散射',
      desc: '炮口分裂 3 发扇形弹幕',
      dmg: 16, blast: 26, ammo: 4,
      speedMul: 1.05, windMul: 1.15,
      spread: { count: 3, angleStep: 4.5 },
      coreColor: '#f0e35a', trailColor: 'rgba(230, 220, 100,',
      radius: 4
    },
    {
      id: 'bunker',
      name: '钻地弹',
      desc: '钻入地表延时引爆，弹坑巨大',
      dmg: 46, blast: 50, ammo: 2,
      speedMul: 0.9, windMul: 0.4,
      fuse: 0.5,
      coreColor: '#c9a2e8', trailColor: 'rgba(180, 140, 220,',
      radius: 6
    },
    /* —— i2 机制突破三弹种（append 尾部：既有五弹种索引 0-4 与参数逐字不回退） ——
     * bounce：首次触地以固定能量衰减系数（bounce.keep）反弹恰一次
     *   （bounce.count=1），第二次触地按常规引信引爆；
     * gravity：引爆展开短期重力异常场（gravityField.radius/life/force 参数化，
     *   场内存活弹丸每逻辑步受指向场心的径向加速度，对地形/坦克零伤害）；
     * build：落点堆土（build.radius 邻域抬升，与 dig 对称），土台挡弹、坦克爬升。 */
    {
      id: 'bounce',
      name: '反弹弹',
      desc: '首次触地反弹一次，二次触地引爆',
      dmg: 30, blast: 34, ammo: 3,
      speedMul: 1.08, windMul: 1.0,
      bounce: { keep: 0.62, count: 1 },
      coreColor: '#7de0d2', trailColor: 'rgba(120, 220, 205,',
      radius: 5
    },
    {
      id: 'gravity',
      name: '重力异常弹',
      desc: '引爆展开重力异常场，弯曲场内弹道',
      dmg: 12, blast: 30, ammo: 2,
      speedMul: 1.0, windMul: 0.9,
      gravityField: { radius: 150, life: 3.2, force: 520 },
      coreColor: '#b48aff', trailColor: 'rgba(170, 130, 255,',
      radius: 5
    },
    {
      id: 'build',
      name: '工程弹',
      desc: '落点堆土造台，挡弹与爬坡皆可',
      dmg: 8, blast: 26, ammo: 2,
      speedMul: 0.95, windMul: 0.7,
      build: { radius: 34 },
      coreColor: '#d8b48a', trailColor: 'rgba(215, 180, 130,',
      radius: 6
    }
  ];

  function get(idx) {
    return LIST[util.clamp(idx, 0, LIST.length - 1)];
  }
  function count() {
    return LIST.length;
  }

  /* —— 规则武器（活局战场专属；独立表 append：LIST 0-7 与 count() 逐字不回退） ——
   * 非弹丸武器：选择经唯一发射漏斗（fire），发射时执行回合规则动作、本回合
   * 消耗成立（不产生常规弹丸或以征用参数发射标准弹）：
   *   swap 换位炮：与对手互换位置（x 互换、贴地 y 重算），HP/弹药/回合权属不变；
   *   echo 回响炮：以对手上一回合发射记录（角度/力度）发射标准弹——对手成功
   *     解算被征用为弹药；首回合对手无记录时确定性拒绝且存量不为负。
   * 仅活局模式入池（缺省模式池盘点 = LIST 前 8 条逐字不变）。 */
  var RULE_LIST = [
    {
      id: 'swap', name: '换位炮', rule: 'swap',
      desc: '与对手互换位置（本回合消耗）',
      dmg: 0, blast: 0, ammo: 1,
      speedMul: 1.0, windMul: 1.0,
      coreColor: '#8fd0ff', trailColor: 'rgba(140, 200, 255,',
      radius: 0
    },
    {
      id: 'echo', name: '回响炮', rule: 'echo',
      desc: '以对手上回合角度/力度发射标准弹（无记录拒发）',
      dmg: 34, blast: 36, ammo: 2,
      speedMul: 1.0, windMul: 1.0,
      coreColor: '#c8a2e8', trailColor: 'rgba(190, 150, 235,',
      radius: 5
    }
  ];

  /* 索引 → 条目：0-7 走 LIST（既有行为不变）；8+ 走 RULE_LIST（活局入池面）。
   * 武器面统一入口：fire/selectWeapon/HUD/AI 全经此处，不存在第二条取表路径。 */
  function entryAt(idx) {
    if (idx < LIST.length) return get(idx);
    return RULE_LIST[util.clamp(idx - LIST.length, 0, RULE_LIST.length - 1)];
  }
  function ruleCount() {
    return RULE_LIST.length;
  }

  /* 条目引用 → 武器域索引（artillery-11/db 老兵手账弹种谱位同源面：
   * 0-7 走 LIST、8+ 走 RULE_LIST；域外条目〔如 cluster 子弹合成条目〕
   * 返回 -1——发射点显式携带 ledgerIdx 时不经本函数）。 */
  function indexOfEntry(entry) {
    var li = LIST.indexOf(entry);
    if (li >= 0) return li;
    var ri = RULE_LIST.indexOf(entry);
    if (ri >= 0) return LIST.length + ri;
    return -1;
  }

  /* 距离 → 伤害衰减（爆炸伤害模型，实际结算与 AI 评分共用） */
  function dmgAt(dist, weapon) {
    if (dist >= weapon.blast) return 0;
    if (dist < 14) return weapon.dmg;
    var t = 1 - dist / weapon.blast;
    return weapon.dmg * Math.pow(t, 0.7);
  }

  return {
    LIST: LIST, RULE_LIST: RULE_LIST,
    get: get, count: count, entryAt: entryAt, ruleCount: ruleCount,
    indexOfEntry: indexOfEntry,
    dmgAt: dmgAt
  };
})();

/* —— 道具池（限量，使用走 game.useItem 漏斗：行动方门禁 + 存量防线与发射同等） —— */
AG.Items = (function () {
  var util = AG.Util;

  var LIST = [
    {
      id: 'repair',
      name: '修复包',
      desc: '立即恢复 30 HP（消耗本回合）',
      count: 1,
      power: 30
    },
    {
      id: 'shield',
      name: '护盾',
      desc: '展开护盾：下次受击伤害减半（消耗本回合）',
      count: 1,
      power: 1
    }
  ];

  function get(idx) {
    return LIST[util.clamp(idx, 0, LIST.length - 1)];
  }
  function count() {
    return LIST.length;
  }

  return { LIST: LIST, get: get, count: count };
})();

/* —— 实体工厂（由 game 持有与更新） —— */
AG.Entities = (function () {
  var util = AG.Util;

  /* 炮台：facing=+1 朝右（玩家）/ -1 朝左（AI） */
  function makeTank(idx, x, facing, name) {
    return {
      idx: idx,
      x: x,
      y: 0,            // 每帧贴地更新
      facing: facing,
      name: name,
      hp: 100,
      maxHp: 100,
      angle: 45,       // 仰角（度）
      power: 55,       // 力度 0..100
      weaponIdx: 0,
      ammo: {},        // 每局重置：{weaponId: 剩余}
      items: {},       // 每局重置：{itemId: 剩余}
      shield: 0,       // 护盾充能（>0 时受击伤害减半并消耗 1 层）
      dead: false,
      flash: 0,        // 受击白闪计时
      barrel: { angle: 45, power: 55 }, // AI 演出用的平滑显示值
      color: idx === 0 ? '#4fa3e3' : '#e06a5a'
    };
  }

  function resetAmmo(tank) {
    var list = AG.Weapons.LIST;
    for (var i = 0; i < list.length; i++) {
      tank.ammo[list[i].id] = list[i].ammo;
    }
  }

  function resetItems(tank) {
    var list = AG.Items.LIST;
    for (var i = 0; i < list.length; i++) {
      tank.items[list[i].id] = list[i].count;
    }
  }

  /* 规则武器入池（仅活局局调用——缺省局 ammo map 无规则武器 key，池盘点逐字不变） */
  function resetRuleAmmo(tank) {
    var list = AG.Weapons.RULE_LIST;
    for (var i = 0; i < list.length; i++) {
      tank.ammo[list[i].id] = list[i].ammo;
    }
  }

  function ammoLeft(tank, weapon) {
    return tank.ammo[weapon.id] === undefined ? weapon.ammo : tank.ammo[weapon.id];
  }

  function itemsLeft(tank, item) {
    return tank.items[item.id] === undefined ? item.count : tank.items[item.id];
  }

  function spendAmmo(tank, weapon) {
    if (tank.ammo[weapon.id] !== undefined && tank.ammo[weapon.id] !== Infinity) {
      tank.ammo[weapon.id] -= 1;
    }
  }

  function spendItem(tank, item) {
    if (tank.items[item.id] !== undefined && tank.items[item.id] !== Infinity) {
      tank.items[item.id] -= 1;
    }
  }

  /* 条目引用 → 武器域索引（经 AG.Weapons.indexOfEntry 同源解析；域外条目
   * 返回 -1——模块缺位同样 -1，命中侧按「未知谱位不计」防御）。 */
  function ledgerIdxOf(entry) {
    try {
      if (AG.Weapons && typeof AG.Weapons.indexOfEntry === 'function') {
        return AG.Weapons.indexOfEntry(entry);
      }
    } catch (e) { /* 静默兜底 */ }
    return -1;
  }

  function makeProjectile(opts) {
    return {
      x: opts.x, y: opts.y,
      vx: opts.vx, vy: opts.vy,
      weapon: opts.weapon,
      ownerIdx: opts.ownerIdx,
      /* 武器域谱位（artillery-11/db 老兵手账弹种谱命中归属：缺省按条目
       * 引用解析；cluster 子弹由发射点显式继承母弹谱位）。 */
      ledgerIdx: (opts.ledgerIdx !== undefined) ? opts.ledgerIdx : ledgerIdxOf(opts.weapon),
      sub: !!opts.sub,       // 集束子弹标记
      bounces: 0,            // 反弹弹计数（非反弹弹恒 0，无行为影响）
      bouncePts: [],         // 反弹点记录（=地形交点；观测面/机械锚读取）
      trail: [],
      steps: 0,
      dead: false
    };
  }

  function makeParticle(kind, x, y, vx, vy, life, size, color) {
    return {
      kind: kind,            // spark | smoke | debris | flash | ring
      x: x, y: y, vx: vx, vy: vy,
      life: life, maxLife: life,
      size: size, color: color,
      dead: false
    };
  }

  /* 爆炸粒子喷发 */
  function burstEffects(effects, x, y, weapon, terrain) {
    var big = weapon.blast >= 40;
    /* 闪光与冲击环 */
    effects.push(makeParticle('flash', x, y, 0, 0, 0.16, weapon.blast * (big ? 1.2 : 0.95), '#fff8e0'));
    effects.push(makeParticle('ring', x, y, 0, 0, 0.4, weapon.blast * 1.6, 'rgba(255,220,150,'));
    /* 火花 */
    var sparks = big ? 26 : 16;
    for (var i = 0; i < sparks; i++) {
      var a = util.rand(0, Math.PI * 2);
      var sp = util.rand(60, big ? 420 : 300);
      effects.push(makeParticle('spark', x, y,
        Math.cos(a) * sp, Math.sin(a) * sp - 80,
        util.rand(0.25, 0.7), util.rand(1.5, 3.2),
        util.rand(0, 1) < 0.6 ? '#ffcf6e' : '#ff8a4a'));
    }
    /* 烟 */
    for (var s = 0; s < (big ? 10 : 6); s++) {
      effects.push(makeParticle('smoke', x + util.rand(-8, 8), y + util.rand(-8, 8),
        util.rand(-28, 28), util.rand(-90, -30),
        util.rand(0.6, 1.4), util.rand(8, big ? 26 : 16), null));
    }
    /* 碎土 */
    for (var d = 0; d < 12; d++) {
      var da = util.rand(-Math.PI * 0.9, -Math.PI * 0.1);
      var ds = util.rand(80, 260);
      effects.push(makeParticle('debris', x, y,
        Math.cos(da) * ds * util.rand(0.4, 1), Math.sin(da) * ds,
        util.rand(0.5, 1.1), util.rand(2, 4.5), null));
    }
  }

  function makeFloatText(x, y, text, color, opts) {
    var o = opts && typeof opts === 'object' ? opts : {};
    return {
      kind: 'text',
      x: x, y: y,
      vx: 0, vy: -46,
      life: o.life || 1.0, maxLife: o.life || 1.0,
      text: text, color: color || '#ffd27d',
      /* 命中等级分层：tier（graze/near/direct/kill）与字号（view 按 textSize 绘制），
       * 缺省无 tier/20px = 历史样式（普通系统飘字不加注）。 */
      tier: o.tier || null,
      textSize: o.textSize || 20,
      dead: false
    };
  }

  return {
    makeTank: makeTank,
    resetAmmo: resetAmmo,
    resetItems: resetItems,
    resetRuleAmmo: resetRuleAmmo,
    ammoLeft: ammoLeft,
    itemsLeft: itemsLeft,
    spendAmmo: spendAmmo,
    spendItem: spendItem,
    makeProjectile: makeProjectile,
    makeParticle: makeParticle,
    burstEffects: burstEffects,
    makeFloatText: makeFloatText
  };
})();
