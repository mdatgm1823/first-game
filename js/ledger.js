/* 炮火阵地 · 老兵手账（THE VETERAN'S LEDGER，artillery-11/db）：
 * ①生涯数据表（localStorage 持久化，js/settings.js 全防御式纪律同构——
 *   防御式读写 / normalize 逐字段类型与值域校验 / 存储不可用静默降级 /
 *   绝不向游戏逻辑抛异常 / load 每次实读无缓存）；
 * ②叙事模板表（数字→事件重叙纯函数——（条件谓词，文本模板）优先级序列表，
 *   AG.Ledger.narrate(ledger, lastMatch)→文本数组；同数据同叙事确定性：
 *   模板按表序取全部命中、并列不随机、禁 Math.random 驱动——
 *   js/rivals.js 台词确定性纪律同构机械可判）；
 * ③结算面判据（生涯里程碑达成检测纯函数 AG.Ledger.newMilestones(prev, curr)
 *   ——record 前/后两份 ledger 对比返回新达成里程碑 id 列表，drawGameOverUI
 *   手账区消费：列表非空显形横幅、为空不显形——列表驱动无胜局限定）。
 * 存储 KEY 'artillery-duel-ledger-v1'：与 settings 的
 * 'artillery-duel-settings-v1' 同构独立——不共享 KEY 空间、不入 settings
 * 面板（settings 独立 KEY 空间纪律同构）。
 * 采集面：gameover 转换点唯一漏斗（js/game.js AG.Ledger.record(game) 单入口），
 * demo 局不采集（生涯只来自玩家实局——record 单入口内 demo 过滤 +
 * game.js 挂载点 !game.demo 守卫，双保险）；双人热座局入 two 分册、
 * 单人局（pve/timed/wild）入 pve 分册——两分册显式分流。 */
