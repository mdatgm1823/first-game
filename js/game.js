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
    mode: 'pve',             // pve | demo | two（双人热座）| timed（限时决斗：pve 规则 + 回合计时压力）
    difficulty: 'veteran',   // rookie | veteran | elite（仅 pve/timed 局生效）
    persona: 'neutral',      // neutral | ember | frost | tomb（对手人格，仅 pve/timed/wild 局生效）
    themeName: null,         // 本局地形主题 id（观测面）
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
    paused: false,           // 暂停态：固定步长时钟路径整体短路（time/相位/计时器全停）
    settingsOpen: false,     // 设置面板（主菜单 / 暂停态共用）
    settingsView: { theme: 'random', music: true, trajectory: false }, // 设置镜像（渲染面读，修改点同步）
    time: 0,
    shake: 0,
    banner: null,
    preview: null,
    drag: false,
    ai: null,                // {stage:'think'|'aim', t, plan}
    aiPlan: null,
    stats: { shots: [0, 0], hits: [0, 0] },
    /* —— 老兵手账采集通道（artillery-11/db；gameover 转换点唯一漏斗入账） ——
     * weaponUse：弹种使用谱局内计数器（数组 idx=武器域全集 0..9——fire 漏斗
     *   防线通过计 fired、爆炸命中结算点计 hits；cluster 子弹继承母弹谱位）；
     * ledgerEvents：规则武器事件局内计数（swapUsed/echoUsed）；
     * ledgerResult：gameover 转换点 AG.Ledger.record(game) 返回值（结算面
     *   手账区消费；demo 局 null——生涯只来自玩家实局）。 */
    weaponUse: null,
    ledgerEvents: null,
    ledgerResult: null,
    mouse: { x: -1, y: -1, overButton: null },
    postfxTimer: 0,
    turnSwitchTimer: 0,
    overTimer: 0,
    demoRestartTimer: 0,
    moveBeepCooldown: 0,
    _flightAcc: 0,
    /* —— i2 机制突破通道（全部挂固定步长时钟逻辑步） ——
     * turnTimer：限时决斗玩家回合剩余窗口（秒，世界逻辑时间递减——
     *   受 juice.timeScale 通道作用方式固定为「世界逻辑 dt」一种并在锚中声明；
     *   AI 回合恒 0 不递减；暂停短路时自然冻结）；
     * turnWarned：<25% 告急反馈已触发标记（每回合至多一次）；
     * gravityFields：重力异常场列表 {x, y, radius, life, left, force}
     *   （引爆展开、寿命走完移除，场内弹丸每物理子步受指向场心径向加速度）。 */
    turnTimer: 0,
    turnWarned: false,
    gravityFields: [],
    /* —— 活局战场 Living Arena 通道（wild 模式 / 活局 demo 循环；缺省路径零扰动） ——
     * wildDemo：活局 demo 循环开关（?demo=1&wild=1 由 boot 设置；demo 重开路径
     *   保留 → 自动循环活局局；toMenu 清除）。事件层与规则武器入池判定用
     *   AG.Wild.wildOn（mode==='wild' || wildDemo）。
     * wildSched：事件调度器（种子可复现）；wildActive：本回合生效事件
     *   （回合级，事件 tick 于回合开始应用、下一回合 tick 开头过期）；
     * lastShot / lastShotHit：回响炮「对手上一回合发射记录」的唯一事实源
     *   （产生弹丸的发射在 fire 漏斗覆盖记录；lastShotHit 由爆炸结算维护）。 */
    wildDemo: false,
    wildSched: null,
    wildActive: null,
    lastShot: [null, null],
    lastShotHit: [false, false],
    /* 命中反馈分层通道（全部挂在固定步长时钟上，见主循环 timeScale）：
     * lastLevel：最近一次爆炸的命中等级（kill|direct|near|graze|none）
     * hitStopLeft：顿帧剩余（真实时间递减，期间 timeScale=0）
     * slowMoLeft / slowMoScale：击杀慢镜头窗口（期间 timeScale=slowMoScale）
     * timeScale：当前生效的时间缩放（1=原速） */
    juice: {
      lastLevel: null,
      hitStopLeft: 0,
      slowMoLeft: 0,
      slowMoScale: 0.3,
      timeScale: 1
    },
    /* —— 暮光战线：世界主题 / 转场 / 动效 / 镜头通道（全部挂固定步长时钟） ——
     * worldThemeId：世界主题与地形主题同源联动（开局一次选定，见 startGame）；
     * trans：状态转场状态机（状态立即切换、转场是揭开演出；进行中按钮点击被吞）；
     * menuTitle：标题入场演出进度（titleProgress 纯函数消费）；
     * buttonFx：按钮 hover/按下动效状态表（view 渲染读取）；
     * camera：镜头语言通道（击杀 zoom 聚焦回弹 / 爆炸冲击波脉冲 / 回合微运镜，
     *   推进用真实时间 rawDt，与 juice.timeScale 世界时间正交不互吞）。 */
    worldThemeId: 'grassland',
    trans: { active: false, kind: 'wipe', t: 0, dur: 0.5 },
    menuTitle: { t: 0 },
    buttonFx: {},
    /* —— 拟真现场 HUD 生命周期通道（炮手的手；全部挂固定步长时钟逻辑步
     * 推进、渲染只经 AG.View.fieldHudState 纯函数读取，禁 rAF 驱动） ——
     * gauge：量角器仪器面板（调整角度/力度时 kick 淡入，静止驻留窗满淡出）；
     * wheel：径向反馈轮（切弹种/用道具时 kick，驻留后淡出）；
     * ghosts：键位幽灵标签渐进披露（新局首回合全 1 在场，对应操作执行后
     *   经 ghostFade 标记逐项单向淡出至 0——首回合键位可达性锚）。 */
    fieldHud: {
      gauge: { t: 0, active: false },
      wheel: { t: 0, active: false, kind: null, idx: -1 },
      radial: { open: false, kind: null, t: 0, tankIdx: -1, entries: [] },
      ghosts: { angle: 1, power: 1, fire: 1, weapon: 1, item: 1 },
      ghostFade: { angle: false, power: false, fire: false, weapon: false, item: false }
    },
    camera: {
      x: 0, y: 0, zoom: 1,
      killT: 0, killDur: 0, killFocusX: 0,
      pulseT: 0, pulseDur: 0, pulseAmp: 0,
      panT: 0, panDur: 0, panDir: 0
    },
    /* —— 宿敌登场通道（对手人格 × 台词 × 告急；全部挂固定步长时钟逻辑步，
     * 渲染只读取；中立 / demo / two 路径全零——零横幅零计数零告急） ——
     * radio：对手台词横幅（game.banner 同构 { text, t, dur }，驻留计时由
     *   updateTanksCommon 逻辑步推进，禁 rAF 驱动）；
     * radioState：台词类目局内计数器（确定性台词选择——同事件序同台词序）；
     * rivalItemUsed：AI 道具倾向每局一次标志（plan 道具决策的消费面）；
     * rivalDesperate：AI 残血告急台词一次性标志；
     * playerLowPlayed：玩家残血告急音一次性标志。 */
    radio: null,
    radioState: null,
    rivalItemUsed: [false, false],
    rivalDesperate: false,
    playerLowPlayed: false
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

  /* 模式归一：兼容历史布尔签名 startGame(true/false) 与字符串
   * 'pve'|'demo'|'two'|'timed'|'wild'（wild = pve 规则 + 活局事件 + 规则武器） */
  function normalizeMode(m) {
    if (m === true || m === 'demo') return 'demo';
    if (m === 'two') return 'two';
    if (m === 'timed') return 'timed';
    if (m === 'wild') return 'wild';
    return 'pve';
  }

  /* 模式 HUD 名：demo/two 名面逐字不变；pve/timed/wild 缺省名「AI 敌军」
   * 逐字不变，所选人格非中立时 AI 名 = 军衔 · 代号（身份层：宿敌可被
   * 称呼与记忆——人格档案命名纪律见 js/rivals.js 头注释）。 */
  function modeNames(game) {
    var mode = game.mode;
    if (mode === 'demo') return ['AI · 甲', 'AI · 乙'];
    if (mode === 'two') return ['P1', 'P2'];
    if (AG.Rivals && AG.Rivals.activePersona(game) !== 'neutral') {
      var p = AG.Rivals.personaOf(AG.Rivals.activePersona(game));
      if (p) return ['你', p.rank + ' · ' + p.code];
    }
    return ['你', 'AI 敌军'];
  }

  /* 地形偏好 → 本局主题：random（缺省）每局纯随机（行为与历史一致）；
   * 固定偏好时用该主题开局。demo 局恒缺省草地（demo 行为面不变）。 */
  function pickThemeForGame() {
    var pref = game.settingsView && game.settingsView.theme ? game.settingsView.theme : 'random';
    if (pref !== 'random') {
      var list = AG.Terrain.THEMES;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === pref) return list[i];
      }
    }
    return AG.Terrain.randomTheme();
  }

  /* —— 菜单世界（世界主题与地形剪影同源联动） ——
   * 固定偏好联动该主题；random 缺省时一次随机同时决定世界主题与地形剪影
   * （pickWorldId 单点选择 = 同步随机的「同源」语义）。 */
  function setupMenuWorld() {
    var pref = game.settingsView && game.settingsView.theme ? game.settingsView.theme : 'random';
    var id = AG.Tokens.pickWorldId(pref);
    game.worldThemeId = id;
    var th = null;
    var list = AG.Terrain.THEMES;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) th = list[i];
    }
    game.menuTerrain = AG.Terrain.generate(null, th);
  }

  /* —— 状态转场状态机 ——
   * 状态切换是立即的（语义面与历史逐位一致），转场是「揭开新状态」的演出：
   * wipe=径向擦除（开局/回菜单）、fade=暗场渐显（play→gameover）。
   * 转场进度挂固定步长时钟（update 内以真实时间 rawDt 推进，暂停冻结下不推进）；
   * 转场进行中按钮点击被 buttonClick 整体吞掉（不可点）。 */
  function beginTransition(kind) {
    var M = AG.Tokens.MOTION;
    game.trans.active = true;
    game.trans.kind = kind;
    game.trans.t = 0;
    game.trans.dur = kind === 'fade' ? M.transFade : M.transWipe;
  }
  game.beginTransition = beginTransition;

  function startGame(modeArg) {
    var mode = normalizeMode(modeArg);
    game.demo = mode === 'demo';
    game.mode = mode;
    game.state = 'play';
    game.round = 1;
    game.winner = null;
    game.help = false;
    game.paused = false;       /* 重开即解除暂停 */
    game.settingsOpen = false;
    game.projectiles = [];
    game.effects = [];
    game.preview = null;
    game.drag = false;
    game.ai = null;
    game.aiPlan = null;
    game.overTimer = 0;
    game.demoRestartTimer = 0;
    game.stats = { shots: [0, 0], hits: [0, 0] };
    /* 老兵手账采集通道新局重置（谱计数器按武器域全集重建——
     * AG.Weapons.count()+ruleCount() 同源；上一局 record 结果作废） */
    game.weaponUse = makeWeaponUse();
    game.ledgerEvents = { swapUsed: 0, echoUsed: 0 };
    game.ledgerResult = null;
    game.shake = 0;
    game.gravityFields = [];   /* 新局清空重力异常场 */
    resetFieldHud();           /* 新局重置现场 HUD 生命周期（幽灵标签全量在场） */
    /* 宿敌通道新局重置（radio 横幅/台词计数器/AI 道具标志/告急标志） */
    game.radio = null;
    game.radioState = null;
    game.rivalItemUsed = [false, false];
    game.rivalDesperate = false;
    game.playerLowPlayed = false;
    /* 回响炮记录面新局重置（首回合无记录 → 确定性拒绝） */
    game.lastShot = [null, null];
    game.lastShotHit = [false, false];
    game.wildActive = null;
    resetJuice();

    /* 活局初始化：事件调度器（种子可复现——?wildSeed= 采信，否则随机派生）。
     * wildDemo 沿用既有值（活局 demo 自动循环靠它跨局存活）；缺省路径恒 null。 */
    if (AG.Wild.wildOn(game)) {
      var forced = AG.Wild.seedFromLocation();
      game.wildSched = AG.Wild.createScheduler(
        forced !== null ? forced : (Math.floor(Math.random() * 4294967296) >>> 0));
    } else {
      game.wildSched = null;
    }

    var spots = tankSpots();
    /* 地形主题：pve/two 按地形偏好（缺省随机）；demo 固定缺省（草地）——demo 行为面不变。
     * 世界主题与地形主题同源联动：同一选择喂给两侧（worldThemeId = themeName）。 */
    var theme = mode === 'demo' ? null : pickThemeForGame();
    game.themeName = (theme || AG.Terrain.THEMES[0]).id;
    game.worldThemeId = game.themeName;
    game.terrain = AG.Terrain.generate(spots, theme);
    /* 新局地形缓存随适配物理分辨率（非 1:1 宿主——resize 缺省幂等零重建） */
    var mFit = view.canvasMetrics();
    AG.Terrain.resizeTo(game.terrain, mFit.physW, mFit.physH);
    var names = modeNames(game);
    var t0 = AG.Entities.makeTank(0, spots[0], 1, names[0]);
    var t1 = AG.Entities.makeTank(1, spots[1], -1, names[1]);
    AG.Entities.resetAmmo(t0);
    AG.Entities.resetAmmo(t1);
    AG.Entities.resetItems(t0);
    AG.Entities.resetItems(t1);
    /* 规则武器仅活局局入池（缺省局 ammo map 无规则武器 key——池盘点逐字不变） */
    if (AG.Wild.wildOn(game)) {
      AG.Entities.resetRuleAmmo(t0);
      AG.Entities.resetRuleAmmo(t1);
    }
    t0.barrel.angle = t0.angle = 45;
    t0.barrel.power = t0.power = 55;
    t1.barrel.angle = t1.angle = 45;
    t1.barrel.power = t1.power = 55;
    game.tanks = [t0, t1];
    snapTanks();

    game.turn = 0;
    game.wind = util.rand(-4, 4);
    beginTurn(mode === 'demo' ? '演示局 · AI 对战开始'
      : mode === 'two' ? '双人局 · P1 先手操作'
        : mode === 'timed' ? '限时决斗 · 第 1 回合 · 你的回合'
          : '第 1 回合 · 你的回合');
    /* 开局问候（对手戏入场）：所选人格非中立时对手先开口——radio 横幅与
     * 回合横幅错位同屏（中立 / demo / two 在 speak 内部零台词） */
    if (AG.Rivals) AG.Rivals.speak(game, 'greet');
    /* 入局径向擦除转场（揭开新局；boot 直达开局同样带演出，不阻塞逻辑） */
    beginTransition('wipe');
    if (mode === 'two') {
      AG.ConsoleTwo.log('局开始 tank0=' + t0.name + ' tank1=' + t1.name
        + ' theme=' + game.themeName + ' wind=' + game.wind.toFixed(1));
    }
    if (mode === 'demo') {
      AG.ConsoleDemo.log('局开始 wind=' + game.wind.toFixed(1));
      /* DA5 真机对齐探针（档案 §八 DA5）：宿主音频路径差异面（ctx 状态
       * 转移/sampleRate/baseLatency）只存在于真机——demo 逐局一行 [demo]
       * 输出，运营者真机矩阵协议机械可收（无手势未初始化时 present=absent
       * ——首手势后下一局起携带实值）。 */
      var ap = (typeof AG.Audio.probe === 'function') ? AG.Audio.probe() : null;
      AG.ConsoleDemo.log('audio ctx.state=' + (ap ? ap.state : 'n/a')
        + ' sampleRate=' + (ap && ap.sampleRate ? ap.sampleRate : '-')
        + ' baseLatency=' + (ap && ap.baseLatency !== null ? ap.baseLatency : '-'));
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
    return game.mode !== 'two' && (game.demo || game.turn === 1);
  }

  /* 当前人类行动方（双人局双方轮流；pve 只有 P1；demo/AI 回合为 null） */
  function activeActor() {
    if (game.state !== 'play' || game.phase !== 'aim') return null;
    if (game.mode === 'two') return game.turn;
    if (game.demo || game.turn === 1) return null;
    return 0;
  }

  function beginTurn(text) {
    game.phase = 'aim';
    game.preview = null;
    game.drag = false;
    /* 活局事件 tick（回合开始调度；固定步长时钟逻辑步内推进，禁 rAF 驱动）：
     * 每回合至多一事件、冷却与互斥由调度器承载；事件名并入回合横幅（HUD 提示面）。 */
    if (AG.Wild.wildOn(game) && game.wildSched) {
      var ev = AG.Wild.tickTurn(game, game.wildSched, game.round);
      if (ev) text += ' ｜ 事件：' + ev.name;
    }
    game.banner = { text: text, t: 0, dur: 1.6 };
    /* 限时决斗计时：玩家回合窗口重置（AI 回合恒 0——AI 解算同步完成即
     * 发射，不受超时误伤）；告急标记复位（每回合至多一次）。 */
    game.turnTimer = (game.mode === 'timed' && !isAITurn())
      ? AG.Tokens.TIMED.turnSeconds : 0;
    game.turnWarned = false;
    /* 回合切换微运镜：短位移侧移（方向随行动方），走完归零 */
    game.camera.panDur = AG.Tokens.MOTION.camPan.dur;
    game.camera.panT = game.camera.panDur;
    game.camera.panDir = game.turn === 0 ? -1 : 1;
    if (game.mode === 'two') {
      AG.ConsoleTwo.log('回合 ' + game.round + ' 操作者=' + game.tanks[game.turn].name);
    }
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
    var label;
    if (game.mode === 'two') {
      label = game.tanks[game.turn].name + ' 操作';
    } else if (game.mode === 'demo') {
      label = game.turn === 0 ? 'AI 甲行动' : 'AI 乙行动';
    } else if (game.mode === 'timed') {
      label = game.turn === 0 ? '你的回合（限时）' : '敌方行动中…';
    } else {
      label = game.turn === 0 ? '你的回合' : '敌方行动中…';
    }
    beginTurn('第 ' + game.round + ' 回合 · ' + label);
  }

  /* —— 发射 —— */
  /* 武器面统一入口：0-7 既有弹种（行为不变）；8+ 规则武器（活局入池） */
  function activeWeapon(tank) {
    return AG.Weapons.entryAt(tank.weaponIdx);
  }

  /* —— 老兵手账采集面（artillery-11/db） ——
   * 规则武器域索引（swap/echo 的全集 idx = LIST.length + RULE_LIST 内位——
   * 从表扫描派生、零硬编码漂移；diag_rule_weapons 锚定 entryAt(8)=swap、
   * entryAt(9)=echo 的同源面）。 */
  function ruleWeaponIdx(ruleId) {
    var base = AG.Weapons.LIST.length;
    for (var i = 0; i < AG.Weapons.RULE_LIST.length; i++) {
      if (AG.Weapons.RULE_LIST[i].rule === ruleId) return base + i;
    }
    return -1;
  }
  var LEDGER_SWAP_IDX = ruleWeaponIdx('swap');
  var LEDGER_ECHO_IDX = ruleWeaponIdx('echo');
  /* 弹种使用谱局内计数器（数组 idx=武器域全集 0..9，与 AG.Ledger 谱域同源） */
  function makeWeaponUse() {
    var n = AG.Weapons.count() + AG.Weapons.ruleCount();
    var arr = [];
    for (var i = 0; i < n; i++) arr.push({ fired: 0, hits: 0 });
    return arr;
  }

  /* 三连散射的炮口扇形偏角（度） */
  function spreadOffsets(sp) {
    var arr = [];
    for (var i = 0; i < sp.count; i++) {
      arr.push((i - (sp.count - 1) / 2) * sp.angleStep);
    }
    return arr;
  }

  function fire(tank) {
    var weapon = activeWeapon(tank);
    /* 弹药防线（唯一发射漏斗）：耗尽即拒绝——键盘（firePressed）、
     * 拖拽松开（releaseDrag）、AI（updateAI）三条路径都经此处，
     * 全部限量条目（含散射/钻地/规则武器）不可能经任何路径打出负数弹药。 */
    if (AG.Entities.ammoLeft(tank, weapon) <= 0) {
      game.preview = null;
      game.effects.push(AG.Entities.makeFloatText(
        tank.x, tank.y - 70, weapon.name + ' 已耗尽', '#e06a5a'));
      return;
    }
    /* —— 规则武器（活局专属；同一漏斗内的回合规则动作分流） ——
     * 缺省局选择面已封死（selectWeapon 池门禁），此处再拒是纵深防线。 */
    if (weapon.rule && !AG.Wild.wildOn(game)) {
      game.preview = null;
      game.effects.push(AG.Entities.makeFloatText(
        tank.x, tank.y - 70, weapon.name + ' 仅活局可用', '#e06a5a'));
      return;
    }
    /* 回响炮确定性拒绝前置（判定顺序在互斥规则分支间无行为差异——
     * echo 与 swap 的 rule 分支互斥；前置使下方谱计数点覆盖「全部防线
     * 通过」语义：拒绝态不计发射）。 */
    var echoRec = null;
    if (weapon.rule === 'echo') {
      /* 回响炮：征用对手上一回合发射参数（角度/力度）以标准弹发射；
       * 首回合对手无记录 → 确定性拒绝（不消耗、存量不为负）。 */
      echoRec = game.lastShot[1 - tank.idx];
      if (!echoRec) {
        game.preview = null;
        game.effects.push(AG.Entities.makeFloatText(
          tank.x, tank.y - 70, '回响炮：无回响可征用', '#e06a5a'));
        return;
      }
    }
    /* 弹种使用谱局内计数（老兵手账采集面——gameover 转换点 record 入账）：
     * 全部防线（弹药/活局门禁/echo 拒绝）通过即计一次发射动作（散射按
     * 发射动作计 1 不按弹丸数；swap 无弹丸但消耗成立、照计 fired）。
     * 规则武器事件计数同点。 */
    if (game.weaponUse && game.weaponUse[tank.weaponIdx]) {
      game.weaponUse[tank.weaponIdx].fired += 1;
      if (tank.weaponIdx === LEDGER_SWAP_IDX) game.ledgerEvents.swapUsed += 1;
      if (tank.weaponIdx === LEDGER_ECHO_IDX) game.ledgerEvents.echoUsed += 1;
    }
    if (weapon.rule === 'swap') {
      /* 换位炮：双方 x 互换 + 贴地 y 重算；HP/弹药存量/回合权属不变；
       * 本回合消耗成立（无弹丸，行动结算间隙后照常切换回合）。 */
      AG.Entities.spendAmmo(tank, weapon);
      var a = game.tanks[0], b = game.tanks[1];
      var tx = a.x; a.x = b.x; b.x = tx;
      snapTanks();
      /* 朝向结算补全（artillery-11 换位朝向修复）：炮管服从战场真实位置——
       * 双方条件重赋值面向对手。仅 x 不等时进入赋值（x 严格相等的极构造
       * 保持原值不崩）；x 是运行期唯一变更源（F9 审计），本结算点覆盖全部
       * 位置变更——绘制面全部消费 tank.facing 自动生效。 */
      if (a.x !== b.x) {
        a.facing = b.x > a.x ? 1 : -1;
        b.facing = a.x > b.x ? 1 : -1;
      }
      game.effects.push(AG.Entities.makeFloatText(a.x, a.y - 80, '换位！', '#8fd0ff'));
      game.effects.push(AG.Entities.makeFloatText(b.x, b.y - 80, '换位！', '#8fd0ff'));
      game.shake = Math.max(game.shake, SHAKE_KICK.light);
      AG.Audio.weaponSwitch();
      game.preview = null;
      game.phase = 'postfx';
      game.postfxTimer = 0.55;
      return;
    }
    if (weapon.rule === 'echo') {
      /* 回响炮：征用对手上一回合发射参数（角度/力度）以标准弹发射；
       * 无回响拒绝已前置（弹种谱计数点之前——拒绝态不计发射、不消耗）。 */
      AG.Entities.spendAmmo(tank, weapon);
      tank.barrel.angle = tank.angle = util.clamp(echoRec.angle, 5, 88);
      tank.barrel.power = tank.power = util.clamp(echoRec.power, 5, 100);
      weapon = AG.Weapons.get(0); /* 标准弹定义（发射者自身朝向） */
    }
    /* 常规弹种消耗（规则武器分支内各自消耗后分流至此） */
    AG.Entities.spendAmmo(tank, weapon);
    var m = AG.AI.muzzlePos(tank);
    var offsets = weapon.spread ? spreadOffsets(weapon.spread) : [0];
    for (var i = 0; i < offsets.length; i++) {
      var v = AG.Physics.muzzleVelocity(
        tank.barrel.angle + offsets[i], tank.barrel.power, tank.facing, weapon.speedMul);
      game.projectiles.push(AG.Entities.makeProjectile({
        x: m.x, y: m.y,
        vx: v.vx, vy: v.vy,
        weapon: weapon,
        ownerIdx: tank.idx,
        ledgerIdx: tank.weaponIdx /* 发射时谱位（echo 携 9——命中归属按发射动作） */
      }));
    }
    /* 发射记录（回响炮「对手上一回合」语义的唯一事实源）：
     * 每次产生弹丸的发射覆盖记录发射瞬间的实际 barrel 参数；
     * 命中判定面 lastShotHit 复位（爆炸结算按 ownerIdx 置位）。 */
    game.lastShot[tank.idx] = { angle: tank.barrel.angle, power: tank.barrel.power };
    game.lastShotHit[tank.idx] = false;
    game.stats.shots[tank.idx] += 1;
    game.phase = 'flight';
    game._flightAcc = 0;
    game.shake = Math.max(game.shake, SHAKE_KICK.tiny);
    game.preview = null;
    AG.Audio.shoot();
  }

  /* —— 命中反馈四级分层（kill > direct > near > graze；none=无坦克波及） ——
   * 反馈参数表：震幅单调、hit-stop 仅直击与击杀（击杀更长）、飘字样式与
   * 命中音高随等级区分。全部参数机械可区分（diag_juice 锚的面）。 */
  var JUICE_TIERS = {
    graze: { shake: 5, hitStop: 0, slowMo: 0, textSize: 15, color: '#b8c4d8' },
    near:  { shake: 8, hitStop: 0, slowMo: 0, textSize: 19, color: '#ffd27d' },
    direct:{ shake: 11, hitStop: 0.09, slowMo: 0, textSize: 24, color: '#ff9a5a' },
    kill:  { shake: 13, hitStop: 0.22, slowMo: 1.0, textSize: 30, color: '#ff5a4a' }
  };

  /* —— shake 幅度单一聚合面（da r2 C2 处置——J7′c 带判据域外扩的同源上
   * 界）：game.shake 全部赋值源〔换位轻击 4 / 发射微击 2.5 / 展开软击 3 /
   * JUICE_TIERS 震档 max 13 / none 爆炸 3+blast/5 / 击杀大爆炸 13〕的机械
   * 上界，峰值=none 爆炸档 3+56/5=14.2（heavy blast 56——高于 kill 震档，
   * 「shake 峰值 13px」是漏 none 档的低估）。赋值点全部引用本常量族
   * （改幅度一处生效）；view.js bandHit 惰性消费（加载序 view 早于 game
   * ——不可顶层取值）。求解判据（camera 基准域）与真实绘制（含 ±shake
   * 瞬态位移）之间的瞬态缝隙由此外扩吸收——shake 朝危险方向峰值帧铭牌
   * 不入带。 */
  var SHAKE_KICK = { light: 4, tiny: 2.5, soft: 3, killBurst: 13 };
  function blastShake(blast) { return 3 + blast / 5; }
  var SHAKE_PEAK = (function () {
    var peak = 0, k;
    for (k in SHAKE_KICK) if (SHAKE_KICK[k] > peak) peak = SHAKE_KICK[k];
    for (k in JUICE_TIERS) if (JUICE_TIERS[k].shake > peak) peak = JUICE_TIERS[k].shake;
    var pool = AG.Weapons.LIST.concat(AG.Weapons.RULE_LIST);
    for (var wi = 0; wi < pool.length; wi++) {
      if (blastShake(pool[wi].blast) > peak) peak = blastShake(pool[wi].blast);
    }
    return peak;
  })();

  function resetJuice() {
    game.juice.lastLevel = null;
    game.juice.hitStopLeft = 0;
    game.juice.slowMoLeft = 0;
    game.juice.timeScale = 1;
  }

  /* —— 爆炸结算（hitType：'tank'=弹体直击 / 'terrain'=地形爆，钻地段同样） ——
   * 机制弹特判（在唯一爆炸入口分流，弹种语义单点可读）：
   *   gravityField 弹：展开重力异常场后返回——不挖地形、零伤害
   *   （合约面：场对地形/坦克无伤害，只弯曲场内后续弹丸弹道）；
   *   build 弹：以 AG.Terrain.build 堆土替代 dig（堆出土台不被自己炸毁，
   *   坦克伤害循环照常走 dmgAt——轻微自爆伤害语义保留）。 */
  function applyExplosion(x, y, weapon, ownerIdx, projectile, hitType) {
    if (weapon.gravityField) {
      var gf = weapon.gravityField;
      game.gravityFields.push({
        x: x, y: y,
        radius: gf.radius, life: gf.life, left: gf.life, force: gf.force
      });
      /* 展开演出：紫色闪光 + 冲击环（进辉光管线），不喷火花不挖地形 */
      game.effects.push(AG.Entities.makeParticle('flash', x, y, 0, 0, 0.22, gf.radius * 0.5, '#d9c8ff'));
      game.effects.push(AG.Entities.makeParticle('ring', x, y, 0, 0, 0.5, gf.radius, 'rgba(180, 138, 255,'));
      AG.Audio.explode(false);
      game.camera.pulseAmp = weapon.blast;
      game.camera.pulseDur = AG.Tokens.MOTION.camPulse.dur;
      game.camera.pulseT = game.camera.pulseDur;
      game.shake = Math.max(game.shake, SHAKE_KICK.soft);
      return;
    }
    if (weapon.build) {
      AG.Terrain.build(game.terrain, x, y, weapon.build.radius);
    } else {
      AG.Terrain.dig(game.terrain, x, y, weapon.blast);
    }
    AG.Entities.burstEffects(game.effects, x, y, weapon, game.terrain);
    AG.Audio.explode(weapon.blast >= 40);
    /* 爆炸冲击波镜头脉冲：幅度记录武器威力（blast），渲染 zoom 额外分量随
     * pulseAmp 单调（diag_camera 的威力单调锚面）。 */
    game.camera.pulseAmp = weapon.blast;
    game.camera.pulseDur = AG.Tokens.MOTION.camPulse.dur;
    game.camera.pulseT = game.camera.pulseDur;

    var killed = false;
    var anyHit = false;   /* 是否有非开炮方坦克被波及（四级反馈的门槛） */
    var maxRatio = 0;     /* 最大伤害比例（dmg/weapon.dmg，near 的判据） */
    var hitList = [];     /* {tank, dmg(护盾结算后), shielded}：飘字循环共用 */
    for (var i = 0; i < game.tanks.length; i++) {
      var t = game.tanks[i];
      if (t.dead) continue;
      var d = util.dist(x, y, t.x, t.y - 10);
      var dmg = AG.Weapons.dmgAt(d, weapon);
      if (dmg <= 0.3) continue;
      if (t.idx !== ownerIdx) {
        anyHit = true;
        var ratio = dmg / weapon.dmg;
        if (ratio > maxRatio) maxRatio = ratio;
      }
      /* 护盾充能：受击伤害减半并消耗 1 层 */
      var shielded = false;
      if (t.shield > 0) {
        dmg *= 0.5;
        t.shield -= 1;
        shielded = true;
        game.effects.push(AG.Entities.makeFloatText(
          t.x + util.rand(-6, 6), t.y - 78, '护盾抵消', '#9fd0ff'));
      }
      t.hp -= dmg;
      t.flash = 0.35;
      if (t.idx !== ownerIdx) {
        game.stats.hits[ownerIdx] += 1;
        /* 弹种谱命中计数（老兵手账采集面）：按发射时记录的谱位归属
         * （ledgerIdx——cluster 子弹继承母弹谱位；未知谱位不计）。 */
        if (projectile && projectile.ledgerIdx >= 0
            && game.weaponUse && game.weaponUse[projectile.ledgerIdx]) {
          game.weaponUse[projectile.ledgerIdx].hits += 1;
        }
      }
      hitList.push({ tank: t, dmg: dmg, shielded: shielded });
      if (t.hp <= 0) {
        t.hp = 0;
        t.dead = true;
        killed = true;
      }
    }

    /* 等级判定：击杀 > 直击（弹体接触）> 近炸（伤害 ≥45% 满伤）> 擦过 */
    var level = 'none';
    if (killed) level = 'kill';
    else if (hitType === 'tank') level = 'direct';
    else if (anyHit && maxRatio >= 0.45) level = 'near';
    else if (anyHit) level = 'graze';
    game.juice.lastLevel = level;

    /* —— 对手台词触发器（反应层；事件面唯一接线点） ——
     * AI 发射面：直击/击杀 → 命中宣言，落空/擦伤 → 失手自嘲；
     * AI 受击面：玩家直击/击杀 → 被暴击反应。
     * 确定性选择在 AG.Rivals.speak 内部（类目局内计数器取模，同事件序
     * 同台词序）；中立 / demo / two 在 speak 内部统一零台词。 */
    if (ownerIdx === 1 && (level === 'direct' || level === 'kill')) {
      if (AG.Rivals) AG.Rivals.speak(game, 'hit');
    } else if (ownerIdx === 1 && (level === 'graze' || level === 'none')) {
      if (AG.Rivals) AG.Rivals.speak(game, 'miss');
    } else if (ownerIdx === 0 && (level === 'direct' || level === 'kill')) {
      if (AG.Rivals) AG.Rivals.speak(game, 'crit');
    }

    /* 伤害飘字：敌方受击按等级分层（样式/字号/颜色可区分），
     * 自伤保持历史样式（不加注等级）。 */
    var tier = JUICE_TIERS[level];
    for (var hIdx = 0; hIdx < hitList.length; hIdx++) {
      var hr = hitList[hIdx];
      if (hr.tank.idx !== ownerIdx && level !== 'none') {
        game.effects.push(AG.Entities.makeFloatText(
          hr.tank.x + util.rand(-6, 6), hr.tank.y - 64,
          '-' + Math.round(hr.dmg), tier.color,
          { tier: level, textSize: tier.textSize }));
      } else {
        game.effects.push(AG.Entities.makeFloatText(
          hr.tank.x + util.rand(-6, 6), hr.tank.y - 64,
          '-' + Math.round(hr.dmg),
          hr.tank.idx === 0 ? '#7fc4ff' : '#ff9a8a'));
      }
    }
    /* 分层反馈：震幅/hit-stop（none 保持历史基础震幅：随弹坑大小） */
    if (level !== 'none') {
      game.shake = Math.max(game.shake, tier.shake);
      if (tier.hitStop > 0) {
        game.juice.hitStopLeft = Math.max(game.juice.hitStopLeft, tier.hitStop);
      }
    } else {
      game.shake = Math.max(game.shake, blastShake(weapon.blast));
    }

    /* 命中音高随等级（仅敌方受击时发声，缺省 near=历史基线） */
    if (anyHit) AG.Audio.hitTank(level === 'none' ? 'near' : level);

    /* 命中判定面（回响炮 AI 使用判断的事实源）：本次爆炸波及任一非自身坦克
     * 即置位（发射时已在 fire 漏斗复位——一回合内任一爆炸命中即成立）。 */
    if (anyHit) game.lastShotHit[ownerIdx] = true;

    if (killed) beginDeathSequence();
  }

  function beginDeathSequence() {
    /* 双亡判当前开炮方胜（进攻者胜） */
    var other = 1 - game.turn;
    game.winner = game.tanks[other].dead ? game.turn : other;
    game.overTimer = 1.5;
    var victim = game.tanks[other].dead ? game.tanks[other] : game.tanks[1 - game.winner];
    /* 击杀运镜：短 zoom 聚焦窗口（朝受害者偏移），走完自动回弹（updateCamera） */
    game.camera.killT = AG.Tokens.MOTION.camKill.dur;
    game.camera.killDur = AG.Tokens.MOTION.camKill.dur;
    game.camera.killFocusX = victim.x;
    /* 击杀慢镜头演出：短窗 timeScale 缩速，走完后主循环恢复原速（坠崖击杀同享） */
    game.juice.lastLevel = 'kill';
    game.juice.slowMoLeft = JUICE_TIERS.kill.slowMo;
    game.effects.push(AG.Entities.makeFloatText(
      victim.x, victim.y - 100, '击杀！', JUICE_TIERS.kill.color,
      { tier: 'kill', textSize: 30, life: 1.3 }));
    /* 死亡大爆炸演出 */
    AG.Entities.burstEffects(game.effects, victim.x, victim.y - 12, AG.Weapons.get(1), game.terrain);
    game.shake = SHAKE_KICK.killBurst;
    AG.Audio.explode(true);
    /* 击杀高光音（决胜时刻的专属听觉签名：动机碎片上行——p2 归档的
     * 高光运镜面的听觉承接） */
    AG.Audio.killHighlight();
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
        ledgerIdx: parent.ledgerIdx, /* 子弹命中归属母弹谱位（老兵手账谱面） */
        sub: true
      }));
    }
  }

  /* —— 重力异常场（纯逻辑加速度，stub 环境零渲染可复现） ——
   * 场内每个存活弹丸每物理子步受指向场心的恒定径向加速度 force：
   * dx/d 归一方向 × force × dt。场外（d > radius）不受影响；场过期
   * （updateGravityFields 移除）后弹丸恢复重力+风常态。 */
  function applyGravityFieldTo(p, dt) {
    for (var i = 0; i < game.gravityFields.length; i++) {
      var f = game.gravityFields[i];
      var dx = f.x - p.x, dy = f.y - p.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d <= 0 || d > f.radius) continue;
      p.vx += (dx / d) * f.force * dt;
      p.vy += (dy / d) * f.force * dt;
    }
  }

  /* 场寿命推进（世界逻辑时间：暂停冻结、timeScale 缩放一致生效） */
  function updateGravityFields(dt) {
    for (var i = game.gravityFields.length - 1; i >= 0; i--) {
      var f = game.gravityFields[i];
      f.left -= dt;
      if (f.left <= 0) game.gravityFields.splice(i, 1);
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
        /* 钻地弹嵌入段：固定步长时钟上的延时引信，匀速下钻后引爆 */
        if (p.embedded) {
          p.fuseLeft -= phys.STEP;
          p.x += p.vx * phys.STEP;
          p.y += 60 * phys.STEP;
          if (p.fuseLeft <= 0) {
            game.projectiles.splice(i, 1);
            applyExplosion(p.x, p.y, p.weapon, p.ownerIdx, p, 'terrain');
          }
          continue;
        }
        /* 积分参数与 AI 解算/预览同一来源（AG.Wild 查询面）：
         * 非活局恒 windMul×1 与缺省 G——与既有行为逐位一致；
         * 活局事件生效回合（风暴锁向/低重力窗）实弹与解算同源变形。 */
        phys.integrate(p, phys.STEP, game.wind,
          p.weapon.windMul * AG.Wild.windMulOf(game),
          phys.G * AG.Wild.gravityMulOf(game));
        /* 重力异常场径向加速度（每逻辑步，弹道确定性弯曲） */
        if (game.gravityFields.length > 0) applyGravityFieldTo(p, phys.STEP);
        p.steps += 1;
        if (p.steps % 4 === 0) {
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 36) p.trail.shift();
        }
        var ev = phys.classify(p, game.terrain, game.tanks, p.ownerIdx, phys.tankHitRadius(p.weapon));
        /* 反弹弹：未达反弹次数上限的首次触地反弹（恰 bounce.count 次）——
         * 反弹点=地形表面交点（ev.x/ev.y），速度按固定衰减系数整体缩放
         * （phys.bounceReflect，与 AI 解算/预览同一实现）；计数用尽后
         * 的再次触地走下方常规引信路径引爆。 */
        if (ev.type === 'terrain' && !p.sub && p.weapon.bounce
          && p.bounces < p.weapon.bounce.count) {
          p.bounces += 1;
          p.bouncePts.push({ x: ev.x, y: ev.y });
          phys.bounceReflect(p, ev, p.weapon.bounce);
          continue;
        }
        if (ev.type === 'terrain' || ev.type === 'tank') {
          game.projectiles.splice(i, 1);
          if (!p.sub && p.weapon.cluster) {
            splitCluster(p);
          } else if (!p.sub && p.weapon.fuse && ev.type === 'terrain') {
            /* 钻地延时引爆：入口小坑 + 嵌入下钻，引信走完在弹体位置结算 */
            AG.Terrain.dig(game.terrain, ev.x, ev.y, p.weapon.blast * 0.3);
            p.embedded = true;
            p.fuseLeft = p.weapon.fuse;
            p.vx *= 0.1;
            p.vy = 0;
            p.x = ev.x;
            p.y = ev.y + 6;
            game.projectiles.push(p); /* 放回尾部：嵌入段自下一子步起处理 */
          } else {
            applyExplosion(ev.x, ev.y, p.weapon, p.ownerIdx, p, ev.type);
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
        /* 第 5 参 = 当前生效人格（demo/two 恒中立——偏移与台词统一关门） */
        ai.plan = AG.AI.plan(game, self, enemy, AG.AI.activeDifficulty(game),
          AG.Rivals ? AG.Rivals.activePersona(game) : undefined);
        /* 弹种同步：解算（solve）按 plan 弹种的弹道参数求角度/力度，
         * 实弹必须发射同一弹种，否则解算与实际弹道不一致。
         * 同步后 HUD 也能如实显示 AI 当前弹种。 */
        self.weaponIdx = ai.plan.weaponIdx;
        game.aiPlan = ai.plan;
        /* 人格道具倾向消费（行为偏移二）：plan 输出道具决策且存量防线通过
         * → 执行道具效果并消耗本回合（与玩家 useItem 同语义——修复/护盾
         * 效果镜像、耗尽本回合行动）；存量 0 时跳过照常发射不卡死。 */
        if (ai.plan.itemChoice !== null && ai.plan.itemChoice !== undefined
          && !game.rivalItemUsed[self.idx]) {
          var item = AG.Items.get(ai.plan.itemChoice);
          if (AG.Entities.itemsLeft(self, item) > 0) {
            game.rivalItemUsed[self.idx] = true;
            AG.Entities.spendItem(self, item);
            game.ai = null;
            if (item.id === 'repair') {
              var healed = Math.max(0, Math.min(self.maxHp - self.hp, item.power));
              self.hp += healed;
              game.effects.push(AG.Entities.makeFloatText(
                self.x, self.y - 76, '+' + healed + ' 修复', '#8fe08a'));
            } else if (item.id === 'shield') {
              self.shield += item.power;
              game.effects.push(AG.Entities.makeFloatText(
                self.x, self.y - 76, '护盾展开', '#9fd0ff'));
            }
            AG.Audio.weaponSwitch();
            game.preview = null;
            game.phase = 'postfx';
            game.postfxTimer = 0.55;
            return;
          }
        }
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
      /* 损伤烟（世界层拟真：损伤=烟量，d1 三层信息架构）：HP<66% 淡烟、
       * <33% 黑烟浓烟——glance 级态势判读（全场一眼见重伤方），精确差值
       * 由 HP 数字铭牌承载（双层冗余）。挂逻辑步固定间隔生成（渲染只
       * 绘制既有 effects 管线——固定步长时钟纪律）。 */
      if (game.state === 'play' && !t.dead && t.hp < t.maxHp * 0.66) {
        t.smokeT = (t.smokeT || 0) - dt;
        if (t.smokeT <= 0) {
          var heavy = t.hp < t.maxHp * 0.33;
          t.smokeT = heavy ? 0.12 : 0.28;
          game.effects.push(AG.Entities.makeParticle('smoke',
            t.x + util.rand(-6, 6), t.y - 20 + util.rand(-4, 4),
            util.rand(-8, 8) + game.wind * 2, util.rand(-46, -26),
            util.rand(0.9, 1.6), heavy ? util.rand(7, 13) : util.rand(5, 9),
            heavy ? '#282c34' : '#969eaa'));
        }
      }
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
    /* 台词横幅驻留推进（game.banner 同构——固定步长时钟逻辑步，禁 rAF；
     * 走完自熄；中立 / demo / two 路径 radio 恒 null 零开销） */
    if (game.radio) {
      game.radio.t += dt;
      if (game.radio.t >= game.radio.dur) game.radio = null;
    }
    /* —— 残血告急检测（每局一次 × 各自独立；HP 主变化源「爆炸结算」与
     * 坠崖伤害的公共检测点，固定步长时钟逻辑步内推进） ——
     * AI 残血 → 绝境告急台词（反应层）；玩家残血 → 绝境告急音（听觉
     * 签名，pve/timed/wild 与双人局双方共用）。demo 局两侧都不触发。 */
    if (game.state === 'play' && !game.demo && game.tanks.length === 2) {
      var low0 = game.tanks[0], low1 = game.tanks[1];
      if (low1 && !low1.dead && !game.rivalDesperate
        && low1.hp / low1.maxHp <= 0.25) {
        game.rivalDesperate = true;
        if (AG.Rivals) AG.Rivals.speak(game, 'desperate');
      }
      if (low0 && !low0.dead && !game.playerLowPlayed
        && low0.hp / low0.maxHp <= 0.25) {
        game.playerLowPlayed = true;
        AG.Audio.desperate();
      }
    }
  }

  /* —— 玩家 UI 动作（由 Input 调用） ——
   * 行动方门禁：所有人类动作面接受显式 actorIdx；与当前行动方不符（或当前
   * 无人类行动方）即整体拒绝——双人热座「严格轮流」的唯一门，非本回合方
   * 的发射/瞄准/选择调用不产生任何状态变化（弹药存量不动）。
   * 暂停态同样整体拒绝（暂停面板按钮是唯一动作面）。 */
  function actorGate(actorIdx) {
    if (game.paused) return null;
    var actor = activeActor();
    if (actor === null) return null;
    if (actorIdx !== undefined && actorIdx !== null && actorIdx !== actor) return null;
    return actor;
  }

  game.adjustAngle = function (d, actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) return;
    var t = game.tanks[actor];
    t.angle = util.clamp(t.angle + d, 5, 88);
    /* 现场 HUD：调整动作 kick 量角器面板 + 键位幽灵渐进披露（AI 路径不经此） */
    fieldHudKickGauge(actor);
    ghostFade('angle', actor);
    if (game.moveBeepCooldown <= 0) {
      AG.Audio.move();
      game.moveBeepCooldown = 0.07;
    }
  };

  game.adjustPower = function (d, actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) return;
    var t = game.tanks[actor];
    t.power = util.clamp(t.power + d, 5, 100);
    fieldHudKickGauge(actor);
    ghostFade('power', actor);
    if (game.moveBeepCooldown <= 0) {
      AG.Audio.move();
      game.moveBeepCooldown = 0.07;
    }
  };

  game.selectWeapon = function (idx, actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) return;
    /* 规则武器仅活局模式入池：缺省模式选择面封死（池盘点逐字不变） */
    if (idx >= AG.Weapons.count() && !AG.Wild.wildOn(game)) return;
    var t = game.tanks[actor];
    var wpn = AG.Weapons.entryAt(idx);
    if (AG.Entities.ammoLeft(t, wpn) <= 0) {
      game.effects.push(AG.Entities.makeFloatText(t.x, t.y - 70, wpn.name + ' 已耗尽', '#e06a5a'));
      return;
    }
    t.weaponIdx = idx;
    /* 现场 HUD：径向反馈轮（全部弹种+存量+当前高亮）+ 幽灵披露 */
    fieldHudKickWheel('weapon', idx, actor);
    ghostFade('weapon', actor);
    AG.Audio.weaponSwitch();
  };

  game.firePressed = function (actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) return;
    /* 现场 HUD：发射操作执行即披露 fire 幽灵（拒发路径同样成立——玩家
     * 已执行该键位的操作语义；AI 路径不经此门） */
    ghostFade('fire', actor);
    fire(game.tanks[actor]);
  };

  /* —— 道具使用（与发射漏斗同等防线：行动方门禁 + 限量存量耗尽即拒绝） ——
   * 使用道具消耗本回合行动：结算间隙后照常切换回合。 */
  game.useItem = function (itemIdx, actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) return;
    var t = game.tanks[actor];
    var item = AG.Items.get(itemIdx);
    if (AG.Entities.itemsLeft(t, item) <= 0) {
      game.effects.push(AG.Entities.makeFloatText(
        t.x, t.y - 70, item.name + ' 已用完', '#e06a5a'));
      return;
    }
    AG.Entities.spendItem(t, item);
    /* 现场 HUD：径向反馈轮（道具+存量）+ 幽灵披露 */
    fieldHudKickWheel('item', itemIdx, actor);
    ghostFade('item', actor);
    if (item.id === 'repair') {
      var healed = Math.max(0, Math.min(t.maxHp - t.hp, item.power));
      t.hp += healed;
      game.effects.push(AG.Entities.makeFloatText(
        t.x, t.y - 76, '+' + healed + ' 修复', '#8fe08a'));
    } else if (item.id === 'shield') {
      t.shield += item.power;
      game.effects.push(AG.Entities.makeFloatText(
        t.x, t.y - 76, '护盾展开', '#9fd0ff'));
    }
    AG.Audio.weaponSwitch();
    game.preview = null;
    /* 道具使用 = 本回合行动：进入结算间隙后切换回合 */
    game.phase = 'postfx';
    game.postfxTimer = 0.55;
  };

  game.aimDrag = function (x, y, actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) return;
    var t = game.tanks[actor];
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
    /* 现场 HUD：拖拽=同时操作角度与力度（幽灵披露 + 蓄力环由 preview 在位承载） */
    ghostFade('angle', actor);
    ghostFade('power', actor);
    /* 预览轨迹（积分参数与实弹/AI 解算同一来源——同源纪律）：
     * 缺省：前 ~0.55s 截断展示（slice(0,13) 现状不变——T1）；
     * 弹道预览开启（opt-in 作弊，demo 不适用——保持演示现状）：全程
     * 采样展示 + 终点标记状态面（sim.hit）+ 反弹折点（T2；数据面零新增
     * 成本——全程解算每帧已在跑，slice 只是展示策略，probe E5 实证）。 */
    var wpn = activeWeapon(t);
    var m = AG.AI.muzzlePos(t);
    var v = AG.Physics.muzzleVelocity(t.angle, power, t.facing, wpn.speedMul);
    var sim = AG.Physics.simulate({
      x: m.x, y: m.y,
      angle: t.angle, power: power,
      facing: t.facing,
      speedMul: wpn.speedMul,
      windMul: wpn.windMul * AG.Wild.windMulOf(game),
      gravity: AG.Physics.G * AG.Wild.gravityMulOf(game),
      wind: game.wind, terrain: game.terrain,
      /* tanks 在场（与实弹 classify game.tanks / AI 解算同参数面——直击
       * 终态可达：对敌坦克瞄准是该游戏的主要瞄准活动，预览虚线必须在
       * 敌坦克上停住而非穿过〔artillery-9-s1 r2 C1 修正〕；发射者自身
       * 由 ownerIdx 排除〔classify 逐字〕，双人热座对称）。 */
      tanks: game.tanks, ownerIdx: t.idx,
      hitRadius: AG.Physics.tankHitRadius(wpn),
      bounce: wpn.bounce || null, /* 反弹弹与 AI 解算/实弹同一 bounceReflect 链路——预览折点同源 */
      sampleEvery: 14
    });
    var trajOn = !game.demo && !!(game.settingsView && game.settingsView.trajectory);
    var samples = sim.samples || [];
    game.preview = {
      samples: trajOn ? samples : (samples.length > 13 ? samples.slice(0, 13) : samples),
      full: trajOn,
      hit: sim.hit || null,
      bouncePts: sim.bouncePts || []
    };
  };

  game.releaseDrag = function (actorIdx) {
    var actor = actorGate(actorIdx);
    if (actor === null) {
      game.preview = null;
      return;
    }
    if (game.preview && game.preview.samples && game.preview.samples.length >= 3) {
      ghostFade('fire', actor); /* 拖拽发射完成：发射幽灵披露 */
      fire(game.tanks[actor]);
    } else {
      game.preview = null;
    }
  };

  /* —— 暂停（固定步长时钟路径上的冻结） ——
   * togglePause 只在 play 态生效：菜单/胜负面不响应暂停。
   * 冻结本体在主循环（paused → 短路 update），time/相位/计时器全部停走；
   * 继续后无任何状态恢复动作（状态从未被动过）= 状态无损。 */
  game.togglePause = function () {
    if (game.state !== 'play') return false;
    game.paused = !game.paused;
    /* 进入暂停即收起弧带（update 短路不跑、失效检查不执行——显式关）；
     * 暂停解除 ⇒ 无叠加面板（不变量兜底：任何路径恢复对局都不残留设置面板） */
    if (game.paused) closeRadial();
    if (!game.paused) game.settingsOpen = false;
    return game.paused;
  };

  /* —— 设置面板动作（主菜单与暂停态共用；全部调整立即生效并持久化） —— */
  function persistSettings(patch) {
    AG.Settings.save(patch);
    /* 镜像同步（渲染面读取；持久化失败时本会话仍然生效） */
    var cur = AG.Settings.load();
    game.settingsView.theme = cur.theme;
    game.settingsView.music = cur.music;
    game.settingsView.trajectory = cur.trajectory;
  }

  game.applyVolume = function (v) {
    var applied = AG.Audio.setVolume(v);
    persistSettings({ volume: applied });
    return applied;
  };

  game.cycleVolume = function () {
    var steps = AG.Settings.VOLUME_STEPS;
    var cur = AG.Audio.volume();
    var idx = 0;
    for (var i = 0; i < steps.length; i++) {
      if (Math.abs(steps[i] - cur) < 0.01) { idx = i; break; }
    }
    return game.applyVolume(steps[(idx + 1) % steps.length]);
  };

  game.cycleThemePref = function () {
    var order = AG.Settings.THEME_IDS; /* random | 主题 id 序列 */
    var cur = game.settingsView && game.settingsView.theme ? game.settingsView.theme : 'random';
    var idx = order.indexOf(cur);
    if (idx < 0) idx = 0;
    var next = order[(idx + 1) % order.length];
    persistSettings({ theme: next });
    return next;
  };

  game.cycleMusic = function () {
    var next = !AG.Audio.musicEnabled();
    AG.Audio.setMusic(next);
    persistSettings({ music: next });
    return next;
  };

  /* 弹道预览作弊开关（artillery-9-s1 档案 §八）：opt-in 循环（关/开），
   * patch trajectory 持久化 + 镜像同步；缺省 false（T1）。 */
  game.cycleTrajectory = function () {
    var next = !(game.settingsView && game.settingsView.trajectory);
    persistSettings({ trajectory: next });
    return next;
  };

  game.buttonClick = function (id) {
    /* 转场进行中按钮整体不可点（点击被吞，不产生任何状态变化与反馈） */
    if (game.trans.active) return;
    AG.Audio.click();
    /* 按下脉冲（按下动效：view 渲染读取，固定步长时钟衰减） */
    if (game.buttonFx[id]) game.buttonFx[id].pressT = 1;
    if (id === 'start') { startGame(false); return; }
    if (id === 'timed') { startGame('timed'); return; }
    if (id === 'two') { startGame('two'); return; }
    if (id === 'wild') { startGame('wild'); return; } /* 活局战场（主菜单入口） */
    if (id === 'demo') { startGame(true); return; }
    if (id === 'settings') { game.settingsOpen = true; return; }
    if (id === 'back') { game.settingsOpen = false; return; } /* 返回：菜单态关面板；暂停态回暂停 */
    if (id === 'vol') { game.cycleVolume(); return; }
    if (id === 'theme') { game.cycleThemePref(); return; }
    if (id === 'music') { game.cycleMusic(); return; }
    if (id === 'trajectory') { game.cycleTrajectory(); return; }
    if (id === 'resume') { game.settingsOpen = false; game.togglePause(); return; }
    if (id === 'restart') { startGame(game.mode); return; }
    if (id === 'pausemenu') { toMenu(); return; }
    if (id === 'pausesettings') { game.settingsOpen = true; return; }
    if (id === 'diff') {
      var i = AG.AI.DIFFICULTY_ORDER.indexOf(game.difficulty);
      game.difficulty = AG.AI.DIFFICULTY_ORDER[(i + 1) % AG.AI.DIFFICULTY_ORDER.length];
      persistSettings({ difficulty: game.difficulty });
      return;
    }
    if (id === 'persona') {
      /* 对手人格循环（难度选择器同构：中立 ↔ 三可选人格；选择即持久化，
       * 局内 pve/timed/wild 生效——demo/two 恒中立不随所选变化） */
      if (!AG.Rivals) return;
      var pOrder = [AG.Rivals.NEUTRAL_ID].concat(AG.Rivals.PERSONA_ORDER);
      var pi = pOrder.indexOf(AG.Rivals.normalize(game.persona));
      if (pi < 0) pi = 0;
      game.persona = pOrder[(pi + 1) % pOrder.length];
      persistSettings({ persona: game.persona });
      return;
    }
    if (id === 'help' || id === 'helpbtn') { game.help = !game.help; return; }
    /* 触控元操作栏（d2 触控一等交互件）：暂停/静音/帮助/重开的触控等价
     * 入口 + 弹种/道具弧带开钮（openRadial 自带门禁：AI 回合/demo 不展开）。
     * 与既有按钮同一行为面（按下脉冲/点击音已由 buttonClick 开头给出）。 */
    if (id === 'meta.pause') { game.togglePause(); return; }
    if (id === 'meta.mute') { game.toggleMute(); return; }
    if (id === 'meta.help') { game.toggleHelp(); return; }
    if (id === 'meta.restart') { startGame(game.mode); return; }
    if (id === 'meta.wheel') { game.openRadial('weapon'); return; }
    if (id === 'meta.item') { game.openRadial('item'); return; }
    if (id === 'again') { startGame(game.mode); return; }
    if (id === 'menu') { toMenu(); return; }
    if (id === 'mute') { game.toggleMute(); return; }
  };

  game.toggleMute = function () {
    var m = AG.Audio.toggleMute();
    game.muted = m;
    AG.Settings.save({ muted: m });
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
    /* 从其他状态回菜单：径向擦除转场揭开（menu→menu 的 Esc 重入不重播） */
    if (game.state !== 'menu') beginTransition('wipe');
    game.state = 'menu';
    game.help = false;
    game.demo = false;
    game.mode = 'pve';
    game.wildDemo = false;      /* 离开对局即退出活局 demo 循环 */
    game.wildSched = null;
    game.wildActive = null;
    game.paused = false;        /* 离开对局即离开暂停态 */
    game.settingsOpen = false;
    game.preview = null;
    game.drag = false;
    resetJuice();
    game.wind = util.rand(-2, 2);
    game.menuTitle.t = 0;       /* 回菜单重播标题入场演出 */
    setupMenuWorld();
  }
  game.toMenu = toMenu;

  /* —— 拟真现场 HUD 生命周期（固定步长时钟逻辑步推进：update 路径内
   * 消费演出时钟 rawDt——与 buttonFx/trans 同类演出面；暂停短路自然冻结；
   * 渲染只读取状态，禁 rAF 驱动） —— */
  function resetFieldHud() {
    game.fieldHud = {
      gauge: { t: 0, active: false, tankIdx: -1 },
      wheel: { t: 0, active: false, kind: null, idx: -1, tankIdx: -1 },
      /* 触控径向弧带（d2 触控一等交互件）：展开态状态面。entries 仅在
       * 展开事件构建一次（J6 逐帧零 alloc——渲染帧只读引用，锚
       * diag_touch_reach 断言渲染间引用不变）；行动方失效/相位离开
       * aim/暂停即关闭（updateFieldHud 失效检查 + togglePause 显式关）。 */
      radial: { open: false, kind: null, t: 0, tankIdx: -1, entries: [] },
      /* 新对局首回合键位幽灵标签全量在场（首回合键位可达性锚） */
      ghosts: { angle: 1, power: 1, fire: 1, weapon: 1, item: 1 },
      ghostFade: { angle: false, power: false, fire: false, weapon: false, item: false },
      ghostTankIdx: -1   /* 幽灵标签显示锚=最后人类操作者（跨相位收尾展示） */
    };
  }
  /* 调整动作 kick 量角器面板：淡入或重置驻留窗（持续调整保持可见）；
   * tankIdx 锚定触发行动方（反馈收尾跨相位展示——窗毕自熄） */
  function fieldHudKickGauge(actorIdx) {
    var fh = game.fieldHud;
    fh.gauge.active = true;
    fh.gauge.t = 0;
    fh.gauge.tankIdx = actorIdx;
  }
  /* 切换动作 kick 径向反馈轮（kind='weapon'|'item'，idx=条目索引） */
  function fieldHudKickWheel(kind, idx, actorIdx) {
    var fh = game.fieldHud;
    fh.wheel.active = true;
    fh.wheel.kind = kind;
    fh.wheel.idx = idx;
    fh.wheel.tankIdx = actorIdx;
    fh.wheel.t = 0;
  }

  /* —— 触控径向弧带（d2 触控一等交互件：弹种/道具的触控路径补齐） ——
   * aim 相位现场展开（meta.wheel / meta.item 钮触发）、扇区点选执行对应
   * game 漏斗（selectWeapon / useItem——行动方门禁/存量防线全部复用）。
   * 门禁与拖拽瞄准同款（play + aim + 未暂停 + 人类行动方在场）：AI 回合
   * /demo 局/飞行相位点钮不展开。 */
  function radialCanOpen() {
    return game.state === 'play' && !game.paused && game.phase === 'aim'
      && typeof game.activeActor === 'function' && game.activeActor() !== null;
  }

  /* 弧带条目构建（仅展开事件调用一次：J6 逐帧零 alloc 的承载点——
   * 渲染帧只读 entries 引用；存量/池盘点与反馈轮 fieldHudState 同源） */
  function buildRadialEntries(actor, kind) {
    var t = game.tanks[actor];
    var entries = [];
    var i;
    if (kind === 'weapon') {
      var n = AG.Weapons.count() + (AG.Wild.wildOn(game) ? AG.Weapons.ruleCount() : 0);
      for (i = 0; i < n; i++) {
        var wpn = AG.Weapons.entryAt(i);
        var left = AG.Entities.ammoLeft(t, wpn);
        entries.push({
          label: wpn.name,
          ammo: left === Infinity ? '∞' : '×' + left,
          color: wpn.coreColor,
          idx: i,
          current: i === t.weaponIdx
        });
      }
    } else {
      for (i = 0; i < AG.Items.LIST.length; i++) {
        var it = AG.Items.LIST[i];
        var il = AG.Entities.itemsLeft(t, it);
        entries.push({
          label: it.name,
          ammo: '×' + il,
          color: it.id === 'repair' ? '#8fe08a' : '#9fd0ff',
          idx: i,
          current: false
        });
      }
    }
    return entries;
  }

  function closeRadial() {
    var fh = game.fieldHud;
    if (!fh.radial.open && !fh.radial.kind && fh.radial.entries.length === 0) return;
    fh.radial.open = false;
    fh.radial.kind = null;
    fh.radial.t = 0;
    fh.radial.tankIdx = -1;
    fh.radial.entries = []; /* 关闭态零持有 */
  }
  game.closeRadial = closeRadial;

  game.openRadial = function (kind) {
    if (kind !== 'weapon' && kind !== 'item') return false;
    if (!radialCanOpen()) return false;
    var fh = game.fieldHud;
    /* 同钮再点 = 收起（toggle） */
    if (fh.radial.open && fh.radial.kind === kind) {
      closeRadial();
      return false;
    }
    var actor = game.activeActor();
    fh.radial.open = true;
    fh.radial.kind = kind;
    fh.radial.t = 0;
    fh.radial.tankIdx = actor;
    fh.radial.entries = buildRadialEntries(actor, kind);
    return true;
  };

  /* 扇区点选执行：关闭弧带后走既有漏斗（行动方门禁/存量防线复用——
   * 耗尽弹种的拒绝反馈 FloatText 由 selectWeapon/useItem 自有路径给出） */
  game.radialPick = function (idx) {
    var fh = game.fieldHud;
    if (!fh.radial.open) return false;
    var kind = fh.radial.kind;
    var e = fh.radial.entries[idx];
    closeRadial();
    if (!e) return false;
    if (kind === 'weapon') game.selectWeapon(e.idx);
    else game.useItem(e.idx);
    return true;
  };
  /* 键位幽灵标签渐进披露：对应操作执行后标记单向淡出（不回到 1）；
   * actorIdx 更新显示锚（最后人类操作者——发射后飞行相位淡出过程仍可见） */
  function ghostFade(key, actorIdx) {
    var fh = game.fieldHud;
    fh.ghostFade[key] = true;
    if (actorIdx !== undefined && actorIdx !== null) fh.ghostTankIdx = actorIdx;
  }

  function updateFieldHud(dt) {
    var HUDT = AG.Tokens.HUD;
    var fh = game.fieldHud;
    var total = HUDT.hudFadeIn + HUDT.hudHold + HUDT.hudFadeOut;
    /* 弧带失效检查：展开门禁不成立（相位离开 aim / 行动方不在场）即关闭
     * ——发射后、回合切换后弧带不残留（暂停由 togglePause 显式关闭：
     * update 在暂停态短路不跑）。 */
    if (fh.radial.open) {
      if (!radialCanOpen()) closeRadial();
      else if (fh.radial.t < 1) fh.radial.t = Math.min(1, fh.radial.t + dt / AG.Tokens.MOTION.radialOpen);
    }
    if (fh.gauge.active) {
      fh.gauge.t += dt;
      if (fh.gauge.t >= total) {
        fh.gauge.active = false;
        fh.gauge.t = 0;
      }
    }
    if (fh.wheel.active) {
      fh.wheel.t += dt;
      if (fh.wheel.t >= total) {
        fh.wheel.active = false;
        fh.wheel.kind = null;
        fh.wheel.t = 0;
      }
    }
    var g = fh.ghosts, fs = fh.ghostFade;
    for (var k in g) {
      if (fs[k] && g[k] > 0) g[k] = Math.max(0, g[k] - dt / HUDT.hudFadeOut);
    }
  }

  /* —— 动效时钟（全部以真实时间 rawDt 推进，与 juice.timeScale 世界时间正交；
   * 暂停时 update 整体不被调用 = 全部冻结） —— */

  /* 状态转场推进：t 到 dur 即完成（active=false），目标状态早已无损就位 */
  function updateTransition(rawDt) {
    if (!game.trans.active) return;
    game.trans.t += rawDt;
    if (game.trans.t >= game.trans.dur) {
      game.trans.active = false;
    }
  }

  /* 按钮动效：hover 渐近当前 hover 按钮、移开渐退；按下脉冲随时间衰减。
   * 状态表只含当前按钮面（切面清理陈旧条目）。 */
  function updateButtonFx(rawDt) {
    var M = AG.Tokens.MOTION;
    var list = AG.View.buttons(game);
    var hoverId = game.mouse.overButton ? game.mouse.overButton.id : null;
    var seen = {};
    for (var i = 0; i < list.length; i++) {
      var id = list[i].id;
      seen[id] = 1;
      var fx = game.buttonFx[id];
      if (!fx) fx = game.buttonFx[id] = { hoverT: 0, pressT: 0 };
      var target = id === hoverId ? 1 : 0;
      fx.hoverT += (target - fx.hoverT) * Math.min(1, M.hoverSpeed * rawDt);
      if (fx.pressT > 0) {
        fx.pressT = Math.max(0, fx.pressT - M.pressDecay * rawDt);
      }
    }
    for (var k in game.buttonFx) {
      if (!seen[k]) delete game.buttonFx[k];
    }
  }

  /* 镜头语言：击杀 zoom 聚焦回弹 / 爆炸冲击波脉冲 / 回合微运镜。
   * 计时以 rawDt 递减（真实时间），生效值（zoom/x/y）每帧由窗口包络合成。 */
  function updateCamera(rawDt) {
    var M = AG.Tokens.MOTION;
    var cam = game.camera;
    if (cam.killT > 0) cam.killT = Math.max(0, cam.killT - rawDt);
    if (cam.pulseT > 0) cam.pulseT = Math.max(0, cam.pulseT - rawDt);
    if (cam.panT > 0) cam.panT = Math.max(0, cam.panT - rawDt);

    var zoom = 1, ox = 0;
    if (cam.killDur > 0 && cam.killT > 0) {
      var p = 1 - cam.killT / cam.killDur;                 /* 0→1 聚焦窗进度 */
      var env = Math.sin(Math.min(1, p * 1.15) * Math.PI); /* 升到峰后回弹 */
      zoom += M.camKill.zoomAmp * env;
      ox += (cam.killFocusX - W / 2) * M.camKill.focusAmp * env;
    }
    if (cam.pulseDur > 0 && cam.pulseT > 0) {
      zoom += M.camPulse.zoomPerBlast * cam.pulseAmp
        * AG.Motion.pulse(1 - cam.pulseT / cam.pulseDur);
    }
    if (cam.panDur > 0 && cam.panT > 0) {
      var pp = 1 - cam.panT / cam.panDur;
      ox += cam.panDir * M.camPan.amp * (1 - AG.Motion.easeOutCubic(pp));
    }
    cam.zoom = zoom;
    cam.x = ox;
    cam.y = 0;
  }

  /* —— 限时决斗回合计时（世界逻辑 dt 递减：timeScale 作用方式固定为
   * 「世界逻辑时间」一种——hit-stop/慢镜头期间计时同样缩放，暂停短路自然
   * 冻结；AI 回合不递减不受超时误伤；<25% 告急每回合至多一次） —— */
  function timeoutFire(tank) {
    /* 超时行为确定性固定：以当前角度/力度自动发射（barrel 同步实体值后
     * 经唯一发射漏斗 fire；当前弹种耗尽则回退标准弹——标准弹无限恒可发）。 */
    if (AG.Entities.ammoLeft(tank, activeWeapon(tank)) <= 0) tank.weaponIdx = 0;
    tank.barrel.angle = tank.angle;
    tank.barrel.power = tank.power;
    fire(tank);
  }

  function updateTurnTimer(dt) {
    if (game.mode !== 'timed' || game.phase !== 'aim' || isAITurn()) return;
    var T = AG.Tokens.TIMED;
    if (game.turnTimer > 0) {
      game.turnTimer -= dt;
      if (!game.turnWarned && game.turnTimer <= T.turnSeconds * T.warnFrac) {
        game.turnWarned = true; /* 告急反馈：HUD 计时条变色+脉冲（每回合至多一次） */
        AG.Audio.move();
      }
      if (game.turnTimer <= 0) {
        game.turnTimer = 0;
        timeoutFire(game.tanks[game.turn]);
      }
    }
  }

  /* —— 战况张力混音（配乐呼吸）：play 态每逻辑步单点写入张力（battleTension
   * 纯函数：玩家 HP 占比降则张力升、残血加成），驱动 play 变奏紧张层增益、
   * 风声情绪参数与 desperation 绝境令阈值切换（audio 侧确定性）。
   * 中立路径恒 0：two / demo 局与菜单 / 胜负面张力归零——demo 观测面与
   * 双人热座零扰动。 —— */
  function updateTensionMix() {
    var t = 0;
    if (game.state === 'play' && game.mode !== 'two' && !game.demo
      && game.tanks.length === 2 && game.tanks[0] && game.tanks[1]
      && !game.tanks[0].dead && !game.tanks[1].dead) {
      var pr = Math.max(0, game.tanks[0].hp / game.tanks[0].maxHp);
      var er = Math.max(0, game.tanks[1].hp / game.tanks[1].maxHp);
      t = AG.Audio.battleTension(pr, er, pr <= 0.25);
    }
    AG.Audio.setTension(t);
  }

  /* —— 环境声服务窗（da 白噪音第二次修复·PA1 决策门控包络，档案 §八
   * DA2）：play ∧ aim ∧ 行动方在场 ∧ 非暂停 = 玩家瞄准修正窗（风声的
   * 决策服务对象 I3）；窗外（AI 回合/飞行相位/菜单/终局）环境声 duck 至
   * 床位——降不为例静音（BGM 连续承载悬念叙事），环境声不再在玩家无决策
   * 可服务的窗口冒头。经 update 逐逻辑步传导给 AG.Audio.updateWind 第三
   * 参（传导断开即 diag_audio_hygiene DA2 窗外锚红）。 —— */
  function serviceWindow() {
    return game.state === 'play' && !game.paused && game.phase === 'aim'
      && typeof game.activeActor === 'function' && game.activeActor() !== null;
  }

  /* —— 主更新 —— */
  function update(dt, rawDt) {
    game.time += dt;
    /* 演出/动效/镜头时钟：真实时间推进（rawDt 缺省 = dt，兼容旧调用面） */
    var r = rawDt === undefined ? dt : rawDt;
    updateTransition(r);
    updateButtonFx(r);
    updateFieldHud(r);
    game.menuTitle.t += r;
    updateCamera(r);
    updateEffects(dt);
    updateWindStreaks(dt);
    /* 音频持续层挂在游戏时钟路径：环境风声随风力调制（情绪参数随战况
     * 张力同向加深）、BGM 按状态推进动机变奏调度（暂停短路时二者自然
     * 停走；无手势/静音时内部零操作）。 */
    updateTensionMix();
    AG.Audio.updateWind(game.wind, AG.Audio.windMood(AG.Audio.tension()), serviceWindow());
    AG.Audio.tickMusic(game.state, dt);
    if (game.state === 'menu') return;

    updateTanksCommon(dt);
    /* 重力异常场寿命：任何对局相位照常推进（flight 是主要作用窗口），
     * 走完移除——之后弹丸恢复重力常态 */
    updateGravityFields(dt);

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
        /* 老兵手账采集（gameover 转换点唯一漏斗）：AG.Ledger.record 单入口
         * 入账并返回 {prev, curr, match, newMilestones} 供结算面手账区消费；
         * demo 局不入账（生涯只来自玩家实局——demoRestartTimer 循环局不入账；
         * record 单入口内亦有 demo 过滤，此处 !game.demo 是挂载点守卫）。 */
        if (AG.Ledger && !game.demo) {
          game.ledgerResult = AG.Ledger.record(game);
        }
        beginTransition('fade'); /* 胜负面暗场转场（转场中按钮不可点） */
        if (game.mode === 'two') {
          AG.Audio.victory();
          AG.ConsoleTwo.log('局结束 winner=' + game.tanks[game.winner].name
            + ' rounds=' + game.round
            + ' shots=' + game.stats.shots[0] + '/' + game.stats.shots[1]
            + ' hits=' + game.stats.hits[0] + '/' + game.stats.hits[1]);
        } else if (game.winner === 0) {
          AG.Audio.victory();
        } else {
          AG.Audio.defeat();
        }
        /* 胜败台词（反应层收尾）：AI 胜 → 挑衅、AI 败 → 认输
         * （中立 / demo / two 在 speak 内部统一零台词） */
        if (AG.Rivals) AG.Rivals.speak(game, game.winner === 1 ? 'taunt' : 'concede');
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
      updateTurnTimer(dt);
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
   * rAF 只负责重绘。
   * 时间缩放通道（全部挂在本时钟路径上，与 rAF 无关）：
   *   - 暂停：整体短路——update 不被调用，time/相位/计时器/AI/特效全部冻结；
   *   - hit-stop 顿帧：timeScale=0 短窗（真实时间递减恢复）；
   *   - 击杀慢镜头：timeScale=slowMoScale 窗口，走完自动恢复原速（timeScale=1）。 */
  var TICK = 1000 / 60;
  setInterval(function () {
    if (game.paused) return; /* 暂停冻结：固定步长时钟路径整体短路 */
    var raw = 1 / 60;
    var j = game.juice;
    if (j.hitStopLeft > 0) {
      j.hitStopLeft -= raw;
      j.timeScale = 0;
    } else if (j.slowMoLeft > 0) {
      j.slowMoLeft -= raw;
      j.timeScale = j.slowMoLeft <= 0 ? 1 : j.slowMoScale;
    } else {
      j.timeScale = 1;
    }
    /* 世界逻辑吃 timeScale 缩放时间（dt）；转场/动效/镜头吃真实时间（raw）
     * ——两路正交：hit-stop/慢镜头不吞演出时钟，演出不拖慢世界。 */
    update(raw * j.timeScale, raw);
  }, TICK);

  function renderFrame() {
    view.render(game, ctx);
    requestAnimationFrame(renderFrame);
  }
  requestAnimationFrame(renderFrame);

  /* —— 画布适配（artillery-9-s1 原生分辨率交付；resize 低频事件承载） ——
   * fitCanvas：contain 语义计算 cssW/cssH + DPR 策略（设备像素 1:1 优先
   * + 8.4M 面积兜底——view.computeCanvasMetrics 纯函数），canvas.style
   * 与内部分辨率同源（无 CSS 缩放 = 1:1 域宿主零插值）；世界/菜单地形
   * 缓存随物理分辨率重建（view.invalidateCaches 清天空/vignette 缓存）。
   * stub/只读宿主：innerWidth 缺省 → 缺省 1:1 metrics（既有锚零牵动）。 */
  function fitCanvas() {
    var vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : W;
    var vh = (typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : H;
    var dpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;
    var m = view.applyCanvasMetrics(canvas, vw, vh, dpr);
    if (game.terrain) AG.Terrain.resizeTo(game.terrain, m.physW, m.physH);
    if (game.menuTerrain) AG.Terrain.resizeTo(game.menuTerrain, m.physW, m.physH);
    return m;
  }

  function boot() {
    AG.Input.init(game, canvas);
    /* 原生分辨率适配挂载 + resize 监听（低频事件——S3 帧路径零重建） */
    fitCanvas();
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', fitCanvas);
    }
    /* 恢复持久化设置（存储不可用/损坏时 Settings 内部静默降级默认值）：
     * 音量/静音/音乐直接套用到音频面（无手势绝不触碰 AudioContext——
     * setVolume/setMuted 只记录与翻状态，不创建节点），难度/地形偏好/
     * 弹道预览开关入镜像。 */
    var st = AG.Settings.load();
    AG.Audio.setVolume(st.volume);
    if (st.muted) {
      AG.Audio.setMuted(true);
      game.muted = true;
    }
    AG.Audio.setMusic(st.music);
    if (AG.AI.DIFFICULTIES[st.difficulty]) game.difficulty = st.difficulty;
    game.persona = AG.Rivals ? AG.Rivals.normalize(st.persona) : 'neutral';
    game.settingsView.theme = st.theme;
    game.settingsView.music = st.music;
    game.settingsView.trajectory = st.trajectory;
    /* 菜单世界主题与地形剪影按偏好同源联动（random 同步随机 / 固定偏好联动） */
    setupMenuWorld();
    fitCanvas(); /* menuTerrain 重建后按适配分辨率重绘缓存 */
    var params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') {
      /* 活局 demo 循环（?demo=1&wild=1）：事件层 + 规则武器入池的 AI 对战
       * 自动循环；wildDemo 由 demo 重开路径跨局保留（toMenu 清除）。 */
      game.wildDemo = params.get('wild') === '1';
      startGame(true);
    } else if (params.get('two') === '1') {
      startGame('two');
    } else if (params.get('timed') === '1') {
      startGame('timed'); /* 限时决斗直达（主菜单入口同构） */
    } else if (params.get('wild') === '1') {
      startGame('wild'); /* 活局战场直达（主菜单入口同构） */
    }
  }

  boot();

  /* 行动方判定公开面（双人热座/AI 回合的机械观测锚经由它断言） */
  game.isAITurn = isAITurn;
  game.activeActor = activeActor;
  /* 开局/重开/再来一局的键盘面接线：input.js 三处键位（菜单空格/回车开局、
   * 胜负面空格/回车再来一局、对局中 R 重开）经 game 对象调用 startGame——
   * 挂上内部同一函数，三条键位路径共用同一开局入口（与 buttonClick 一致）。 */
  game.startGame = startGame;

  /* 暴露只读面（供调试/演示工具使用） */
  return {
    game: game,
    startGame: startGame,
    SHAKE_PEAK: SHAKE_PEAK
  };
})();
