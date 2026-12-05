/* 活局模式机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，按 URL 配置重复加载全部产品模块（boot 真实执行），
 * 捕获固定步长时钟手动泵帧，断言：
 *   1) ?wild=1 直达：模式生效接线（mode=wild、事件调度器在位、规则武器入池）；
 *   2) 主菜单入口：menuButtons 含活局按钮、buttonClick('wild') 开活局局；
 *   3) 缺省 pve/two/timed/demo 零扰动：无事件调度、无事件 tick、规则武器不入池、
 *      池盘点逐字不变（count()===8）、activeDifficulty 缺省面不变；
 *   4) wild 局难度继承 pve 规则（玩家所选难度生效）；
 *   4b) HUD 事件提示面锚：render 管线捕获顶栏「活局 · 事件名」绘制、缺省 pve
 *      零提示行（零扰动）、回合横幅「｜ 事件：事件名」并入；
 *   5) 活局 demo 循环（?demo=1&wild=1）：自动循环活局局、[demo]/[wild] 观测面
 *      日志输出、零异常；
 *   6) two 优先于 wild 组合参数（缺省 two 路径零事件）；
 *   7) AI 活局局解算：读事件后世界状态（solve 输出 × 独立真实乘子复跑命中 +
 *      剥离对照可区分——接线锚）、AI 可完成局不卡死、发射弹种与 plan 同步。
 * 用法: node scripts/diag_wild_mode.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var MODULES = ['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js',
  'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js', 'game.js'];

var capturedTick = null;
var consoleLines = [];
var realLog = console.log;
var wildTextCapture = null; /* 非null 时捕获 canvas fillText 的「活局」行（HUD 提示面锚） */
function loadEnv(search) {
  var ctxStub = new Proxy({}, {
    get: function (t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient')
        return function () { return { addColorStop: function () {} }; };
      if (k === 'canvas') return { width: 1280, height: 800 };
      return function () {
        if (k === 'fillText' && wildTextCapture && arguments[0] !== undefined
          && /活局/.test(String(arguments[0]))) {
          wildTextCapture.push(String(arguments[0]));
        }
      };
    },
    set: function () { return true; }
  });
  global.window = global;
  global.location = { search: search || '' };
  global.requestAnimationFrame = function () {};
  global.addEventListener = function () {};
  global.setInterval = function (cb) { capturedTick = cb; return 0; };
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
      return { width: 0, height: 0, getContext: function () { return ctxStub; } };
    }
  };
  MODULES.forEach(function (f) {
    eval(fs.readFileSync(path.join(SRC, f), 'utf8'));
  });
  consoleLines = [];
  console.log = function (msg) { consoleLines.push(String(msg)); realLog(msg); };
  return {
    tick: function (dt) { if (capturedTick) capturedTick(dt); },
    lines: function () { return consoleLines.slice(); },
    capStart: function () { wildTextCapture = []; return wildTextCapture; },
    capStop: function () { wildTextCapture = null; }
  };
}

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}

/* —— 1) ?wild=1 直达接线（boot 真实执行） —— */
var env = loadEnv('?wild=1&wildSeed=4242');
check('?wild=1 直达：boot 自动开局 mode=wild',
  AG.Game.game.mode === 'wild' && AG.Game.game.state === 'play');
check('?wild=1 直达：事件调度器在位且 wildOn 生效',
  !!AG.Game.game.wildSched && AG.Wild.wildOn(AG.Game.game) === true);
check('?wild=1 直达：规则武器入池（双方 ammo map 有 swap/echo）',
  AG.Game.game.tanks[0].ammo['swap'] === 1 && AG.Game.game.tanks[0].ammo['echo'] === 2
  && AG.Game.game.tanks[1].ammo['swap'] === 1 && AG.Game.game.tanks[1].ammo['echo'] === 2);

/* —— 2) 主菜单入口 —— */
env = loadEnv('');
var menuIds = AG.View.buttons(AG.Game.game).map(function (b) { return b.id; });
check('主菜单含活局战场入口（id=wild 在位）', menuIds.indexOf('wild') >= 0);
AG.Game.game.buttonClick('wild');
check('菜单入口点击开局：mode=wild、调度器在位',
  AG.Game.game.mode === 'wild' && !!AG.Game.game.wildSched && AG.Game.game.state === 'play');

