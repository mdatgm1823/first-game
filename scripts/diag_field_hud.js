/* 拟真现场 HUD 机械锚（开发工具，node 运行，无 DOM 依赖，记录型 stub）：
 * stub canvas/document（主画布 ctx 记录 fillText/fillRect 调用；render 第二
 * 参数 = 主画布通道——像素世界层管线后 HUD 属界面 pass），加载全部产品模块，
 * 手动泵固定步长时钟，经 AG.View.fieldHudState 公开纯函数状态面断言：
 *   F1 底栏移除面：pve 帧零底栏绘制（角度/力度数值行、弹种存量行、道具行、
 *      键位提示行的文案与底栏背景条 fillRect 全部不再出现——战场视野归还）；
 *      顶栏保留（HP/名字/风力计/回合横幅在位——概览型信息不回退）。
 *   F2 量角器仪器面板面：初始隐藏；adjustAngle 后淡入可见（alpha 随逻辑步
 *      单调上升→驻留 1→窗满淡出→不可见）；adjustPower 同 kick 面板。
 *   F3 蓄力环面：拖拽蓄力（drag+aimDrag 有效样本）后 charge 可见且
 *      ratio == barrel.power/100（力度比例）；releaseDrag 发射后消失。
 *   F4 径向反馈轮面：selectWeapon 后 wheel 可见 kind='weapon'、entries 覆盖
 *      全部弹种（label/ammo 齐备）且当前弹种高亮（current）；useItem 后
 *      kind='item'、entries=道具+存量+本次使用高亮；驻留窗满淡出；
 *      F4c wild 局规则武器入轮（entries=count+ruleCount、9/0 键、高亮）。
 *   F5 常驻弹种徽标面：人类行动方回合 badge 可见（当前弹种身份+存量）；
 *      demo 局与 AI 回合不可见（现场元素=操作者面）；双人局徽标随行动方。
 *   F6 键位幽灵渐进披露面：新对局首回合五项全量在场（alpha=1——首回合键位
 *      可达性锚）；对应操作执行后逐项单向淡出（angle/power/fire/weapon/item
 *      各归其键；未触操作项保持 1）。
 *   F7 固定步长时钟纪律：生命周期推进只发生在逻辑步（泵 tick）——纯渲染
 *      调用零推进（渲染只读取，禁 rAF 驱动逻辑）。
 *   F8 限时决斗计时条与顶栏不回退：timed 局玩家回合计时条绘制在位（'⏱' 文本）、
 *      timedHudState.visible 纯函数面在位。
 * 用法: node scripts/diag_field_hud.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var mainOplog = [];
function makeMainCtx() {
  mainOplog = [];
  return new Proxy({}, {
    get: function (t, k) {
      if (k === '__oplog') return mainOplog;
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
        return function () { return { addColorStop: function () {} }; };
      }
      if (k === 'canvas') return { width: 1280, height: 800 };
      return function () {
        if (k === 'fillText' || k === 'strokeText') mainOplog.push({ op: 'text', v: String(arguments[0]) });
        else if (k === 'fillRect') mainOplog.push({ op: 'fillRect', a: Array.prototype.slice.call(arguments) });
      };
    },
    set: function () { return true; }
  });
}

var noopCtx = new Proxy({}, {
  get: function (t, k) {
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') {
      return function () { return { addColorStop: function () {} }; };
    }
    if (k === 'canvas') return { width: 1280, height: 800 };
    return function () {};
  },
  set: function () { return true; }
});

var capturedTick = null;
var mainCtx = makeMainCtx();
global.window = global;
global.location = { search: '' };
global.requestAnimationFrame = function () {};
global.setInterval = function (cb) { capturedTick = cb; return 0; };
global.addEventListener = function () {};
global.document = {
  getElementById: function () {
    return {
      width: 1280, height: 800,
      getContext: function () { return mainCtx; },
      addEventListener: function () {},
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 800 }; }
    };
  },
  createElement: function () {
    return {
      width: 0, height: 0,
      getContext: function () { return noopCtx; }
    };
  }
};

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
function hasText(v) {
  for (var i = 0; i < mainOplog.length; i++) {
    if (mainOplog[i].op === 'text' && mainOplog[i].v === v) return true;
  }
  return false;
}
function hasTextPrefix(prefix) {
  for (var i = 0; i < mainOplog.length; i++) {
    if (mainOplog[i].op === 'text' && mainOplog[i].v.indexOf(prefix) === 0) return true;
  }
  return false;
}
function hasFillRect(x, y, w, h) {
  for (var i = 0; i < mainOplog.length; i++) {
    var e = mainOplog[i];
    if (e.op === 'fillRect' && e.a[0] === x && e.a[1] === y && e.a[2] === w && e.a[3] === h) return true;
  }
  return false;
}
/* 顶栏风值铭牌文本面（d1 简报条重设计：「风」字标被风向标形态承载——
 * 方向/强度点阵/告急色温，值文本 '→ x.x' / '← x.x' / '· x.x' 为冗余层。
 * 本 helper 是 F1/F8 顶栏保留面在新形态下的检查承载。） */
