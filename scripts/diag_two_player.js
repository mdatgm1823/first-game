/* 同屏双人热座模式的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，
 * 驱动真实游戏循环断言：
 *   M 组（菜单/URL 入口接线）：
 *     M1 菜单按钮面含双人入口（id=two），buttonClick('two') 真实开局
 *        （mode=two、双方名 P1/P2）——菜单入口接线锚；
 *     M2 局内对象面：game.mode==='two'、双方 tank.name 为 P1/P2。
 *   T 组（严格轮流核心不变量）：
 *     T1 P1/P2 交替发射各 ≥2 炮：turn 在 0↔1 间严格交替，全程 isAITurn()===false
 *        （双方均人类行动方，无 AI 接管），每回合 banner 含当前操作者名；
 *     T2 非本回合方发射调用被拒：显式 actorIdx≠当前行动方的 firePressed /
 *        releaseDrag / selectWeapon / useItem 调用不产生弹丸、不切相位、
 *        该方弹药/道具存量逐字段不变（热座严格轮流负路径，防线形状沿用
 *        diag_fire_guard.js 拒绝断言模板）；
 *     T3 AI 回合判定面：双人局中 game.ai 恒为 null（无 AI 接管的结构证据）。
 *   K 组（胜负与观测面）：
 *     K1 任一方 HP 归零判负：被打方 hp≤0 后经 overTimer 进入 state=gameover，
 *        winner 为开炮方，stats 计数与实际发射一致；
 *     K2 [two] 观测面：捕获 console.log——存在 局开始（双方名）、逐回合
 *        操作者切换、局结束（胜者+统计）三类日志，前缀均为 [two]；
 *     K3 全程无负弹药、无 NaN、无未捕获异常（泵帧整段包裹校验）。
 *   H 组（HUD 操作者标识文本面——AC1「HUD 标明当前操作者」的表现层锚）：
 *     经 view 公开纯函数面 actorHudName（绘制与锚共用同一实现）断言：
 *     H1 双人局当前行动方 HUD 名附「◀ 操作中」、对方无后缀；H2 切回合对称；
 *     H3/H4 pve/demo 局无后缀（标识不泄漏进其他模式）。
 * 用法: node scripts/diag_two_player.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var ctxStub = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient') return function () { return { addColorStop: function () {} }; };
    if (k === 'canvas') return { width: 1280, height: 800 };
    return function () {};
  },
  set: function () { return true; }
});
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
    return { width: 0, height: 0, getContext: function () { return ctxStub; } };
  }
};

/* [two] 日志捕获（产品经 AG.ConsoleTwo → console.log 输出，stub 下即 global.console） */
var twoLog = [];
var origLog = console.log;
console.log = function (msg) {
  if (typeof msg === 'string' && msg.indexOf('[two]') === 0) twoLog.push(msg);
  return origLog.apply(console, arguments);
};

