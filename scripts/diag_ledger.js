/* 老兵手账（THE VETERAN'S LEDGER）机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document + 可注入形态 stub localStorage，加载全部产品模块
 * （含 js/ledger.js），按切片五层判据断言：
 *   L1 数据表纯函数面：同局输入同聚合输出（applyMatch 两次调用同 JSON）；
 *      demo 局输入不改变聚合（record 返回 null、存储零写入）；recent 窗口
 *      FIFO 维护正确（push+cap 3、非法元素整窗重置）；散射局口径归一
 *      （L1-8——第 2 轮 C1 处置：stats.hits 是弹丸口径、hits>shots 真实
 *      可达，入账经 hitRatioOf 归一发射口径）；弹种使用谱域=武器域
 *      全集 idx 0-9（AG.Weapons.count()+ruleCount()=10，不缺 echo 谱位——
 *      p1 轮 C3 处置）；pve/two/rivals/events 分册按 schema §5.1 逐字段成立；
 *      顶层版本门（version!==1 整表默认）。
 *   L2 叙事模板逐字断言：逐模板构造输入→期望文本命中；旗手模板构造输入=
 *      recent 窗口数组——可分辨对（40%×3 真 / 90%,10%,20% 假，累积相同
 *      30/12）、阈值边界（恰 40% 真/下一档假——5发2中/5发1中、10发4中/
 *      10发3中）、窗口长度边界（2 局假）、分母 0 降级（shots=0 局假）；
 *      优先级序断言（多模板命中按表序取首）；谓词边界断言（±1 翻转）；
 *      确定性断言（同输入两次调用同输出——禁 Math.random 驱动机械可判）；
 *      视角分流（two 局输出不含任何 pve 族文本）。
 *   L3 存储面防御（settings 纪律同构）：stub localStorage 损坏 JSON/非法
 *      字段/读写抛异常/无存储 → 静默降级默认表；record 在存储抛异常态仍
 *      返回完整结果（不向游戏逻辑抛异常——save 静默、会话内 curr 成立）；
 *      KEY 空间隔离（第 3 轮 C6 处置）：L3-6 KEY 字面域分立
 *      （Ledger.KEY ≠ Settings.KEY）+ L3-7 双向行为隔离（同域存储上
 *      settings 入表→ledger 入账→settings.load 逐字段不变、反向亦然——
 *      注入「KEY 混用」两向全红；diag_settings L 组同域复核互为镜像）。
 *   L4 结算面接线（stub ctx 绘制调用日志——diag_field_hud oplog 先例）：
 *      真实 gameover 转换点泵局（winner+overTimer 驱动 update 漏斗）→
 *      game.ledgerResult 挂载 → render 消费面读到重叙文本；生涯里程碑横幅
 *      显形正反两态（首胜局绘制横幅文本 / 无新达成里程碑的胜局不绘制——
 *      达成判据纯函数 AG.Ledger.newMilestones(prev,curr) 可构造可断言）+
 *      第三构造态（败局达成百战显形——列表驱动无胜局限定，p1 轮 C5 差集
 *      闭合）；newMilestones 纯函数正反态直断；L4-7 弹尽/残血真实判据
 *      提取（第 3 轮 C4 处置——真实泵局弹药域置零+残血注入经 matchOf
 *      真实提取 ammoExhausted/winnerHp → 结算面两句齐显，matchPatch
 *      合成锚（L2-1）对该注入面零判别、两层互补）+ L4-7b 谓词翻转
 *      对照态（满弹药满血不显形）+ L4-8 timed 局采集（第 3 轮 C5 处置
 *      ——单人局（pve/timed/wild）入 pve 分册的 timed 构造态：真实
 *      timed 泵局经共用 gameover 漏斗入 pve 分册+结算面重叙照常）。
 *   L5 跨局累积：两局模拟连胜/宿敌分册/recent 窗口正确累积；败局清零；
 *      弹种谱与事件计数累积；fastestWinRounds 最小值语义；全表往返一致；
 *      真实链路锚——L5-7 fire 漏斗谱计数、L5-8 标准弹直击谱位 0 命中、
 *      L5-9 真实散射局跨局一致（第 2 轮 C1 处置：真实泵局复现 stats={1,3}
 *      → 采集入窗 {1,1} → 会话内=持久化 → 前置历史保留——注入撤销归一
 *      必红）、L5-10 echo 谱位命中归属（第 2 轮 C2 处置：echo 弹丸
 *      ledgerIdx=9 命中归属谱位 9——注入「恒谱位 0」必红，L5-8 代表格
 *      对该注入零判别力的形态闭合）；L5-9 判据扩展+L5-11 集束谱位发射
 *      计数（第 3 轮 C3 处置：多弹丸弹种谱位 3 散射/谱位 2 集束的 fired
 *      发射计数真实链路承载——注入「fire 计数点对谱位 3/2 失效」各自
 *      必红，谱位 0/8/9 代表格锚对该注入零判别力的形态闭合）。
 * 用法: node scripts/diag_ledger.js */
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, '..', 'js');

/* —— 环境桩（diag_field_hud 同构：主画布 ctx 记录 fillText/fillRect） —— */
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
      if (k === 'measureText') return function () { return { width: 10 }; };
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
var mainCtx = makeMainCtx();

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
      getContext: function () { return mainCtx; },
      addEventListener: function () {},
      getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 800 }; }
    };
  },
  createElement: function () {
    return { width: 0, height: 0, getContext: function () { return noopCtx; } };
  }
};

/* —— 可注入 stub localStorage（diag_settings 同构） —— */
function mapStorage() {
  var m = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem: function (k, v) { m[k] = String(v); },
    removeItem: function (k) { delete m[k]; },
    _dump: function () { return m; }
  };
}
function throwingStorage() {
  return {
    getItem: function (k) { throw new Error('storage blocked (read)'); },
    setItem: function (k, v) { throw new Error('storage blocked (write)'); }
  };
}
function setStorage(s) { global.localStorage = s; }

var MODULES = ['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js',
  'wild.js', 'ai.js', 'rivals.js', 'ledger.js', 'view.js', 'input.js', 'game.js'];
MODULES.forEach(function (f) {
  eval(fs.readFileSync(path.join(SRC, f), 'utf8'));
});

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
function hasTextContaining(sub) {
  for (var i = 0; i < mainOplog.length; i++) {
    if (mainOplog[i].op === 'text' && mainOplog[i].v.indexOf(sub) >= 0) return true;
  }
  return false;
}
function resetStorage() {
  setStorage(mapStorage());
}
function setLedgerRaw(obj) {
  var s = global.localStorage;
  s.setItem(AG.Ledger.KEY, JSON.stringify(obj));
}
function ledRaw() {
  var s = global.localStorage;
  return JSON.parse(s.getItem(AG.Ledger.KEY) || 'null');
}
function pump(n) {
  for (var i = 0; i < (n || 1); i++) capturedTick(1 / 60);
}

/* 手工平地地形（diag_behavior_anchors 同款：确定性落点/命中链路，
 * groundY 恒 y、cache 槽位与真实 generate 同形） */
function flatTerrain(y) {
  var h = [];
  for (var i = 0; i < 1481; i++) h.push(y);
  return {
    width: 1280, margin: 100, maxDepth: 760, heights: h,
    cache: document.createElement('canvas'),
    groundY: function (px) { if (px < -100 || px > 1380) return null; return y; }
  };
}
/* 确定性 wild 局（平地+远距站位+零风——谱计数/命中链路不受随机态干扰） */
function freshFlatWildGame() {
  global.location.search = '?wild=1&wildSeed=4242';
  AG.Game.startGame('wild');
  var g = AG.Game.game;
  g.terrain = flatTerrain(600);
  g.tanks[0].x = 340; g.tanks[0].y = 600;
  g.tanks[1].x = 940; g.tanks[1].y = 600;
  g.wind = 0;
  pump(10);
  g.phase = 'aim';
  return g;
}

/* 构造一局 game 字面量（applyMatch/narrate 纯函数面的构造输入） */
function makeMatchGame(opts) {
  opts = opts || {};
  return {
    demo: !!opts.demo,
    mode: opts.mode || 'pve',
    winner: (opts.winner === undefined ? 0 : opts.winner),
    round: opts.round || 3,
    persona: opts.persona || 'neutral',
    stats: { shots: [opts.shots || 0, 0], hits: [opts.hits || 0, 0] },
    weaponUse: opts.weaponUse || null,
    ledgerEvents: opts.ledgerEvents || null,
    tanks: opts.noTanks ? null : [
      { idx: 0, hp: opts.hp === undefined ? 100 : opts.hp, maxHp: 100, ammo: opts.ammo || {} }
    ]
  };
}