function hasWindText() {
  for (var i = 0; i < mainOplog.length; i++) {
    var e = mainOplog[i];
    if (e.op !== 'text') continue;
    if (e.v.indexOf('→ ') === 0 || e.v.indexOf('← ') === 0 || e.v.indexOf('· ') === 0) return true;
  }
  return false;
}
function pump(n) {
  for (var i = 0; i < n; i++) capturedTick(1 / 60);
}
var g = AG.Game.game;

/* —— F1：底栏移除面 + 顶栏保留 —— */
(function () {
  AG.Game.startGame(false);
  pump(3);
  AG.View.render(g, mainCtx);
  var bottomBarTexts = ['角度', '力度', AG.Wild.wildOn(g) ? '弹种 [1-0]' : '弹种 [1-8]', '← → 角度 · ↑ ↓ 力度 · 空格/拖拽 发射 · Q/E 道具 · M 静音 · H 帮助 · R 重开 · P 暂停'];
  var stillThere = [];
  for (var i = 0; i < bottomBarTexts.length; i++) {
    if (hasText(bottomBarTexts[i])) stillThere.push(bottomBarTexts[i]);
  }
  if (hasTextPrefix('道具 [Q/E]')) stillThere.push('道具 [Q/E] …');
  var barBg = hasFillRect(0, 800 - 44, 1280, 44);
  var topOk = hasTextPrefix('HP ') && hasWindText() && hasTextPrefix('HP ');
  check('F1 底栏移除面：底栏文案残留=' + (stillThere.length ? stillThere.join('，') : '无')
    + '、底栏背景条 fillRect(0,756,1280,44)=' + barBg + '；顶栏保留（HP/名字/风 力度计在位=' + topOk + '）',
    stillThere.length === 0 && !barBg && topOk);
})();

/* —— F2：量角器仪器面板（淡入/驻留/淡出生命周期） —— */
(function () {
  AG.Game.startGame(false);
  pump(2);
  var H = AG.Tokens.HUD;
  var s0 = AG.View.fieldHudState(g);
  var initHidden = !s0.gauge.visible && s0.gauge.alpha === 0;

  g.adjustAngle(10);
  pump(1); /* kick 后 1 逻辑步：淡入曲线起步（easeOutCubic 上升段） */
  var kick = AG.View.fieldHudState(g).gauge;
  var kickVisible = kick.visible && kick.alpha > 0 && kick.alpha < 1;
  var kickAngle = Math.round(kick.angle) === Math.round(g.tanks[0].barrel.angle);

  /* 淡入段单调（泵至 fadeIn 中点） */
  var midN = Math.round(H.hudFadeIn * 60 / 2);
  pump(midN);
  var aMid = AG.View.fieldHudState(g).gauge.alpha;
  pump(midN);
  var aFull = AG.View.fieldHudState(g).gauge.alpha;
  var holdA = AG.View.fieldHudState(g).gauge.alpha;

  /* 驻留窗满后淡出（泵过 hold+fadeOut，余量 5 帧确保跨过总窗） */
  pump(Math.ceil((H.hudHold + H.hudFadeOut) * 60) + 5);
  var sEnd = AG.View.fieldHudState(g).gauge;
  check('F2 量角器仪器面板：初始隐藏（=' + initHidden + '）→ adjustAngle 后淡入可见（alpha='
    + kick.alpha.toFixed(2) + ' ∈ (0,1)、度数=barrel.angle=' + kickAngle + '）→ 淡入单调'
    + '（' + aMid.toFixed(2) + ' ≤ ' + aFull.toFixed(2) + '）→ 驻留 1 → 窗满淡出不可见（='
    + (!sEnd.visible) + ' alpha=' + sEnd.alpha + '）',
    initHidden && kickVisible && kickAngle && aMid <= aFull && holdA === 1
      && !sEnd.visible && sEnd.alpha === 0);

  /* adjustPower 同 kick 面板（力度读数在现场呈现——显示面与 barrel 同源渐近值） */
  g.adjustPower(-10);
  pump(1);
  var pKick = AG.View.fieldHudState(g).gauge;
  check('F2b adjustPower 同 kick 量角器面板（力度读数现场呈现：visible=' + pKick.visible
    + ' power=' + pKick.power.toFixed(1) + '（barrel 渐近同源=' + (pKick.power === g.tanks[0].barrel.power) + '））',
    pKick.visible && pKick.power === g.tanks[0].barrel.power);
  pump(200); /* 收尾：面板走完 */
})();

