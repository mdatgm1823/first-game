/* 设置持久化与设置面板的机械锚（开发工具，node 运行，无 DOM 依赖）：
 * stub canvas/document + 可注入形态的 stub localStorage，加载全部产品模块：
 *   S 组（往返一致性——AC2「修改后重新 load 全部字段往返一致」）：
 *     S1 全字段 save→load 往返一致（volume/muted/difficulty/theme/music/
 *     persona）；
 *     S2 逐字段修改后 load 读回一致且其余字段不受扰动；
 *   E 组（防御降级——AC2「存储不可用/读写抛异常 → 静默降级默认值且零异常」）：
 *     E1 无 localStorage 环境（未定义）：load=默认、save=false、零异常；
 *     E2 getItem/setItem 抛异常：load=默认、save=false、零异常；
 *     E3 存储 JSON 损坏：load=默认、零异常；
 *     E4 字段非法（类型错/越界/未知枚举）：逐字段降级默认、合法字段保留；
 *   P 组（设置面板——AC3「面板按钮经 buttonAt 命中面机械可测、调整立即
 *      生效且写入持久化」）：经 buttonAt 命中面逐按钮驱动：
 *     P1 菜单含设置入口、点击打开面板（按钮面切换为面板面）；
 *     P2 音量按钮循环：AG.Audio 生效音量与存储同步走 5 档循环；
 *     P3 静音/难度/音乐按钮：生效面与存储同步翻转/循环；
 *     P4 地形偏好按钮：循环 + 偏好真实进入下一局（themeName 接线面）；
 *     P5 返回按钮：关闭面板回菜单面；
 *     P6 菜单态面板在位按 Esc：先关面板留在菜单（面板优先、不触发 toMenu
 *        重置副作用）——经 Input 层真实 keydown 监听器驱动。
 *   A 组（boot 恢复接线）：预置存储后重新 eval game.js（真实 boot 路径），
 *     断言音量/静音/难度/偏好/人格恢复生效（A1——persona 读侧恢复面：
 *     loadSettingsInto 的 normalize 行被删后所选人格刷新即静默回落中立）、
 *     坏值不致死（A2：损坏 JSON 下 boot 后全默认值）且坏人格 id 经
 *     AG.Rivals.normalize 兜底回中立（A3）。
 *   L 组（KEY 空间隔离复核——artillery-11/db 第 3 轮 C6 处置）：ledger
 *     独立 KEY 不入 settings KEY 空间的受牵动锚声明在本锚有判别力——
 *     L1 KEY 字面分立 + L2 双向行为隔离（ledger 入账不扰动 settings 域、
 *     反向亦然；注入「KEY 混用」两向全红，diag_ledger L3-6/L3-7 镜像）。
 * 用法: node scripts/diag_settings.js */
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
function pressKey(key) {
  var ev = { key: key, preventDefault: function () {} };
  for (var i = 0; i < keydownHandlers.length; i++) keydownHandlers[i](ev);
}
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

/* —— 可注入 stub localStorage —— */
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

var MODULES = ['util.js', 'tokens.js', 'audio.js', 'settings.js', 'terrain.js', 'weapons.js', 'wild.js', 'ai.js', 'rivals.js', 'ledger.js', 'view.js', 'input.js', 'game.js'];
function loadModules() {
  MODULES.forEach(function (f) { eval(fs.readFileSync(path.join(SRC, f), 'utf8')); });
}

setStorage(mapStorage());
loadModules();

var failures = [];
function check(name, cond) {
  if (!cond) failures.push(name);
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + name);
}

/* —— S 组：往返一致性 —— */
(function () {
  var patch = { volume: 0.75, muted: true, difficulty: 'elite', theme: 'desert', music: false, persona: 'frost' };
  var saved = AG.Settings.save(patch);
  var out = AG.Settings.load();
  var ok = saved === true
    && out.volume === 0.75 && out.muted === true && out.difficulty === 'elite'
    && out.theme === 'desert' && out.music === false && out.persona === 'frost';
  check('S1 全字段 save→load 往返一致（volume=0.75 muted=true difficulty=elite theme=desert music=false persona=frost）', ok);

  var patch2 = { volume: 0, muted: false, difficulty: 'rookie', theme: 'snow', music: true, persona: 'ember' };
  AG.Settings.save(patch2);
  var out2 = AG.Settings.load();
  var ok2 = out2.volume === 0 && out2.muted === false && out2.difficulty === 'rookie'
    && out2.theme === 'snow' && out2.music === true && out2.persona === 'ember';
  check('S2 逐字段改写后读回一致（volume=0 muted=false rookie/snow/music=true persona=ember）', ok2);
})();