/* ============ L1 数据表纯函数面 ============ */
(function () {
  resetStorage();
  /* L1-1 同局输入同聚合输出（纯函数面） */
  var g1 = makeMatchGame({ winner: 0, shots: 4, hits: 2, round: 5 });
  var a1 = AG.Ledger.applyMatch(AG.Ledger.defaultLedger(), g1);
  var a2 = AG.Ledger.applyMatch(AG.Ledger.defaultLedger(), g1);
  var a3 = AG.Ledger.applyMatch(AG.Ledger.defaultLedger(), makeMatchGame({ winner: 0, shots: 4, hits: 2, round: 5 }));
  check('L1-1 同局输入同聚合输出：applyMatch 两次调用同 JSON（纯函数——同局输入同输出）',
    JSON.stringify(a1) === JSON.stringify(a2) && JSON.stringify(a1) === JSON.stringify(a3));

  /* L1-2 demo 局输入不改变聚合（record 返回 null + 存储零写入） */
  var before = JSON.stringify(global.localStorage._dump());
  var rd = AG.Ledger.record(makeMatchGame({ demo: true, winner: 0, shots: 9, hits: 9 }));
  var after = JSON.stringify(global.localStorage._dump());
  var rdNull = AG.Ledger.record(null);
  check('L1-2 demo 局不采集：record(demo)=null、存储零写入、null 输入零异常（生涯只来自玩家实局）',
    rd === null && rdNull === null && before === after);

  /* L1-3 recent 窗口 FIFO（push+cap 3） */
  resetStorage();
  AG.Ledger.record(makeMatchGame({ winner: 0, shots: 10, hits: 4, round: 2 }));
  AG.Ledger.record(makeMatchGame({ winner: 1, shots: 8, hits: 2, round: 4 }));
  AG.Ledger.record(makeMatchGame({ winner: 0, shots: 5, hits: 2, round: 1 }));
  var l3 = AG.Ledger.load();
  var fifo3 = l3.pve.recent.length === 3
    && JSON.stringify(l3.pve.recent) === JSON.stringify([{ shots: 10, hits: 4 }, { shots: 8, hits: 2 }, { shots: 5, hits: 2 }]);
  AG.Ledger.record(makeMatchGame({ winner: 0, shots: 6, hits: 3, round: 2 }));
  var l4 = AG.Ledger.load();
  var fifo4 = l4.pve.recent.length === 3
    && JSON.stringify(l4.pve.recent) === JSON.stringify([{ shots: 8, hits: 2 }, { shots: 5, hits: 2 }, { shots: 6, hits: 3 }]);
  check('L1-3 recent 窗口 FIFO：3 局满窗保序、第 4 局挤掉最旧（push+cap 3）',
    fifo3 && fifo4);

  /* L1-4 recent 非法元素整窗重置（hits>shots / 负值 / 非对象 / 超窗截断） */
  resetStorage();
  setLedgerRaw({ version: 1, pve: { recent: [{ shots: 10, hits: 12 }] } });
  var bad1 = AG.Ledger.load().pve.recent;
  setLedgerRaw({ version: 1, pve: { recent: [{ shots: -1, hits: 0 }, { shots: 5, hits: 5 }] } });
  var bad2 = AG.Ledger.load().pve.recent;
  setLedgerRaw({ version: 1, pve: { recent: ['oops'] } });
  var bad3 = AG.Ledger.load().pve.recent;
  setLedgerRaw({ version: 1, pve: { recent: [{ shots: 2, hits: 1 }, { shots: 4, hits: 2 }, { shots: 6, hits: 3 }, { shots: 8, hits: 4 }] } });
  var cap4 = AG.Ledger.load().pve.recent;
  check('L1-4 recent 校验：hits>shots 整窗重置、负值整窗重置、非对象整窗重置、超窗截断保最近 3'
    + '（len=' + cap4.length + ' 首元素 shots=' + (cap4[0] ? cap4[0].shots : '-') + '）',
    JSON.stringify(bad1) === '[]' && JSON.stringify(bad2) === '[]' && JSON.stringify(bad3) === '[]'
    && cap4.length === 3 && cap4[0].shots === 4 && cap4[2].shots === 8);

  /* L1-5 弹种使用谱域=武器域全集 idx 0-9（p1 轮 C3 处置：不缺 echo 谱位） */
  resetStorage();
  var fresh = AG.Ledger.load();
  var domain = AG.Weapons.count() + AG.Weapons.ruleCount();
  var keys = Object.keys(fresh.weapons);
  var keysOk = keys.length === domain;
  for (var ki = 0; ki < domain; ki++) {
    if (!fresh.weapons[String(ki)]) keysOk = false;
  }
  check('L1-5 谱域全集：weapons keys=0..9 与 AG.Weapons.count()+ruleCount()=' + domain
    + ' 同源（echo 谱位 idx 9 在域内、条目形态 {fired,hits}）',
    domain === 10 && keysOk && fresh.weapons['9'] && fresh.weapons['9'].fired === 0 && fresh.weapons['9'].hits === 0);

  /* L1-6 分册按 schema 逐字段成立 + two 分册显式分流 */
  resetStorage();
  var d0 = AG.Ledger.load();
  var schemaOk = d0.version === 1
    && d0.pve.games === 0 && d0.pve.wins === 0 && d0.pve.losses === 0 && d0.pve.shots === 0
    && d0.pve.hits === 0 && Array.isArray(d0.pve.recent) && d0.pve.curStreak === 0
    && d0.pve.bestStreak === 0 && d0.pve.fastestWinRounds === 0
    && d0.two.games === 0 && d0.two.p1Wins === 0 && d0.two.p2Wins === 0
    && d0.rivals.ember && d0.rivals.frost && d0.rivals.tomb && d0.rivals.neutral
    && d0.rivals.neutral.games === 0 && d0.rivals.neutral.curStreak === 0
    && d0.events.swapUsed === 0 && d0.events.echoUsed === 0;
  AG.Ledger.record(makeMatchGame({ mode: 'two', winner: 0, shots: 9, hits: 9, round: 6 }));
  AG.Ledger.record(makeMatchGame({ mode: 'two', winner: 1, shots: 9, hits: 9, round: 7 }));
  var ltwo = AG.Ledger.load();
  check('L1-6 schema 分册完备 + two 显式分流：默认表逐字段成立；two 局入 two 分册'
    + '（games=2 p1Wins=1 p2Wins=1）且 pve 分册零扰动（games/wins/recent 不动）',
    schemaOk && ltwo.two.games === 2 && ltwo.two.p1Wins === 1 && ltwo.two.p2Wins === 1
    && ltwo.pve.games === 0 && ltwo.pve.wins === 0 && ltwo.pve.recent.length === 0);

  /* L1-7 顶层版本门：version 不符整表默认 */
  resetStorage();
  setLedgerRaw({ version: 2, pve: { wins: 42 }, two: { p1Wins: 7 } });
  var v2 = AG.Ledger.load();
  check('L1-7 顶层版本门：version=2 坏表整表默认（wins=0 games=0 two=0——schema 演化走 bump）',
    v2.pve.wins === 0 && v2.pve.games === 0 && v2.two.p1Wins === 0);

  /* L1-8 散射局口径归一（第 2 轮 C1 处置）：stats.hits 是弹丸口径——散射
   * 弹一次发射 3 弹丸独立 stats.hits+1，「hits > shots」真实可达（真实
   * 链路可复现 stats={shots:1,hits:3}）。入账口径必须与「命中率」分母
   * （发射数）同口径——hitRatioOf 归一 min(hits,shots)：
   *   ①recent 元素 {shots:1,hits:3}→{shots:1,hits:1}（合法形态，不再
   *     触发 normalizeRecent 整窗重置）；
   *   ②生涯累积 hits 增量=1（≤ shots——生涯命中率有界 ≤100%）；
   *   ③归一后 save→load 往返不丢窗（normalizeRecent h>s 防线只对存储
   *     损坏面，正常链路不再误伤——C1 缺陷①闭合判据）；
   *   ④带散射局的窗口逐局命中率全合法（steadyWindowOk 输入域恒合法——
   *     C1 缺陷③「300% 读作连稳」失真的输入域闭合）。 */
  resetStorage();
  var prevW = AG.Ledger.defaultLedger();
  prevW.pve.recent = [{ shots: 10, hits: 4 }, { shots: 8, hits: 4 }];
  var spreadIn = makeMatchGame({ winner: 0, shots: 1, hits: 3, round: 3 });
  var spr = AG.Ledger.applyMatch(prevW, spreadIn);
  var sprRt = AG.Ledger.save(spr) && JSON.stringify(AG.Ledger.load().pve.recent) === JSON.stringify(spr.pve.recent);
  check('L1-8 散射局口径归一（hits>shots 真实可达态）：{shots:1,hits:3} 入窗 {shots:1,hits:1}'
    + '（实测 ' + JSON.stringify(spr.pve.recent[2]) + '）、生涯累积 hits+=1（实测 '
    + spr.pve.hits + '）、save→load 往返一致=' + sprRt + '（整窗重置不误伤合法局）',
    JSON.stringify(spr.pve.recent) === JSON.stringify([{ shots: 10, hits: 4 }, { shots: 8, hits: 4 }, { shots: 1, hits: 1 }])
    && spr.pve.hits === 1 && sprRt);
})();