/* —— F3：蓄力环（拖拽蓄力：力度比例） —— */
(function () {
  AG.Game.startGame(false);
  pump(2);
  var s0 = AG.View.fieldHudState(g);
  var initOff = !s0.charge.visible;

  var t0 = g.tanks[0];
  g.drag = true;
  g.aimDrag(t0.x + t0.facing * 120, t0.y - 120); /* 有效拖拽样本（生成 preview） */
  var s1 = AG.View.fieldHudState(g);
  var ratioExp = t0.barrel.power / 100;
  var charging = s1.charge.visible && Math.abs(s1.charge.ratio - ratioExp) < 1e-9;

  g.releaseDrag(); /* 发射 */
  pump(2);
  var s2 = AG.View.fieldHudState(g);
  check('F3 蓄力环：初始隐藏（=' + initOff + '）→ 拖拽蓄力可见（ratio='
    + (s1.charge.visible ? s1.charge.ratio.toFixed(2) : 'n/a') + ' == power/100=' + charging
    + '）→ releaseDrag 发射后消失（=' + (!s2.charge.visible) + '）',
    initOff && charging && !s2.charge.visible);
})();

/* —— F4：径向反馈轮（弹种/道具 + 存量 + 当前高亮；驻留后淡出） —— */
(function () {
  AG.Game.startGame(false);
  pump(2);
  var n = AG.Weapons.count();

  g.selectWeapon(2);
  var w1 = AG.View.fieldHudState(g).wheel;
  var entriesOk = w1.visible && w1.kind === 'weapon' && w1.entries.length === n;
  var allLabeled = true;
  for (var i = 0; i < w1.entries.length; i++) {
    if (!w1.entries[i].label || !w1.entries[i].ammo) allLabeled = false;
  }
  var curOk = w1.entries[2] && w1.entries[2].current === true;

  /* 驻留窗满淡出 */
  var H = AG.Tokens.HUD;
  pump(Math.ceil((H.hudFadeIn + H.hudHold + H.hudFadeOut) * 60) + 2);
  var w2 = AG.View.fieldHudState(g).wheel;

  /* 道具轮（useItem 后回合进入 postfx——轮锚定触发坦克跨相位收尾） */
  g.useItem(0); /* 修复包（消耗本回合） */
  pump(1);
  var w3 = AG.View.fieldHudState(g).wheel;
  var itemOk = w3.visible && w3.kind === 'item' && w3.entries.length === AG.Items.LIST.length
    && w3.entries[0].current === true && w3.entries[0].ammo.indexOf('×') === 0;
  pump(200); /* 回合流转收尾 */

  check('F4 径向反馈轮：selectWeapon(2) → kind=weapon、entries=' + w1.entries.length + '/' + n
    + ' 全条目 label/ammo 齐备（=' + allLabeled + '）、当前高亮 idx2（=' + curOk + '）→ 驻留窗满淡出（='
    + (!w2.visible) + '）；useItem(0) → kind=item、entries=' + w3.entries.length + '、本次使用高亮+存量（='
    + itemOk + '）',
    entriesOk && allLabeled && curOk && !w2.visible && itemOk);

  /* F4c wild 局：规则武器入轮（wild 分支 entries = count+ruleCount = 10，
   * 换位炮/回响炮以 9/0 键入轮、当前高亮随选择；缺省局该分支封死——
   * 上半 entries=8 即其缺省面）。wild 分支被破坏（丢规则武器条目）时
   * 本锚红。 */
  AG.Game.startGame('wild');
  pump(2);
  g.selectWeapon(8); /* 首规则武器：换位炮（9 键） */
  var w4 = AG.View.fieldHudState(g).wheel;
  var nWild = AG.Weapons.count() + AG.Weapons.ruleCount();
  var wildOk = AG.Wild.wildOn(g) && w4.visible && w4.kind === 'weapon'
    && w4.entries.length === nWild
    && !!w4.entries[8] && w4.entries[8].label === AG.Weapons.entryAt(8).name
    && !!w4.entries[9] && w4.entries[9].label === AG.Weapons.entryAt(9).name
    && w4.entries[8].key === '9' && w4.entries[9].key === '0'
    && w4.entries[8].current === true;
  pump(200); /* 回合流转收尾 */
  check('F4c wild 局径向轮规则武器入轮：wildOn（=' + AG.Wild.wildOn(g) + '）、selectWeapon(8) → kind=weapon、'
    + 'entries=' + (w4.visible ? w4.entries.length : 'n/a') + '/' + nWild + '（8 常规+' + AG.Weapons.ruleCount()
    + ' 规则）、entries[8]="' + (w4.entries[8] ? w4.entries[8].label : 'n/a') + '" 9 键在轮、entries[9]="'
    + (w4.entries[9] ? w4.entries[9].label : 'n/a') + '" 0 键在轮、当前高亮 idx8（=' + wildOk + '）',
    wildOk);
})();

