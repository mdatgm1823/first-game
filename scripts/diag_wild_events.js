/* 活局事件系统机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document，加载全部产品模块，捕获固定步长时钟手动泵帧，断言：
 *   1) 事件池盘点：≥4 类、id 唯一、三类解算变量（geo/meteo/gravity）每类至少一个、
 *      定义表层参数化（params 对象承载半径/幅度/寿命等）；
 *   2) 同种子两次开局：事件序列逐回合一致（id/回合序/参数/cx/wind 全等）；
 *      不同种子可区分；事件回合序 ≥ firstRound；每回合至多一事件；
 *      相邻事件回合差 ≥ 冷却+1 且不同组（互斥）；
 *   3) 事件应用纯函数确定性：同 heights 输入 × 同参数 → 结果逐列全等；
 *   4) 塌方/隆起边界安全：屏外中心无异常、无 NaN、列数不变、值域安全；
 *   5) 跨主题行为一致：三主题同输入 heights 同参数 → 结果逐列全等（纯几何）；
 *   6) 对称生效：事件 tick 步内双方 HP/弹药/dead 不变；调度不依赖 tanks
 *      （无 tanks 字段的 stub game 也能 tick）；
 *   7) 低重力窗：生效回合 gravityMulOf=事件 mul、同参数弹道与缺省重力确定性
 *      可区分、过期恢复重力常态；
 *   8) 风暴锁向：方向锁定（wind=锁定 base）+ windMul 乘子放大（>1）经弹道
 *      确定性可区分、过期恢复常态；跨 turn 全回合成立（同 round 第二 turn
 *      恢复锁定风——nextTurn 每 turn 重随机后去重 tick 恢复）+ 泵帧逐帧
 *      观测（wind 与 wildActive.wind 全等、乘子全帧一致、非风暴帧恒 1）；
 *   9) wild 局泵帧零异常（事件全部走固定步长时钟逻辑步）。
 * 用法: node scripts/diag_wild_events.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

var MODULES = ['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js',
  'weapons.js', 'wild.js', 'ai.js', 'view.js', 'input.js', 'game.js'];

var capturedTick = null;
(function loadEnv(search) {
  var ctxStub = new Proxy({}, {
    get: function (t, k) {
      if (k === 'createLinearGradient') return function () { return { addColorStop: function () {} }; };
      if (k === 'canvas') return { width: 1280, height: 800 };
      return function () {};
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
})('?wildSeed=424242');

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

/* —— 1) 事件池盘点 —— */
var events = AG.Wild.EVENTS;
var ids = events.map(function (e) { return e.id; });
var uniqIds = ids.filter(function (v, i) { return ids.indexOf(v) === i; });
check('事件池 ≥4 类（实际 ' + events.length + '）且 id 唯一', events.length >= 4 && uniqIds.length === ids.length);
var groups = {};
for (var gi = 0; gi < events.length; gi++) groups[events[gi].group] = true;
check('三类解算变量每类至少一个事件（geo/meteo/gravity = '
  + ['geo', 'meteo', 'gravity'].map(function (g) { return groups[g] ? 1 : 0; }).join('/') + ')',
  groups.geo && groups.meteo && groups.gravity);
var paramsOk = events.every(function (e) {
  return e.params && typeof e.params === 'object'
    && Object.keys(e.params).length >= 2 && e.params.life !== undefined;
});
check('定义表层参数化（每条目 params 对象 ≥2 键、含寿命）', paramsOk);

/* —— 2) 同种子事件序列逐回合可复现（stub 泵帧，活局 demo 承载——AI 自动推进
 * 回合；玩家 wild 局不输入则恒停玩家回合，事件观测面走活局 demo）。
 * 局长随 AI 玩法随机而变——确定性断言跨局累积：同种子下任意局的同一 round
 * 事件条目必须逐字全等（两次独立收集的 round→条目映射全等）。 —— */