/* —— 3) 缺省四模式零扰动 —— */
var defaults = [['pve', ''], ['two', '?two=1'], ['timed', '?timed=1'], ['demo', '?demo=1']];
var zeroPerturb = true;
var zeroDetail = [];
for (var di = 0; di < defaults.length; di++) {
  env = loadEnv(defaults[di][1]);
  if (defaults[di][1] === '') AG.Game.startGame(false); /* pve 缺省无 URL 直达——手动开局 */
  var g = AG.Game.game;
  var pumpEvents = 0;
  for (var s = 0; s < 60 * 20 && g.state !== 'gameover'; s++) {
    capturedTick(1 / 60);
    if (g.wildSched && g.wildSched.log.length > 0) pumpEvents++;
    if (g.wildActive) pumpEvents++;
  }
  var okMode = AG.Wild.wildOn(g) === false
    && g.wildSched === null
    && g.wildActive === null
    && g.tanks[0].ammo['swap'] === undefined
    && g.tanks[0].ammo['echo'] === undefined
    && AG.Weapons.count() === 8
    && pumpEvents === 0;
  zeroDetail.push(defaults[di][0] + (okMode ? '✓' : '✗'));
  if (!okMode) zeroPerturb = false;
}
check('缺省 pve/two/timed/demo 零事件扰动、调度器缺省、规则武器不入池、池盘点 8（'
  + zeroDetail.join(' ') + '）', zeroPerturb);

/* —— 4) wild 局难度继承 pve 规则 —— */
env = loadEnv('?wild=1');
AG.Game.game.difficulty = 'elite';
check('wild 局 activeDifficulty 读取玩家所选难度（elite）',
  AG.AI.activeDifficulty(AG.Game.game) === 'elite');
env = loadEnv('?demo=1&wild=1');
check('活局 demo 恒缺省 veteran（demo 难度面不变）',
  AG.AI.activeDifficulty(AG.Game.game) === 'veteran');

/* —— 4b) HUD 事件提示面锚（C4：顶栏提示 + 回合横幅并入，防回退锚定） ——
 * 渲染接线面：真实 render 管线（drawWorld+drawHud 经 sceneBuf ctx）执行下，
 * 事件生效回合顶栏绘制「活局 · 事件名」（wildOn 门禁 + wildActive 名称并入），
 * 缺省 pve 局零提示行（零扰动）；横幅并入面：事件 tick 当帧 game.banner.text
 * 含「｜ 事件：事件名」。注入向量（提示面条件改 false / 横幅行删除）下必红。 */
env = loadEnv('?demo=1&wild=1&wildSeed=906');
/* 顶层合成 ctx（render 第二参数）：像素世界层管线后 HUD 属界面 pass——
 * 顶栏绘制走主画布通道，捕获同挂 wildTextCapture（fillText「活局」行）。 */
function makeTopCtx() {
  return new Proxy({}, {
    get: function (t, k) {
      if (k === 'createLinearGradient' || k === 'createRadialGradient')
        return function () { return { addColorStop: function () {} }; };
      if (k === 'canvas') return { width: 1280, height: 800 };
      return function () {
        if (k === 'fillText' && wildTextCapture && arguments[0] !== undefined
          && /活局/.test(String(arguments[0]))) {
          wildTextCapture.push(String(arguments[0]));
        }
      };
    },
    set: function () { return true; }
  });
}
var hudGame = AG.Game.game;
var hudRenderOk = true;
var hudLines = [];
try {
  /* 泵帧至事件生效回合（demo 自动推进；seed 906 round 2 风暴） */
  for (var s = 0; s < 60 * 300 && hudGame.state === 'play' && !hudGame.wildActive; s++) {
    capturedTick(1 / 60);
  }
  hudLines = env.capStart();
  AG.View.render(hudGame, makeTopCtx());
  env.capStop();
} catch (e) { env.capStop(); hudRenderOk = false; }
var hudExpect = hudGame && hudGame.wildActive ? '活局 · ' + hudGame.wildActive.name : null;
check('HUD 顶栏事件提示面：render 管线真实执行（零异常=' + hudRenderOk + '）且顶栏绘制「'
  + (hudExpect || 'n/a') + '」（捕获 ' + hudLines.length + ' 行活局提示）',
  hudRenderOk && !!hudExpect && hudLines.indexOf(hudExpect) >= 0);
