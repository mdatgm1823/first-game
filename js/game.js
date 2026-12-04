/* 炮火阵地 · 游戏核心：状态机（菜单 → 对局 → 胜负）、回合流转、
 * 弹道飞行（与 AI 共用物理纯函数）、爆炸结算、演示模式、主循环。 */
AG.Game = (function () {
  var util = AG.Util;
  var view = AG.View;
  var W = view.W, H = view.H;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var game = {
    state: 'menu',           // menu | play | gameover
    phase: 'aim',            // aim | flight | postfx | turnSwitch
    mode: 'pve',             // pve | demo | two（双人热座）
    difficulty: 'veteran',   // rookie | veteran | elite（仅 pve 局生效）
    themeName: null,         // 本局地形主题 id（观测面）
    turn: 0,
    round: 1,
    wind: 0,
    tanks: [],
    terrain: null,
    menuTerrain: null,
    projectiles: [],
    effects: [],
    windStreaks: [],
    demo: false,
    winner: null,
    help: false,
    muted: false,
    time: 0,
    shake: 0,
    banner: null,
    preview: null,
    drag: false,
    ai: null,                // {stage:'think'|'aim', t, plan}
    aiPlan: null,
    stats: { shots: [0, 0], hits: [0, 0] },
    mouse: { x: -1, y: -1, overButton: null },
    postfxTimer: 0,
    turnSwitchTimer: 0,
    overTimer: 0,
    demoRestartTimer: 0,
    moveBeepCooldown: 0,
    _flightAcc: 0
  };

  /* —— 初始化 —— */
  function makeWindStreaks() {
    var arr = [];
    for (var i = 0; i < 42; i++) {
      arr.push({ x: util.rand(0, W), y: util.rand(90, 520) });
    }
    return arr;
  }

  game.windStreaks = makeWindStreaks();
  game.wind = util.rand(-2, 2);
  game.menuTerrain = AG.Terrain.generate(null);

  function tankSpots() {
    var px = util.rand(110, 270);
    var ax = util.rand(1010, 1170);
    if (ax - px < 640) ax = px + 640;
    return [px, Math.min(ax, 1170)];
  }

  /* 模式归一：兼容历史布尔签名 startGame(true/false) 与字符串 'pve'|'demo'|'two' */
  function normalizeMode(m) {
    if (m === true || m === 'demo') return 'demo';
    if (m === 'two') return 'two';
    return 'pve';
  }

  function modeNames(mode) {
    if (mode === 'demo') return ['AI · 甲', 'AI · 乙'];
    if (mode === 'two') return ['P1', 'P2'];
    return ['你', 'AI 敌军'];
  }

  function startGame(modeArg) {
    var mode = normalizeMode(modeArg);
    game.demo = mode === 'demo';
    game.mode = mode;
    game.state = 'play';
    game.round = 1;
    game.winner = null;
    game.help = false;
    game.projectiles = [];
    game.effects = [];
    game.preview = null;
    game.drag = false;
    game.ai = null;
    game.aiPlan = null;
    game.overTimer = 0;
    game.demoRestartTimer = 0;
    game.stats = { shots: [0, 0], hits: [0, 0] };
    game.shake = 0;

    var spots = tankSpots();
    /* 地形主题：pve/two 每局随机；demo 固定缺省（草地）——demo 行为面不变 */
    var theme = mode === 'demo' ? null : AG.Terrain.randomTheme();
    game.themeName = (theme || AG.Terrain.THEMES[0]).id;
    game.terrain = AG.Terrain.generate(spots, theme);
    var names = modeNames(mode);
    var t0 = AG.Entities.makeTank(0, spots[0], 1, names[0]);
    var t1 = AG.Entities.makeTank(1, spots[1], -1, names[1]);
    AG.Entities.resetAmmo(t0);
    AG.Entities.resetAmmo(t1);
    AG.Entities.resetItems(t0);
    AG.Entities.resetItems(t1);
    t0.barrel.angle = t0.angle = 45;
    t0.barrel.power = t0.power = 55;
    t1.barrel.angle = t1.angle = 45;
    t1.barrel.power = t1.power = 55;
    game.tanks = [t0, t1];
    snapTanks();

    game.turn = 0;
    game.wind = util.rand(-4, 4);
    beginTurn(mode === 'demo' ? '演示局 · AI 对战开始'
      : mode === 'two' ? '双人局 · P1 先手操作'
        : '第 1 回合 · 你的回合');
    if (mode === 'two') {
      AG.ConsoleTwo.log('局开始 tank0=' + t0.name + ' tank1=' + t1.name
        + ' theme=' + game.themeName + ' wind=' + game.wind.toFixed(1));
    }
    if (mode === 'demo') {
      AG.ConsoleDemo.log('局开始 wind=' + game.wind.toFixed(1));
    }
  }

  function snapTanks() {
    for (var i = 0; i < game.tanks.length; i++) {
      var t = game.tanks[i];
      var gy = game.terrain.groundY(t.x);
      t.y = gy === null ? H : gy;
    }
  }

  function isAITurn() {
    return game.mode !== 'two' && (game.demo || game.turn === 1);
  }

  /* 当前人类行动方（双人局双方轮流；pve 只有 P1；demo/AI 回合为 null） */
  function activeActor() {
    if (game.state !== 'play' || game.phase !== 'aim') return null;
    if (game.mode === 'two') return game.turn;
    if (game.demo || game.turn === 1) return null;
    return 0;
  }

  function beginTurn(text) {
    game.phase = 'aim';
    game.preview = null;
    game.drag = false;
    game.banner = { text: text, t: 0, dur: 1.6 };
    if (game.mode === 'two') {
      AG.ConsoleTwo.log('回合 ' + game.round + ' 操作者=' + game.tanks[game.turn].name);
    }
    if (isAITurn()) {
      game.ai = { stage: 'think', t: 0, plan: null };
    } else {
      game.ai = null;
    }
    AG.Audio.turnChange();
  }

  function nextTurn() {
    game.turn = 1 - game.turn;
    if (game.turn === 0) game.round += 1;
    game.wind = util.rand(-10, 10);
    var label;
    if (game.mode === 'two') {
      label = game.tanks[game.turn].name + ' 操作';
    } else if (game.mode === 'demo') {
      label = game.turn === 0 ? 'AI 甲行动' : 'AI 乙行动';
    } else {
      label = game.turn === 0 ? '你的回合' : '敌方行动中…';
    }
    beginTurn('第 ' + game.round + ' 回合 · ' + label);
  }

  /* —— 发射 —— */
  function activeWeapon(tank) {
    return AG.Weapons.get(tank.weaponIdx);
  }

  /* 三连散射的炮口扇形偏角（度） */
  function spreadOffsets(sp) {
    var arr = [];
    for (var i = 0; i < sp.count; i++) {
      arr.push((i - (sp.count - 1) / 2) * sp.angleStep);
    }
    return arr;
  }

  function fire(tank) {
    var weapon = activeWeapon(tank);
    /* 弹药防线（唯一发射漏斗）：耗尽即拒绝——键盘（firePressed）、
     * 拖拽松开（releaseDrag）、AI（updateAI）三条路径都经此处，
     * 全部限量条目（含新增散射/钻地）不可能经任何路径打出负数弹药。 */
    if (AG.Entities.ammoLeft(tank, weapon) <= 0) {
      game.preview = null;
      game.effects.push(AG.Entities.makeFloatText(
        tank.x, tank.y - 70, weapon.name + ' 已耗尽', '#e06a5a'));
      return;
    }
    AG.Entities.spendAmmo(tank, weapon);
    var m = AG.AI.muzzlePos(tank);
    var offsets = weapon.spread ? spreadOffsets(weapon.spread) : [0];
    for (var i = 0; i < offsets.length; i++) {
      var v = AG.Physics.muzzleVelocity(
        tank.barrel.angle + offsets[i], tank.barrel.power, tank.facing, weapon.speedMul);
      game.projectiles.push(AG.Entities.makeProjectile({
        x: m.x, y: m.y,
        vx: v.vx, vy: v.vy,
        weapon: weapon,
        ownerIdx: tank.idx
      }));
    }
    game.stats.shots[tank.idx] += 1;
    game.phase = 'flight';
    game._flightAcc = 0;
    game.shake = Math.max(game.shake, 2.5);
    game.preview = null;
    AG.Audio.shoot();
  }

  /* —— 爆炸结算 —— */
  function applyExplosion(x, y, weapon, ownerIdx, projectile) {
    AG.Terrain.dig(game.terrain, x, y, weapon.blast);
    AG.Entities.burstEffects(game.effects, x, y, weapon, game.terrain);
    game.shake = Math.max(game.shake, 3 + weapon.blast / 5);
    AG.Audio.explode(weapon.blast >= 40);

    var killed = false;
    for (var i = 0; i < game.tanks.length; i++) {
      var t = game.tanks[i];
      if (t.dead) continue;
      var d = util.dist(x, y, t.x, t.y - 10);
      var dmg = AG.Weapons.dmgAt(d, weapon);
      if (dmg <= 0.3) continue;
      /* 护盾充能：受击伤害减半并消耗 1 层 */
      if (t.shield > 0) {
        dmg *= 0.5;
        t.shield -= 1;
        game.effects.push(AG.Entities.makeFloatText(
          t.x + util.rand(-6, 6), t.y - 78, '护盾抵消', '#9fd0ff'));
      }
      t.hp -= dmg;
      t.flash = 0.35;
      game.effects.push(AG.Entities.makeFloatText(
        t.x + util.rand(-6, 6), t.y - 64,
        '-' + Math.round(dmg),
        t.idx === 0 ? '#7fc4ff' : '#ff9a8a'));
      if (t.idx !== ownerIdx) {
        game.stats.hits[ownerIdx] += 1;
        AG.Audio.hitTank();
      }
      if (t.hp <= 0) {
        t.hp = 0;
        t.dead = true;
        killed = true;
      }
    }
    if (killed) beginDeathSequence();
  }

  function beginDeathSequence() {
    /* 双亡判当前开炮方胜（进攻者胜） */
    var other = 1 - game.turn;
    game.winner = game.tanks[other].dead ? game.turn : other;
    game.overTimer = 1.5;
    var victim = game.tanks[other].dead ? game.tanks[other] : game.tanks[1 - game.winner];
    /* 死亡大爆炸演出 */
    AG.Entities.burstEffects(game.effects, victim.x, victim.y - 12, AG.Weapons.get(1), game.terrain);
    game.shake = 12;
    AG.Audio.explode(true);
  }

  /* —— 集束分裂 —— */
  function splitCluster(parent) {
    var c = parent.weapon.cluster;
    if (!c) return;
    var subWeapon = {
      id: 'cluster_sub',
      name: '子母弹',
      dmg: c.dmg, blast: c.blast,
      speedMul: c.speedMul, windMul: c.windMul,
      coreColor: parent.weapon.coreColor,
      trailColor: parent.weapon.trailColor,
      radius: 3
    };
    for (var i = 0; i < c.count; i++) {
      var vx = util.lerp(-c.vSpread, c.vSpread, c.count === 1 ? 0.5 : i / (c.count - 1));
      var vy = -util.rand(c.vUp * 0.55, c.vUp);
      game.projectiles.push(AG.Entities.makeProjectile({
        x: parent.x, y: Math.min(parent.y, game.terrain.groundY(parent.x) || parent.y) - 4,
        vx: vx + parent.vx * 0.15, vy: vy,
        weapon: subWeapon,
        ownerIdx: parent.ownerIdx,
        sub: true
      }));
    }
  }

  /* —— 飞行物理（固定子步长，与 AI 模拟一致） —— */
  function updateFlight(dt) {
    var phys = AG.Physics;
    game._flightAcc += dt;
    while (game._flightAcc >= phys.STEP) {
      game._flightAcc -= phys.STEP;
      /* 倒序遍历：命中即移除；集束分裂的新弹丸 push 到尾部，本轮不重复处理 */
      for (var i = game.projectiles.length - 1; i >= 0; i--) {
        var p = game.projectiles[i];
        /* 钻地弹嵌入段：固定步长时钟上的延时引信，匀速下钻后引爆 */
        if (p.embedded) {
          p.fuseLeft -= phys.STEP;
          p.x += p.vx * phys.STEP;
          p.y += 60 * phys.STEP;
          if (p.fuseLeft <= 0) {
            game.projectiles.splice(i, 1);
            applyExplosion(p.x, p.y, p.weapon, p.ownerIdx, p);
          }
          continue;
        }
        phys.integrate(p, phys.STEP, game.wind, p.weapon.windMul);
        p.steps += 1;
        if (p.steps % 4 === 0) {
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 36) p.trail.shift();
        }
        var ev = phys.classify(p, game.terrain, game.tanks, p.ownerIdx, phys.tankHitRadius(p.weapon));
        if (ev.type === 'terrain' || ev.type === 'tank') {
          game.projectiles.splice(i, 1);
          if (!p.sub && p.weapon.cluster) {
            splitCluster(p);
          } else if (!p.sub && p.weapon.fuse && ev.type === 'terrain') {
            /* 钻地延时引爆：入口小坑 + 嵌入下钻，引信走完在弹体位置结算 */
            AG.Terrain.dig(game.terrain, ev.x, ev.y, p.weapon.blast * 0.3);
            p.embedded = true;
            p.fuseLeft = p.weapon.fuse;
            p.vx *= 0.1;
            p.vy = 0;
            p.x = ev.x;
            p.y = ev.y + 6;
            game.projectiles.push(p); /* 放回尾部：嵌入段自下一子步起处理 */
          } else {
            applyExplosion(ev.x, ev.y, p.weapon, p.ownerIdx, p);
          }
        } else if (ev.type === 'lost') {
          game.projectiles.splice(i, 1);
        }
      }
    }

    if (game.projectiles.length === 0) {
      /* 全部弹丸落地/出界/爆炸完毕——特效稍作呈现再切换回合 */
      game.phase = 'postfx';
      game.postfxTimer = 0.55;
    }
  }

  /* —— AI 回合 —— */
  function updateAI(dt) {
    var ai = game.ai;
    if (!ai) return;
    var self = game.tanks[game.turn];
    var enemy = game.tanks[1 - game.turn];

    if (ai.stage === 'think') {
      ai.t += dt;
      if (ai.t >= 0.55) {
        ai.plan = AG.AI.plan(game, self, enemy, AG.AI.activeDifficulty(game));
        /* 弹种同步：解算（solve）按 plan 弹种的弹道参数求角度/力度，
         * 实弹必须发射同一弹种，否则解算与实际弹道不一致。
         * 同步后 HUD 也能如实显示 AI 当前弹种。 */
        self.weaponIdx = ai.plan.weaponIdx;
        game.aiPlan = ai.plan;
        ai.stage = 'aim';
        ai.t = 0;
      }
    } else if (ai.stage === 'aim') {
      ai.t += dt;
      var plan = ai.plan;
      var dA = plan.angle - self.barrel.angle;
      var dP = plan.power - self.barrel.power;
      var rate = 46 / Math.max(0.4, plan.aimTime);
      self.barrel.angle += util.clamp(dA, -rate * dt, rate * dt);
      self.barrel.power += util.clamp(dP, -rate * dt * 1.6, rate * dt * 1.6);
      /* 备用实体值同步（muzzlePos 用 barrel） */
      self.angle = self.barrel.angle;
      self.power = self.barrel.power;
      if (Math.abs(dA) < 0.6 && Math.abs(dP) < 0.9 && ai.t >= plan.aimTime * 0.6) {
        self.barrel.angle = plan.angle;
        self.barrel.power = plan.power;
        /* 兜底（理论不可达：pickWeapon 只选 ammoLeft>0 的弹种）：若计划弹种
         * 在此瞬间耗尽则回退标准弹——绝不让 AI 回合因发射被拒而卡死。 */
        if (AG.Entities.ammoLeft(self, activeWeapon(self)) <= 0) self.weaponIdx = 0;
        fire(self);
        game.ai = null;
      }
    }
  }

  /* —— 效果 / 杂项更新 —— */
  function updateEffects(dt) {
    for (var i = game.effects.length - 1; i >= 0; i--) {
      var e = game.effects[i];
      e.life -= dt;
      if (e.life <= 0) {
        game.effects.splice(i, 1);
        continue;
      }
      if (e.kind === 'spark' || e.kind === 'debris') {
        e.vy += AG.Physics.G * 0.55 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        /* 落地反弹消失 */
        var gy = game.terrain ? game.terrain.groundY(e.x) : null;
        if (gy !== null && e.y > gy) {
          if (e.kind === 'spark') e.life = Math.min(e.life, 0.08);
          else { e.vy *= -0.3; e.vx *= 0.6; e.y = gy - 2; }
        }
      } else if (e.kind === 'smoke') {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vy *= (1 - 0.6 * dt);
      } else if (e.kind === 'text') {
        e.y += e.vy * dt;
        e.vy *= (1 - 1.2 * dt);
      }
    }
  }

  function updateWindStreaks(dt) {
    var dirBase = game.wind >= 0 ? 14 : -14;
    var vx = game.wind * 7 + dirBase;
    for (var i = 0; i < game.windStreaks.length; i++) {
      var st = game.windStreaks[i];
      st.x += vx * dt;
      if (st.x > W + 30) st.x = -30;
      if (st.x < -30) st.x = W + 30;
    }
  }

  function updateTanksCommon(dt) {
    for (var i = 0; i < game.tanks.length; i++) {
      var t = game.tanks[i];
      if (t.flash > 0) t.flash -= dt;
      var gy = game.terrain ? game.terrain.groundY(t.x) : null;
      t.y = gy === null ? t.y : gy;
      /* 玩家操作平滑显示（AI 的 barrel 由 updateAI 驱动） */
      if (!isAITurn()) {
        t.barrel.angle += (t.angle - t.barrel.angle) * Math.min(1, dt * 14);
        t.barrel.power += (t.power - t.barrel.power) * Math.min(1, dt * 14);
      }
      /* 坠入深渊伤害 */
      if (!t.dead && t.y > 770) {
        t.hp -= 26 * dt;
        if (t.hp <= 0) {
          t.hp = 0;
          t.dead = true;
          beginDeathSequence();
        }
      }
    }
    if (game.moveBeepCooldown > 0) game.moveBeepCooldown -= dt;
    if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 14);
    if (game.banner) game.banner.t += dt;
  }

  /* —— 玩家 UI 动作（由 Input 调用） ——
   * 行动方门禁：所有人类动作面接受显式 actorIdx；与当前行动方不符（或当前
   * 无人类行动方）即整体拒绝——双人热座「严格轮流」的唯一门，非本回合方
   * 的发射/瞄准/选择调用不产生任何状态变化（弹药存量不动）。 */
  function actorGate(actorIdx) {
    var actor = activeActor();
    if (actor === null) return null;
    if (actorIdx !== undefined && actorIdx !== null && actorIdx !== actor) return null;
    return actor;
  }

  game.adjustAngle = function (d, actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) return;
    var t = game.tanks[actor];
    t.angle = util.clamp(t.angle + d, 5, 88);
    if (game.moveBeepCooldown <= 0) {
      AG.Audio.move();
      game.moveBeepCooldown = 0.07;
    }
  };

  game.adjustPower = function (d, actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) return;
    var t = game.tanks[actor];
    t.power = util.clamp(t.power + d, 5, 100);
    if (game.moveBeepCooldown <= 0) {
      AG.Audio.move();
      game.moveBeepCooldown = 0.07;
    }
  };

  game.selectWeapon = function (idx, actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) return;
    var t = game.tanks[actor];
    var wpn = AG.Weapons.get(idx);
    if (AG.Entities.ammoLeft(t, wpn) <= 0) {
      game.effects.push(AG.Entities.makeFloatText(t.x, t.y - 70, wpn.name + ' 已耗尽', '#e06a5a'));
      return;
    }
    t.weaponIdx = idx;
    AG.Audio.weaponSwitch();
  };

  game.firePressed = function (actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) return;
    fire(game.tanks[actor]);
  };

  /* —— 道具使用（与发射漏斗同等防线：行动方门禁 + 限量存量耗尽即拒绝） ——
   * 使用道具消耗本回合行动：结算间隙后照常切换回合。 */
  game.useItem = function (itemIdx, actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) return;
    var t = game.tanks[actor];
    var item = AG.Items.get(itemIdx);
    if (AG.Entities.itemsLeft(t, item) <= 0) {
      game.effects.push(AG.Entities.makeFloatText(
        t.x, t.y - 70, item.name + ' 已用完', '#e06a5a'));
      return;
    }
    AG.Entities.spendItem(t, item);
    if (item.id === 'repair') {
      var healed = Math.max(0, Math.min(t.maxHp - t.hp, item.power));
      t.hp += healed;
      game.effects.push(AG.Entities.makeFloatText(
        t.x, t.y - 76, '+' + healed + ' 修复', '#8fe08a'));
    } else if (item.id === 'shield') {
      t.shield += item.power;
      game.effects.push(AG.Entities.makeFloatText(
        t.x, t.y - 76, '护盾展开', '#9fd0ff'));
    }
    AG.Audio.weaponSwitch();
    game.preview = null;
    /* 道具使用 = 本回合行动：进入结算间隙后切换回合 */
    game.phase = 'postfx';
    game.postfxTimer = 0.55;
  };

  game.aimDrag = function (x, y, actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) return;
    var t = game.tanks[actor];
    var cx = t.x, cy = t.y - 14;
    var vx = (x - cx) * t.facing;
    var vy = -(y - cy);
    var len = Math.sqrt(vx * vx + vy * vy);
    if (len < 24) {
      game.preview = null;
      return;
    }
    if (vx < 4) vx = 4;
    var angle = Math.atan2(Math.max(vy, 2), vx) * 180 / Math.PI;
    var power = util.clamp(len / 3.1, 10, 100);
    t.angle = util.clamp(angle, 5, 88);
    t.power = power;
    t.barrel.angle = t.angle;
    t.barrel.power = power;
    /* 预览轨迹：前 ~0.55s 弹道 */
    var wpn = activeWeapon(t);
    var m = AG.AI.muzzlePos(t);
    var v = AG.Physics.muzzleVelocity(t.angle, power, t.facing, wpn.speedMul);
    var sim = AG.Physics.simulate({
      x: m.x, y: m.y,
      angle: t.angle, power: power,
      facing: t.facing,
      speedMul: wpn.speedMul, windMul: wpn.windMul,
      wind: game.wind, terrain: game.terrain,
      tanks: null, ownerIdx: t.idx,
      hitRadius: AG.Physics.tankHitRadius(wpn),
      sampleEvery: 14
    });
    var samples = sim.samples || [];
    if (samples.length > 13) samples = samples.slice(0, 13);
    game.preview = { samples: samples };
  };

  game.releaseDrag = function (actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) {
      game.preview = null;
      return;
    }
    if (game.preview && game.preview.samples && game.preview.samples.length >= 3) {
      fire(game.tanks[actor]);
    } else {
      game.preview = null;
    }
  };

  game.buttonClick = function (id) {
    AG.Audio.click();
    if (id === 'start') { startGame(false); return; }
    if (id === 'two') { startGame('two'); return; }
    if (id === 'demo') { startGame(true); return; }
    if (id === 'diff') {
      var i = AG.AI.DIFFICULTY_ORDER.indexOf(game.difficulty);
      game.difficulty = AG.AI.DIFFICULTY_ORDER[(i + 1) % AG.AI.DIFFICULTY_ORDER.length];
      return;
    }
    if (id === 'help' || id === 'helpbtn') { game.help = !game.help; return; }
    if (id === 'again') { startGame(game.mode); return; }
    if (id === 'menu') { toMenu(); return; }
    if (id === 'mute') { game.toggleMute(); return; }
  };

  game.toggleMute = function () {
    var m = AG.Audio.toggleMute();
    game.muted = m;
    if (game.state === 'play') {
      game.effects.push(AG.Entities.makeFloatText(
        game.tanks[0].x, game.tanks[0].y - 80,
        m ? '已静音' : '声音开启', '#d6e2f5'));
    }
  };

  game.toggleHelp = function () {
    game.help = !game.help;
  };

  function toMenu() {
    game.state = 'menu';
    game.help = false;
    game.demo = false;
    game.mode = 'pve';
    game.wind = util.rand(-2, 2);
    game.menuTerrain = AG.Terrain.generate(null);
  }
  game.toMenu = toMenu;

  /* —— 主更新 —— */
  function update(dt) {
    game.time += dt;
    updateEffects(dt);
    updateWindStreaks(dt);
    if (game.state === 'menu') return;

    updateTanksCommon(dt);

    if (game.state === 'gameover') {
      if (game.demo) {
        game.demoRestartTimer += dt;
        if (game.demoRestartTimer >= 4) {
          startGame(true);
        }
      }
      return;
    }

    /* state === 'play' */
    if (game.overTimer > 0) {
      game.overTimer -= dt;
      if (game.overTimer <= 0) {
        game.state = 'gameover';
        game.demoRestartTimer = 0;
        if (game.mode === 'two') {
          AG.Audio.victory();
          AG.ConsoleTwo.log('局结束 winner=' + game.tanks[game.winner].name
            + ' rounds=' + game.round
            + ' shots=' + game.stats.shots[0] + '/' + game.stats.shots[1]
            + ' hits=' + game.stats.hits[0] + '/' + game.stats.hits[1]);
        } else if (game.winner === 0) {
          AG.Audio.victory();
        } else {
          AG.Audio.defeat();
        }
        if (game.demo) {
          AG.ConsoleDemo.log('局结束 winner=' + (game.winner === 0 ? 'player' : 'ai')
            + ' shots=' + game.stats.shots[0] + '/' + game.stats.shots[1]
            + ' hits=' + game.stats.hits[0] + '/' + game.stats.hits[1]);
        }
      }
      return;
    }

    if (game.phase === 'aim') {
      if (game._pollHeld) game._pollHeld(dt);
      if (isAITurn()) updateAI(dt);
    } else if (game.phase === 'flight') {
      updateFlight(dt);
    } else if (game.phase === 'postfx') {
      game.postfxTimer -= dt;
      if (game.postfxTimer <= 0) nextTurn();
    } else if (game.phase === 'turnSwitch') {
      game.turnSwitchTimer -= dt;
      if (game.turnSwitchTimer <= 0) {
        game.phase = 'aim';
        if (isAITurn()) game.ai = { stage: 'think', t: 0, plan: null };
      }
    }
  }

  /* —— 启动 —— */
  /* 逻辑与渲染解耦：游戏逻辑以固定步长时钟（60Hz）推进，
   * 不依赖渲染帧节奏（rAF 在后台标签被节流、或 headless 合成暂停时逻辑照常走）；
   * rAF 只负责重绘。 */
  var TICK = 1000 / 60;
  setInterval(function () { update(1 / 60); }, TICK);

  function renderFrame() {
    view.render(game, ctx);
    requestAnimationFrame(renderFrame);
  }
  requestAnimationFrame(renderFrame);

  function boot() {
    AG.Input.init(game, canvas);
    var params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') {
      startGame(true);
    } else if (params.get('two') === '1') {
      startGame('two');
    }
  }

  boot();

  /* 行动方判定公开面（双人热座/AI 回合的机械观测锚经由它断言） */
  game.isAITurn = isAITurn;
  game.activeActor = activeActor;
  /* 开局/重开/再来一局的键盘面接线：input.js 三处键位（菜单空格/回车开局、
   * 胜负面空格/回车再来一局、对局中 R 重开）经 game 对象调用 startGame——
   * 挂上内部同一函数，三条键位路径共用同一开局入口（与 buttonClick 一致）。 */
  game.startGame = startGame;

  /* 暴露只读面（供调试/演示工具使用） */
  return {
    game: game,
    startGame: startGame
  };
})();