/* —— E 组：防御降级（每形态换一次 stub storage 重新加载模块） —— */

/* E1 无 localStorage 环境 */
(function () {
  delete global.localStorage;
  var threw = null;
  var out = null;
  try { out = AG.Settings.load(); } catch (e) { threw = e; }
  var d = AG.Settings.defaults();
  var okLoad = out.volume === d.volume && out.muted === d.muted && out.difficulty === d.difficulty
    && out.theme === d.theme && out.music === d.music;
  var threwSave = null;
  var saved = null;
  try { saved = AG.Settings.save({ volume: 1 }); } catch (e) { threwSave = e; }
  check('E1 无 localStorage 环境：load=默认值、save=false、零异常（'
    + 'throw=' + (threw ? threw.message : 'null') + ' save=' + saved + ')',
    !threw && okLoad && !threwSave && saved === false);
})();

/* E2 读写抛异常 */
(function () {
  setStorage(throwingStorage());
  var threw = null;
  var out = null;
  try { out = AG.Settings.load(); } catch (e) { threw = e; }
  var d = AG.Settings.defaults();
  var okLoad = out.volume === d.volume && out.muted === d.muted && out.difficulty === d.difficulty
    && out.theme === d.theme && out.music === d.music;
  var threwSave = null;
  var saved = null;
  try { saved = AG.Settings.save({ muted: true }); } catch (e) { threwSave = e; }
  check('E2 存储读写抛异常：load=默认值、save=false、零异常（异常不外抛）',
    !threw && okLoad && !threwSave && saved === false);
})();

/* E3 存储 JSON 损坏 */
(function () {
  var s = mapStorage();
  s.setItem(AG.Settings.KEY, '{not valid json!!');
  setStorage(s);
  var threw = null;
  var out = null;
  try { out = AG.Settings.load(); } catch (e) { threw = e; }
  var d = AG.Settings.defaults();
  var ok = !threw && out.volume === d.volume && out.muted === d.muted
    && out.difficulty === d.difficulty && out.theme === d.theme && out.music === d.music;
  check('E3 存储内容 JSON 损坏：load 零异常且全默认值', ok);
})();

/* E4 字段非法：逐字段降级、合法字段保留 */
(function () {
  var s = mapStorage();
  s.setItem(AG.Settings.KEY, JSON.stringify({
    volume: 7.5,            /* 越界 → 默认 0.5 */
    muted: 'yes',           /* 非布尔 → 默认 false */
    difficulty: 'nightmare',/* 未知枚举 → 默认 veteran */
    theme: 'lava',          /* 未知枚举 → 默认 random */
    music: 1,               /* 非布尔 → 默认 true */
    persona: 'junk-id',     /* 未知枚举 → 默认 neutral */
    extra: 'junk'           /* 未知字段 → 丢弃 */
  }));
  setStorage(s);
  var out = AG.Settings.load();
  var ok = out.volume === 0.5 && out.muted === false && out.difficulty === 'veteran'
    && out.theme === 'random' && out.music === true && out.persona === 'neutral';
  var s2 = mapStorage();
  s2.setItem(AG.Settings.KEY, JSON.stringify({ volume: 0.25, difficulty: 'elite', persona: 'tomb' }));
  setStorage(s2);
  var out2 = AG.Settings.load();
  var keepOk = out2.volume === 0.25 && out2.difficulty === 'elite'
    && out2.muted === false && out2.theme === 'random' && out2.music === true
    && out2.persona === 'tomb';
  check('E4 非法字段逐字段降级默认（越界/类型错/未知枚举，含 persona 非法 id → neutral），合法字段原值保留', ok && keepOk);
})();