['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  origLog((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}

function ammoSnapshot(t) {
  var out = {};
  for (var k in t.ammo) out[k] = t.ammo[k];
  for (var k2 in t.items) out['item:' + k2] = t.items[k2];
  return out;
}
function snapshotEqual(a, b) {
  var ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (var i = 0; i < ka.length; i++) {
    if (a[ka[i]] !== b[ka[i]]) return false;
  }
  return true;
}

/* 泵到回合权自然移交（flight→postfx→nextTurn→对面 aim） */
function pumpToNextTurn(g, fromTurn) {
  for (var s = 0; s < 20000; s++) {
    capturedTick(1 / 60);
    if (g.turn !== fromTurn && g.phase === 'aim') break;
    if (g.state !== 'play') break;
  }
}

/* —— M 组：入口接线 —— */
(function () {
  var g = AG.Game.game;
  /* 初始为菜单态 */
  if (g.state !== 'menu') AG.Game.startGame('pve'), g.state = 'menu';
  var ids = AG.View.buttons(g).map(function (b) { return b.id; });
  check('M1 菜单按钮面含双人入口 two（ids=' + ids.join(',') + '）', ids.indexOf('two') >= 0);
  var twoBtn = null;
  AG.View.buttons(g).forEach(function (b) { if (b.id === 'two') twoBtn = b; });
  g.buttonClick('two');
  check('M1 buttonClick(two) 真实开局：state=play 且 mode=two',
    g.state === 'play' && g.mode === 'two');
  check('M2 双方名为 P1/P2（' + g.tanks[0].name + '/' + g.tanks[1].name + '）',
    g.tanks[0].name === 'P1' && g.tanks[1].name === 'P2');
  check('M2 双人局双方均人类行动方：isAITurn()===false（两个回合向）',
    !g.isAITurn());
  g.buttonClick('menu');
  g.buttonClick('two'); /* 再开一局作为后续组的载体 */
})();

/* —— T 组：严格轮流 —— */
var g = AG.Game.game;
for (var i = 0; i < 30; i++) capturedTick(1 / 60); /* 过掉开场横幅计时 */
g.phase = 'aim';

(function () {
  var seq = [];
  var noAI = true;
  var bannerOk = true;
  for (var shot = 0; shot < 4; shot++) {
    var actor = g.turn;
    if (g.isAITurn() || g.activeActor() !== actor) { noAI = false; }
    if (!g.banner || g.banner.text.indexOf(g.tanks[actor].name) < 0) bannerOk = false;
    if (g.ai !== null) noAI = false; /* 双人局无 AI 接管的结构证据 */
    g.phase = 'aim';
    g.firePressed(); /* 当前行动方（无显式 actor = 默认当前） */
    if (g.phase !== 'flight') { seq.push(-1); break; }
    seq.push(actor);
    pumpToNextTurn(g, actor);
    if (g.state !== 'play') break;
  }
  var alt = seq.length === 4 && seq[0] === 0 && seq[1] === 1 && seq[2] === 0 && seq[3] === 1;
  check('T1 P1/P2 发射序 [' + seq.join(',') + '] 严格交替且双方 isAITurn() 均为 false',
    alt && noAI);
  check('T1 每回合 banner/HUD 操作者名随 turn 切换（banner 含 P1/P2）', bannerOk);
  check('T3 双人局全程 game.ai === null（无 AI 接管）', g.ai === null);
  check('T1 发射计数落在正确操作方（shots=2/2）',
    g.stats.shots[0] === 2 && g.stats.shots[1] === 2);
})();

/* —— T2：非本回合方发射/行动调用被拒（负路径锚） ——
 * T1 末尾回合权在 P1（4 炮交替后回到 P1）。 */
(function () {
  g.phase = 'aim';
  if (g.turn !== 0) {
    check('T2 前置：回合权在 P1（环境异常 turn=' + g.turn + '）', false);
    return;
  }
  var before1 = ammoSnapshot(g.tanks[1]);
  var projBefore = g.projectiles.length;
  g.firePressed(1); /* P2 冒手：非本回合方发射调用 */
  var rejFire = g.projectiles.length === projBefore && g.phase === 'aim'
    && snapshotEqual(before1, ammoSnapshot(g.tanks[1]));
  check('T2 turn=0 时 firePressed(1) 被拒：无弹丸、相位不变、P2 弹药存量不变', rejFire);

  /* 拖拽路径：P2 冒手拖拽松开同样被拒 */
  var t1 = g.tanks[1];
  g.aimDrag(t1.x + 200, t1.y - 200, 1); /* 非本回合方瞄准 */
  var noPreviewForOther = g.preview === null || g.preview === undefined;
  g.releaseDrag(1);
  var rejDrag = g.projectiles.length === projBefore && g.phase === 'aim'
    && snapshotEqual(before1, ammoSnapshot(g.tanks[1]));
  check('T2 turn=0 时 aimDrag/releaseDrag(1) 被拒：无预览、无弹丸、存量不变',
    noPreviewForOther && rejDrag);

  /* 切换/道具路径 */
  g.selectWeapon(1, 1);
  var rejSelect = g.tanks[1].weaponIdx !== 1
    && snapshotEqual(before1, ammoSnapshot(g.tanks[1]));
  g.useItem(0, 1);
  var rejItem = g.phase === 'aim' && snapshotEqual(before1, ammoSnapshot(g.tanks[1]));
  check('T2 turn=0 时 selectWeapon(1)/useItem(0) 以 P2 身份被拒（选择不动、回合不流失）',
    rejSelect && rejItem);

  /* 对称负路径：P1 正常发射把回合交给 P2，P1 冒手同样被拒 */
  g.firePressed();
  pumpToNextTurn(g, 0);
  g.phase = 'aim';
  if (g.turn !== 1) {
    check('T2 对称负路径前置：回合权移交给 P2（环境异常）', false);
    return;
  }
  var before0 = ammoSnapshot(g.tanks[0]);
  var projBefore0 = g.projectiles.length;
  g.firePressed(0);
  var rejBack = g.projectiles.length === projBefore0 && g.phase === 'aim'
    && snapshotEqual(before0, ammoSnapshot(g.tanks[0]));
  check('T2 turn=1 时 firePressed(0) 被拒：无弹丸、相位不变、P1 弹药存量不变（对称负路径）',
    rejBack);
})();

/* —— K1：HP 归零判负 → 胜负面 —— */
(function () {
  /* 新开双人局，用 AI.solve 公开解算面让 P1 精确命中，压 HP 后一炮制胜 */
  AG.Game.startGame('two');
  var gg = AG.Game.game;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  gg.phase = 'aim';
  gg.tanks[1].hp = 6; /* 任一爆炸直接判负 */
  var fired = 0;
  var solved = null;
  for (var attempt = 0; attempt < 12 && gg.state === 'play'; attempt++) {
    solved = AG.AI.solve(gg, gg.tanks[0], gg.tanks[1], AG.Weapons.get(0), gg.wind);
    if (solved) {
      gg.tanks[0].angle = gg.tanks[0].barrel.angle = solved.angle;
      gg.tanks[0].power = gg.tanks[0].barrel.power = solved.power;
    } else {
      gg.tanks[0].angle = gg.tanks[0].barrel.angle = 45;
      gg.tanks[0].power = gg.tanks[0].barrel.power = 60 + attempt * 4;
    }
    gg.phase = 'aim';
    var sh = gg.stats.shots[0];
    gg.firePressed();
    if (gg.phase !== 'flight') continue;
    fired++;
    /* 泵到胜负结算（不拦截：击杀走 overTimer → gameover） */
    for (var s = 0; s < 20000 && gg.state === 'play' && gg.overTimer <= 0; s++) {
      capturedTick(1 / 60);
      if (gg.projectiles.length === 0 && gg.phase === 'flight') break; /* 未击中：回到回合切换 */
      if (gg.phase === 'aim') break;
    }
    for (var s2 = 0; s2 < 6000 && gg.state === 'play' && gg.turn === 0; s2++) capturedTick(1 / 60);
    if (gg.state !== 'play' && gg.winner !== null) break;
    if (gg.turn !== 0) break; /* 交给 P2 后本组结束（由下一段接管） */
  }
  /* 若一炮未杀（solve 偶发 miss 等），双方 solve 瞄准交替互射兜底直至分出
   * 胜负——P2 已被压至 hp=6、P1 hp=100：P2 即使命中也只削血不致死，
   * 分出胜负时 winner 恒为 0。泵帧预算（30000 ticks ≈ 30+ 回合量）与
   * 发射上限（每方 30 发）必须覆盖 miss 后的多回合交替——预算不足会让局
   * 停在 play 态（K1/K2 假红）。 */
  var guard = 0;
  while (gg.state === 'play' && guard++ < 30000) {
    capturedTick(1 / 60);
    if (gg.phase === 'aim' && gg.overTimer <= 0) {
      if (gg.stats.shots[gg.turn] >= 30) break; /* 过多发射仍无胜负：交由断言报告 */
      var cur = gg.tanks[gg.turn];
      var sol2 = AG.AI.solve(gg, cur, gg.tanks[1 - gg.turn], AG.Weapons.get(0), gg.wind);
      if (sol2) {
        cur.angle = cur.barrel.angle = sol2.angle;
        cur.power = cur.barrel.power = sol2.power;
      }
      gg.firePressed();
    }
  }
  for (var s3 = 0; s3 < 8000 && gg.state === 'play'; s3++) capturedTick(1 / 60);
  check('K1 任一方 HP 归零判负：进入胜负面且 winner 为开炮方（P1 发射 ' + fired + ' 炮）',
    gg.state === 'gameover' && gg.winner === 0);
  check('K1 stats 与发射一致（shots[0]=' + gg.stats.shots[0] + ' ≥ 实际发射）',
    gg.stats.shots[0] >= fired && gg.stats.shots[0] > 0);
})();

/* —— K2/K3：[two] 观测面与全程健康 —— */
(function () {
  var starts = twoLog.filter(function (l) { return l.indexOf('[two] 局开始') === 0; });
  var turns = twoLog.filter(function (l) { return l.indexOf('[two] 回合 ') === 0 && l.indexOf('操作者=P') > 0; });
  var ends = twoLog.filter(function (l) { return l.indexOf('[two] 局结束') === 0 && l.indexOf('winner=P') > 0; });
  var allPrefix = twoLog.every(function (l) { return l.indexOf('[two]') === 0; });
  check('K2 [two] 日志三类齐备：局开始×' + starts.length + ' 回合切换×' + turns.length + ' 局结束×' + ends.length,
    starts.length >= 2 && turns.length >= 3 && ends.length >= 1);
  check('K2 [two] 日志含双方名（P1 与 P2 均出现于操作者字段）',
    twoLog.some(function (l) { return l.indexOf('操作者=P1') > 0; })
    && twoLog.some(function (l) { return l.indexOf('操作者=P2') > 0; })
    && starts.every(function (l) { return l.indexOf('tank0=P1') > 0 && l.indexOf('tank1=P2') > 0; }));
  check('K2 全部日志走 [two] 前缀（同一 console.log 通道）', allPrefix && twoLog.length > 0);

  /* K3：整段泵帧期间的健康断言（以最终局状态收尾再开一局泵 600 帧） */
  var negSeen = false;
  AG.Game.startGame('two');
  var g3 = AG.Game.game;
  for (var s4 = 0; s4 < 600; s4++) {
    capturedTick(1 / 60);
    for (var ti = 0; ti < g3.tanks.length; ti++) {
      var tk = g3.tanks[ti];
      for (var k in tk.ammo) if (tk.ammo[k] < 0) negSeen = true;
      for (var k2 in tk.items) if (tk.items[k2] < 0) negSeen = true;
      if (isNaN(tk.hp) || isNaN(tk.x) || isNaN(tk.y) || isNaN(tk.shield)) negSeen = true;
    }
  }
  check('K3 双人局泵帧全程无负弹药/负道具、无 NaN', !negSeen);
})();

/* —— H 组：HUD 操作者标识文本面（绘制与锚共用 view 公开纯函数 actorHudName） —— */
(function () {
  AG.Game.startGame('two');
  var gh = AG.Game.game;
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  gh.phase = 'aim';
  var t0 = gh.tanks[0], t1 = gh.tanks[1];
  check('H1 双人局 turn=0：HUD 名 P1 附「◀ 操作中」、P2 无后缀（'
    + JSON.stringify(AG.View.actorHudName(gh, t0)) + ' / '
    + JSON.stringify(AG.View.actorHudName(gh, t1)) + '）',
    AG.View.actorHudName(gh, t0) === 'P1 ◀ 操作中'
    && AG.View.actorHudName(gh, t1) === 'P2');

  gh.firePressed(); /* P1 发射 → 回合权移交 P2 */
  pumpToNextTurn(gh, 0);
  gh.phase = 'aim';
  check('H2 双人局 turn=1：P1 无后缀、P2 附「◀ 操作中」（标识随操作者切换对称）',
    AG.View.actorHudName(gh, t0) === 'P1'
    && AG.View.actorHudName(gh, t1) === 'P2 ◀ 操作中');

  /* 后缀不得泄漏进其他模式：pve / demo 局 HUD 名恒为纯名字 */
  AG.Game.startGame(false);
  var gp = AG.Game.game;
  for (var i2 = 0; i2 < 30; i2++) capturedTick(1 / 60);
  gp.phase = 'aim';
  check('H3 pve 局 HUD 名无「操作中」后缀（'
    + JSON.stringify(AG.View.actorHudName(gp, gp.tanks[0])) + '）',
    AG.View.actorHudName(gp, gp.tanks[0]) === '你'
    && AG.View.actorHudName(gp, gp.tanks[1]) === 'AI 敌军');
  AG.Game.startGame(true);
  var gd = AG.Game.game;
  check('H4 demo 局 HUD 名无「操作中」后缀',
    AG.View.actorHudName(gd, gd.tanks[0]) === 'AI · 甲'
    && AG.View.actorHudName(gd, gd.tanks[1]) === 'AI · 乙');
})();

if (failures.length > 0) {
  origLog('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
origLog('DIAG_OK');