/* 缺省 pve 局零提示行（缺省路径零扰动） */
env = loadEnv('');
AG.Game.startGame(false);
var pveRenderOk = true;
var pveLines = [];
try {
  pveLines = env.capStart();
  AG.View.render(AG.Game.game, makeTopCtx());
  env.capStop();
} catch (e) { env.capStop(); pveRenderOk = false; }
check('缺省 pve 局 HUD 零活局提示行（零扰动；render 零异常=' + pveRenderOk + '）',
  pveRenderOk && pveLines.length === 0);
/* 横幅并入面：事件 tick 当帧 banner.text 含「｜ 事件：」+ 事件名 */
var bannerOk = false;
var bannerSeen = 0;
(function bannerPump() {
  global.location.search = '?demo=1&wild=1&wildSeed=906';
  for (var attempt = 0; attempt < 6 && !bannerOk; attempt++) {
    AG.Game.game.wildDemo = true;
    AG.Game.startGame(true);
    var gb = AG.Game.game;
    var prevLen = gb.wildSched ? gb.wildSched.log.length : 0;
    for (var s = 0; s < 60 * 600 && gb.state !== 'gameover' && !bannerOk; s++) {
      capturedTick(1 / 60);
      if (gb.wildSched && gb.wildSched.log.length > prevLen) {
        prevLen = gb.wildSched.log.length;
        bannerSeen++;
        var lastEv = gb.wildSched.log[gb.wildSched.log.length - 1];
        if (gb.banner && gb.banner.text.indexOf('｜ 事件：' + lastEv.name) >= 0) {
          bannerOk = true;
        }
      }
    }
  }
})();
check('HUD 回合横幅事件并入面：事件 tick 当帧 banner.text 含「｜ 事件：事件名」（观测 '
  + bannerSeen + ' 次事件 tick）', bannerSeen >= 1 && bannerOk);

/* —— 5) 活局 demo 循环（?demo=1&wild=1） —— */
env = loadEnv('?demo=1&wild=1&wildSeed=999');
var gd = AG.Game.game;
var cycleOk = gd.demo === true && AG.Wild.wildOn(gd) === true && !!gd.wildSched;
/* 泵帧至第一局结束 + 4s 自动重开 */
var restarts = 0;
var prevState = 'play';
var maxTicks = 60 * 600;
for (var s2 = 0; s2 < maxTicks && restarts < 2; s2++) {
  capturedTick(1 / 60);
  if (prevState !== 'play' && gd.state === 'play' && gd.round === 1) restarts++;
  if (gd.state === 'gameover' && prevState === 'gameover') { /* gameover 保持期 */ }
  prevState = gd.state;
}
var lines = env.lines();
var demoLines = lines.filter(function (l) { return /^\[demo\]/.test(l); }).length;
var wildLines = lines.filter(function (l) { return /^\[wild\]/.test(l); }).length;
check('活局 demo：wildDemo 生效且自动循环重开（观测 ' + restarts + ' 次重开）',
  cycleOk && restarts >= 1 && AG.Wild.wildOn(gd) === true && gd.demo === true);
check('活局 demo 观测面：[demo] 行 ' + demoLines + ' 条、[wild] 事件行 ' + wildLines + ' 条（≥1）',
  demoLines >= 2 && wildLines >= 1);
/* 回菜单退出活局循环 */
gd.toMenu();
check('回菜单退出活局循环（wildDemo 清除、调度器清空）',
  AG.Game.game.wildDemo === false && AG.Game.game.wildSched === null
  && AG.Wild.wildOn(AG.Game.game) === false);

/* —— 6) two 优先于 wild 组合参数 —— */
env = loadEnv('?wild=1&two=1');
var gt = AG.Game.game;
check('?wild=1&two=1 → two（缺省 two 路径零事件、规则武器不入池）',
  gt.mode === 'two' && AG.Wild.wildOn(gt) === false && gt.wildSched === null
  && gt.tanks[0].ammo['swap'] === undefined);