function collectEventRounds(seed, roundsNeeded) {
  global.location.search = '?demo=1&wild=1&wildSeed=' + seed;
  var seen = {};          /* round → 条目 JSON（多局重复观察必须全等） */
  var inconsistent = false;
  var roundsSeen = {};
  var crossRounds = 0;    /* 每回合至多一事件的跨局结构断言计数器 */
  var roundDupConflict = false;
  for (var attempt = 0; attempt < 14 && Object.keys(roundsSeen).length < roundsNeeded; attempt++) {
    AG.Game.game.wildDemo = true;
    AG.Game.startGame(true);
    var g = AG.Game.game;
    var ticks = 0;
    while (g.state !== 'gameover' && ticks < 60 * 600) {
      capturedTick(1 / 60);
      ticks++;
    }
    var log = g.wildSched ? g.wildSched.log : [];
    for (var i = 0; i < log.length; i++) {
      var key = JSON.stringify(log[i]);
      if (seen[log[i].round] === undefined) {
        seen[log[i].round] = key;
        roundsSeen[log[i].round] = true;
      } else if (seen[log[i].round] !== key) {
        inconsistent = true;      /* 同 round 跨局出现不同条目 = 不可复现 */
      }
      /* 每回合至多一事件：局内 log 已按 round 单调去重（tickTurn 每 round
       * 恰一次）——条目 round 序列严格递增即结构断言 */
      if (i > 0 && log[i].round <= log[i - 1].round) roundDupConflict = true;
      crossRounds++;
    }
  }
  return { seen: seen, inconsistent: inconsistent, roundsSeen: roundsSeen, roundDupConflict: roundDupConflict };
}
var colA = collectEventRounds(777, 4);
var colB = collectEventRounds(777, 4);
var colC = collectEventRounds(778, 4);
var roundsA = Object.keys(colA.roundsSeen).length;
/* 局长随 AI 玩法随机——确定性断言锚在共同 round 集合：同种子下任意局的
 * 同一 round 事件条目逐字全等（跨局重复观察无一不一致） */
var commonRounds = Object.keys(colA.seen).filter(function (k) { return colB.seen[k] !== undefined; });
check('同种子（777）跨局观察：共同 ≥3 个 round、A/B 侧各 ≥4 个 round 观察面，事件条目逐字全等、无一不一致',
  commonRounds.length >= 3 && roundsA >= 4
  && colA.inconsistent === false && colB.inconsistent === false
  && commonRounds.every(function (k) { return colA.seen[k] === colB.seen[k]; }));
check('每回合至多一事件（局内事件 round 序列严格递增，跨局 ' + colA.roundDupConflict + '/' + colB.roundDupConflict + ' 冲突）',
  colA.roundDupConflict === false && colB.roundDupConflict === false);
var logA = Object.keys(colA.seen).map(function (r) { return JSON.parse(colA.seen[r]); });
logA.sort(function (a, b) { return a.round - b.round; });
check('不同种子事件序列可区分（777 vs 778 的 round 2 条目）',
  logA.length >= 1 && colC.seen['2'] !== undefined && colA.seen['2'] !== colC.seen['2']);
check('事件回合序 ≥ firstRound（无事件则跳过）',
  logA.length === 0 || logA[0].round >= AG.Wild.SCHED.firstRound);
var perRoundCnt = {};
var maxOnePerRound = logA.every(function (e) {
  perRoundCnt[e.round] = (perRoundCnt[e.round] || 0) + 1;
  return perRoundCnt[e.round] === 1;
});
check('每回合至多一事件', maxOnePerRound);
var cooldownOk = true;
for (var ci = 1; ci < logA.length; ci++) {
  if (logA[ci].round - logA[ci - 1].round < AG.Wild.SCHED.cooldown + 1) cooldownOk = false;
  if (logA[ci].group === logA[ci - 1].group) cooldownOk = false;
}
check('冷却与相邻组互斥（相邻事件回合差 ≥ ' + (AG.Wild.SCHED.cooldown + 1)
  + ' 且 group 不同）', cooldownOk);

/* —— 3) 事件应用纯函数确定性（settle/lift） —— */
function mkTerrain(heights, themeId) {
  return {
    width: 1280, margin: 100, maxDepth: 760,
    theme: { id: themeId || 'grassland' },
    heights: heights.slice(),
    cache: null,
    groundY: function (px) {
      if (px < -100 || px > 1380) return null;
      return this.heights[Math.max(0, Math.min(this.heights.length - 1, Math.round(px) + 100))];
    }
  };
}
function baseHeights() {
  var h = [];
  for (var i = 0; i < 1481; i++) h.push(560 + Math.round(30 * Math.sin(i / 90)));
  return h;
}
var bh = baseHeights();
var t1 = mkTerrain(bh); var t2 = mkTerrain(bh);
AG.Terrain.settle(t1, 400, 40, 90, 2, 0.55);
AG.Terrain.settle(t2, 400, 40, 90, 2, 0.55);
check('settle 纯函数：同输入×同参数两次结果逐列全等且确有沉降', eq(t1.heights, t2.heights)
  && t1.heights.some(function (v, i) { return v > bh[i]; }));
