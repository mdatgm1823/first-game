/* 键盘面接线的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获 window keydown 监听器
 * （产品 Input 层注册的真实 handler，非直调 game 函数面），以合成键盘
 * 事件逐键驱动并断言行为效果——键位接线（input.js 的 key 分支 → game
 * 公开动作）被移除/改坏时本锚变红：
 *   K1 菜单态回车/空格开局（→ game.startGame(false)，input.js 菜单分支）；
 *   K2 对局键位 '4'/'5' 切散射/钻地弹种（selectWeapon 3/4 接线）；
 *   K3 对局键位 'q'/'e' 使用修复包/护盾（useItem 0/1 接线，消耗本回合）；
 *   K4 对局键位 'r' 重开一局（game.startGame(game.mode) 接线）；
 *   K6 既有键位接线（'1'/'2'/'3' 弹种 / 'm' 静音 / 'h' 帮助 / Escape 双分支
 *      ——帮助在位关闭、帮助关闭回菜单）：既有交付面的键级驱动锚，
 *      同 C2 判例家族的接线面断裂（分支被删/调用目标改坏）在此变红；
 *   K7 i2 机制弹种键位（'6'/'7'/'8' → selectWeapon 5/6/7：反弹/重力异常/
 *      工程弹）：三新弹种的键位接线断言——分支被删（改坏）时玩家键盘
 *      无法切换机制弹而全部行为锚沉默，在此变红；
 *   K5 胜负面空格再来一局：泵帧跑完整局自然进入 gameover 后按键，
 *      局以同模式重开（gameover 分支接线）。
 * 用法: node scripts/diag_input_keys.js */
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
var keydownHandlers = [];
global.window = global;
global.location = { search: '' };
global.requestAnimationFrame = function () {};
global.setInterval = function (cb) { capturedTick = cb; return 0; };
global.addEventListener = function (type, fn) {
  if (type === 'keydown') keydownHandlers.push(fn);
};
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

['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js', 'game.js']
  .forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}

/* 合成键盘事件：经产品 Input 层注册的全部 keydown 监听器分发
 * （gesture 监听器只做 Audio.ensure 幂等无害；主监听器执行键位分支）。
 * handler 内部异常计入失败（键位接线断裂呈统一 FAIL 形态而非锚崩溃）。 */
function pressKey(key) {
  var ev = { key: key, preventDefault: function () {} };
  if (keydownHandlers.length === 0) {
    failures.push('keydown 监听器未捕获（Input.init 接线断裂）');
    console.log('FAIL keydown 监听器未捕获');
    return;
  }
  for (var i = 0; i < keydownHandlers.length; i++) {
    try {
      keydownHandlers[i](ev);
    } catch (err) {
      failures.push('键 ' + JSON.stringify(key) + ' handler 抛异常: ' + err.message);
      console.log('FAIL 键 ' + JSON.stringify(key) + ' handler 抛异常: ' + err.message);
    }
  }
}

/* 泵帧直到回合权回到 P1（pve：AI 回合打完 → postfx → nextTurn → P1 aim） */
function pumpBackToP1(g) {
  for (var s = 0; s < 20000; s++) {
    capturedTick(1 / 60);
    if (g.state !== 'play') break;
    if (g.turn === 0 && g.phase === 'aim') break;
  }
}

/* —— K1：菜单态回车开局 —— */
(function () {
  var g = AG.Game.game;
  if (g.state !== 'menu') { AG.Game.toMenu(); }
  check('K1 前置：初始菜单态', g.state === 'menu');
  pressKey('Enter');
  check('K1 菜单态按回车：game.startGame(false) 开局（state=play mode=pve）',
    g.state === 'play' && g.mode === 'pve');
})();

