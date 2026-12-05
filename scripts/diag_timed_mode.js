/* 限时决斗模式机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，断言：
 *   T1 令牌表层：TIMED.turnSeconds>0（行动窗口秒数参数化）、warnFrac ∈ (0,1)
 *      （<25% 告急阈值在定义表层机械可读）。
 *   T2 主菜单入口：菜单态 buttons() 含 id='timed' 且 buttonAt 命中；
 *      buttonClick('timed') → mode='timed' 且 state='play'。
 *   T3 ?timed=1 直达：location.search 注入后重新装载 game.js → boot 直达
 *      mode='timed' 对局（与 ?demo=1/?two=1 同构）。
 *   T4 计时推进与 HUD 面：timed 局玩家回合 turnTimer>0 且随泵帧递减；
 *      view.timedHudState（绘制与锚共用同一纯函数）visible=true、ratio 随
 *      泵帧单调不增、seconds 反映剩余窗口。
 *   T5 告急每回合至多一次：turnTimer 降到阈值下后 turnWarned 翻转恰一次
 *      （持续泵帧计数 false→true 转变次数 === 1）。
 *   T6 暂停冻结：turnTimer>0 时 togglePause → 泵帧 turnTimer 逐位不变；
 *      解除后恢复递减（固定步长时钟路径整体短路的计时面）。
 *   T7 超时自动发射（确定性固定规则）：turnTimer 归零 → 以当前 angle/power
 *      发射（弹丸初速逐位 == muzzleVelocity(当前 barrel 参数)）；当前弹种
 *      耗尽时回退标准弹发射（标准弹无限恒可发——不卡死）。
 *   T8 回合照常流转：超时发射后泵帧过 flight/postfx → turn 翻转。
 *   T9 AI 回合不受超时误伤：timed 局 AI 回合（turn===1 归属绑定）turnTimer
 *      恒 ===0 且 AI 照常解算发射（弹丸出膛）；翻回玩家回合即收（AI 回合
 *      总时长随机波动，观测窗不保证覆盖全程——玩家回合重置的计时值是规格
 *      行为，不计泄漏）。
 *   T10 缺省无计时压力：pve/demo/two 局 turnTimer===0 且 timedHudState
 *      visible===false（三模式逐一）。
 *   T11 模式转场走 i1 转场状态机：timed 开局 trans.active && kind==='wipe'，
 *      泵帧完成后 active=false 零异常。
 *   T12 pve 规则叠加：timed 局 activeDifficulty 随所选难度（elite 生效）。
 * 用法: node scripts/diag_timed_mode.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var ctxStub = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
      return function () { return { addColorStop: function () {} }; };
    }
    if (k === 'canvas') return { width: 1280, height: 800 };
    return function () {};
  },
  set: function () { return true; }
});
/* 场景缓冲 ctx 槽（测试侧观测面）：view 的 sceneBuf 由 createElement 惰性
 * 创建且每次 getContext 动态解析——捕获块把记录型 ctx 换入槽位即可捕获
 * drawHud/drawTimedBar 的真实绘制调用（经 sctx 真实渲染路径），render 后
 * 复原 null 回落 ctxStub，不影响其余块。 */
var sceneCtxSlot = { ctx: null };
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
    return { width: 0, height: 0, getContext: function () { return sceneCtxSlot.ctx || ctxStub; } };
  }
};

/* 显式声明诊断环境无持久化存储（node ≥22 的实验性 localStorage 全局 getter
 * 未配 --localstorage-file 时访问会异步 emit ExperimentalWarning——写出发生在
 * 事件循环收尾轮次，使 stderr 尾部形状随退出时序漂移：DIAG_OK 在前、警告在
 * 后。defineProperty 覆盖该 accessor（configurable:true 实证）后 settings.js
 * 的防御式 storage() 读到 undefined 走 null 路径——与覆盖前行为逐位一致
 * （load=默认值、save=false），产品防御面不改动，输出形状确定）。 */
Object.defineProperty(global, 'localStorage', { value: undefined });