/* —— 7) AI 活局局解算（事件后世界状态同源 + 完成局不卡死 + plan 同步） —— */
env = loadEnv('?demo=1&wild=1&wildSeed=555');
var ga = AG.Game.game;
for (var i = 0; i < 30; i++) capturedTick(1 / 60);
var fires = [];
var prevFlying = 0;
var aiStuck = false;
var syncOk = true;
for (var s3 = 0; s3 < 60 * 600 && fires.length < 10; s3++) {
  capturedTick(1 / 60);
  var flying = ga.projectiles.length;
  if (flying > 0 && prevFlying === 0) {
    var shooter = ga.tanks[ga.turn];
    var plan = ga.aiPlan;
    var planW = plan ? plan.weaponIdx : null;
    /* 规则武器回合不产生常规解算弹（swap 无弹丸/echo 发标准弹）——
     * 普通弹种发射面仍严格 plan 同步 */
    var lastP = ga.projectiles[ga.projectiles.length - 1];
    if (planW !== null && planW < 8 && lastP && lastP.weapon.id !== 'standard') {
      if (shooter.weaponIdx !== planW) syncOk = false;
      if (AG.Weapons.entryAt(planW).id !== lastP.weapon.id) syncOk = false;
    }
    fires.push({ plan: planW, id: lastP ? lastP.weapon.id : null });
  }
  prevFlying = flying;
}
var firedNormal = fires.some(function (f) { return f.plan !== null && f.plan < 8; });
check('AI 活局局：观察到 ' + fires.length + ' 次发射、普通弹种发射与 plan 弹种同步（同源解算）',
  fires.length >= 8 && firedNormal && syncOk);
/* —— 7b) AI solve 接线锚（黑盒判别面：solve 输出 × 独立真实物理复跑） ——
 * 受控活局场景（风暴/低重力窗生效）调 AG.AI.solve，其输出的角度/力度经
 * 独立 simulate（读 AG.Wild.windMulOf/gravityMulOf 真实乘子）复跑必须复现
 * 同一命中点且命中敌方；剥离乘子的对照弹道必须显著偏移——证明锚有判别力：
 * solve 硬编码 wildMul=1/gravMul=1（解算与实弹物理分叉）的注入向量下本锚必红。
 * 函数级共用断言保留（缺省局查询面恒 1——缺省路径零扰动面）。 */
function mkFlatScene() {
  var hs = [];
  for (var i = 0; i < 1481; i++) hs.push(560);
  var terrain = {
    width: 1280, margin: 100, maxDepth: 760, heights: hs, cache: null,
    groundY: function (px) {
      if (px < -100 || px > 1380) return null;
      return this.heights[Math.max(0, Math.min(this.heights.length - 1, Math.round(px) + 100))];
    }
  };
  var self = { idx: 0, x: 300, y: 560, facing: 1, angle: 45, power: 60, dead: false, hp: 100 };
  var enemy = { idx: 1, x: 900, y: 560, facing: -1, angle: 45, power: 60, dead: false, hp: 100 };
  return { terrain: terrain, tanks: [self, enemy] };
}
function solveWiring(scene, wildActive, wind) {
  var gs = {
    mode: 'wild', wildActive: wildActive, wildDemo: false,
    terrain: scene.terrain, tanks: scene.tanks, wind: wind
  };
  var wpn = AG.Weapons.get(0);
  var sol = AG.AI.solve(gs, scene.tanks[0], scene.tanks[1], wpn, wind);
  if (!sol || !sol.hit) return { sol: sol, gs: gs, wpn: wpn };
  var m = AG.AI.muzzlePos(scene.tanks[0]);
  var enemy = scene.tanks[1];
  function rerun(windMul, gravMul) {
    return AG.Physics.simulate({
      x: m.x, y: m.y, angle: sol.angle, power: sol.power, facing: scene.tanks[0].facing,
      speedMul: wpn.speedMul, windMul: windMul, wind: wind,
      gravity: gravMul === undefined ? undefined : gravMul,
      terrain: scene.terrain, tanks: scene.tanks, ownerIdx: 0,
      hitRadius: AG.Physics.tankHitRadius(wpn)
    });
  }
  var withMul = rerun(wpn.windMul * AG.Wild.windMulOf(gs),
    AG.Physics.G * AG.Wild.gravityMulOf(gs));
  var stripped = rerun(wpn.windMul, undefined); /* 剥离事件乘子（缺省重力/风力面） */
  return {
    sol: sol, gs: gs, wpn: wpn, withMul: withMul, stripped: stripped, enemy: enemy
  };
}
/* 风暴面：mul=2.4（定义包络上限）、wind=6（有效风 14.4）、远距目标——
 * 长飞行时间弹道使乘子通道的落点偏移远超命中半径（剥离对照可区分） */