AG.Ledger = (function () {
  var KEY = 'artillery-duel-ledger-v1';
  var SCHEMA_VERSION = 1;
  /* recent 滚动窗口容量（最近 3 局 FIFO——p1 轮 C1 处置：累积计数与逐局
   * 序列是多对一映射，旗手谓词「连续 3 局命中率 ≥ 40%」不可从累积恢复，
   * 可计算性由窗口字段承载；阈值 0.4 是叙事层参数，窗口只存事实）。 */
  var RECENT_CAP = 3;
  /* 旗手谓词阈值（叙事层参数；L2 锚以 ±1 翻转断言边界）。 */
  var STEADY_THRESHOLD = 0.4;
  /* 残血翻盘阈值（胜局终局 HP 占比 ≤ 0.3 =「一脚已在坟线边上」）。 */
  var COMEBACK_HP_FRAC = 0.3;
  /* 快速决胜阈值（rounds ≤ 4）。 */
  var SWIFT_ROUNDS = 4;
  /* 宿敌分册 key（与 js/rivals.js 人格表 id 同源 + 中立位；人格表演化
   * 时同步本表——schema v1 四 key 明文）。 */
  var RIVAL_IDS = ['ember', 'frost', 'tomb', 'neutral'];
  /* 人格代号兜底表（正常路径经 AG.Rivals.PERSONAS[id].code 同源读取，
   * 模块缺位/字段缺位时兜底——rivals.js code 字段演化时同步）。 */
  var RIVAL_FALLBACK = { ember: '烬桥', frost: '霜刃', tomb: '静墓' };

  /* 武器域全集（弹种使用谱域 idx 0..N-1 = AG.Weapons.count()+ruleCount()，
   * 与 js/weapons.js LIST+RULE_LIST 同源；模块缺位时兜底 10——p1 轮 C3
   * 处置：谱域按全集断言，不缺 echo 谱位）。 */
  function weaponDomainCount() {
    try {
      if (AG.Weapons && typeof AG.Weapons.count === 'function' && typeof AG.Weapons.ruleCount === 'function') {
        return AG.Weapons.count() + AG.Weapons.ruleCount();
      }
    } catch (e) { /* 静默兜底 */ }
    return 10;
  }

  /* 非负整数校验（非法落默认——settings normalize 纪律同构）。 */
  function num(v, d) {
    return (typeof v === 'number' && isFinite(v) && v >= 0 && Math.floor(v) === v) ? v : d;
  }

  /* —— 默认表（schema v1：全部字段有默认值） —— */
  function defaultLedger() {
    var L = {
      version: SCHEMA_VERSION,
      pve: {
        games: 0, wins: 0, losses: 0,
        shots: 0, hits: 0,
        recent: [],             // 逐局命中率滚动窗口：最近 RECENT_CAP 局 FIFO
        curStreak: 0, bestStreak: 0,
        fastestWinRounds: 0     // 最快决胜（0 = 无胜局）
      },
      two: { games: 0, p1Wins: 0, p2Wins: 0 },  // 双人热座：无单人 streak 语义
      rivals: {},               // 宿敌分册：per-persona 交锋/胜败/连胜
      weapons: {},              // 弹种使用谱：武器域全集 idx 0..N-1
      events: { swapUsed: 0, echoUsed: 0 }      // 规则武器事件计数
    };
    for (var r = 0; r < RIVAL_IDS.length; r++) {
      L.rivals[RIVAL_IDS[r]] = { games: 0, wins: 0, losses: 0, curStreak: 0, bestStreak: 0 };
    }
    var n = weaponDomainCount();
    for (var i = 0; i < n; i++) {
      L.weapons[String(i)] = { fired: 0, hits: 0 };
    }
    return L;
  }

  /* —— normalize：逐字段类型与值域校验，非法字段落默认 ——
   * out 已是默认表（load 打底）；raw 合法字段逐个覆盖。 */
  function normalizeRecent(arr) {
    if (!Array.isArray(arr)) return [];
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var e = arr[i];
      if (!e || typeof e !== 'object') return [];                 // 非法元素整窗重置
      var s = num(e.shots, -1), h = num(e.hits, -1);
      /* h > s 判非法是存储损坏面防线（外部坏表/手改数据）——正常链路经
       * applyMatch 的 hitRatioOf 发射口径归一永不产生 h > s（第 2 轮 C1
       * 处置：散射局弹丸口径 hits=3>shots=1 曾触发本判据把前置正常历史
       * 整窗静默清空——防线域与游戏真实可达行为面错位已闭合）。 */
      if (s < 0 || h < 0 || h > s) return [];                     // 非法元素整窗重置
      out.push({ shots: s, hits: h });
    }
    /* 超窗截断：保留最近 RECENT_CAP 局（尾部 FIFO）。 */
    return out.length > RECENT_CAP ? out.slice(out.length - RECENT_CAP) : out;
  }

  function normalizeLedger(out, raw) {
    var v = raw && typeof raw === 'object' ? raw : {};
    /* 顶层版本门：版本不符（跨版本坏表）整表默认——schema 演化走 version bump。 */
    if (num(v.version, 0) !== SCHEMA_VERSION) return out;
    var p = v.pve && typeof v.pve === 'object' ? v.pve : {};
    out.pve.games = num(p.games, out.pve.games);
    out.pve.wins = num(p.wins, out.pve.wins);
    out.pve.losses = num(p.losses, out.pve.losses);
    out.pve.shots = num(p.shots, out.pve.shots);
    out.pve.hits = num(p.hits, out.pve.hits);
    out.pve.recent = normalizeRecent(p.recent);
    out.pve.curStreak = num(p.curStreak, out.pve.curStreak);
    out.pve.bestStreak = num(p.bestStreak, out.pve.bestStreak);
    out.pve.fastestWinRounds = num(p.fastestWinRounds, out.pve.fastestWinRounds);
    var t = v.two && typeof v.two === 'object' ? v.two : {};
    out.two.games = num(t.games, out.two.games);
    out.two.p1Wins = num(t.p1Wins, out.two.p1Wins);
    out.two.p2Wins = num(t.p2Wins, out.two.p2Wins);
    var rv = v.rivals && typeof v.rivals === 'object' ? v.rivals : {};
    for (var r = 0; r < RIVAL_IDS.length; r++) {
      var rid = RIVAL_IDS[r];
      var e = rv[rid] && typeof rv[rid] === 'object' ? rv[rid] : {};
      out.rivals[rid].games = num(e.games, out.rivals[rid].games);
      out.rivals[rid].wins = num(e.wins, out.rivals[rid].wins);
      out.rivals[rid].losses = num(e.losses, out.rivals[rid].losses);
      out.rivals[rid].curStreak = num(e.curStreak, out.rivals[rid].curStreak);
      out.rivals[rid].bestStreak = num(e.bestStreak, out.rivals[rid].bestStreak);
    }
    /* 未知 rivals key 忽略（输出表结构固定域）。 */
    var wp = v.weapons && typeof v.weapons === 'object' ? v.weapons : {};
    var n = weaponDomainCount();
    for (var i = 0; i < n; i++) {
      var k = String(i);
      var w = wp[k] && typeof wp[k] === 'object' ? wp[k] : {};
      out.weapons[k].fired = num(w.fired, out.weapons[k].fired);
      out.weapons[k].hits = num(w.hits, out.weapons[k].hits);
    }
    var ev = v.events && typeof v.events === 'object' ? v.events : {};
    out.events.swapUsed = num(ev.swapUsed, out.events.swapUsed);
    out.events.echoUsed = num(ev.echoUsed, out.events.echoUsed);
    return out;
  }

  /* —— 存储面（settings storage() 同构：任何形态不可用返回 null） —— */
  function storage() {
    try {
      var s = (typeof window !== 'undefined') && window.localStorage;
      if (!s || typeof s.getItem !== 'function' || typeof s.setItem !== 'function') return null;
      return s;
    } catch (e) {
      return null;
    }
  }

  /* 读取：默认表打底 → 存储覆盖。全程 try/catch，永不抛出。 */
  function load() {
    var out = defaultLedger();
    var s = storage();
    if (!s) return out;
    try {
      var text = s.getItem(KEY);
      if (!text) return out;
      var raw = JSON.parse(text);
      normalizeLedger(out, raw);
    } catch (e) { /* JSON 损坏/读取异常：保持默认 */ }
    return out;
  }

  /* 全表写入：normalize 后整体持久化。写失败静默（返回 false）——
   * 本会话内 ledger 仍然成立（settings save 纪律同构）。 */
  function save(table) {
    var merged = normalizeLedger(defaultLedger(), table);
    var s = storage();
    if (!s) return false;
    try {
      s.setItem(KEY, JSON.stringify(merged));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* —— 本局数据提取（纯函数：game → match 数据面；record/narrate/L4 共用） —— */
  function statVal(game, kind) {
    try {
      var a = game && game.stats && game.stats[kind];
      if (Array.isArray(a) && typeof a[0] === 'number' && isFinite(a[0]) && a[0] >= 0) {
        return Math.floor(a[0]);
      }
    } catch (e) { /* 防御降级 */ }
    return 0;
  }

  /* 弹药耗尽判据（胜局终局）：胜者剩余可用弹药除无限条目（标准弹）外
   * 全部为 0 =「打光最后一发火药」。武器域全集逐条目核（entryAt 同源）。 */
  function ammoExhausted(tank) {
    var n = weaponDomainCount();
    for (var i = 0; i < n; i++) {
      var entry = null;
      try {
        entry = AG.Weapons ? AG.Weapons.entryAt(i) : null;
      } catch (e) { return false; }
      if (!entry) return false;
      if (entry.ammo === Infinity || entry.ammo === undefined) continue;
      var left = (tank.ammo && tank.ammo[entry.id] !== undefined) ? tank.ammo[entry.id] : entry.ammo;
      if (left > 0) return false;
    }
    return true;
  }

  function rivalPersona(game) {
    try {
      if (AG.Rivals && typeof AG.Rivals.activePersona === 'function') {
        return AG.Rivals.activePersona(game);
      }
    } catch (e) { /* 静默兜底 */ }
    return 'neutral';
  }

  function rivalName(id) {
    try {
      if (AG.Rivals && AG.Rivals.PERSONAS && AG.Rivals.PERSONAS[id] && AG.Rivals.PERSONAS[id].code) {
        return AG.Rivals.PERSONAS[id].code;
      }
    } catch (e) { /* 静默兜底 */ }
    return RIVAL_FALLBACK[id] || id;
  }

  /* match 数据面（two 局 persona=null——叙事视角分流以 mode 承载）。 */
  function matchOf(game) {
    var g = game || {};
    var winner = (typeof g.winner === 'number' && g.tanks && g.tanks[g.winner]) ? g.winner : null;
    var wt = (winner !== null && g.tanks[g.winner]) ? g.tanks[g.winner] : null;
    return {
      mode: g.mode || null,
      winner: winner,
      rounds: num(g.round, 0),
      winnerHp: wt ? num(wt.hp, 0) : 0,
      winnerHpMax: wt ? num(wt.maxHp, 0) : 0,
      ammoExhausted: wt ? ammoExhausted(wt) : false,
      persona: g.mode === 'two' ? null : rivalPersona(g)
    };
  }

  /* 发射口径归一（第 2 轮 C1 处置）：stats.hits 是弹丸口径命中数——散射弹
   * （idx 3）一次发射 3 弹丸、集束弹（idx 2）分裂 5 子弹，每弹丸爆炸独立
   * stats.hits+1，「hits > shots」是真实可达态（一次散射三连中：
   * stats={shots:1, hits:3}，真实链路可复现）。「命中率」分母=发射数，
   * 分子必须同口径——入账前把命中数归一到发射口径 min(hits, shots)
   * （命中发射数的最好情形近似：单弹丸弹种局 hits ≤ shots 恒成立、归一
   * 无损；多弹丸局封顶后逐局/生涯命中率 ≤ 100%，数字诚实有界——否则
   * 散射局以 300% 入窗触发 normalizeRecent 整窗重置、把前置正常历史静默
   * 清空，且会话内叙事读到非法窗口把 300% 读作「连稳」失真）。weaponUse
   * 弹种谱保持弹丸口径事实计数（使用谱记「命中弹丸数」，不是比率——
   * 谱位归属锚 L5-8/L5-10 的语义面），不经本归一。 */
  function hitRatioOf(shots, hits) {
    return hits > shots ? shots : hits;
  }

  /* —— 入账聚合（纯函数：prev ledger + game → curr ledger） ——
   * demo 局在外层 record 过滤；本函数不判 demo（纯聚合面）。 */
  function applyMatch(prev, game) {
    var curr = normalizeLedger(defaultLedger(), prev);
    var g = game || {};
    if (g.mode === 'two') {
      /* 双人热座分册：P1/P2 胜场（无单人 streak 语义——两分册显式分流） */
      curr.two.games += 1;
      if (g.winner === 0) curr.two.p1Wins += 1;
      else if (g.winner === 1) curr.two.p2Wins += 1;
      return curr;
    }
    /* 单人视角分册（pve/timed/wild）：玩家侧 stats[0] 入账（hits 先经
     * hitRatioOf 发射口径归一——第 2 轮 C1 处置，见上方推导） */
    var shots = statVal(g, 'shots');
    var hits = hitRatioOf(shots, statVal(g, 'hits'));
    var p = curr.pve;
    p.games += 1;
    p.shots += shots;
    p.hits += hits;
    /* recent 滚动窗口：胜败局都入窗（「最近 3 局」=最近 3 场对局——
     * 炮术状态与胜败无关），push + cap FIFO。 */
    p.recent.push({ shots: shots, hits: hits });
    if (p.recent.length > RECENT_CAP) p.recent.shift();
    var win = g.winner === 0;
    if (win) {
      p.wins += 1;
      p.curStreak += 1;
      if (p.curStreak > p.bestStreak) p.bestStreak = p.curStreak;
      if (num(g.round, 0) > 0 && (p.fastestWinRounds === 0 || g.round < p.fastestWinRounds)) {
        p.fastestWinRounds = Math.floor(g.round);
      }
    } else {
      p.losses += 1;
      p.curStreak = 0;
    }
    /* 宿敌分册（persona 与人格表 id 同源；未知 id 不写分册） */
    var rid = rivalPersona(g);
    if (RIVAL_IDS.indexOf(rid) >= 0) {
      var rv = curr.rivals[rid];
      rv.games += 1;
      if (win) {
        rv.wins += 1;
        rv.curStreak += 1;
        if (rv.curStreak > rv.bestStreak) rv.bestStreak = rv.curStreak;
      } else {
        rv.losses += 1;
        rv.curStreak = 0;
      }
    }
    /* 弹种使用谱：局内计数器（game.weaponUse，game.js fire/爆炸结算点累计）
     * 累加入谱；域外索引与非法值防御跳过。 */
    var wu = g.weaponUse;
    if (Array.isArray(wu)) {
      var n = weaponDomainCount();
      for (var i = 0; i < wu.length && i < n; i++) {
        var e = wu[i];
        if (!e || typeof e !== 'object') continue;
        var k = String(i);
        curr.weapons[k].fired += num(e.fired, 0);
        curr.weapons[k].hits += num(e.hits, 0);
      }
    }
    /* 规则武器事件计数。 */
    var ev = (g.ledgerEvents && typeof g.ledgerEvents === 'object') ? g.ledgerEvents : {};
    curr.events.swapUsed += num(ev.swapUsed, 0);
    curr.events.echoUsed += num(ev.echoUsed, 0);
    return curr;
  }

  /* —— 采集单入口（gameover 转换点唯一漏斗；demo 局不采集并返回 null） —— */
  function record(game) {
    if (!game || game.demo) return null;
    var prev = load();
    var curr = applyMatch(prev, game);
    save(curr);
    return {
      prev: prev,
      curr: curr,
      match: matchOf(game),
      newMilestones: newMilestones(prev, curr)
    };
  }

  /* —— 生涯里程碑达成检测（纯函数；§5.3 横幅显形判据的承载面） ——
   * 阈值跨越判据：prev < th && curr >= th → 新达成（列表驱动、无胜局限定
   * ——百战的 games 计数器败局 +1，第 100 局败局同样显形）。 */
  var MILESTONES = [
    { id: 'firstWin', label: '首胜', field: 'wins', th: 1 },
    { id: 'streak3', label: '三连胜', field: 'bestStreak', th: 3 },
    { id: 'streak5', label: '五连胜', field: 'bestStreak', th: 5 },
    { id: 'wins10', label: '十胜功成', field: 'wins', th: 10 },
    { id: 'games100', label: '百战老兵', field: 'games', th: 100 }
  ];

  function milestoneVal(L, field) {
    return num(L && L.pve && L.pve[field], 0);
  }

  function newMilestones(prev, curr) {
    var out = [];
    for (var i = 0; i < MILESTONES.length; i++) {
      var m = MILESTONES[i];
      if (milestoneVal(prev, m.field) < m.th && milestoneVal(curr, m.field) >= m.th) {
        out.push(m.id);
      }
    }
    return out;
  }

  function milestoneLabel(id) {
    for (var i = 0; i < MILESTONES.length; i++) {
      if (MILESTONES[i].id === id) return MILESTONES[i].label;
    }
    return '';
  }

  /* —— 叙事模板表（（条件谓词，文本模板）优先级序列表；视角字段分流：
   * pve 族（pve/timed/wild 单人视角「你」）与 two 族（双人热座 P1/P2）——
   * two 局不复用单人句）。确定性纪律：按表序取全部命中、并列不随机、
   * 禁 Math.random——同数据同叙事机械可判。 */

  /* 旗手谓词（数字→事件重叙纪律）：「连续 3 局命中率 ≥ 40%」消费
   * pve.recent 滚动窗口——窗口满 3 局且每局 shots>0 且每局命中率 ≥ 阈值。
   * 可计算性由窗口字段承载（p1 轮 C1 处置）；[40%,40%,40%] 与
   * [90%,10%,20%] 累积相同而真值可分（L2 锚可分辨对）。 */
  function steadyWindowOk(recent) {
    if (!Array.isArray(recent) || recent.length < RECENT_CAP) return false;
    for (var i = 0; i < recent.length; i++) {
      var r = recent[i];
      if (!r || typeof r.shots !== 'number' || typeof r.hits !== 'number') return false;
      if (!(r.shots > 0)) return false;                    // 分母 0 局降级（假）
      if (r.hits / r.shots < STEADY_THRESHOLD) return false;
    }
    return true;
  }

  var TEMPLATES = [
    /* —— pve 族（单人视角；优先级序：生涯里程碑 → 宿敌 → 局面形态 → 命中率） —— */
    { id: 'firstWin', view: 'pve',
      when: function (L, m) { return m.winner === 0 && L.pve.wins === 1; },
      text: function () { return '首胜入账——炮手名册写下第一笔战功。'; } },
    { id: 'streak5', view: 'pve',
      when: function (L, m) { return m.winner === 0 && L.pve.curStreak === 5; },
      text: function () { return '五连胜！敌营听见你的炮声就压低电台。'; } },
    { id: 'streak3', view: 'pve',
      when: function (L, m) { return m.winner === 0 && L.pve.curStreak === 3; },
      text: function () { return '三连胜——连胜旗上又添一格刻痕。'; } },
    { id: 'wins10', view: 'pve',
      when: function (L, m) { return m.winner === 0 && L.pve.wins === 10; },
      text: function () { return '十胜功成：这片战场记住你的落点了。'; } },
    { id: 'games100', view: 'pve',
      when: function (L, m) { return L.pve.games === 100; },
      text: function () { return '百战老兵：第 100 战落幕，每一炮都算数。'; } },
    /* 宿敌复仇：对该人格交锋序列的上次交锋为败（curStreak===1 且
     * games>=2——生涯首胜不误报）、本局胜；中立无人格不构成宿敌。 */
    { id: 'revenge', view: 'pve',
      when: function (L, m) {
        var rv = m.persona ? L.rivals[m.persona] : null;
        return m.winner === 0 && m.persona && m.persona !== 'neutral'
          && rv && rv.games >= 2 && rv.curStreak === 1;
      },
      text: function (L, m) { return '宿敌复仇：上一回败给' + rivalName(m.persona) + '，这一炮讨回来了。'; } },
    { id: 'comeback', view: 'pve',
      when: function (L, m) { return m.winner === 0 && m.winnerHpMax > 0 && m.winnerHp <= m.winnerHpMax * COMEBACK_HP_FRAC; },
      text: function () { return '残血翻盘：一脚已在坟线边上，回手一炮定乾坤。'; } },
    { id: 'swift', view: 'pve',
      when: function (L, m) { return m.winner === 0 && m.rounds > 0 && m.rounds <= SWIFT_ROUNDS; },
      text: function (L, m) { return '第 ' + m.rounds + ' 回合速胜——快炮手不给对手留回合。'; } },
    { id: 'lastShell', view: 'pve',
      when: function (L, m) { return m.winner === 0 && m.ammoExhausted; },
      text: function () { return '弹尽险胜：打光最后一发火药，旗子还立着。'; } },
    { id: 'steady3', view: 'pve',
      when: function (L, m) { return steadyWindowOk(L.pve.recent); },
      text: function () { return '三局连稳，炮不离弦——命中率压在战区水准之上。'; } },
    /* —— two 族（双人热座视角；不复用任何单人句） —— */
    { id: 'twoP1Win', view: 'two',
      when: function (L, m) { return m.winner === 0; },
      text: function (L, m) { return 'P1 拔得头筹——第 ' + m.rounds + ' 回合终结战斗。'; } },
    { id: 'twoP2Win', view: 'two',
      when: function (L, m) { return m.winner === 1; },
      text: function (L, m) { return 'P2 后发制人——第 ' + m.rounds + ' 回合定下胜负。'; } },
    { id: 'twoRivalry', view: 'two',
      when: function (L, m) { return L.two.games >= 3; },
      text: function (L) {
        var a = L.two.p1Wins, b = L.two.p2Wins;
        var mood = a > b ? 'P1 占据上风' : (a < b ? 'P2 穷追猛打' : '势均力敌');
        return '生涯交锋 P1 ' + a + ' : P2 ' + b + '——' + mood + '。';
      } }
  ];

  /* 重叙函数：同数据同叙事（模板按表序取全部命中、并列不随机）。 */
  function narrate(ledger, match) {
    var L = ledger || defaultLedger();
    var m = match || {};
    var view = m.mode === 'two' ? 'two' : 'pve';
    var out = [];
    for (var i = 0; i < TEMPLATES.length; i++) {
      var t = TEMPLATES[i];
      if (t.view !== view) continue;
      var hit = false;
      try { hit = !!t.when(L, m); } catch (e) { hit = false; }
      if (hit) out.push(t.text(L, m));
    }
    return out;
  }

  return {
    KEY: KEY,
    SCHEMA_VERSION: SCHEMA_VERSION,
    RECENT_CAP: RECENT_CAP,
    STEADY_THRESHOLD: STEADY_THRESHOLD,
    COMEBACK_HP_FRAC: COMEBACK_HP_FRAC,
    SWIFT_ROUNDS: SWIFT_ROUNDS,
    RIVAL_IDS: RIVAL_IDS,
    MILESTONES: MILESTONES,
    TEMPLATES: TEMPLATES,
    defaultLedger: defaultLedger,
    load: load,
    save: save,
    matchOf: matchOf,
    applyMatch: applyMatch,
    record: record,
    newMilestones: newMilestones,
    milestoneLabel: milestoneLabel,
    steadyWindowOk: steadyWindowOk,
    narrate: narrate
  };
})();
