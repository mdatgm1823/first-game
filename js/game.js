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

  function startGame(demo) {
    game.demo = demo;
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
    game.terrain = AG.Terrain.generate(spots);
    var t0 = AG.Entities.makeTank(0, spots[0], 1, demo ? 'AI · 甲' : '你');
    var t1 = AG.Entities.makeTank(1, spots[1], -1, demo ? 'AI · 乙' : 'AI 敌军');
    AG.Entities.resetAmmo(t0);
    AG.Entities.resetAmmo(t1);
    t0.barrel.angle = t0.angle = 45;
    t0.barrel.power = t0.power = 55;
    t1.barrel.angle = t1.angle = 45;
    t1.barrel.power = t1.power = 55;
    game.tanks = [t0, t1];
    snapTanks();

    game.turn = 0;
    game.wind = util.rand(-4, 4);
    beginTurn(demo ? '演示局 · AI 对战开始' : '第 1 回合 · 你的回合');
    if (demo) {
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
    return game.demo || game.turn === 1;
  }

  function beginTurn(text) {
    game.phase = 'aim';
    game.preview = null;
    game.drag = false;
    game.banner = { text: text, t: 0, dur: 1.6 };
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
    beginTurn(game.demo
      ? (game.turn === 0 ? '第 ' + game.round + ' 回合 · AI 甲行动' : '第 ' + game.round + ' 回合 · AI 乙行动')
      : (game.turn === 0 ? '第 ' + game.round + ' 回合 · 你的回合' : '敌方行动中…'));
  }

  /* —— 发射 —— */
  function activeWeapon(tank) {
    return AG.Weapons.get(tank.weaponIdx);
  }

  function fire(tank) {
    var weapon = activeWeapon(tank);
    /* 弹药防线（唯一发射漏斗）：耗尽即拒绝——键盘（firePressed）、
     * 拖拽松开（releaseDrag）、AI（updateAI）三条路径都经此处，
     * 限量弹种不可能经任何路径打出负数弹药。 */
    if (AG.Entities.ammoLeft(tank, weapon) <= 0) {
      game.preview = null;
      game.effects.push(AG.Entities.makeFloatText(
        tank.x, tank.y - 70, weapon.name + ' 已耗尽', '#e06a5a'));
      return;
    }
    AG.Entities.spendAmmo(tank, weapon);
    var m = AG.AI.muzzlePos(tank);
    var v = AG.Physics.muzzleVelocity(tank.barrel.angle, tank.barrel.power, tank.facing, weapon.speedMul);
    game.projectiles.push(AG.Entities.makeProjectile({
      x: m.x, y: m.y,
      vx: v.vx, vy: v.vy,
      weapon: weapon,
      ownerIdx: tank.idx
    }));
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
        ai.plan = AG.AI.plan(game, self, enemy);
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

  /* —— 玩家 UI 动作（由 Input 调用） —— */
  function playerCanAct() {
    return game.state === 'play' && game.phase === 'aim' && !isAITurn();
  }

  game.adjustAngle = function (d) {
    if (!playerCanAct()) return;
    var t = game.tanks[0];
    t.angle = util.clamp(t.angle + d, 5, 88);
    if (game.moveBeepCooldown <= 0) {
      AG.Audio.move();
      game.moveBeepCooldown = 0.07;
    }
  };

  game.adjustPower = function (d) {
    if (!playerCanAct()) return;
    var t = game.tanks[0];
    t.power = util.clamp(t.power + d, 5, 100);
    if (game.moveBeepCooldown <= 0) {
      AG.Audio.move();
      game.moveBeepCooldown = 0.07;
    }
  };

  game.selectWeapon = function (idx) {
    if (!playerCanAct()) return;
    var t = game.tanks[0];
    var wpn = AG.Weapons.get(idx);
    if (AG.Entities.ammoLeft(t, wpn) <= 0) {
      game.effects.push(AG.Entities.makeFloatText(t.x, t.y - 70, wpn.name + ' 已耗尽', '#e06a5a'));
      return;
    }
    t.weaponIdx = idx;
    AG.Audio.weaponSwitch();
  };

  game.firePressed = function () {
    if (!playerCanAct()) return;
    fire(game.tanks[0]);
  };

  game.aimDrag = function (x, y) {
    if (!playerCanAct()) return;
    var t = game.tanks[0];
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

  game.releaseDrag = function () {
    if (!playerCanAct()) return;
    if (game.preview && game.preview.samples && game.preview.samples.length >= 3) {
      fire(game.tanks[0]);
    } else {
      game.preview = null;
    }
  };

  game.buttonClick = function (id) {
    AG.Audio.click();
    if (id === 'start') { startGame(false); return; }
    if (id === 'demo') { startGame(true); return; }
    if (id === 'help' || id === 'helpbtn') { game.help = !game.help; return; }
    if (id === 'again') { startGame(game.demo); return; }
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
        if (game.winner === 0) AG.Audio.victory();
        else AG.Audio.defeat();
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
    }
  }

  boot();

  /* 暴露只读面（供调试/演示工具使用） */
  return {
    game: game,
    startGame: startGame
  };
})();