/* ============ L2 叙事模板逐字断言 ============ */
(function () {
  resetStorage();
  var T = AG.Ledger.TEMPLATES;
  function textOf(id) {
    for (var i = 0; i < T.length; i++) if (T[i].id === id) return T[i];
    return null;
  }
  function narrateWith(pvePatch, matchPatch) {
    var L = AG.Ledger.defaultLedger();
    if (pvePatch) {
      for (var k in pvePatch) {
        if (k === 'rivals') { for (var r in pvePatch.rivals) { L.rivals[r] = pvePatch.rivals[r]; } continue; }
        if (k === 'recent') { L.pve.recent = pvePatch.recent; continue; }
        if (k === 'two') { L.two = pvePatch.two; continue; }
        L.pve[k] = pvePatch[k];
      }
    }
    return AG.Ledger.narrate(L, matchPatch);
  }
  /* L2-1 逐模板逐字断言（给定构造输入 → 期望文本命中） */
  var cases = [
    ['firstWin', { wins: 1 }, { winner: 0 }, '首胜入账——炮手名册写下第一笔战功。'],
    ['streak3', { curStreak: 3 }, { winner: 0 }, '三连胜——连胜旗上又添一格刻痕。'],
    ['streak5', { curStreak: 5 }, { winner: 0 }, '五连胜！敌营听见你的炮声就压低电台。'],
    ['wins10', { wins: 10 }, { winner: 0 }, '十胜功成：这片战场记住你的落点了。'],
    ['games100', { games: 100 }, { winner: 1 }, '百战老兵：第 100 战落幕，每一炮都算数。'],
    ['revenge', { rivals: { ember: { games: 2, wins: 1, losses: 1, curStreak: 1, bestStreak: 1 } } },
      { winner: 0, persona: 'ember' }, '宿敌复仇：上一回败给烬桥，这一炮讨回来了。'],
    ['comeback', null, { winner: 0, winnerHp: 25, winnerHpMax: 100 }, '残血翻盘：一脚已在坟线边上，回手一炮定乾坤。'],
    ['swift', null, { winner: 0, rounds: 4 }, '第 4 回合速胜——快炮手不给对手留回合。'],
    ['lastShell', null, { winner: 0, ammoExhausted: true }, '弹尽险胜：打光最后一发火药，旗子还立着。'],
    ['steady3', { recent: [{ shots: 5, hits: 2 }, { shots: 10, hits: 4 }, { shots: 10, hits: 5 }] },
      { winner: 1 }, '三局连稳，炮不离弦——命中率压在战区水准之上。'],
    ['twoP1Win', { two: { games: 1, p1Wins: 1, p2Wins: 0 } }, { mode: 'two', winner: 0, rounds: 7 }, 'P1 拔得头筹——第 7 回合终结战斗。'],
    ['twoP2Win', { two: { games: 1, p1Wins: 0, p2Wins: 1 } }, { mode: 'two', winner: 1, rounds: 9 }, 'P2 后发制人——第 9 回合定下胜负。']
  ];
  var allOk = true;
  var detail = [];
  for (var c = 0; c < cases.length; c++) {
    var out = narrateWith(cases[c][1], cases[c][2]);
    var hit = out.indexOf(cases[c][3]) >= 0;
    if (!hit) { allOk = false; detail.push(cases[c][0] + '→' + JSON.stringify(out)); }
  }
  check('L2-1 逐模板逐字断言（' + cases.length + ' 条模板：给定构造输入→期望文本逐字命中）'
    + (allOk ? '' : ' 失配:' + detail.join('; ')), allOk);

  /* twoRivalry 三变体（games>=3 门 + 态势三分） */
  var r1 = narrateWith({ two: { games: 3, p1Wins: 2, p2Wins: 1 } }, { mode: 'two', winner: 0, rounds: 3 });
  var r2 = narrateWith({ two: { games: 3, p1Wins: 1, p2Wins: 2 } }, { mode: 'two', winner: 0, rounds: 3 });
  var r3 = narrateWith({ two: { games: 3, p1Wins: 1, p2Wins: 1 } }, { mode: 'two', winner: 0, rounds: 3 });
  var rGate = narrateWith({ two: { games: 2, p1Wins: 1, p2Wins: 1 } }, { mode: 'two', winner: 0, rounds: 3 });
  var rOk = r1.indexOf('生涯交锋 P1 2 : P2 1——P1 占据上风。') >= 0
    && r2.indexOf('生涯交锋 P1 1 : P2 2——P2 穷追猛打。') >= 0
    && r3.indexOf('生涯交锋 P1 1 : P2 1——势均力敌。') >= 0
    && rGate.length === 1; /* games<3 态势句不命中（仅胜方句） */
  check('L2-1b twoRivalry 态势句三变体逐字 + games>=3 门（2 局不命中）', rOk);

  /* L2-2 旗手可分辨对：累积相同（30/12）、窗口不同、真值可分 */
  var win = narrateWith({ recent: [{ shots: 10, hits: 4 }, { shots: 10, hits: 4 }, { shots: 10, hits: 4 }] }, { winner: 1 });
  var lose = narrateWith({ recent: [{ shots: 10, hits: 9 }, { shots: 10, hits: 1 }, { shots: 10, hits: 2 }] }, { winner: 1 });
  var acc = function (w) { var s = 0, h = 0; w.forEach(function (r) { s += r.shots; h += r.hits; }); return s + '/' + h; };
  check('L2-2 旗手可分辨对（累积相同 30/12）：[40%,40%,40%] 命中旗手句、[90%,10%,20%] 不命中'
    + '——逐局序列不可从累积恢复的可计算性承载（p1 轮 C1 处置）',
    acc([{ shots: 10, hits: 4 }, { shots: 10, hits: 4 }, { shots: 10, hits: 4 }]) === '30/12'
    && acc([{ shots: 10, hits: 9 }, { shots: 10, hits: 1 }, { shots: 10, hits: 2 }]) === '30/12'
    && win.indexOf('三局连稳，炮不离弦——命中率压在战区水准之上。') >= 0
    && lose.indexOf('三局连稳，炮不离弦——命中率压在战区水准之上。') === -1);

  /* L2-3 阈值边界（恰 40% 真 / 下一档假；谓词函数直断 ±1 翻转）
   * narrate 输出是文本数组——命中断言用全句元素 indexOf（元素级比较）。 */
  var STEADY_LINE = '三局连稳，炮不离弦——命中率压在战区水准之上。';
  var b40 = narrateWith({ recent: [{ shots: 5, hits: 2 }, { shots: 5, hits: 2 }, { shots: 5, hits: 2 }] }, {});
  var b20 = narrateWith({ recent: [{ shots: 5, hits: 1 }, { shots: 5, hits: 1 }, { shots: 5, hits: 1 }] }, {});
  var b104 = narrateWith({ recent: [{ shots: 10, hits: 4 }, { shots: 10, hits: 4 }, { shots: 10, hits: 4 }] }, {});
  var b103 = narrateWith({ recent: [{ shots: 10, hits: 3 }, { shots: 10, hits: 3 }, { shots: 10, hits: 3 }] }, {});
  var pred = AG.Ledger.steadyWindowOk;
  check('L2-3 阈值边界（恰 40% 真/阈值下一档假：5发2中 vs 5发1中、10发4中 vs 10发3中；'
    + '谓词 ±1 翻转：hits=4 真/hits=3 假——阈值 ' + AG.Ledger.STEADY_THRESHOLD + '）',
    b40.indexOf(STEADY_LINE) >= 0
    && b20.indexOf(STEADY_LINE) === -1
    && b104.indexOf(STEADY_LINE) >= 0 && b103.indexOf(STEADY_LINE) === -1
    && pred([{ shots: 10, hits: 4 }, { shots: 10, hits: 4 }, { shots: 10, hits: 4 }]) === true
    && pred([{ shots: 10, hits: 3 }, { shots: 10, hits: 3 }, { shots: 10, hits: 3 }]) === false);

  /* L2-4 窗口长度边界（2 局假） */
  var two = narrateWith({ recent: [{ shots: 10, hits: 4 }, { shots: 10, hits: 4 }] }, {});
  check('L2-4 窗口长度边界：2 局（窗口不满 3）旗手句不命中',
    two.indexOf(STEADY_LINE) === -1);

  /* L2-5 分母 0 降级（窗口含 shots=0 局假） */
  var z0 = narrateWith({ recent: [{ shots: 10, hits: 4 }, { shots: 0, hits: 0 }, { shots: 10, hits: 4 }] }, {});
  check('L2-5 分母 0 降级：窗口含 shots=0 局旗手句不命中（无炮不评稳）',
    z0.indexOf(STEADY_LINE) === -1);

  /* L2-6 优先级序（多模板命中按表序取首）：
   * {wins:10, curStreak:5} 胜局 → streak5 句在 wins10 句之前（表序承载）；
   * {wins:10, curStreak:3} → streak3 句在 wins10 句之前。 */
  var p1 = narrateWith({ wins: 10, curStreak: 5 }, { winner: 0, rounds: 2 });
  var p2 = narrateWith({ wins: 10, curStreak: 3 }, { winner: 0, rounds: 2 });
  check('L2-6 优先级序：五连胜+十胜同局命中时 narrate[0]=streak5 句（表序在前、wins10 在后）、'
    + '三连胜+十胜时 narrate[0]=streak3 句',
    p1.length >= 2 && p1[0] === '五连胜！敌营听见你的炮声就压低电台。'
    && p1.indexOf('十胜功成：这片战场记住你的落点了。') > 0
    && p2.length >= 2 && p2[0] === '三连胜——连胜旗上又添一格刻痕。'
    && p2.indexOf('十胜功成：这片战场记住你的落点了。') > 0);

  /* L2-7 确定性（同输入两次调用同输出；禁 Math.random 驱动机械可判） */
  var Ld = AG.Ledger.defaultLedger();
  Ld.pve.wins = 1; Ld.pve.curStreak = 3; Ld.pve.recent = [{ shots: 5, hits: 2 }, { shots: 5, hits: 2 }, { shots: 5, hits: 2 }];
  var mD = { winner: 0, rounds: 2, persona: 'frost' };
  var d1 = JSON.stringify(AG.Ledger.narrate(Ld, mD));
  var same = true;
  for (var di = 0; di < 20; di++) {
    if (JSON.stringify(AG.Ledger.narrate(Ld, mD)) !== d1) same = false;
  }
  check('L2-7 确定性断言：同输入 21 次调用输出逐字节相同（同数据同叙事——禁 Math.random 机械可判）', same);

  /* L2-8 视角分流：two 局输出不含任何 pve 族文本 */
  var twoOut = narrateWith({ two: { games: 3, p1Wins: 2, p2Wins: 1 } }, { mode: 'two', winner: 0, rounds: 3 });
  var pveOnly = T.filter(function (t) { return t.view === 'pve'; }).map(function (t) { return t.text(AG.Ledger.defaultLedger(), { winner: 0, rounds: 3, persona: 'ember' }); });
  var noLeak = true;
  for (var ti = 0; ti < twoOut.length; ti++) {
    for (var pi = 0; pi < pveOnly.length; pi++) {
      if (twoOut[ti] === pveOnly[pi]) noLeak = false;
    }
  }
  check('L2-8 视角分流：two 局输出逐条 ∉ pve 族文本池（two 不复用单人句——模板 view 字段承载）',
    noLeak && twoOut.length >= 2);
})();