var GAME_SRC = fs.readFileSync(path.join(SRC, 'game.js'), 'utf8');
['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });
eval(GAME_SRC);

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}
function near(a, b, eps) { return Math.abs(a - b) <= (eps === undefined ? 1e-9 : eps); }

function freshTimedGame() {
  AG.Game.startGame('timed');
  var g = AG.Game.game;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  g.phase = 'aim';
  return g;
}

/* —— T1：令牌表层 —— */
var T = AG.Tokens.TIMED;
check('T1 令牌表层机械可读：TIMED.turnSeconds=' + T.turnSeconds + '（逐位钉 15——行动窗口秒数）'
  + '、warnFrac=' + T.warnFrac + '（逐位钉 0.25——<25% 告急阈值）',
  T.turnSeconds === 15 && T.warnFrac === 0.25);

/* —— T2：主菜单入口 —— */
(function () {
  AG.Game.game.toMenu();
  var g = AG.Game.game;
  var list = AG.View.buttons(g);
  var timedBtn = null;
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === 'timed') timedBtn = list[i];
  }
  var hitOk = timedBtn && AG.View.buttonAt(g, timedBtn.x + timedBtn.w / 2, timedBtn.y + timedBtn.h / 2)
    && AG.View.buttonAt(g, timedBtn.x + timedBtn.w / 2, timedBtn.y + timedBtn.h / 2).id === 'timed';
  check('T2a 主菜单入口：buttons() 含 id=\'timed\' 且 buttonAt 中心命中同一按钮', hitOk);
  g.buttonClick('timed');
  check('T2b buttonClick(\'timed\') 开局：mode=' + g.mode + ' state=' + g.state,
    g.mode === 'timed' && g.state === 'play');
})();

/* —— T3：?timed=1 直达（重新装载 game.js：boot 读注入的 location.search） —— */
(function () {
  global.location.search = '?timed=1';
  eval(GAME_SRC); /* boot() 随 IIFE 重新执行 */
  global.location.search = '';
  var g = AG.Game.game;
  var ok = g.mode === 'timed' && g.state === 'play';
  check('T3 ?timed=1 直达：boot 后 mode=' + g.mode + ' state=' + g.state, ok);
  if (!ok) AG.Game.startGame('timed');
})();

/* —— T4：计时推进与 HUD 面 —— */
(function () {
  /* T4a 回合开始重置面：开局后立即读（不泵帧）——turnTimer == turnSeconds */
  AG.Game.startGame('timed');
  var gFresh = AG.Game.game;
  var vStart = AG.View.timedHudState(gFresh);
  check('T4a 回合开始计时重置：turnTimer=' + gFresh.turnTimer + ' == turnSeconds='
    + T.turnSeconds + '、HUD visible=' + vStart.visible + ' ratio=' + vStart.ratio,
    gFresh.turnTimer === T.turnSeconds && vStart.visible === true
    && vStart.ratio === 1 && vStart.seconds > 0);

  /* T4b 递减面：泵 0.5s 后精确递减 0.5s，HUD ratio 同步反映 */
  var g = freshTimedGame();
  var t0 = g.turnTimer;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60); /* 泵 0.5s */
  var t1 = g.turnTimer;
  var v1 = AG.View.timedHudState(g);
  check('T4b 计时随泵帧递减：turnTimer ' + t0.toFixed(2) + '→' + t1.toFixed(2)
    + '（精确 -0.5s）、HUD ratio ' + (t0 / T.turnSeconds).toFixed(3) + '→'
    + v1.ratio.toFixed(3) + '（同步反映）',
    t1 < t0 && near(t1, t0 - 0.5, 0.02) && v1.ratio < 1 && near(v1.ratio, t1 / T.turnSeconds, 1e-9));

  /* T4c timeScale 通道耦合面（防回退锚）：回合计时受 juice.timeScale 通道
   * 作用方式固定为「世界逻辑 dt」一种——击杀慢镜头窗口（slowMoLeft>0、
   * timeScale=slowMoScale）内泵 0.5s 真实时间，计时递减量必须 = 0.5×
   * slowMoScale（0.15s，产品 slowMoScale=0.3），≠ rawDt 路径的 0.5s。
   * 经产品主循环 setInterval 回调（capturedTick）→ timeScale → update
   * (raw*scale) → updateTurnTimer(dt) 全链路生效——实现改吃 rawDt 时
   * 本锚变红（对照：无慢镜头时同泵递减 0.5s）。 */
  var gTs = freshTimedGame();
  gTs.turnTimer = 12; /* 远离告急阈值与超时面 */
  gTs.juice.slowMoLeft = 10; /* 长慢镜头窗口：0.5s 泵帧内不耗尽 */
  var ts0 = gTs.turnTimer;
  for (var iTs = 0; iTs < 30; iTs++) capturedTick(1 / 60); /* 泵 0.5s raw */
  var tsDelta = ts0 - gTs.turnTimer;
  var scaledOk = near(tsDelta, 0.5 * 0.3, 0.02) && tsDelta < 0.4;
  /* 对照组：同一局 slowMoLeft 归零（timeScale=1）→ 同泵递减满 0.5s */
  gTs.juice.slowMoLeft = 0;
  var ts1 = gTs.turnTimer;
  for (var iTs2 = 0; iTs2 < 30; iTs2++) capturedTick(1 / 60);
  var deltaCtl = ts1 - gTs.turnTimer;
  check('T4c 计时挂世界逻辑 dt（timeScale 作用方式固定）：慢镜头窗内 0.5s raw 递减 '
    + tsDelta.toFixed(4) + 's（== 0.5×slowMoScale=0.15，≠ rawDt 0.5s）、'
    + '对照组递减 ' + deltaCtl.toFixed(4) + 's（== 0.5s 原速）',
    scaledOk && near(deltaCtl, 0.5, 0.02));
})();