/* —— P 组：设置面板（恢复正常存储；重载模块让 boot 以干净状态起跑） —— */
setStorage(mapStorage());
loadModules();

/* P 组驱动 helper：buttonAt 命中面（AC3 机械可测面） */
function buttonById(g, id) {
  var list = AG.View.buttons(g);
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === id) return list[i];
  }
  return null;
}
function clickViaButtonAt(g, id) {
  var b = buttonById(g, id);
  if (!b) return false;
  var hit = AG.View.buttonAt(g, b.x + b.w / 2, b.y + b.h / 2); /* 中心点命中 */
  if (!hit || hit.id !== id) return false;
  g.buttonClick(id);
  return true;
}
function storedJson() {
  return JSON.parse(global.localStorage.getItem(AG.Settings.KEY) || '{}');
}

(function () {
  var g = AG.Game.game;
  if (g.state !== 'menu') AG.Game.toMenu();
  g.settingsOpen = false;

  /* P1 设置入口 */
  var opened = clickViaButtonAt(g, 'settings');
  var panelNow = buttonById(g, 'vol') !== null && buttonById(g, 'back') !== null;
  check('P1 菜单设置入口（buttonAt 命中）打开面板：settingsOpen=' + g.settingsOpen
    + ' 且按钮面切换为面板按钮（vol/back 在命中面）', opened && g.settingsOpen && panelNow);

  /* P2 音量循环：生效音量与存储同步（5 档循环回起点） */
  var v0 = AG.Audio.volume();
  var seq = [v0];
  for (var i = 0; i < 5; i++) {
    clickViaButtonAt(g, 'vol');
    seq.push(AG.Audio.volume());
  }
  var cycleOk = seq[5] === v0 && seq[1] !== v0;
  var storedVol = storedJson().volume;
  var volOk = Math.abs(storedVol - AG.Audio.volume()) < 1e-9;
  check('P2 音量按钮 5 档循环 ' + seq.map(function (v) { return Math.round(v * 100) + '%'; }).join('→')
    + '：生效音量（AG.Audio）与存储（' + storedVol + '）同步', cycleOk && volOk);

  /* P3 静音 / 难度 / 音乐 */
  clickViaButtonAt(g, 'mute');
  var muteOk = g.muted === true && storedJson().muted === true && AG.Audio.isMuted() === true;
  clickViaButtonAt(g, 'mute');
  var muteOk2 = g.muted === false && storedJson().muted === false;
  var dSeq = [g.difficulty];
  for (var j = 0; j < 3; j++) {
    clickViaButtonAt(g, 'diff');
    dSeq.push(g.difficulty);
  }
  var diffOk = dSeq[3] === dSeq[0] && dSeq[1] !== dSeq[0]
    && storedJson().difficulty === g.difficulty;
  clickViaButtonAt(g, 'music');
  var musicOff = AG.Audio.musicEnabled() === false && storedJson().music === false;
  clickViaButtonAt(g, 'music');
  var musicOn = AG.Audio.musicEnabled() === true && storedJson().music === true;
  check('P3 静音键（' + muteOk + '/' + muteOk2 + '）难度循环 ' + dSeq.join('→')
    + '、音乐开→关→开（生效面与存储三向同步）', muteOk && muteOk2 && diffOk && musicOff && musicOn);

  /* P4 地形偏好循环 + 偏好真实进入下一局（接线面） */
  clickViaButtonAt(g, 'theme'); /* random → grassland */
  var th1 = g.settingsView.theme;
  clickViaButtonAt(g, 'theme'); /* grassland → desert */
  var th2 = g.settingsView.theme;
  var thStored = storedJson().theme === th2;
  AG.Game.startGame(false);
  var g2 = AG.Game.game;
  var themeApplied = g2.state === 'play' && g2.themeName === th2; /* 偏好 → 本局主题 */
  var appliedName = g2.themeName; /* 快照（下一局开局会覆盖同一单例的 themeName） */
  /* 回菜单（game 对象面 toMenu），面板内循环回 random（desert→snow→random）。
   * toMenu 触发回菜单径向擦除转场：转场进行中按钮点击被吞（i1 转场语义），
   * 泵帧至转场完成再驱动面板按钮。 */
  g2.toMenu();
  for (var tw2 = 0; tw2 < 40 && AG.Game.game.trans.active; tw2++) capturedTick(1 / 60);
  var gm = AG.Game.game;
  gm.settingsOpen = true;
  var clicks = 0;
  while (gm.settingsView.theme !== 'random' && clicks < 5) {
    clickViaButtonAt(gm, 'theme');
    clicks++;
  }
  var backToRandom = gm.settingsView.theme === 'random' && clicks <= 3;
  AG.Game.startGame(false);
  var g3 = AG.Game.game;
  var inPool = AG.Terrain.THEMES.some(function (t) { return t.id === g3.themeName; });
  check('P4 地形偏好循环 ' + th1 + '→' + th2 + '（存储同步）且下一局 themeName=' + appliedName
    + ' 随偏好；绕回 random 后开局主题 ' + g3.themeName + ' 落在主题池内（随机档）',
    th1 === 'grassland' && th2 === 'desert' && thStored && themeApplied && backToRandom && inPool);

  /* P5 返回按钮关闭面板 */
  var gg = AG.Game.game;
  if (gg.state !== 'menu') gg.toMenu();
  for (var tw3 = 0; tw3 < 40 && gg.trans.active; tw3++) capturedTick(1 / 60); /* 等回菜单转场完成 */
  gg.settingsOpen = true;
  var closed = clickViaButtonAt(gg, 'back');
  var menuFace = buttonById(gg, 'start') !== null && buttonById(gg, 'vol') === null;
  check('P5 返回按钮关闭设置面板：settingsOpen=' + gg.settingsOpen + ' 且按钮面回到菜单', closed && !gg.settingsOpen && menuFace);

  /* P6 菜单态设置面板在位按 Esc：先关面板留在菜单（面板优先惯例），且
   * 不触发 toMenu 的重置副作用（menuTerrain 引用不变——旧语义 Esc 在
   * 菜单态走 toMenu 会重新生成地形）。 */
  gg.settingsOpen = true;
  var terrainBefore = gg.menuTerrain;
  pressKey('Escape');
  var escClosed = gg.settingsOpen === false && gg.state === 'menu'
    && gg.menuTerrain === terrainBefore
    && buttonById(gg, 'start') !== null && buttonById(gg, 'vol') === null;
  check('P6 菜单态设置面板在位按 Esc：关面板留在菜单（menuTerrain 未被 toMenu 重置、按钮面回菜单）',
    escClosed);
})();