/* ============ L3 存储面防御（settings 纪律同构） ============ */
(function () {
  /* L3-1 损坏 JSON */
  resetStorage();
  global.localStorage.setItem(AG.Ledger.KEY, '{not valid ledger json!!');
  var threw1 = null, l1 = null;
  try { l1 = AG.Ledger.load(); } catch (e) { threw1 = e; }
  var d = AG.Ledger.defaultLedger();
  check('L3-1 损坏 JSON：load=默认表、零异常（' + (threw1 ? threw1.message : 'null') + '）',
    !threw1 && l1.pve.wins === 0 && l1.pve.games === 0 && l1.events.swapUsed === 0);

  /* L3-2 非法字段逐个降级、合法字段保留 */
  resetStorage();
  setLedgerRaw({
    version: 1,
    pve: { games: 'x', wins: -3, losses: 2.5, shots: 30, hits: 12, curStreak: null, bestStreak: 4, fastestWinRounds: -1 },
    two: { games: 3, p1Wins: 'no', p2Wins: 1 },
    rivals: { ember: { games: 2, wins: true, losses: 1 }, frost: 'bad' },
    weapons: { 0: { fired: 5, hits: 2 }, 9: { fired: 1, hits: 'x' } },
    events: { swapUsed: 2, echoUsed: -1 }
  });
  var l2 = AG.Ledger.load();
  check('L3-2 非法字段逐个降级、合法字段保留（games="x"→0 wins=-3→0 losses=2.5→0；'
    + 'shots=30/hits=12 保留 curStreak=null→0 bestStreak=4 保留；two games=3 保留；'
    + 'rivals ember games=2 保留 frost 坏表落默认；weapons[0]={5,2} 保留；events swap=2 保留）',
    l2.pve.games === 0 && l2.pve.wins === 0 && l2.pve.losses === 0
    && l2.pve.shots === 30 && l2.pve.hits === 12 && l2.pve.curStreak === 0 && l2.pve.bestStreak === 4
    && l2.pve.fastestWinRounds === 0
    && l2.two.games === 3 && l2.two.p1Wins === 0 && l2.two.p2Wins === 1
    && l2.rivals.ember.games === 2 && l2.rivals.ember.wins === 0 && l2.rivals.ember.losses === 1
    && l2.rivals.frost.games === 0
    && l2.weapons['0'].fired === 5 && l2.weapons['0'].hits === 2 && l2.weapons['9'].hits === 0
    && l2.events.swapUsed === 2 && l2.events.echoUsed === 0);

  /* L3-3 读写抛异常 */
  setStorage(throwingStorage());
  var threw2 = null, l3 = null;
  try { l3 = AG.Ledger.load(); } catch (e) { threw2 = e; }
  var threw3 = null, saved = null;
  try { saved = AG.Ledger.save(d); } catch (e) { threw3 = e; }
  check('L3-3 读写抛异常：load=默认表、save=false、零异常（异常不外抛）',
    !threw2 && !threw3 && l3.pve.wins === 0 && saved === false);

  /* L3-4 无 localStorage 环境 */
  delete global.localStorage;
  var threw4 = null, l4 = null;
  try { l4 = AG.Ledger.load(); } catch (e) { threw4 = e; }
  var threw5 = null, saved2 = null;
  try { saved2 = AG.Ledger.save(d); } catch (e) { threw5 = e; }
  check('L3-4 无 localStorage 环境：load=默认表、save=false、零异常',
    !threw4 && !threw5 && l4.pve.wins === 0 && saved2 === false);

  /* L3-5 record 在存储抛异常态仍返回完整结果（不向游戏逻辑抛异常） */
  setStorage(throwingStorage());
  var rec = null, threw6 = null;
  try {
    rec = AG.Ledger.record(makeMatchGame({ winner: 0, shots: 3, hits: 2, round: 2 }));
  } catch (e) { threw6 = e; }
  check('L3-5 record 存储抛异常态静默降级：返回 {prev,curr,match,newMilestones} 完整结构'
    + '（会话内 curr 成立——首胜 newMilestones=[firstWin]）、零异常',
    !threw6 && rec && rec.curr.pve.wins === 1 && rec.newMilestones &&
    rec.newMilestones.indexOf('firstWin') >= 0 && rec.match.winner === 0);

  /* L3-6 KEY 域分立（第 3 轮 C6 处置——AC5「ledger 独立 KEY 不入 settings
   * 面板与 KEY 空间」受牵动锚声明的字面承载面）：两模块各自 KEY 字面
   * 同域共存不重合。注入「KEY 混用」（ledger KEY 写成 settings KEY——
   * ledger 数据直接覆盖 settings 存储域，settings.load normalize 落默认、
   * 玩家设置被静默清空）在此字面面转红（diag_settings L 组镜像复核）。 */
  check('L3-6 KEY 域分立：AG.Ledger.KEY="artillery-duel-ledger-v1" ≠ '
    + 'AG.Settings.KEY="artillery-duel-settings-v1"（独立 KEY 空间纪律——'
    + '实测 ' + AG.Ledger.KEY + ' vs ' + AG.Settings.KEY + '）',
    AG.Ledger.KEY === 'artillery-duel-ledger-v1'
    && AG.Settings.KEY === 'artillery-duel-settings-v1'
    && AG.Ledger.KEY !== AG.Settings.KEY);

  /* L3-7 KEY 双向行为隔离（同域 stub localStorage——「独立 KEY」的行为
   * 承载面）：settings 入表 → ledger 入账 → settings.load 逐字段不受
   * 扰动；反向 ledger 表在位 → settings save→load 往返 → ledger 分册
   * 不受扰动。KEY 混用注入时两向全红（ledger 表覆盖 settings 存储域 →
   * settings 读取落默认≠保存值）。 */
  resetStorage();
  AG.Settings.save({ volume: 0.75, muted: true, difficulty: 'elite', theme: 'desert', music: false, persona: 'frost' });
  var sB = AG.Settings.load();
  AG.Ledger.record(makeMatchGame({ winner: 0, shots: 4, hits: 2, round: 3 }));
  var sA = AG.Settings.load();
  var lS = AG.Ledger.load();
  var sameS = sB.volume === sA.volume && sB.muted === sA.muted
    && sB.difficulty === sA.difficulty && sB.theme === sA.theme
    && sB.music === sA.music && sB.persona === sA.persona;
  AG.Settings.save({ volume: 0.1, muted: false });
  var sBk = AG.Settings.load();
  var lBk = AG.Ledger.load();
  check('L3-7 KEY 双向行为隔离（同域存储）：settings 入表→ledger record→settings.load 逐字段不变'
    + '（volume=0.75/muted=true/elite/desert/music=false/frost 保持）、ledger 分册 wins=1 成立；'
    + '反向 settings save(0.1/false)→load 往返成立且 ledger wins=1 不受扰动',
    sameS && lS.pve.wins === 1 && lS.pve.games === 1
    && sBk.volume === 0.1 && sBk.muted === false
    && lBk.pve.wins === 1 && lBk.pve.games === 1);

  resetStorage();
})();