/* —— T5：告急每回合至多一次 —— */
(function () {
  var g = freshTimedGame();
  g.turnTimer = T.turnSeconds * T.warnFrac + 0.05; /* 阈值上方一点 */
  var flips = 0;
  var prev = g.turnWarned;
  for (var i = 0; i < 120; i++) { /* 泵 2s：跨越阈值并持续走低 */
    capturedTick(1 / 60);
    if (!prev && g.turnWarned) flips++;
    prev = g.turnWarned;
    if (g.phase !== 'aim') break; /* 超时发射后停止观测 */
  }
  check('T5 告急反馈每回合至多一次：turnWarned false→true 翻转恰 ' + flips + ' 次'
    + '（阈值 ' + (T.turnSeconds * T.warnFrac).toFixed(2) + 's）、超时前保持 true',
    flips === 1 && (g.phase === 'aim' ? g.turnWarned === true : true));

  /* T5b 第二回合复位面（防回退锚）：「告急每回合至多一次」在第二回合及
   * 以后的行为前提是 beginTurn 每回合复位 turnWarned——首回合告急后走完
   * 回合流转（超时发射 → AI 回合 → 回到玩家第二回合），第二回合开局必须
   * 复位为 false，且再次跨阈时重新翻转恰一次（复位分支被删时
   * turnWarned 带进第二回合，本锚变红）。 */
  var warnEndOfR1 = g.turnWarned;
  g.turnTimer = 0.001; /* < 1 tick：首个泵帧内必超时发射（0.02-1/60≈0.0033 不超时） */
  capturedTick(1 / 60); /* 先走一 tick：超时发射离场（phase→flight），等待循环才有等待面 */
  var guard5 = 0;
  while (guard5++ < 40000 && !(g.turn === 0 && g.phase === 'aim')
    && g.state === 'play') capturedTick(1 / 60); /* AI 回合打完 → P1 第二回合 */
  var r2Begin = g.turn === 0 && g.phase === 'aim' && g.state === 'play';
  var resetOk = r2Begin && g.turnWarned === false;
  var resetRead = g.turnWarned; /* 复位时刻读数（供消息打印，早于翻转观测） */
  /* 第二回合再次跨阈：重新翻转恰一次 */
  var flips2 = 0;
  var prev2 = g.turnWarned;
  g.turnTimer = T.turnSeconds * T.warnFrac + 0.05;
  for (var iT5 = 0; iT5 < 120 && g.phase === 'aim'; iT5++) {
    capturedTick(1 / 60);
    if (!prev2 && g.turnWarned) flips2++;
    prev2 = g.turnWarned;
  }
  check('T5b 告急标记每回合复位：首回合告急（' + warnEndOfR1 + '）→ 第二回合开局 '
    + 'turnWarned=' + resetRead + '（beginTurn 复位为 false）→ 再次跨阈翻转恰 ' + flips2 + ' 次',
    resetOk && flips2 === 1);

  /* T5c/T5d 告急反馈渲染方向面（防回退锚，经 sctx 真实渲染路径捕获）：
   * 记录型 ctx 捕获 drawTimedBar 的真实绘制调用（sceneCtxSlot 换入）——
   *   T5c 变色方向：'#ff5a4a' 填充/描边 shadowColor 只在告急帧（正常帧
   *     accent 底色不变红）；'#ff5a4a' shadowColor 紧随的 shadowBlur
   *     == 10+6×sin(12×time)（time=π/24 时 ==16——辉光脉冲项）；
   *   T5d 宽度脉冲：填充右端点（arcTo x1 读数）告急帧 == 220×ratio×1.06
   *     （pulse 项）vs 正常帧 == 220×ratio——pulse 冻结为 1 时变红。
   * 几何/令牌捕获断言，不依赖像素哈希。 */
  (function () {
    var events = [];
    var recCtx = new Proxy({}, {
      get: function (t, k) {
        if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
          return function () { return { addColorStop: function () {} }; };
        }
        if (k === 'canvas') return { width: 1280, height: 800 };
        return function () { events.push({ t: 'call', n: k, a: Array.prototype.slice.call(arguments) }); };
      },
      set: function (t, k, v) { events.push({ t: 'set', p: k, v: v }); return true; }
    });
    function captureFrame(warn) {
      var g = freshTimedGame();
      g.tanks[1].hp = 9999;
      g.turnTimer = 12;        /* ratio = 12/15 = 0.8（远离告急阈值） */
      g.time = Math.PI / 24;   /* 12×time = π/2：sin=1 → pulse=1.06、shadowBlur=16 */
      g.turnWarned = warn;     /* 告急状态布置（锚侧状态布置惯例，两帧仅此差异） */
      events.length = 0;
      sceneCtxSlot.ctx = recCtx;
      try { AG.View.render(g, ctxStub); } finally { sceneCtxSlot.ctx = null; }
    }
    captureFrame(false);
    var evA = events.slice();
    captureFrame(true);
    var evB = events.slice();
    function hasSet(ev, prop, val) {
      return ev.some(function (e) { return e.t === 'set' && e.p === prop && e.v === val; });
    }
    var normClean = !hasSet(evA, 'fillStyle', '#ff5a4a')
      && !hasSet(evA, 'fillStyle', '#ff9a8a')
      && !hasSet(evA, 'shadowColor', '#ff5a4a');
    var warnFill = hasSet(evB, 'fillStyle', '#ff5a4a');
    var warnText = hasSet(evB, 'fillStyle', '#ff9a8a');
    var warnShadow = hasSet(evB, 'shadowColor', '#ff5a4a');
    var blurVal = null;
    for (var s = 0; s < evB.length; s++) {
      if (evB[s].t === 'set' && evB[s].p === 'shadowColor' && evB[s].v === '#ff5a4a') {
        for (var s2 = s + 1; s2 < Math.min(s + 8, evB.length); s2++) {
          if (evB[s2].t === 'set' && evB[s2].p === 'shadowBlur') { blurVal = evB[s2].v; break; }
        }
        break;
      }
    }
    check('T5c 告急变色方向面：正常帧无 #ff5a4a/#ff9a8a（' + normClean + '）、告急帧填充 #ff5a4a='
      + warnFill + '、文本 #ff9a8a=' + warnText + '、描边 shadowColor #ff5a4a=' + warnShadow
      + '、脉冲 shadowBlur=' + blurVal + '（== 10+6×sin(π/2)=16）',
      normClean && warnFill && warnText && warnShadow
      && blurVal !== null && Math.abs(blurVal - 16) < 1e-6);

    function fillEndX(ev) {
      var best = null;
      for (var i = 0; i < ev.length; i++) {
        var e = ev[i];
        if (e.t === 'call' && e.n === 'arcTo' && e.a.length >= 2
          && Math.abs(e.a[1] - 84) < 0.01 && e.a[0] > 530 && e.a[0] < 750) {
          if (best === null || e.a[0] > best) best = e.a[0];
        }
      }
      return best;
    }
    var xA = fillEndX(evA);
    var xB = fillEndX(evB);
    var pulseOk = xA !== null && xB !== null
      && Math.abs((xA - 530) - 220 * 0.8) < 0.01
      && Math.abs((xB - 530) - 220 * 0.8 * 1.06) < 0.01;
    check('T5d 计时条填充脉冲宽度：正常帧端点 ' + (xA === null ? 'n/a' : (xA - 530).toFixed(2))
      + 'px（==220×0.8）、告急帧端点 ' + (xB === null ? 'n/a' : (xB - 530).toFixed(2))
      + 'px（==220×0.8×1.06 pulse 项）',
      pulseOk);
  })();
})();

