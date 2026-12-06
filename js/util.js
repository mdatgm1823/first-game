/* 炮火阵地 · 工具函数与弹道物理（纯函数，供实际飞行 / AI 解算 / 轨迹预览共用） */
window.AG = window.AG || {};

AG.Util = (function () {
  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function rand(lo, hi) {
    return lo + Math.random() * (hi - lo);
  }
  function randInt(lo, hi) {
    return Math.floor(rand(lo, hi + 1));
  }
  function choice(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }
  function dist(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }
  function easeOutBack(t) {
    var c = 1.70158;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  }

  return {
    clamp: clamp,
    lerp: lerp,
    rand: rand,
    randInt: randInt,
    choice: choice,
    dist: dist,
    easeOutCubic: easeOutCubic,
    easeOutBack: easeOutBack
  };
})();

/* demo 日志通道（演示模式每局结果一行，供演示观测；最早加载，先于 game 使用） */
AG.ConsoleDemo = (function () {
  function log(msg) {
    if (window.console && console.log) {
      console.log('[demo] ' + msg);
    }
  }
  return { log: log };
})();

/* 双人热座日志通道（与 [demo] 同一 console.log 通道，前缀 [two]） */
AG.ConsoleTwo = (function () {
  function log(msg) {
    if (window.console && console.log) {
      console.log('[two] ' + msg);
    }
  }
  return { log: log };
})();

/* 活局战场日志通道（与 [demo]/[two] 同一 console.log 通道，前缀 [wild]）：
 * 活局事件逐条一行（事件名/回合/参数），供活局模式与活局 demo 循环观测。 */
AG.ConsoleWild = (function () {
  function log(msg) {
    if (window.console && console.log) {
      console.log('[wild] ' + msg);
    }
  }
  return { log: log };
})();

/* 弹道物理：重力 + 风力，固定子步长积分。
 * 玩家实际弹丸、AI 解算、拖拽轨迹预览共用同一积分与命中判定，
 * 保证 AI「知道」的物理与实际发生的物理完全一致。 */