/* —— F5：常驻弹种徽标（人类行动方在场；demo/AI 回合隐藏） —— */
(function () {
  AG.Game.startGame(false);
  pump(2);
  var b1 = AG.View.fieldHudState(g).badge;
  var pveOk = b1.visible && b1.label === AG.Weapons.entryAt(0).name && b1.ammo === '∞';

  AG.Game.startGame(true); /* demo：AI 全自动 */
  pump(2);
  var b2 = AG.View.fieldHudState(g).badge;
  var demoOff = !b2.visible && !AG.View.fieldHudState(g).visible;

  /* AI 回合（pve turn=1）隐藏 */
  AG.Game.startGame(false);
  g.turn = 1;
  pump(2);
  var b3 = AG.View.fieldHudState(g).badge;
  var aiOff = !b3.visible;

  /* 双人局：P2 回合徽标锚定 P2 坦克位 */
  AG.Game.startGame('two');
  g.turn = 1;
  pump(2);
  var s4 = AG.View.fieldHudState(g);
  var twoOk = s4.badge.visible && s4.badge.x === g.tanks[1].x;

  check('F5 常驻弹种徽标：pve 人类回合可见（label=' + b1.label + ' ammo=' + b1.ammo + '，=' + pveOk
    + '）；demo 局隐藏（=' + demoOff + '）；AI 回合隐藏（=' + aiOff + '）；双人局徽标随行动方坦克（=' + twoOk + '）',
    pveOk && demoOff && aiOff && twoOk);
})();