/* —— K2/K3：对局弹种/道具键位 —— */
(function () {
  var g = AG.Game.game;
  if (g.state !== 'play' || g.tanks.length < 2) {
    check('K2 前置：对局在局（K1 开局失败即在此报告）', false);
    check('K3 前置：对局在局', false);
    check('K4 前置：对局在局', false);
    return;
  }
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  g.phase = 'aim';
  g.tanks[0].weaponIdx = 0;
  pressKey('4');
  var k4 = g.tanks[0].weaponIdx === 3;
  pressKey('5');
  var k5 = g.tanks[0].weaponIdx === 4;
  check('K2 对局按 4/5：weaponIdx 0→3→4（散射/钻地弹种键位接线）', k4 && k5);

  var repairBefore = g.tanks[0].items.repair;
  /* 防误杀：q/e 各消耗一个回合（→ AI 回合），顶住 P1 HP 避免 AI 偶发
   * 击杀 P1 使对局提前进 gameover（gameover 态 'r' 键无效 → K4 假红；
   * 稳定性连跑实证 1/20）——顶 HP 是锚侧既有防误杀模板（diag_weapons_pool
   * 排水循环同款），不改产品行为。 */
  g.tanks[0].hp = 9999;
  pressKey('q');
  var kq = g.tanks[0].items.repair === repairBefore - 1 && g.phase === 'postfx';
  check('K3 对局按 q：修复包 ' + repairBefore + '→' + g.tanks[0].items.repair
    + ' 且消耗本回合（phase=postfx）', kq);

  pumpBackToP1(g);
  g.phase = 'aim';
  g.tanks[0].hp = 9999; /* 第二个道具回合（e）前同样防 AI 误杀 */
  var shieldBefore = g.tanks[0].items.shield;
  pressKey('e');
  var ke = g.tanks[0].items.shield === shieldBefore - 1
    && g.tanks[0].shield === 1 /* 存量扣减且护盾充能生效 */
    && g.phase === 'postfx';
  check('K3 对局按 e：护盾存量 ' + shieldBefore + '→' + g.tanks[0].items.shield
    + '、充能 ' + g.tanks[0].shield + ' 且消耗本回合（phase=postfx）', ke);

  /* —— K4：对局中 R 重开 —— */
  pumpBackToP1(g);
  g.phase = 'aim';
  g.tanks[0].angle = 13; /* 破坏性标记：重开应复位为新局初值 */
  g.tanks[0].weaponIdx = 4;
  pressKey('r');
  check('K4 对局按 R：重开一局（角度复位 45、弹种复位标准、round=1、state=play）',
    g.tanks[0].angle === 45 && g.tanks[0].weaponIdx === 0
    && g.round === 1 && g.state === 'play');
})();

/* —— K6：既有键位接线（全部经键驱动：先按 5 持钻地弹再逐键切回，
 * 全程零内部状态写入——selectWeapon 的存量门禁在满存量下放行） —— */