/* —— T6：暂停冻结 —— */
(function () {
  var g = freshTimedGame();
  g.turnTimer = 12.34;
  g.togglePause();
  var frozen = g.turnTimer;
  for (var i = 0; i < 60; i++) capturedTick(1 / 60); /* 泵 1s（暂停短路） */
  var stillFrozen = g.turnTimer;
  g.togglePause(); /* 解除 */
  for (var j = 0; j < 30; j++) capturedTick(1 / 60);
  var after = g.turnTimer;
  check('T6 暂停冻结计时：暂停中 ' + frozen + ' → 泵 1s 后 ' + stillFrozen
    + '（逐位不变）；解除后 0.5s → ' + after.toFixed(2) + '（恢复递减）',
    stillFrozen === frozen && after < stillFrozen);
})();

/* —— T7：超时自动发射（确定性规则） —— */
(function () {
  /* T7a 以当前角度/力度发射 */
  var g = freshTimedGame();
  var t0 = g.tanks[0];
  t0.angle = 37; t0.power = 64;
  t0.barrel.angle = 5; t0.barrel.power = 5; /* barrel 与实体值脱钩：超时同步是行为面 */
  g.turnTimer = 0.02;
  for (var i = 0; i < 10 && g.phase === 'aim'; i++) capturedTick(1 / 60);
  var proj = g.projectiles[0];
  var expV = AG.Physics.muzzleVelocity(t0.angle, t0.power, t0.facing, AG.Weapons.get(0).speedMul);
  var autoOk = g.phase === 'flight' && proj
    && near(proj.vx, expV.vx, 1e-6) && near(proj.vy, expV.vy, 1e-6)
    && near(t0.barrel.angle, 37, 1e-9) && near(t0.barrel.power, 64, 1e-9);
  check('T7a 超时自动发射：turnTimer 归零 → 弹丸初速逐位 == muzzleVelocity(37°,64)（当前角度/力度）',
    autoOk);

  /* T7b 当前弹种耗尽 → 回退标准弹（不卡死） */
  var g2 = freshTimedGame();
  var t02 = g2.tanks[0];
  t02.weaponIdx = 1; /* 重锤 */
  t02.ammo['heavy'] = 0;
  t02.angle = 50; t02.power = 60;
  t02.barrel.angle = 50; t02.barrel.power = 60;
  g2.turnTimer = 0.02;
  for (var j = 0; j < 10 && g2.phase === 'aim'; j++) capturedTick(1 / 60);
  var proj2 = g2.projectiles[0];
  var fallbackOk = g2.phase === 'flight' && proj2
    && proj2.weapon.id === 'standard' && t02.weaponIdx === 0;
  check('T7b 超时弹种耗尽回退：heavy 存量 0 → 以标准弹发射（weapon.id='
    + (proj2 ? proj2.weapon.id : 'n/a') + '）、weaponIdx 回退 0',
    fallbackOk);
})();