/* —— A 组：boot 恢复接线（预置存储 → 重新 eval game.js 走真实 boot） —— */
(function () {
  var s = mapStorage();
  s.setItem(AG.Settings.KEY, JSON.stringify({
    volume: 0.75, muted: true, difficulty: 'elite', theme: 'snow', music: false, persona: 'ember'
  }));
  setStorage(s);
  eval(fs.readFileSync(path.join(SRC, 'game.js'), 'utf8')); /* 重新 boot */
  var g = AG.Game.game;
  var ok = AG.Audio.volume() === 0.75 && g.muted === true && AG.Audio.isMuted() === true
    && g.difficulty === 'elite'
    && g.settingsView.theme === 'snow'
    && AG.Audio.musicEnabled() === false
    && g.persona === 'ember'; /* persona 读侧恢复面：所选人格经 loadSettingsInto 真实读回 */
  check('A1 预置存储后真实 boot：音量 0.75 / 静音 / 难度 elite / 偏好 snow / 音乐关 / 人格 ember 全部恢复生效', ok);

  var s2 = mapStorage();
  s2.setItem(AG.Settings.KEY, 'BROKEN{{');
  setStorage(s2);
  eval(fs.readFileSync(path.join(SRC, 'game.js'), 'utf8'));
  var g2 = AG.Game.game;
  var ok2 = !g2.muted && g2.difficulty === 'veteran' && Math.abs(AG.Audio.volume() - 0.5) < 1e-9
    && g2.settingsView.theme === 'random' && AG.Audio.musicEnabled() === true
    && g2.persona === 'neutral';
  check('A2 损坏存储下真实 boot：全默认值恢复（损坏不致 boot 失败，人格回落中立）', ok2);

  /* A3：存储 persona 非法 id → 读侧经 AG.Rivals.normalize 兜底回中立
   * （Settings 层已降级为 neutral——双防线任一在位都兜得住；此处锚
   * game 侧 normalize 行的真实消费）。 */
  var s3 = mapStorage();
  s3.setItem(AG.Settings.KEY, JSON.stringify({ persona: 'retired-general' }));
  setStorage(s3);
  eval(fs.readFileSync(path.join(SRC, 'game.js'), 'utf8'));
  var g3 = AG.Game.game;
  var ok3 = g3.persona === 'neutral' && AG.Rivals.normalize('retired-general') === 'neutral';
  check('A3 存储 persona 非法 id（retired-general）真实 boot：读侧经 AG.Rivals.normalize 兜底回中立（'
    + 'game.persona=' + g3.persona + '）', ok3);
})();