(function () {
  var g = AG.Game.game;
  if (g.state !== 'play' || g.tanks.length < 2) {
    check('K6 前置：对局在局（K4 重开失败即在此报告）', false);
    return;
  }
  pumpBackToP1(g);
  g.phase = 'aim';
  /* '1'/'2'/'3' → selectWeapon 0/1/2（标准/重锤/集束，input.js 既有三行） */
  pressKey('5'); /* 先持钻地弹（weaponIdx=4），后续逐键切回可判别每次切换 */
  var w0 = g.tanks[0].weaponIdx === 4;
  pressKey('1');
  var k1 = g.tanks[0].weaponIdx === 0;
  pressKey('2');
  var k2 = g.tanks[0].weaponIdx === 1;
  pressKey('3');
  var k3 = g.tanks[0].weaponIdx === 2;
  check('K6 对局按 5→1/2/3：weaponIdx 0→4→0→1→2（标准/重锤/集束既有弹种键位接线）',
    w0 && k1 && k2 && k3);

  /* K7（i2 机制弹种键位）：'6'/'7'/'8' → selectWeapon 5/6/7（反弹/重力异常/
   * 工程）。同 K2/K6 键驱动模板：满存量下 selectWeapon 放行，逐键切换
   * 判别每次接线目标，全程零内部状态写入。 */
  pressKey('6');
  var k7a = g.tanks[0].weaponIdx === 5;
  pressKey('7');
  var k7b = g.tanks[0].weaponIdx === 6;
  pressKey('8');
  var k7c = g.tanks[0].weaponIdx === 7;
  pressKey('1'); /* 回标准弹：三键全部判别后回到已知锚点 */
  var k7d = g.tanks[0].weaponIdx === 0;
  check('K7 对局按 6/7/8/1：weaponIdx 0→5→6→7→0（反弹/重力异常/工程弹键位接线）',
    k7a && k7b && k7c && k7d);

  /* 'm' → toggleMute（muted 对称翻转） */
  var m0 = g.muted;
  pressKey('m');
  var km1 = g.muted === !m0;
  pressKey('m');
  var km2 = g.muted === m0 && g.state === 'play';
  check('K6 对局按 m×2：muted ' + m0 + '→' + !m0 + '→' + m0 + '（静音键接线对称翻转）', km1 && km2);

  /* 'h' → toggleHelp（play 态帮助开/关） */
  pressKey('h');
  var kh1 = g.help === true;
  pressKey('h');
  var kh2 = g.help === false && g.state === 'play';
  check('K6 对局按 h×2：help 开→关对称翻转（帮助键接线）', kh1 && kh2);

  /* Escape 分支（i2 语义变更：对局态 Esc/P = 暂停切换，回主菜单改经暂停
   * 面板按钮——帮助在位时仍仅关帮助，优先级最高）：
   * ① help 在位时仅关帮助且留在局内（不进暂停）；
   * ② help 关闭时按 Esc 进入暂停（paused=true、对局态保持）；
   * ③ 暂停态再按 Esc 恢复（paused=false、state=play）；
   * ④ 对局态按 p 暂停/再按恢复（对称切换）；
   * ⑤ 回主菜单改经暂停面板 pausemenu 按钮真实可达（buttonClick 接线）。 */
  pressKey('h');
  var pre1 = g.help === true;
  pressKey('Escape');
  var ke1 = g.help === false && g.state === 'play' && g.paused === false;
  check('K6 对局按 h 再按 Escape：仅关帮助且留在局内、不进暂停（Escape 分支①）', pre1 && ke1);
  pressKey('Escape');
  var ke2 = g.state === 'play' && g.paused === true && g.help === false;
  check('K6 对局 help 关闭按 Escape：进入暂停（Escape 分支②，i2 暂停语义）', ke2);
  pressKey('Escape');
  var ke3 = g.state === 'play' && g.paused === false;
  check('K6 暂停态按 Escape：恢复对局（paused=false、state=play、状态无损）', ke3);
  pressKey('p');
  var kp = g.state === 'play' && g.paused === true;
  pressKey('p');
  var kp2 = g.state === 'play' && g.paused === false;
  check('K6 对局按 p×2：暂停→恢复对称切换（P 键暂停接线）', kp && kp2);
  pressKey('p');
  /* R 重开（K4）触发入局径向擦除转场：转场进行中按钮点击被吞（i1 转场语义），
   * 且转场挂固定步长时钟——暂停冻结下不推进。先解除暂停等转场走完，
   * 再回暂停驱动暂停面板按钮（同时实证「暂停冻结转场」语义）。 */
  for (var tw = 0; tw < 40 && g.trans.active; tw++) capturedTick(1 / 60);
  check('K6 转场挂固定步长时钟：暂停冻结下转场不推进（trans.active 保持）',
    g.trans.active === true);
  pressKey('p'); /* 解除暂停 → 转场恢复推进 */
  for (var tw2 = 0; tw2 < 60 && g.trans.active; tw2++) capturedTick(1 / 60);
  check('K6 解除暂停后转场走完（trans.active=false）', g.trans.active === false);
  pressKey('p'); /* 回暂停，驱动暂停面板 */
  var menuBtn = null;
  AG.View.buttons(g).forEach(function (b) { if (b.id === 'pausemenu') menuBtn = b; });
  var hadPauseMenuBtn = !!menuBtn;
  if (menuBtn) g.buttonClick('pausemenu');
  check('K6 暂停面板回主菜单按钮：menu 态（回主菜单经面板按钮可达）',
    hadPauseMenuBtn && g.state === 'menu' && g.paused === false);
})();

/* —— K5：胜负面空格再来一局（泵帧跑完整局自然到达 gameover） —— */
(function () {
  AG.Game.startGame(false);
  var g = AG.Game.game;
  if (g.state !== 'play') {
    check('K5 前置：startGame(false) 开局成功', false);
    return;
  }
  for (var i = 0; i < 30; i++) capturedTick(1 / 60);
  var guard = 0;
  while (g.state === 'play' && guard++ < 80000) {
    if (g.phase === 'aim' && g.turn === 0) {
      g.phase = 'aim';
      g.firePressed(); /* P1 每回合自动发射，交回合给 AI；对局自然分出胜负 */
    }
    capturedTick(1 / 60);
  }
  check('K5 前置：对局自然分出胜负进入 gameover（发射 ' + (g.stats.shots[0] + g.stats.shots[1])
    + ' 炮，winner=' + g.winner + '）', g.state === 'gameover' && g.winner !== null);
  pressKey(' ');
  check('K5 gameover 态按空格：再来一局（state=play、mode=pve 保持、round=1）',
    g.state === 'play' && g.mode === 'pve' && g.round === 1 && g.winner === null);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