/* —— T8：超时后回合照常流转 —— */
(function () {
  var g = freshTimedGame();
  g.turnTimer = 0.02;
  for (var i = 0; i < 10 && g.phase === 'aim'; i++) capturedTick(1 / 60);
  var launched = g.phase === 'flight';
  var guard = 0;
  while (guard++ < 20000 && !(g.turn === 1 && g.phase === 'aim')) capturedTick(1 / 60);
  check('T8 超时发射后回合照常流转：turn 0→' + g.turn + '（AI 接手 aim 相位）',
    launched && g.turn === 1 && g.phase === 'aim');
})();

/* —— T9：AI 回合不受超时误伤 —— */
(function () {
  var g = freshTimedGame();
  /* 泵帧进入 AI 回合 */
  var guard = 0;
  while (guard++ < 20000 && !(g.turn === 1 && g.phase === 'aim')) capturedTick(1 / 60);
  var aiTurnOk = g.turn === 1 && g.phase === 'aim';
  var timerZero = g.turnTimer === 0;
  var leaked = false;
  var launched = false;
  var aiFrames = 0;
  for (var i = 0; i < 120; i++) { /* 泵 2s：AI 解算+瞄准+发射全程 */
    capturedTick(1 / 60);
    if (g.turn === 1) { /* 泄漏判据绑定 AI 回合归属——玩家回合重置的
                         * turnTimer=turnSeconds 是规格行为，不计泄漏 */
      aiFrames++;
      if (g.turnTimer !== 0) leaked = true;
    }
    if (g.projectiles.length > 0) launched = true;
    if (g.turn === 0) break; /* AI 回合完成翻回玩家：观测完成。AI 回合总时长
                              * 是随机变量（think/aim 与弹道飞行随 wind、AI
                              * 误差、地形波动——实测分布左尾 ~1% 在 2s 观测
                              * 窗内翻回），观测窗不保证覆盖全程，翻回即收。 */
    if (g.state !== 'play') break;
  }
  check('T9 AI 回合不受超时误伤：AI 回合 turnTimer 恒 0（泄漏=' + leaked + '）、'
    + 'AI 照常解算发射（弹丸出膛=' + launched + '）、观测覆盖 AI 回合 '
    + aiFrames + ' 帧',
    aiTurnOk && timerZero && !leaked && launched && aiFrames > 0);
})();