/* —— L 组（KEY 空间隔离复核——artillery-11/db 第 3 轮 C6 处置：本锚
 *    对 ledger 的复核从「复跑不红」的回归意义升级为隔离意义——AC5
 *    「ledger 独立 KEY 不入 settings 面板与 KEY 空间」的受牵动锚声明
 *    在 settings 侧有判别力）：
 *    L1 KEY 字面分立（Settings.KEY ≠ Ledger.KEY）；
 *    L2 双向行为隔离（同域存储上 settings 入表→ledger 入账→settings.load
 *       逐字段不变、反向 ledger 表在位→settings save→load→ledger 不受
 *       扰动——注入「KEY 混用」（ledger KEY 写成 settings KEY，ledger
 *       数据覆盖 settings 存储域）两向全红；diag_ledger L3-6/L3-7 镜像）。 */
(function () {
  setStorage(mapStorage());
  var lok1 = AG.Settings.KEY === 'artillery-duel-settings-v1'
    && AG.Ledger && AG.Ledger.KEY === 'artillery-duel-ledger-v1'
    && AG.Settings.KEY !== AG.Ledger.KEY;
  check('L1 KEY 域分立：AG.Settings.KEY="artillery-duel-settings-v1" ≠ '
    + 'AG.Ledger.KEY="' + (AG.Ledger ? AG.Ledger.KEY : '-') + '"'
    + '（ledger 独立 KEY 不入 settings KEY 空间——字面承载）', lok1);

  var sp = { volume: 0.75, muted: true, difficulty: 'elite', theme: 'desert', music: false, persona: 'frost' };
  AG.Settings.save(sp);
  var slB = AG.Settings.load();
  AG.Ledger.record({ mode: 'pve', winner: 0, round: 3, stats: { shots: [4, 0], hits: [2, 0] } });
  var slA = AG.Settings.load();
  var llS = AG.Ledger.load();
  var slSame = slB.volume === slA.volume && slB.muted === slA.muted
    && slB.difficulty === slA.difficulty && slB.theme === slA.theme
    && slB.music === slA.music && slB.persona === slA.persona;
  AG.Settings.save({ volume: 0.1, muted: false });
  var slBk = AG.Settings.load();
  var llBk = AG.Ledger.load();
  var lok2 = slSame && llS.pve.wins === 1 && llS.pve.games === 1
    && slBk.volume === 0.1 && slBk.muted === false
    && llBk.pve.wins === 1 && llBk.pve.games === 1;
  check('L2 双向行为隔离（同域存储）：settings 入表→ledger record→settings.load 逐字段不变'
    + '（0.75/true/elite/desert/false/frost 保持——KEY 混用会使 ledger 表覆盖 settings 域在此红）；'
    + '反向 settings save(0.1/false)→load 往返成立且 ledger 分册 wins=1 不受扰动', lok2);
})();

if (failures.length > 0) {
  console.log('DIAG_FAIL: ' + failures.length + ' 项断言失败 → ' + failures.join(' | '));
  process.exit(1);
}
console.log('DIAG_OK');