/* —— F6：键位幽灵标签渐进披露 —— */
(function () {
  AG.Game.startGame(false);
  pump(2);
  var gh0 = AG.View.fieldHudState(g).ghosts;
  var allIn = gh0.length === 5;
  for (var i = 0; i < gh0.length; i++) if (gh0[i].alpha !== 1) allIn = false;

  g.adjustAngle(8);
  pump(1); /* 淡出标记在下一逻辑步生效（生命周期由逻辑步推进） */
  var gh1 = AG.View.fieldHudState(g).ghosts;
  var angleFading = true, othersIntact = true;
  for (var k = 0; k < gh1.length; k++) {
    if (gh1[k].key === 'angle' && !(gh1[k].alpha < 1)) angleFading = false;
    if (gh1[k].key !== 'angle' && gh1[k].alpha !== 1) othersIntact = false;
  }
  pump(60); /* 1s：angle 淡出至 0 */
  var gh2 = AG.View.fieldHudState(g).ghosts;
  var angleGone = true;
  for (var k2 = 0; k2 < gh2.length; k2++) {
    if (gh2[k2].key === 'angle' && gh2[k2].alpha !== 0) angleGone = false;
    if (gh2[k2].key !== 'angle' && gh2[k2].alpha !== 1) othersIntact = false;
  }
  pump(600); /* 10s：单向性——angle 不回 1 */

  g.selectWeapon(3);
  pump(1);
  var gh3 = AG.View.fieldHudState(g).ghosts;
  var weaponFading = false;
  for (var k3 = 0; k3 < gh3.length; k3++) {
    if (gh3[k3].key === 'weapon' && gh3[k3].alpha < 1) weaponFading = true;
  }
  g.firePressed();
  pump(1);
  var gh4 = AG.View.fieldHudState(g).ghosts;
  var fireFading = false;
  for (var k4 = 0; k4 < gh4.length; k4++) {
    if (gh4[k4].key === 'fire' && gh4[k4].alpha < 1) fireFading = true;
  }
  pump(200);

  check('F6 键位幽灵渐进披露：新局首回合五项全量在场（alpha=1，=' + allIn + '）→ adjustAngle 后'
    + ' angle 单项淡出（=' + angleFading + '）其余保持（=' + othersIntact + '）→ 1s 后 angle=0（='
    + angleGone + '、单向不回 1）→ selectWeapon/firePressed 各归其键（weapon=' + weaponFading
    + ' fire=' + fireFading + '）',
    allIn && angleFading && othersIntact && angleGone && weaponFading && fireFading);

  /* 拖拽链：aimDrag 披露 angle+power、releaseDrag 披露 fire */
  AG.Game.startGame('two');
  pump(2);
  var t0 = g.tanks[0];
  /* 场景可靠性修复（d2 轮交付面自检发现）：aimDrag 的弹道预览解算在随机
   * 地形尖峰落入坦克前方近距弹道走廊时提前终止（samples<3，400 局扫描
   * 旧场景 0.75% 局数触发）——releaseDrag 的「样本不足不发射」防线正确
   * 拒发（无 fire 幽灵披露），本断言对全量 150 进程并行复跑偶发空转红。
   * 压平坦克前方弹道走廊（heights 直写=机械锚 stub 面同族）保证场景恒
   * 产出有效拖拽发射；断言语义（拖拽链披露时序）逐字不变。 */
  (function () {
    var h = g.terrain.heights;
    var gy0 = g.terrain.groundY(t0.x);
    var x0 = Math.max(0, Math.round(t0.x) - 40);
    var x1 = Math.min(g.terrain.width - 1, Math.round(t0.x) + (t0.facing > 0 ? 560 : -560));
    /* heights 直写（colAt=round(x)+100）；离屏缓存不置空（渲染路径消费
     * cache.getContext——置 null 崩溃；锚断言走 groundY 逻辑面、缓存陈旧
     * 对本锚无影响） */
    for (var xx = x0; xx <= x1; xx++) h[xx + 100] = gy0;
  })();
  g.drag = true;
  g.aimDrag(t0.x + t0.facing * 110, t0.y - 110);
  pump(1);
  var gh5 = AG.View.fieldHudState(g).ghosts;
  var dragFades = true;
  for (var k5 = 0; k5 < gh5.length; k5++) {
    if (gh5[k5].key === 'angle' || gh5[k5].key === 'power') {
      if (!(gh5[k5].alpha < 1)) dragFades = false;
    }
    if (gh5[k5].key === 'fire' && gh5[k5].alpha !== 1) dragFades = false;
  }
  g.releaseDrag();
  pump(1);
  var gh6 = AG.View.fieldHudState(g).ghosts;
  var fireAfter = false;
  for (var k6 = 0; k6 < gh6.length; k6++) {
    if (gh6[k6].key === 'fire' && gh6[k6].alpha < 1) fireAfter = true;
  }
  pump(200);
  check('F6b 拖拽链披露：aimDrag → angle+power 淡出、fire 保持（=' + dragFades
    + '）→ releaseDrag 发射后 fire 淡出（=' + fireAfter + '）', dragFades && fireAfter);
})();

/* —— F7：固定步长时钟纪律（生命周期由逻辑步推进非 rAF） —— */
(function () {
  AG.Game.startGame(false);
  pump(2);
  g.adjustAngle(6);
  var a1 = AG.View.fieldHudState(g).gauge.alpha;
  /* 纯渲染（rAF 等价路径）：零推进 */
  AG.View.render(g, mainCtx);
  AG.View.render(g, mainCtx);
  var a2 = AG.View.fieldHudState(g).gauge.alpha;
  /* 泵 1 逻辑步：推进 */
  capturedTick(1 / 60);
  var a3 = AG.View.fieldHudState(g).gauge.alpha;
  check('F7 固定步长时钟纪律：两次纯渲染 alpha 逐位不变（' + a1.toFixed(4) + '→' + a2.toFixed(4)
    + '，渲染只读取）→ 泵 1 逻辑步推进（' + a3.toFixed(4) + '，生命周期由逻辑步推进非 rAF）',
    a1 === a2 && a3 > a2);
})();

/* —— F8：限时决斗计时条与顶栏不回退 —— */
(function () {
  AG.Game.startGame('timed');
  pump(2);
  var ts = AG.View.timedHudState(g);
  AG.View.render(g, mainCtx);
  var timerDrawn = hasTextPrefix('⏱');
  var topOk = hasTextPrefix('HP ') && hasWindText();
  check('F8 限时决斗不回退：玩家回合 timedHudState.visible=' + ts.visible + '（ratio='
    + ts.ratio.toFixed(2) + '）、计时条绘制在位（=' + timerDrawn + '）、顶栏在位（=' + topOk + '）',
    ts.visible && timerDrawn && topOk);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