var t3 = mkTerrain(bh); var t4 = mkTerrain(bh);
AG.Terrain.lift(t3, 640, 44, 80, 1, 0.6);
AG.Terrain.lift(t4, 640, 44, 80, 1, 0.6);
check('lift 纯函数：同输入×同参数两次结果逐列全等且确有抬升', eq(t3.heights, t4.heights)
  && t3.heights.some(function (v, i) { return v < bh[i]; }));

/* —— 4) 塌方/隆起边界安全（屏外/边界中心） —— */
var edgeOk = true;
try {
  var tb = mkTerrain(bh);
  AG.Terrain.settle(tb, -500, 40, 90, 2, 0.55);
  AG.Terrain.lift(tb, 1800, 44, 80, 1, 0.6);
  AG.Terrain.settle(tb, 0, 40, 90, 2, 0.55);
  AG.Terrain.lift(tb, 1280, 44, 80, 1, 0.6);
  if (tb.heights.length !== bh.length) edgeOk = false;
  if (tb.heights.some(function (v) { return isNaN(v); })) edgeOk = false;
  if (!tb.heights.every(function (v) { return v >= 300 && v <= 760; })) edgeOk = false;
} catch (e) { edgeOk = false; }
check('屏外/边界中心塌方与隆起：无异常、无 NaN、列数不变、值域安全', edgeOk);

/* —— 5) 跨主题行为一致（纯几何，与主题无关） —— */
var themes = AG.Terrain.THEMES.map(function (t) { return t.id; });
var themed = themes.map(function (tid) {
  var tt = mkTerrain(bh, tid);
  AG.Terrain.settle(tt, 500, 36, 85, 2, 0.55);
  AG.Terrain.lift(tt, 900, 40, 75, 1, 0.6);
  return tt.heights;
});
check('塌方/隆起跨主题一致（' + themes.join('/') + ' 同输入同参数逐列全等）',
  themed.every(function (hs) { return eq(hs, themed[0]); }));

/* —— 6) 对称生效 —— */
/* 调度不依赖 tanks：无 tanks 字段的 stub game 也能完成 tick */
var stubGame = { terrain: mkTerrain(bh), wind: 3, wildActive: null };
var stubSched = AG.Wild.createScheduler(424242);
var stubOk = true;
try {
  for (var st = 0; st < 8; st++) AG.Wild.tickTurn(stubGame, stubSched, st + 1);
} catch (e) { stubOk = false; }
check('事件调度不依赖 tanks/HP/回合权属（无 tanks stub 可完成 8 回合 tick，'
  + '事件 ' + stubSched.log.length + ' 次）', stubOk && stubSched.log.length >= 2);

/* 泵帧面：事件 tick 步内双方 HP/弹药/dead 不变（活局 demo——AI 自动推进回合；
 * 跨局累积观测，重开局后 log 基线随新局重置） */
var snapOk = true;
var snapChecks = 0;
(function pumpEventSteps() {
  global.location.search = '?demo=1&wild=1&wildSeed=424242';
  for (var attempt = 0; attempt < 8 && snapChecks < 4; attempt++) {
    AG.Game.game.wildDemo = true;
    AG.Game.startGame(true);
    var g2 = AG.Game.game;
    var prevLogLen2 = g2.wildSched ? g2.wildSched.log.length : 0;
    for (var ps = 0; ps < 60 * 600 && snapChecks < 4 && g2.state !== 'gameover'; ps++) {
      var prev = g2.tanks.map(function (t) {
        return { hp: t.hp, dead: t.dead, ammo: JSON.stringify(t.ammo) };
      });
      prevLogLen2 = g2.wildSched.log.length;
      capturedTick(1 / 60);
      if (g2.wildSched.log.length > prevLogLen2) {
        var now = g2.tanks.map(function (t) {
          return { hp: t.hp, dead: t.dead, ammo: JSON.stringify(t.ammo) };
        });
        for (var ti = 0; ti < 2; ti++) {
          /* hp 允许坠崖既有连续通道的微差（26*dt≈0.43/帧——既有玩法行为，
           * 与事件无关）；拒绝事件步内出现爆炸级直接伤害（|Δhp| ≥1）、
           * 阵亡、弹药变动 */
          if (Math.abs(prev[ti].hp - now[ti].hp) >= 1 || prev[ti].dead !== now[ti].dead
            || prev[ti].ammo !== now[ti].ammo) {
            snapOk = false;
          }
        }
        snapChecks++;
      }
    }
  }
})();
check('事件 tick 步内双方 HP/弹药/dead 不变（跨局观测 ≥3 次事件步）',
  snapOk && snapChecks >= 3);