/* ============ L4 结算面接线（stub ctx 绘制调用日志） ============ */
/* 真实 gameover 泵局：startGame → 注入局内统计 → winner+overTimer 驱动
 * update 唯一转换漏斗（state='gameover' 时 AG.Ledger.record 已挂载）→
 * render 消费面 oplog 断言。 */
function finishMatch(mode, winner, opts) {
  opts = opts || {};
  resetStorage();
  if (opts.prevLedger) setLedgerRaw(opts.prevLedger);
  AG.Game.startGame(mode);
  var g = AG.Game.game;
  pump(30);
  g.phase = 'aim';
  if (opts.shots !== undefined) {
    g.stats.shots[0] = opts.shots;
    g.stats.hits[0] = opts.hits || 0;
    if (g.weaponUse && g.weaponUse[0]) {
      g.weaponUse[0].fired = opts.shots;
      g.weaponUse[0].hits = opts.hits || 0;
    }
  }
  if (opts.ammoExhaust) {
    /* 弹尽构造（真实判据路径的输入端）：武器域全集逐条目把胜者弹药置 0
     * （非无限条目）——ammoExhausted(tank) 的逐条目核走真实计算。 */
    var an = AG.Weapons.count() + AG.Weapons.ruleCount();
    for (var ai = 0; ai < an; ai++) {
      var ae = AG.Weapons.entryAt(ai);
      if (ae.ammo === Infinity || ae.ammo === undefined) continue;
      g.tanks[0].ammo[ae.id] = 0;
    }
  }
  if (opts.lowHp !== undefined) g.tanks[0].hp = opts.lowHp; /* 残血构造（真实 hp 提取输入端） */
  if (opts.persona) g.persona = opts.persona; /* record 前注入所选人格（宿敌分册归属） */
  g.winner = winner;
  g.overTimer = 0.01;
  pump(4);
  return g;
}