AG.Physics = (function () {
  var util = AG.Util;

  var G = 320;          // 重力加速度 px/s^2
  var WIND_K = 6.2;     // 风力 → 水平加速度系数（wind ∈ [-10,10]）
  var STEP = 1 / 240;   // 物理子步长 s
  var MAX_STEPS = 2000; // 单次飞行最多子步数（防失控）

  /* 纯积分一步。
   * gravity 选项面（windMul 同款先例）：不传/传 0 回落缺省 G——缺省调用
   * 与既有行为逐位一致；活局低重力窗事件传入 G×事件系数实现弹道曲率变形
   * （实弹/AI 解算/预览共用同一参数来源，同源物理纪律保持）。 */
  function integrate(p, dt, wind, windMul, gravity) {
    p.vx += wind * WIND_K * (windMul || 1) * dt;
    p.vy += (gravity || G) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    return p;
  }

  /* 初速向量：angle 为仰角（度），facing=+1 朝右 / -1 朝左 */
  function muzzleVelocity(angleDeg, power, facing, speedMul) {
    var a = angleDeg * Math.PI / 180;
    var v = power * 6.2 * (speedMul || 1);
    return { vx: (facing || 1) * Math.cos(a) * v, vy: -Math.sin(a) * v };
  }

  /* 单步碰撞判定：terrainHit / tankHit / 出界。
   * hitRadius 是「弹体真正接触坦克」的直击半径（弹体尺度）——
   * 更远的近炸走地形爆炸按距离衰减，避免半径过大导致低伤擦碰。 */
  function classify(p, terrain, tanks, ownerIdx, hitRadius) {
    var out = { type: null };
    if (p.x < -80 || p.x > terrain.width + 80 || p.y > terrain.maxDepth + 400) {
      out.type = 'lost';
      return out;
    }
    var gy = terrain.groundY(p.x);
    if (gy !== null && p.y >= gy) {
      out.type = 'terrain';
      out.x = p.x;
      out.y = gy;
      return out;
    }
    if (tanks) {
      for (var i = 0; i < tanks.length; i++) {
        var t = tanks[i];
        if (t.dead || i === ownerIdx) continue;
        if (util.dist(p.x, p.y, t.x, t.y - 10) < hitRadius) {
          out.type = 'tank';
          out.x = p.x;
          out.y = p.y;
          out.tank = i;
          return out;
        }
      }
    }
    return out;
  }

  /* 反弹弹触地反射（纯函数：实弹 updateFlight 与 simulate 模拟共用同一实现，
   * AI「知道」的反弹物理与实际发生的完全一致）：
   * 位置钳到反弹点（=地形表面交点 ev.x/ev.y），速度向量整体按固定能量
   * 衰减系数 bounce.keep 缩放、vy 分量反转（1D 高度图地表近似镜面）。
   * 入射速度过小（反弹后 |vy|*keep ≤ G*STEP）时下一步自然再次触地——
   * 由调用方的计数防线把该情形归入第二次触地常规引爆。 */
  function bounceReflect(p, ev, bounce) {
    p.x = ev.x;
    p.y = ev.y;
    p.vx = p.vx * bounce.keep;
    p.vy = -Math.abs(p.vy) * bounce.keep;
    return p;
  }

  /* 完整弹道模拟（AI 解算 / 预览用）：返回命中点或失联信息与采样轨迹。
   * opts.bounce（反弹弹定义）传入时按与实弹同一 bounceReflect 链路模拟
   * 反弹恰 bounce.count 次；不传则首次触地即命中（历史行为不变）。
   * opts.gravity（gravity 选项面）：不传回落缺省 G（历史行为不变）；
   * 活局低重力窗事件传入缩放后重力（与实弹同一来源）。
   * res.bouncePts（artillery-9-s1 弹道预览承载）：bounce 传入时收集
   * 反弹折点（与实弹 p.bouncePts 同源同义——预览折点标记的展示面）；
   * 不传恒 null（既有消费方零牵动）。 */
  function simulate(opts) {
    var m = muzzleVelocity(opts.angle, opts.power, opts.facing, opts.speedMul);
    var p = { x: opts.x, y: opts.y, vx: m.vx, vy: m.vy };
    var res = {
      hit: null,           // {type, x, y, tank}
      samples: null,       // 可选采样点
      bouncePts: null,     // 反弹折点（bounce 传入时收集）
      steps: 0
    };
    var sampleEvery = opts.sampleEvery || 0;
    var samples = sampleEvery ? [] : null;
    var simBounces = 0;
    var bounce = opts.bounce || null;
    if (bounce) res.bouncePts = [];
    for (var i = 0; i < MAX_STEPS; i++) {
      integrate(p, STEP, opts.wind, opts.windMul, opts.gravity);
      res.steps = i + 1;
      if (samples && i % sampleEvery === 0) {
        samples.push({ x: p.x, y: p.y });
      }
      var ev = classify(p, opts.terrain, opts.tanks || null, opts.ownerIdx, opts.hitRadius);
      if (ev.type === 'terrain' && bounce && simBounces < bounce.count) {
        /* 反弹段：与实弹 updateFlight 同一 bounceReflect 实现 */
        bounceReflect(p, ev, bounce);
        simBounces += 1;
        if (res.bouncePts) res.bouncePts.push({ x: ev.x, y: ev.y });
        continue;
      }
      if (ev.type === 'terrain' || ev.type === 'tank') {
        res.hit = ev;
        break;
      }
      if (ev.type === 'lost') {
        break; /* 失联：res.hit 保持 null，调用方按无效解处理 */
      }
    }
    res.samples = samples;
    return res;
  }

  /* 弹体接触坦克的直击半径（弹体尺度，模拟与实弹一致） */
  function tankHitRadius(weapon) {
    return weapon.radius * 1.5 + 10;
  }

  return {
    G: G,
    WIND_K: WIND_K,
    STEP: STEP,
    MAX_STEPS: MAX_STEPS,
    integrate: integrate,
    muzzleVelocity: muzzleVelocity,
    bounceReflect: bounceReflect,
    classify: classify,
    simulate: simulate,
    tankHitRadius: tankHitRadius
  };
})();