/* —— 7) 低重力窗：生效缩放、弹道可区分、过期恢复 —— */
gl_ = AG.Game.game;
gl_.wildActive = { id: 'lowgrav', name: '低重力窗', group: 'gravity', params: { mul: 0.45 }, round: 3 };
var gmLow = AG.Wild.gravityMulOf(gl_);
gl_.wildActive = null;
var gmOff = AG.Wild.gravityMulOf(gl_);
check('低重力窗生效回合 gravityMulOf=事件 mul、过期恢复 1',
  gmLow === 0.45 && gmOff === 1);
function landX(gravity) {
  var r = AG.Physics.simulate({
    x: 200, y: 500, angle: 45, power: 62, facing: 1,
    speedMul: 1, windMul: 1, wind: 0, gravity: gravity,
    terrain: mkTerrain(baseHeights()), tanks: null, ownerIdx: 0, hitRadius: 20
  });
  return r.hit ? r.hit.x : null;
}
var xLow1 = landX(AG.Physics.G * 0.45);
var xLow2 = landX(AG.Physics.G * 0.45);
var xStd = landX(undefined); /* 缺省重力（历史行为） */
check('同参数弹道低重力 vs 缺省重力确定性可区分（Δ≥30px）且自身复现一致',
  xLow1 !== null && Math.abs(xLow1 - xStd) >= 30 && xLow1 === xLow2);

/* —— 8) 风暴锁向：方向锁定 + windMul 乘子放大 + 过期恢复 —— */
function probeStorm(seedLo) {
  var seed = seedLo;
  while (seed < seedLo + 400) {
    var sched = AG.Wild.createScheduler(seed);
    var pg = { terrain: mkTerrain(baseHeights()), wind: 0, wildActive: null };
    var act = AG.Wild.tickTurn(pg, sched, 2);
    if (act && act.id === 'storm') {
      return { seed: seed, wind: pg.wind, active: pg.wildActive };
    }
    seed++;
  }
  return null;
}
var stormEntry = probeStorm(900);
var wMul = stormEntry ? AG.Wild.windMulOf({ mode: 'wild', wildActive: stormEntry.active }) : 0;
check('风暴锁向生效：本回合 wind 幅度=锁定 base ∈[3,6] 且 windMulOf=放大乘子 >1',
  !!stormEntry && Math.abs(stormEntry.wind) >= 3.0 && Math.abs(stormEntry.wind) <= 6.0 && wMul > 1);
/* 全回合锁定锚（跨 turn）：nextTurn 每 turn 切换无条件重随机 game.wind，
 * 同 round 第二 turn 的去重 tick 必须恢复锁定风（方向/幅度与首 turn 全等），
 * 「本回合方向锁定」横跨风暴回合全部 turn；下一 round 事件过期恢复随机常态。 */