(function () {
  /* L4-1 真实转换漏斗挂载 + 消费面读到重叙文本（首胜局） */
  var g = finishMatch('pve', 0, { shots: 3, hits: 2 });
  var lr = g.ledgerResult;
  var mounted = g.state === 'gameover' && lr && lr.prev && lr.curr && lr.match
    && lr.curr.pve.wins === 1 && lr.curr.pve.recent.length === 1;
  check('L4-1 gameover 转换点挂载：record 单入口返回挂 game.ledgerResult（prev/curr/match/newMilestones 齐、'
    + 'wins=1 recent 1 局——demo 滤外真实泵局）', mounted);

  mainOplog.length = 0; /* 每帧消费面观测前清 oplog（正反态断言互不串扰） */
  AG.View.render(g, mainCtx);
  var narr1 = '首胜入账——炮手名册写下第一笔战功。';
  var narr2 = '第 1 回合速胜——快炮手不给对手留回合。';
  check('L4-2 消费面读到重叙文本：gameover 帧手账区绘制手账标题+首胜句+速胜句（round=1≤4）',
    hasText('—— 老兵手账 ——') && hasText(narr1) && hasText(narr2));
  check('L4-3 生涯里程碑横幅显形正态：首胜局（prev wins=0→curr 1）绘制横幅文本「★ 生涯里程碑：首胜」'
    + '（newMilestones=[' + (lr ? lr.newMilestones.join(',') : '-') + '] 列表驱动）',
    hasText('★ 生涯里程碑：首胜'));

  /* L4-4 反态：无新达成里程碑的胜局不绘制横幅 */
  var g2 = finishMatch('pve', 0, {
    shots: 3, hits: 2,
    prevLedger: { version: 1, pve: { games: 1, wins: 1, curStreak: 1, recent: [{ shots: 2, hits: 1 }] } }
  });
  var lr2 = g2.ledgerResult;
  mainOplog.length = 0;
  AG.View.render(g2, mainCtx);
  check('L4-4 横幅显形反态：非里程碑胜局（wins 1→2、curStreak 1→2——无阈值跨越'
    + ' newMilestones=[' + (lr2 ? lr2.newMilestones.join(',') : '-') + ']）不绘制横幅文本；'
    + '重叙行照常在（速胜句）',
    lr2 && lr2.newMilestones.length === 0 && !hasTextContaining('★ 生涯里程碑')
    && hasText('第 1 回合速胜——快炮手不给对手留回合。'));

  /* L4-5 第三构造态（p1 轮 C5 差集闭合）：败局达成百战显形（列表驱动无胜局限定） */
  var g3 = finishMatch('pve', 1, {
    prevLedger: { version: 1, pve: { games: 99, losses: 99 } }
  });
  var lr3 = g3.ledgerResult;
  mainOplog.length = 0;
  AG.View.render(g3, mainCtx);
  check('L4-5 败局达成百战横幅显形（§5.3 列表驱动）：第 100 局败局（games 99→100 跨越、'
    + 'newMilestones=[' + (lr3 ? lr3.newMilestones.join(',') : '-') + ']）绘制「★ 生涯里程碑：百战老兵」'
    + '——无胜局限定、胜局两态判据域外第三态闭合',
    lr3 && lr3.newMilestones.indexOf('games100') >= 0 && hasText('★ 生涯里程碑：百战老兵'));

  /* L4-6 newMilestones 纯函数正反态直断（达成判据可构造可断言） */
  var mk = function (p) { var L = AG.Ledger.defaultLedger(); for (var k in p) L.pve[k] = p[k]; return L; };
  var n1 = AG.Ledger.newMilestones(mk({ wins: 0 }), mk({ wins: 1 }));
  var n2 = AG.Ledger.newMilestones(mk({ wins: 1 }), mk({ wins: 2 }));
  var n3 = AG.Ledger.newMilestones(mk({ games: 99 }), mk({ games: 100 }));
  var n4 = AG.Ledger.newMilestones(mk({ bestStreak: 2 }), mk({ bestStreak: 3 }));
  var n5 = AG.Ledger.newMilestones(mk({ bestStreak: 4 }), mk({ bestStreak: 5 }));
  var n6 = AG.Ledger.newMilestones(mk({ wins: 9 }), mk({ wins: 10 }));
  var det = JSON.stringify(AG.Ledger.newMilestones(mk({ wins: 0 }), mk({ wins: 1 }))) === JSON.stringify(n1);
  check('L4-6 newMilestones 纯函数：firstWin 跨越=[' + n1 + ']、非跨越=[]、games100=[' + n3 + ']、'
    + 'streak3=[' + n4 + ']、streak5=[' + n5 + ']、wins10=[' + n6 + ']、同输入同输出=' + det,
    JSON.stringify(n1) === '["firstWin"]' && JSON.stringify(n2) === '[]'
    && JSON.stringify(n3) === '["games100"]' && JSON.stringify(n4) === '["streak3"]'
    && JSON.stringify(n5) === '["streak5"]' && JSON.stringify(n6) === '["wins10"]' && det);

  /* L4-7 弹尽/残血真实判据提取（第 3 轮 C4 处置——局面形态模板谓词的
   * 真实计算路径承载）：真实泵局 + 弹药域置零（武器域全集逐条目，经
   * finishMatch ammoExhaust）+ 残血注入（tanks[0].hp=20）→ matchOf 真实
   * 提取 ammoExhausted（winner tank 逐条目核）/winnerHp/winnerHpMax →
   * 结算面弹尽句+残血句齐显。prevLedger 5 胜局消里程碑占位（slice(0,3)
   * 三槽全给局面形态句）。注入「ammoExhausted 恒 false」「matchOf
   * winnerHp 恒 0」缺陷形态在此必红——L2-1 的 matchPatch 合成锚对此
   * 零判别（合成输入绕过真实提取），L2 模板层/L4 提取层分层互补。 */
  var g4x = finishMatch('pve', 0, { shots: 6, hits: 2, ammoExhaust: true, lowHp: 20,
    prevLedger: { version: 1, pve: { games: 5, wins: 5, curStreak: 1 } } });
  var lr4x = g4x.ledgerResult;
  mainOplog.length = 0;
  AG.View.render(g4x, mainCtx);
  check('L4-7 弹尽/残血真实判据提取：弹药域置零局 match.ammoExhausted=true（实测 '
    + (lr4x ? lr4x.match.ammoExhausted : '-') + '——武器域逐条目核，非 matchPatch 合成）、'
    + 'winnerHp=' + (lr4x ? lr4x.match.winnerHp : '-') + '/'
    + (lr4x ? lr4x.match.winnerHpMax : '-') + ' 真实提取 → 结算面弹尽句+残血句齐显',
    lr4x && lr4x.match.ammoExhausted === true && lr4x.match.winnerHp === 20
    && lr4x.match.winnerHpMax === 100
    && hasText('弹尽险胜：打光最后一发火药，旗子还立着。')
    && hasText('残血翻盘：一脚已在坟线边上，回手一炮定乾坤。'));

  /* L4-7b 谓词翻转对照态（±1 负向构造）：满弹药满血局 → 真实提取
   * ammoExhausted=false、winnerHp=100——弹尽/残血两句均不显形。 */
  var g4b = finishMatch('pve', 0, { shots: 6, hits: 2,
    prevLedger: { version: 1, pve: { games: 5, wins: 5, curStreak: 1 } } });
  var lr4b = g4b.ledgerResult;
  mainOplog.length = 0;
  AG.View.render(g4b, mainCtx);
  check('L4-7b 谓词翻转对照态：满弹药满血局 match.ammoExhausted=false（实测 '
    + (lr4b ? lr4b.match.ammoExhausted : '-') + '）、winnerHp='
    + (lr4b ? lr4b.match.winnerHp : '-') + '——弹尽句/残血句均不显形',
    lr4b && lr4b.match.ammoExhausted === false && lr4b.match.winnerHp === 100
    && !hasTextContaining('弹尽险胜') && !hasTextContaining('残血翻盘'));

  /* L4-8 timed 局采集（第 3 轮 C5 处置——「单人局（pve/timed/wild）入
   * pve 分册」goal 明文的 timed 构造态）：真实 timed 泵局（startGame
   * ('timed')→winner+overTimer 转换漏斗）入 pve 分册（games/wins/recent）
   * + match.mode='timed' + 结算面重叙行照常（timed 与 pve 共用漏斗——
   * 模式分支误改/漏斗挂载条件收窄缺陷形态在此必红；wild 构造态已有
   * L5-9 承载、pve 构造态已有 L4-1/L5-1 承载）。 */
  var g4t = finishMatch('timed', 0, { shots: 3, hits: 2 });
  var lr4t = g4t.ledgerResult;
  mainOplog.length = 0;
  AG.View.render(g4t, mainCtx);
  check('L4-8 timed 局采集入 pve 分册：真实 timed 泵局经共用 gameover 漏斗 '
    + 'pve.games=1 wins=1 recent=[{3,2}]（实测 games='
    + (lr4t ? lr4t.curr.pve.games : '-') + ' wins='
    + (lr4t ? lr4t.curr.pve.wins : '-') + '）、match.mode='
    + (lr4t ? lr4t.match.mode : '-') + '、结算面重叙行照常（速胜句）',
    lr4t && lr4t.curr.pve.games === 1 && lr4t.curr.pve.wins === 1
    && JSON.stringify(lr4t.curr.pve.recent) === JSON.stringify([{ shots: 3, hits: 2 }])
    && lr4t.match.mode === 'timed' && hasTextContaining('速胜'));
  resetStorage();
})();