var stormScene = mkFlatScene();
stormScene.tanks[0].x = 150; stormScene.tanks[1].x = 1150;
var stormWiring = solveWiring(stormScene, {
  id: 'storm', name: '风暴锁向', group: 'meteo', params: { mul: 2.4 }, round: 2
}, 6);
var stormRerunHit = stormWiring && stormWiring.withMul && stormWiring.withMul.hit;
var stormRerunDist = stormRerunHit
  ? AG.Util.dist(stormWiring.withMul.hit.x, stormWiring.withMul.hit.y,
    stormWiring.enemy.x, stormWiring.enemy.y - 10) : Infinity;
var stormRerunSame = stormRerunHit && stormWiring.sol.hit
  && Math.abs(stormWiring.withMul.hit.x - stormWiring.sol.hit.x) < 1e-6;
var stormStripDist = stormWiring && stormWiring.stripped && stormWiring.stripped.hit
  ? AG.Util.dist(stormWiring.stripped.hit.x, stormWiring.stripped.hit.y,
    stormWiring.enemy.x, stormWiring.enemy.y - 10) : Infinity;
check('AI solve 接线·风暴：solve 输出经真实乘子（windMulOf='
  + (stormWiring && stormWiring.gs ? AG.Wild.windMulOf(stormWiring.gs) : 'n/a')
  + '）复跑命中敌方（dist=' + (stormRerunDist === Infinity ? 'n/a' : stormRerunDist.toFixed(1))
  + ' ≤45）且与 solve 内部命中点逐位一致；剥离乘子对照显著偏移（dist='
  + (stormStripDist === Infinity ? 'n/a' : stormStripDist.toFixed(1)) + ' >60）',
  !!stormRerunHit && stormRerunDist <= 45 && stormRerunSame && stormStripDist > 60);
/* 低重力窗面：mul=0.45——solve 按缩放后重力解算（弹道曲率变形）才命中 */
var gravScene = mkFlatScene();
gravScene.tanks[0].x = 260; gravScene.tanks[1].x = 1020;
var gravWiring = solveWiring(gravScene, {
  id: 'lowgrav', name: '低重力窗', group: 'gravity', params: { mul: 0.45 }, round: 2
}, 0);
var gravRerunHit = gravWiring && gravWiring.withMul && gravWiring.withMul.hit;
var gravRerunDist = gravRerunHit
  ? AG.Util.dist(gravWiring.withMul.hit.x, gravWiring.withMul.hit.y,
    gravWiring.enemy.x, gravWiring.enemy.y - 10) : Infinity;
var gravRerunSame = gravRerunHit && gravWiring.sol.hit
  && Math.abs(gravWiring.withMul.hit.x - gravWiring.sol.hit.x) < 1e-6;
var gravStripDist = gravWiring && gravWiring.stripped && gravWiring.stripped.hit
  ? AG.Util.dist(gravWiring.stripped.hit.x, gravWiring.stripped.hit.y,
    gravWiring.enemy.x, gravWiring.enemy.y - 10) : Infinity;
check('AI solve 接线·低重力窗：solve 输出经真实乘子（gravityMulOf='
  + (gravWiring && gravWiring.gs ? AG.Wild.gravityMulOf(gravWiring.gs) : 'n/a')
  + '）复跑命中敌方（dist=' + (gravRerunDist === Infinity ? 'n/a' : gravRerunDist.toFixed(1))
  + ' ≤45）且与 solve 内部命中点逐位一致；剥离乘子对照显著偏移（dist='
  + (gravStripDist === Infinity ? 'n/a' : gravStripDist.toFixed(1)) + ' >60）',
  !!gravRerunHit && gravRerunDist <= 45 && gravRerunSame && gravStripDist > 60);
check('AI 活局局：解算查询面缺省恒 1（缺省路径零扰动）',
  AG.Wild.windMulOf({ mode: 'pve' }) === 1
  && AG.Wild.gravityMulOf({ mode: 'pve' }) === 1
  && AG.Wild.gravityMulOf({ mode: 'wild', wildActive: null }) === 1);
/* AI 完成整局不卡死 */
var gameDone = false;
for (var s4 = 0; s4 < 60 * 900 && !gameDone; s4++) {
  capturedTick(1 / 60);
  if (ga.state === 'gameover') gameDone = true;
}
check('AI 活局局完成整局不卡死（state=gameover 到达）', gameDone);

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