/* —— T10：缺省模式无计时压力 —— */
(function () {
  var modes = [
    ['pve', function () { AG.Game.startGame(false); }],
    ['demo', function () { AG.Game.startGame(true); }],
    ['two', function () { AG.Game.startGame('two'); }]
  ];
  var allOk = true;
  var detail = [];
  for (var i = 0; i < modes.length; i++) {
    modes[i][1]();
    var g = AG.Game.game;
    for (var k = 0; k < 30; k++) capturedTick(1 / 60);
    g.phase = 'aim';
    var st = AG.View.timedHudState(g);
    if (!(g.turnTimer === 0 && st.visible === false)) {
      allOk = false;
      detail.push(modes[i][0] + ':timer=' + g.turnTimer + ',visible=' + st.visible);
    }
  }
  check('T10 缺省 pve/demo/two 无计时压力：turnTimer===0 且 HUD 不可见（三模式）'
    + (detail.length ? '（违例：' + detail.join(',') + '）' : ''), allOk);
})();

/* —— T11：模式转场走 i1 转场状态机 —— */
(function () {
  AG.Game.startGame('timed');
  var g = AG.Game.game;
  var atStart = g.trans.active && g.trans.kind === 'wipe'; /* 开局立即读（不泵帧） */
  var guard = 0;
  while (guard++ < 200 && g.trans.active) capturedTick(1 / 60);
  check('T11 timed 开局走 i1 转场状态机：开局 wipe 转场在位（active/kind='
    + atStart + '/wipe）、泵帧完成后收束零异常（active=' + g.trans.active + '）',
    atStart && !g.trans.active);
})();

/* —— T12：pve 规则叠加（难度生效） —— */
(function () {
  var g = freshTimedGame();
  g.difficulty = 'elite';
  var d = AG.AI.activeDifficulty(g);
  check('T12 timed 局难度随所选档：difficulty=elite → activeDifficulty=' + d + '（pve 规则叠加）',
    d === 'elite');
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