/* ============ L5 跨局累积 ============ */
(function () {
  /* L5-1 两局连胜累积 */
  resetStorage();
  AG.Ledger.record(makeMatchGame({ winner: 0, shots: 3, hits: 2, round: 5 }));
  AG.Ledger.record(makeMatchGame({ winner: 0, shots: 4, hits: 2, round: 3 }));
  var l5 = AG.Ledger.load();
  check('L5-1 两连胜累积：wins=2 curStreak=2 bestStreak=2 fastestWinRounds=3（min 语义）、'
    + 'recent=[{3,2},{4,2}]、宿敌分册 neutral（stub 无所选人格）games=2 curStreak=2',
    l5.pve.wins === 2 && l5.pve.curStreak === 2 && l5.pve.bestStreak === 2
    && l5.pve.fastestWinRounds === 3
    && JSON.stringify(l5.pve.recent) === JSON.stringify([{ shots: 3, hits: 2 }, { shots: 4, hits: 2 }])
    && l5.rivals.neutral.games === 2 && l5.rivals.neutral.curStreak === 2 && l5.rivals.neutral.wins === 2);

  /* L5-2 败局清零 + 分册分流 */
  AG.Ledger.record(makeMatchGame({ winner: 1, shots: 6, hits: 1, round: 9 }));
  var l6 = AG.Ledger.load();
  check('L5-2 败局清零：curStreak=0（连胜断）、losses=1、bestStreak 保持 2、'
    + '宿敌分册 neutral losses=1 curStreak=0、games=3、fastestWinRounds 不被败局更新',
    l6.pve.curStreak === 0 && l6.pve.losses === 1 && l6.pve.bestStreak === 2
    && l6.pve.fastestWinRounds === 3
    && l6.rivals.neutral.losses === 1 && l6.rivals.neutral.curStreak === 0 && l6.rivals.neutral.games === 3);

  /* L5-3 宿敌分册按人格独立（persona 与 AG.Rivals 人格表 id 同源） */
  AG.Ledger.record(makeMatchGame({ winner: 0, persona: 'ember', shots: 5, hits: 3, round: 4 }));
  var l7 = AG.Ledger.load();
  check('L5-3 宿敌分册独立：ember 局入 ember 分册（games=1 wins=1 curStreak=1）'
    + '而 neutral 分册不扰动（games 仍 3）——per-persona 交锋/胜败/连胜',
    l7.rivals.ember.games === 1 && l7.rivals.ember.wins === 1 && l7.rivals.ember.curStreak === 1
    && l7.rivals.neutral.games === 3);

  /* L5-4 弹种谱 + 事件计数累积（域外索引防御跳过） */
  var g8 = makeMatchGame({ winner: 0, shots: 2, hits: 1, round: 2 });
  g8.weaponUse = (function () {
    var arr = [];
    for (var i = 0; i < 10; i++) arr.push({ fired: 0, hits: 0 });
    arr[0] = { fired: 2, hits: 1 };
    arr[9] = { fired: 1, hits: 0 };
    arr[99] = { fired: 7, hits: 7 }; /* 域外：防御跳过 */
    return arr;
  })();
  g8.ledgerEvents = { swapUsed: 0, echoUsed: 1, bogus: 5 };
  AG.Ledger.record(g8);
  var l8 = AG.Ledger.load();
  check('L5-4 弹种谱/事件累积：weapons[0]={2,1}、echo 谱位 weapons[9].fired=1（不缺谱位）、'
    + '域外 idx 99 防御跳过、events.echoUsed=1（未知事件 key 忽略）',
    l8.weapons['0'].fired === 2 && l8.weapons['0'].hits === 1
    && l8.weapons['9'].fired === 1 && l8.events.echoUsed === 1 && l8.events.swapUsed === 0);

  /* L5-5 全表往返一致（save→load round-trip） */
  var rt = AG.Ledger.save(l8) && JSON.stringify(AG.Ledger.load()) === JSON.stringify(l8);
  check('L5-5 全表往返一致：save(l8)→load() JSON 相等（持久化无字段漂移）', rt);

  /* L5-6 真实双局跨局（pve 局 persona 注入 ember：胜→败序列的宿敌分册轨迹） */
  resetStorage();
  finishMatch('pve', 0, { shots: 4, hits: 2, persona: 'ember' });
  AG.Game.startGame('pve');
  var gb = AG.Game.game;
  pump(20);
  gb.phase = 'aim';
  gb.persona = 'ember';
  gb.stats.shots[0] = 5; gb.stats.hits[0] = 0;
  gb.winner = 1; gb.overTimer = 0.01;
  pump(4);
  var l9 = AG.Ledger.load();
  check('L5-6 真实双局跨局：首局胜（finishMatch 漏斗）+ 次局败（真实转换漏斗）→ ember 分册'
    + 'games=2 wins=1 losses=1 curStreak=0（败局清零）、pve.games=2、recent 2 局',
    l9.rivals.ember.games === 2 && l9.rivals.ember.wins === 1 && l9.rivals.ember.losses === 1
    && l9.rivals.ember.curStreak === 0 && l9.pve.games === 2 && l9.pve.recent.length === 2);
  resetStorage();

  /* L5-7 真实发射链路谱计数（fire 唯一漏斗的计数点行为承载）：
   * wild 局（规则武器入池）平地确定性基座，四段发射序列——
   *   ①标准弹发射 → weapons 谱位 0 的 fired 局内计数 +1；
   *   ②swap（idx 8）发射（无弹丸但消耗成立）→ 谱位 8 fired +1、
   *     events.swapUsed +1；
   *   ③echo（idx 9）无回响拒绝态 → 不计发射（拒绝前置）、谱位 9 fired
   *     保持 0、echoUsed 保持 0；
   *   ④注入对手记录后 echo 发射成立 → 谱位 9 fired +1、echoUsed +1、
   *     弹丸谱位 ledgerIdx=9（命中归属按发射动作——weapon 已替换为
   *     标准弹定义而谱位仍 echo）。 */
  var gl = freshFlatWildGame();
  gl.selectWeapon(0); gl.firePressed();
  var afterStd = gl.weaponUse[0].fired;
  gl.projectiles.length = 0; gl.phase = 'aim';
  gl.selectWeapon(8); gl.firePressed();
  var afterSwap = gl.weaponUse[8].fired;
  var afterSwapEv = gl.ledgerEvents.swapUsed;
  gl.phase = 'aim';
  gl.selectWeapon(9); gl.firePressed();
  var afterEchoRej = gl.weaponUse[9].fired;
  var afterEchoRejEv = gl.ledgerEvents.echoUsed;
  gl.phase = 'aim';
  gl.lastShot[1] = { angle: 30, power: 50 };
  gl.selectWeapon(9); gl.firePressed();
  var echoProj = gl.projectiles.length > 0 ? gl.projectiles[0] : null;
  check('L5-7 真实发射链路谱计数：标准弹 fired[0]=1、swap fired[8]=1/swapUsed=1（无弹丸消耗成立）、'
    + 'echo 拒绝态不计（fired[9]=0/echoUsed=0）、echo 成立态 fired[9]=1/echoUsed=1 且弹丸 ledgerIdx=9'
    + '（实测 ' + afterStd + '/' + afterSwap + '/' + afterSwapEv + '/' + afterEchoRej + '/'
    + afterEchoRejEv + '/' + (echoProj ? echoProj.ledgerIdx : '-') + '）',
    afterStd === 1 && afterSwap === 1 && afterSwapEv === 1
    && afterEchoRej === 0 && afterEchoRejEv === 0
    && echoProj && echoProj.ledgerIdx === 9);

  /* L5-8 真实命中链路谱 hits（爆炸结算点按发射谱位归属的行为承载）：
   * 平地直击构造——近水平快弹（angle=5/power=100）打在炮口前方 50px 的
   * AI 坦克（tankHitRadius=17.5 直击域、弹道 60px 内下坠 <9px 在域内），
   * 泵帧飞行至 classify→tank 直击→applyExplosion → weaponUse[0].hits +1。 */
  var g8r = freshFlatWildGame();
  g8r.tanks[0].angle = 5; g8r.tanks[0].power = 100;
  g8r.tanks[0].barrel.angle = 5; g8r.tanks[0].barrel.power = 100;
  var muzzle = { x: g8r.tanks[0].x + Math.cos(5 * Math.PI / 180) * 30 };
  /* 判定中心（t1.y-10=590，t1 贴地 600）对准弹道下落段（解析解弹行 252px
   * 处 y=590）。直击几何事实：classify 判定圆（tankHitRadius=17.5px）先于
   * dmgAt 满伤域（dist<14）被弹丸进入（物理子步位移 2.57px<3.5px 环带宽）
   * ——直击伤害落在 dmgAt 衰减带（实测 ~23/34），不锚满伤值；锚面判据是
   * 谱 hits 的发射谱位归属与真实爆炸结算掉血。 */
  g8r.tanks[1].x = muzzle.x + 252; g8r.tanks[1].y = 600;
  g8r.selectWeapon(0);
  g8r.firePressed();
  for (var fi = 0; fi < 120 && g8r.state === 'play' && g8r.phase === 'flight'; fi++) {
    capturedTick(1 / 60);
  }
  var hitsGot = g8r.weaponUse[0].hits;
  var hp1 = g8r.tanks[1].hp;
  check('L5-8 真实命中链路谱 hits：直击 AI → 谱位 0 hits=1（发射谱位归属）、'
    + 'AI 真实掉血（直击衰减带 60<hp<100——实测 hp=' + hp1.toFixed(1) + '）、stats.hits 同步'
    + '（实测 hits=' + hitsGot + '）',
    hitsGot === 1 && g8r.stats.hits[0] === 1 && hp1 > 60 && hp1 < 100);
  resetStorage();

  /* L5-9 真实散射局跨局一致（第 2 轮 C1 处置——真实可达态的全链路承载）：
   * 三连散射（idx 3，spread 3×4.5°）平地近距直击构造（参数扫描校准：
   * angle=5/power=100、AI 置炮口前方 70px——三弹散布 ~5.5px 均入直击
   * 判定域、逐弹独立 stats.hits+1、伤害 ~33 不致死不挡后续计数）→
   * 真实可达态 stats={shots:1,hits:3}（hits>shots）→ 注入 winner 走
   * gameover 转换漏斗采集，断言：
   *   ①真实链路复现 hits>shots（C1 前提实证）；
   *   ②record 后 lr.curr.pve.recent 尾元素 {shots:1,hits:1}（口径归一）；
   *   ③会话内 curr 与持久化 load 的 recent 逐字节相等（C1 缺陷②：
   *     narrate 读未再归一的会话内值、与下一局读回行为分裂——一致性
   *     闭合判据）；
   *   ④前置两局正常历史保留（C1 缺陷①：散射局曾触发 normalizeRecent
   *     整窗重置把历史静默清空）；
   *   ⑤生涯累积命中率有界 ≤100%（C1 缺陷④）。 */
  resetStorage();
  finishMatch('pve', 0, { shots: 10, hits: 4, persona: 'neutral', round: 2 });
  /* 前置第二局（record 单入口合成输入——L5-1 先例同构）：recent 塞到
   * 2 局 {10,4},{8,4}，散射局 push 归一元素后满 3 局窗。 */
  AG.Ledger.record(makeMatchGame({ winner: 1, shots: 8, hits: 4, round: 4 }));
  global.location.search = '?wild=1&wildSeed=4242';
  AG.Game.startGame('wild');
  var gs = AG.Game.game;
  gs.terrain = flatTerrain(600);
  gs.tanks[0].x = 340; gs.tanks[0].y = 600;
  gs.tanks[1].x = 940; gs.tanks[1].y = 600;
  gs.wind = 0;
  pump(10);
  gs.phase = 'aim';
  gs.tanks[0].angle = 5; gs.tanks[0].power = 100;
  gs.tanks[0].barrel.angle = 5; gs.tanks[0].barrel.power = 100;
  var smuzzle = { x: gs.tanks[0].x + Math.cos(5 * Math.PI / 180) * 30 };
  gs.tanks[1].x = smuzzle.x + 70; gs.tanks[1].y = 600;
  gs.selectWeapon(3);
  gs.firePressed();
  for (var si = 0; si < 240 && gs.state === 'play' && gs.phase === 'flight'; si++) {
    capturedTick(1 / 60);
  }
  var spreadOk = gs.stats.shots[0] === 1 && gs.stats.hits[0] === 3;
  /* 谱位 3 发射谱计数（第 3 轮 C3 处置判据扩展——fire 唯一漏斗计数点对
   * 散射谱位的真实链路承载）：一次散射发射 fired[3]=1；三弹丸全中直击
   * 逐弹独立命中归属谱位 3（弹丸口径事实计数，不经 hitRatioOf 归一——
   * L1-8 归一只作用于入窗口径）。注入「fire 计数点对谱位 3 失效」在此红
   * （L5-7 代表格 0/8/9 对该注入零判别——C3 缺陷域闭合）。 */
  var spreadFired = gs.weaponUse[3].fired;
  var spreadWHits = gs.weaponUse[3].hits;
  gs.winner = 0; gs.overTimer = 0.01;
  /* 直击档 hitStop 0.09s（JUICE_TIERS.direct）期间 timeScale=0——overTimer
   * 递减冻结，泵帧须跨过顿帧窗（12 帧 = 0.2s > 0.09s + 转换帧裕量）。 */
  pump(12);
  var lrs = gs.ledgerResult;
  var pers = AG.Ledger.load();
  var sessEq = lrs && JSON.stringify(lrs.curr.pve.recent) === JSON.stringify(pers.pve.recent);
  var prevKept = pers.pve.recent.length === 3
    && pers.pve.recent[0].shots === 10 && pers.pve.recent[0].hits === 4
    && pers.pve.recent[1].shots === 8 && pers.pve.recent[1].hits === 4
    && pers.pve.recent[2].shots === 1 && pers.pve.recent[2].hits === 1;
  check('L5-9 真实散射局跨局一致：三连散射直击复现 stats={1,3}（实测 ' + gs.stats.shots[0]
    + '/' + gs.stats.hits[0] + '）、谱位 3 发射谱计数 fired[3]=' + spreadFired
    + ' hits[3]=' + spreadWHits + '（C3 处置——fire 漏斗真实承载）→ 转换点采集入窗 '
    + '{shots:1,hits:1}（实测尾元素 ' + JSON.stringify(pers.pve.recent[2]) + '）、'
    + '会话内=持久化=' + sessEq + '、前置两局历史保留=' + prevKept + '、生涯命中率有界（'
    + pers.pve.shots + '/' + pers.pve.hits + '）',
    spreadOk && lrs && sessEq && prevKept
    && spreadFired === 1 && spreadWHits === 3
    && pers.pve.hits <= pers.pve.shots
    && lrs.curr.pve.recent[2].shots === 1 && lrs.curr.pve.recent[2].hits === 1);
  resetStorage();

  /* L5-10 echo 谱位命中归属（第 2 轮 C2 处置——谱位归属全称主张的第 2
   * 构造态）：game.js 爆炸结算点按 projectile.ledgerIdx（发射时谱位）
   * 归属——echo 成立发射的弹丸 weapon 已替换为标准弹定义而 ledgerIdx 携
   * 9（发射动作归属）。注入「命中归属恒谱位 0」缺陷
   * （weaponUse[projectile.ledgerIdx]→weaponUse[0]，echo 谱位 9 命中错
   * 位记进标准弹谱位）后本锚必红（L5-8 标准弹直击谱位 0 恰好不受该注入
   * 影响——代表格锚零判别力的形态，双谱位构造态闭合）。
   * 构造：L5-8 同构平地直击基座（angle=5/power=100、AI 置炮口前方
   * 252px 弹道下落段）+ echo 成立前置（注入对手 lastShot[1] 征用源），
   * 玩家 selectWeapon(9) 发射 → 弹丸 ledgerIdx=9、weapon=标准弹定义 →
   * 直击 AI → weaponUse[9].hits=1 且 weaponUse[0].hits=0（错位未发生）。 */
  resetStorage();
  var ge = freshFlatWildGame();
  ge.tanks[0].angle = 5; ge.tanks[0].power = 100;
  ge.tanks[0].barrel.angle = 5; ge.tanks[0].barrel.power = 100;
  var emuzzle = { x: ge.tanks[0].x + Math.cos(5 * Math.PI / 180) * 30 };
  ge.tanks[1].x = emuzzle.x + 252; ge.tanks[1].y = 600;
  ge.lastShot[1] = { angle: 5, power: 100 }; /* echo 征用源（对手上一回合发射参数） */
  ge.selectWeapon(9);
  ge.firePressed();
  var eProj = ge.projectiles.length > 0 ? ge.projectiles[0] : null;
  for (var ei = 0; ei < 120 && ge.state === 'play' && ge.phase === 'flight'; ei++) {
    capturedTick(1 / 60);
  }
  var echoHit9 = ge.weaponUse[9].hits;
  var echoHit0 = ge.weaponUse[0].hits;
  check('L5-10 echo 谱位命中归属：echo 成立发射（弹丸 ledgerIdx=' + (eProj ? eProj.ledgerIdx : '-')
    + '、weapon 已换标准弹定义）直击 AI → 谱位 9 hits=' + echoHit9 + '、谱位 0 hits='
    + echoHit0 + '（错位未发生——「恒谱位 0」注入向量必红）、AI 真实掉血（hp='
    + ge.tanks[1].hp.toFixed(1) + '）、stats.hits 同步=' + ge.stats.hits[0],
    eProj && eProj.ledgerIdx === 9 && echoHit9 === 1 && echoHit0 === 0
    && ge.tanks[1].hp > 60 && ge.tanks[1].hp < 100 && ge.stats.hits[0] === 1);
  resetStorage();

  /* L5-11 集束谱位发射计数（第 3 轮 C3 处置——多弹丸弹种第 2 构造态，
   * 谱位 2）：selectWeapon(2)+firePressed → fire 唯一漏斗计数点 fired[2]=1
   * （发射动作计 1 次——集束 5 子弹是母弹分裂、发射口径不膨胀）、标准弹
   * 谱位 0 保持 0（本局未发射）、母弹 ledgerIdx=2 且落地分裂子弹显式
   * 继承母弹谱位（game.js splitCluster ledgerIdx: parent.ledgerIdx——
   * 全部子母弹 ledgerIdx=2，爆炸结算归属面同源）。注入「fire 计数点对
   * 谱位 2 失效」在此红（散射锚 L5-9 对该注入零判别——谱位 2/3 各持
   * 独立防线）。 */
  var gcl = freshFlatWildGame();
  gcl.selectWeapon(2); gcl.firePressed();
  var clFired = gcl.weaponUse[2].fired;
  var clFired0 = gcl.weaponUse[0].fired;
  var clProj = gcl.projectiles.length > 0 ? gcl.projectiles[0].ledgerIdx : null;
  var subSeen = false;
  for (var ci = 0; ci < 300 && gcl.state === 'play' && gcl.phase === 'flight'; ci++) {
    capturedTick(1 / 60);
    for (var cj = 0; cj < gcl.projectiles.length; cj++) {
      if (gcl.projectiles[cj].sub) { subSeen = true; break; }
    }
    if (subSeen) break;
  }
  var clAll2 = true;
  for (var ck = 0; ck < gcl.projectiles.length; ck++) {
    if (gcl.projectiles[ck].ledgerIdx !== 2) clAll2 = false;
  }
  check('L5-11 集束谱位发射计数（C3 处置谱位 2 构造态）：fired[2]=' + clFired
    + '（fire 漏斗计 1 次——发射口径不随 5 子弹分裂膨胀）、fired[0]=' + clFired0
    + '（未发射保持 0）、母弹 ledgerIdx=' + clProj + ' 且分裂子弹显式继承'
    + '（subSeen=' + subSeen + ' 现存弹丸 ledgerIdx 全=2=' + clAll2 + '——爆炸归属同源）',
    clFired === 1 && clFired0 === 0 && clProj === 2 && subSeen && clAll2);
  resetStorage();
})();

if (failures.length > 0) {
  console.log('LEDGER_DIAG_FAIL (' + failures.length + ')');
  process.exit(1);
}
console.log('LEDGER_DIAG_OK');