if (stormEntry) {
  var sg = { terrain: mkTerrain(baseHeights()), wind: 0, wildActive: null };
  var ss = AG.Wild.createScheduler(stormEntry.seed);
  var act1 = AG.Wild.tickTurn(sg, ss, 2);
  var lockedWind = sg.wind;
  sg.wind = 9.9; /* 模拟 nextTurn 每 turn 重随机（任意扰动值） */
  var act2 = AG.Wild.tickTurn(sg, ss, 2); /* 同 round 第二 turn（去重路径） */
  var t2SameTurn = act2 === act1 && act2 !== null;
  var t2Restored = sg.wind === lockedWind && act2.wind === lockedWind;
  var t2Mul = AG.Wild.windMulOf({ mode: 'wild', wildActive: act2 }) === act2.params.mul;
  var act3 = AG.Wild.tickTurn(sg, ss, 3); /* 下一 round（冷却窗内 → 事件过期） */
  var nextRestore = (act3 === null || act3.id !== 'storm')
    && AG.Wild.windMulOf({ mode: 'wild', wildActive: act3 }) === 1;
  check('风暴锁向跨 turn 全回合成立：同 round 第二 turn 恢复锁定风（扰动后全等）、乘子同值；下一 round 恢复随机常态',
    t2SameTurn && t2Restored && t2Mul && nextRestore);
} else {
  check('风暴锁向跨 turn 全回合成立（未找到风暴种子——探测面失败）', false);
}
function landWindX(wind, wm) {
  var r = AG.Physics.simulate({
    x: 200, y: 500, angle: 45, power: 62, facing: 1,
    speedMul: 1, windMul: wm, wind: wind,
    terrain: mkTerrain(baseHeights()), tanks: null, ownerIdx: 0, hitRadius: 20
  });
  return r.hit ? r.hit.x : null;
}
if (stormEntry) {
  var xStorm = landWindX(stormEntry.wind, 1 * wMul);
  var xPlain = landWindX(stormEntry.wind, 1);
  check('风暴乘子经 windMul 通道放大弹道（Δ>0）',
    xStorm !== null && Math.abs(xStorm - xPlain) > 0);
} else {
  check('风暴乘子经 windMul 通道放大弹道（未找到风暴种子——探测面失败）', false);
}
check('风暴过期恢复常态（windMulOf=1）', AG.Wild.windMulOf({ mode: 'wild', wildActive: null }) === 1);

/* —— 8b) 风暴锁向泵帧全回合观测（活局 demo 真实推进）：风暴生效帧逐帧
 * wind 与 wildActive.wind 全等（跨 round 两 turn 无一偏离）、windMulOf 全帧
 * 等于事件乘子、非风暴生效帧乘子恒 1（随机常态恢复）。 */
function stormPumpAudit(seedLo) {
  var seed = seedLo;
  for (var probe = 0; probe < 60; probe++) {
    global.location.search = '?demo=1&wild=1&wildSeed=' + seed;
    AG.Game.game.wildDemo = true;
    AG.Game.startGame(true);
    var g = AG.Game.game;
    var frames = 0, bad = 0, mulBad = 0, offMulBad = 0;
    var turns = {};
    var sawStorm = false;
    for (var s = 0; s < 60 * 1800 && g.state !== 'gameover'; s++) {
      capturedTick(1 / 60);
      if (g.wildActive && g.wildActive.id === 'storm') {
        sawStorm = true;
        frames++;
        if (g.wind !== g.wildActive.wind) bad++;
        if (AG.Wild.windMulOf(g) !== g.wildActive.params.mul) mulBad++;
        var k = g.round + ':' + g.turn;
        if (turns[k] === undefined) turns[k] = g.wind;
      } else if (AG.Wild.windMulOf(g) !== 1) {
        offMulBad++; /* 非风暴生效帧乘子恒 1（含事件过期后的随机恢复常态） */
      }
    }
    if (sawStorm && frames >= 60 && Object.keys(turns).length >= 2) {
      return {
        seed: seed, frames: frames, bad: bad, mulBad: mulBad, offMulBad: offMulBad,
        turnCount: Object.keys(turns).length
      };
    }
    seed++;
  }
  return null;
}
var stormPump = stormPumpAudit(906);
/* 断言名固定文本（不含 seed/帧数/turnCount 等随运行浮动的观测值）：
 * 成功路径输出逐字确定、跨时点可逐字对比；断言条件与浮动观测无关。 */
check('风暴锁向泵帧全回合观测：wind 逐帧全等偏离 0、乘子偏离 0/0（非风暴帧恒 1）、跨 ≥2 个 round/turn',
  !!stormPump && stormPump.bad === 0 && stormPump.mulBad === 0 && stormPump.offMulBad === 0
  && stormPump.turnCount >= 2);

/* —— 9) 活局局泵帧全程零异常（事件全部走固定步长时钟逻辑步） —— */
var pumpOk = true;
try {
  AG.Game.startGame('wild');
  var gp = AG.Game.game;
  for (var pp = 0; pp < 60 * 30 && gp.state !== 'gameover'; pp++) capturedTick(1 / 60);
} catch (e) { pumpOk = false; }
check('wild 局泵帧 30s 零异常（事件全部走固定步长时钟逻辑步）', pumpOk);

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
