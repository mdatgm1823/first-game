/* 炮火阵地 · WebAudio 合成音效（零素材、惰性初始化、可静音、音量可调）
 * AudioContext 只在首次用户手势时创建；headless / 无手势环境绝不触碰，
 * 所有节点操作包裹 try/catch，任何音频故障都不允许影响游戏逻辑。
 * i2 分层面：
 *   - 爆炸三层：低频冲击层（<80Hz，仅威力档出现）+ 噪声碎裂层（随威力增强）
 *     + 可选回声尾（威力档）；威力参数 level（1=小档 / 1.4=大档，兼容布尔签名）。
 *   - 环境风声：粉化噪声 + 阵风包络的 8s 环 + 带通，增益与滤波频率随
 *     风力强度单调调制（声景三纪律：材料=风不是静电 PA3；全参数
 *     setTargetAtTime 连续调度=渐变风势不是单步跳变 PA2；服务窗包络=
 *     只在玩家瞄准窗在场、窗外 duck 床位 PA1）；情绪参数（mood，缺省 0）
 *     只进滤波音色通道（频率随张力升调），恒不进响度增益面（张力
 *     叙事走音色不走响度——diag_audio_hygiene DA1/DA2/DA4 +
 *     diag_audio_spectre DA3 防回归）。
 *   - 命中音高随等级分层（graze/near/direct/kill 单调上行）。
 * 暮光主题曲（p3 切片「有声的对手戏」声音侧）：
 *   - MOTIF 动机材料：频率序列纯数据（A 自然小调 + 纯五度骨架的六音短动机）；
 *   - 五变奏 menu/play/victory/defeat/desperation：全部为材料的确定性变换
 *     （循环移位 rotation × 半音移调 transpose × 节拍缩放 beat × 配器波形
 *     waves）——变奏与材料共享音程向量结构（相邻半音差排序后逐位相等，
 *     机械可判），变奏间两两可区分（频率序列 / 节拍 / 配器互异）。
 *   - battleTension 战况张力纯函数（HP 占比差 + 残血输入）→ 混音参数单调
 *     映射（play 变奏紧张层增益 / 风声情绪参数）；张力越过阈值确定性切换
 *     desperation 变奏（play 态调度面）。
 *   - victory / defeat 音效使用动机变奏（旧独立四音序列移除）。
 *
 * —— 事件音效情绪语义表（情绪功能文档化：每个事件的声音讲什么） ——
 *   发射   shoot()          行动宣告：炮口即是发言权
 *   爆炸   explode(level)   结局揭示：威力档 = 揭示幅度（低频层只给大结局）
 *   命中   hitTank(level)   反馈梯度：四级音高上行（擦过→击杀）
 *   风声   updateWind()     环境呼吸：风力可听；情绪参数随战况加深
 *   BGM    tickMusic()      局势基调：动机变奏随状态与张力调度
 *   blip   blip(freq)       对手在场：无线电滴声 = 人格专属音高（动机移调）
 *   告急   desperate()      绝境警号：残血的一次性听觉签名
 *   高光   killHighlight()  决胜署名：击杀时刻的动机碎片上行
 * —— 命名纪律（暮光军语，纪律表见 js/rivals.js 头注释与设计档案 §四.③）：
 *   变奏名（menu 晨号 / play 行军 / victory 凯旋 / defeat 落幕 /
 *   desperation 绝境令）取军语功能名，人格代号取世界观意象。 */
AG.Audio = (function () {
  var ctx = null;
  var master = null;
  var muted = false;
  var volume = 0.5;        // 生效音量（master 未创建时为待生效值，ensure 时套用）
  var musicOn = true;
  var amb = null;          // 风声环境层 {src, filter, gain}
  var music = { state: null, phase: 0, step: 0 };
  var tension = 0;         // 战况张力（0..1，game 每逻辑步 setTension 单点写入）

  function ensure() {
    if (muted) return;
    if (!ctx) {
      try {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        ctx = new Ctor();
        master = ctx.createGain();
        master.gain.value = volume;
        master.connect(ctx.destination);
      } catch (e) {
        ctx = null;
        master = null;
        return;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      try {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () { /* 无手势被拒，忽略 */ });
      } catch (e) { /* 忽略 */ }
    }
  }

  function ready() {
    return !muted && ctx && master;
  }

  /* 单音：type 波形、扫频 f0→f1、时长 dur、音量 vol */
  function tone(f0, f1, dur, vol, type, delay) {
    if (!ready()) return;
    try {
      var t0 = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, f0), t0);
      if (f1 && f1 !== f0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      }
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (e) { /* 音频故障不影响游戏 */ }
  }

  /* 噪声爆发：低通滤波 + 衰减包络（爆炸 / 发射的质感来源） */
  function noise(dur, vol, cutoff, delay) {
    if (!ready()) return;
    try {
      var t0 = ctx.currentTime + (delay || 0);
      var n = Math.max(1, Math.floor(ctx.sampleRate * dur));
      var buf = ctx.createBuffer(1, n, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < n; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / n);
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(cutoff, t0);
      filt.frequency.exponentialRampToValueAtTime(Math.max(40, cutoff * 0.25), t0 + dur);
      var g = ctx.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(filt);
      filt.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    } catch (e) { /* 忽略 */ }
  }

  /* —— 音量 / 静音 / 音乐开关（设置面板与持久化共用面） —— */
  function clampVolume(v) {
    if (typeof v !== 'number' || !isFinite(v)) return volume;
    return v < 0 ? 0 : (v > 1 ? 1 : v);
  }
  function setVolume(v) {
    volume = clampVolume(v);
    if (master) {
      try { master.gain.value = volume; } catch (e) { /* 忽略 */ }
    }
    return volume;
  }
  function setMuted(m) {
    muted = !!m;
    if (!muted) ensure();
  }
  function setMusic(on) {
    musicOn = !!on;
    if (!musicOn) {
      music.state = null; /* 关闭即放弃当前音序相位，重开后从头起 */
    }
  }

  /* —— 暮光主题曲：MOTIF 动机材料与五变奏 ——
   * 材料：A3 起的六音短动机（A3-E4 纯五度骨架 + A 自然小调音级）。
   * 变奏 = 材料 × 确定性变换（rot 循环移位起音索引 / transpose 半音移调 /
   * beat 节拍缩放 / waves 配器波形表）；循环移位保持音程多重集 = 与材料
   * 共享音程向量结构（diag_audio_identity 机械锚面）。
   * 调度：menu/play/desperation 走 tickMusic 循环调度（play 态张力 ≥
   * DESPERATION_T 确定性切换 desperation 变奏）；victory/defeat 由
   * victory()/defeat() 一次性整条播放（旧独立四音序列移除）。 */
  var MOTIF = [220.0, 329.63, 392.0, 440.0, 523.25, 440.0];
  var VARIANTS = {
    /* 晨号：动机原序原调（菜单的平静陈述） */
    menu: { rot: 0, transpose: 0, beat: 0.42, waves: ['triangle'], vol: 0.05 },
    /* 行军：动机自第 3 音重入、下移纯五度（对局的低沉推进） */
    play: { rot: 2, transpose: -5, beat: 0.5, waves: ['triangle'], vol: 0.04 },
    /* 凯旋：动机原序上移大三度、急节拍双层配器（胜利一次性） */
    victory: { rot: 0, transpose: 4, beat: 0.16, waves: ['square', 'triangle'], vol: 0.24 },
    /* 落幕：动机自第 4 音重入、下移纯五度、缓拍单层（失败一次性） */
    defeat: { rot: 3, transpose: -7, beat: 0.18, waves: ['sine'], vol: 0.26 },
    /* 绝境令：行军的紧张变奏——再上移纯一度、节拍压缩、方波配器 */
    desperation: { rot: 2, transpose: -4, beat: 0.28, waves: ['square'], vol: 0.055 }
  };
  var TRANSPOSE_STEP = Math.pow(2, 1 / 12);

  function variantSeq(v) {
    var seq = [];
    for (var i = 0; i < MOTIF.length; i++) {
      seq.push(MOTIF[(i + v.rot) % MOTIF.length] * Math.pow(TRANSPOSE_STEP, v.transpose));
    }
    return seq;
  }

  /* —— 战况张力（game 每逻辑步单点写入；缺省 0 = 既有混音逐位不变） —— */
  function setTension(t) {
    if (typeof t !== 'number' || !isFinite(t)) t = 0;
    tension = t < 0 ? 0 : (t > 1 ? 1 : t);
  }
  function getTension() {
    return tension;
  }

  /* battleTension 战况张力纯函数：HP 占比差 + 残血输入 → [0,1] 张力。
   * 单调：玩家占比降 → 张力升；敌占比升 → 张力升；玩家残血（playerLow）
   * 加成 0.2；边界值确定（clamp01）：碾压 (1,0,false)=0、濒败 (0,1,true)=1。 */
  function battleTension(playerRatio, enemyRatio, playerLow) {
    var pr = (typeof playerRatio === 'number' && isFinite(playerRatio)) ? playerRatio : 1;
    var er = (typeof enemyRatio === 'number' && isFinite(enemyRatio)) ? enemyRatio : 0;
    var base = ((er - pr + 1) / 2) * 0.8;
    var t = base + (playerLow ? 0.2 : 0);
    return t < 0 ? 0 : (t > 1 ? 1 : t);
  }
  /* 张力 → 风声情绪参数（单调同源映射；缺省混音面 windMood(0)=0） */
  function windMood(t) {
    if (typeof t !== 'number' || !isFinite(t)) return 0;
    return t < 0 ? 0 : (t > 1 ? 1 : t);
  }

  /* —— 合成 BGM（动机变奏调度；调度挂在游戏固定步长时钟上：
   * 每帧 tick 推进相位、到拍即调度一个短音——暂停冻结时游戏 update 短路、
   * tickMusic 不被调用，BGM 自然停走；静音 / 无手势时零节点创建。）
   * play 态张力混音：音符音量随张力单调加深（0.04 → 0.07）；张力 ≥
   * DESPERATION_T（0.8）确定性切换 desperation 绝境令变奏。 */
  var DESPERATION_T = 0.8;
  function tickMusic(stateName, dt) {
    if (!ready() || !musicOn) return;
    var v = VARIANTS[stateName];
    if (!v) return;
    try {
      if (music.state !== stateName) {
        music.state = stateName;
        music.phase = 0;
        music.step = 0;
      }
      var useV = v;
      if (stateName === 'play' && tension >= DESPERATION_T) {
        useV = VARIANTS.desperation;
      }
      music.phase += dt;
      while (music.phase >= useV.beat) {
        music.phase -= useV.beat;
        var seq = variantSeq(useV);
        var f = seq[music.step % seq.length];
        music.step += 1;
        var vol = useV.vol + (stateName === 'play' ? tension * 0.03 : 0);
        for (var w = 0; w < useV.waves.length; w++) {
          tone(f, f, useV.beat * 1.7, vol, useV.waves[w]);
        }
      }
    } catch (e) { /* 忽略 */ }
  }

  /* 变奏一次性整条播放（victory/defeat 音效动机化；旧独立四音序列移除） */
  function playVariantOnce(v) {
    if (!ready()) return;
    try {
      var seq = variantSeq(v);
      for (var i = 0; i < seq.length; i++) {
        for (var w = 0; w < v.waves.length; w++) {
          tone(seq[i], seq[i] * 0.995, Math.max(0.12, v.beat * 1.8), v.vol, v.waves[w], i * v.beat);
        }
      }
    } catch (e) { /* 忽略 */ }
  }

  /* —— 环境风声：循环噪声 + 带通；增益与滤波频率随风力强度（0..1）单调
   * 调制；情绪参数 mood（战况张力，缺省 0）只进滤波音色通道（频率随
   * 张力单调升调——战况叙事强化），不进响度增益面。
   * 声景三纪律（da 白噪音第二次修复，档案 artillery-8b-acceptance-defects
   * .md §五/§八；#7 d1 响度纪律修复后实机缺陷仍在——根因三候选实验门控：
   * W1 事件驱动跳变残留〔单步 |Δgain| 0.04 级/|Δfreq| 570Hz 级探针实测〕
   * /W2 恒在噪声地板〔AI 回合窗恒 0.015+ 可闻〕/W3 材料白噪〔均匀白噪
   * 平直谱被字面识别为静电——投诉用词即材料诊断〕；修复量由实验门控，
   * 三候选现状红记录见 diag_audio_hygiene/diag_audio_spectre 锚注释）：
   *   PA2 连续调度（W1）：amb 全参数面禁直接 .value 步进写，全部
   *     setTargetAtTime τ=WIND_TAU（0.5s）——风力演化成为缓慢漂移（自然
   *     风势）而非单步跳变入侵。频率目标公式 320+strength×780+mood×140
   *     保留（跳变修复在调度面不在目标面，diag_tension_timbre T1 随迁）。
   *   PA1 决策门控包络（W2）：服务窗（play ∧ aim ∧ 行动方在场 ∧ 非暂停）
   *     内 gain = 0.015 + strength×0.05（#7 d1 公式退役为窗内子面）；窗外
   *     duck 至床位 SERVICE_BED（0.006）——降不为例静音（BGM 连续承载
   *     悬念叙事），AI 回合/飞行/菜单不再冒头。τ=0.5s 下 duck 转场 2.0s
   *     达床位（120 泵步残差 0.00108 ≤ 0.002 带）。
   *   PA3 材料重合成（W3）：均匀白噪 → 单极积分粉化（一阶低通积累 y +=
   *     WIND_PINK×(w−y)，谱斜率向 pink 靠拢——能量集中低中频，听感是
   *     「风」不是静电）+ 阵风慢速幅度起伏烘焙进 buffer（余弦包络周期
   *     WIND_GUST 整除 buffer 时长 WIND_SECONDS，环回相位连续无缝；深度
   *     WIND_GUST_D 固定与强度解耦——强度走增益目标面）；buffer 2s→8s
   *     （环回呼吸时长，~1.4MB）。材料行为面新锚 diag_audio_spectre.js
   *     （DA3：谱平直度 ≤ 白噪对照×0.6 + 阵风深度 ≥0.1 + 周期整除）。
   * 防回归锚：diag_audio_hygiene.js（DA1 连续性/DA2 服务窗包络/DA4 层存
   * 活）、diag_audio_spectre.js（DA3 材料）。 —— */
  var WIND_TAU = 0.5;        /* 连续调度时间常数（秒）——单步收敛因子 (1−e^(−1/30))≈3.28% */
  var SERVICE_BED = 0.006;   /* 窗外 duck 床位（降不为例静音） */
  var WIND_SECONDS = 8;      /* 环境 buffer 时长（秒，≥8s 环回呼吸） */
  var WIND_GUST = 4;         /* 阵风包络周期（秒）——整除 WIND_SECONDS（环回连续） */
  var WIND_GUST_D = 0.5;     /* 阵风起伏深度（固定，与强度解耦） */
  var WIND_PINK = 0.025;     /* 单极积分粉化系数（一阶低通：~176Hz 拐点——谱斜率充分粉化，DA3 margin 拓宽） */
  function makeAmbBuffer() {
    var n = Math.max(1, Math.floor(ctx.sampleRate * WIND_SECONDS));
    var buf = ctx.createBuffer(1, n, ctx.sampleRate);
    var data = buf.getChannelData(0);
    var gustLen = Math.max(1, Math.floor(ctx.sampleRate * WIND_GUST)); /* 整除 n（8/4=2 整周期） */
    /* 单极积分粉化（一阶低通积累）：谱斜率向 pink 靠拢 */
    var y = 0, peak = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      y += WIND_PINK * (w - y);
      /* 阵风慢速幅度起伏（余弦包络烘焙进 buffer：i 与 i+n 同相位——环回连续） */
      var env = 1 + WIND_GUST_D * (0.5 - 0.5 * Math.cos(2 * Math.PI * (i % gustLen) / gustLen));
      data[i] = y * env;
      var a = data[i] < 0 ? -data[i] : data[i];
      if (a > peak) peak = a;
    }
    /* 峰值归一 0.5（材料响度由 amb.gain 面承载；归一使绝对电平与 α/深度解耦） */
    if (peak > 0) {
      var scale = 0.5 / peak;
      for (var j = 0; j < n; j++) data[j] *= scale;
    }
    return buf;
  }
  function updateWind(wind, mood, service) {
    if (!ready()) return;
    try {
      if (!amb) {
        var buf = makeAmbBuffer();
        var src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        var filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 320;
        filt.Q.value = 0.8;
        var g = ctx.createGain();
        g.gain.value = 0;
        src.connect(filt);
        filt.connect(g);
        g.connect(master);
        src.start(0);
        amb = { src: src, filter: filt, gain: g };
      }
      var m = (typeof mood === 'number' && isFinite(mood)) ? (mood < 0 ? 0 : (mood > 1 ? 1 : mood)) : 0;
      var strength = Math.min(1, Math.abs(wind) / 10); /* 0..1 单调 */
      /* 服务窗判定：第三参缺省 = 窗内子面（诊断直调面语义）；真实局由
       * game.update 显式传导 serviceWindow()（AI 回合/飞行/菜单 duck 床位
       * ——传导断开即 DA2 窗外锚红）。 */
      var inWindow = (service === undefined) ? true : !!service;
      var targetGain = inWindow ? (0.015 + strength * 0.05) : SERVICE_BED;
      /* PA2 连续调度：全部经 setTargetAtTime（步进写禁——W1 跳变修复面）。
       * 频率目标公式内联在调度行（diag_tension_timbre T1/T2/T3 的观测行
       * ——公式行断言随迁移同行承载，档案 §八 DA1 受牵动锚①迁移形态）。 */
      amb.gain.gain.setTargetAtTime(targetGain, ctx.currentTime, WIND_TAU);
      amb.filter.frequency.setTargetAtTime(320 + strength * 780 + m * 140, ctx.currentTime, WIND_TAU);
    } catch (e) { /* 忽略 */ }
  }

  /* —— 命中音高分层：graze/near/direct/kill 单调上行（缺省 near=历史基线） —— */
  var HIT_PITCH = { graze: 700, near: 900, direct: 1120, kill: 1380 };
  function hitPitch(level) {
    return HIT_PITCH[HIT_PITCH[level] !== undefined ? level : 'near'];
  }

  var api = {
    ensure: ensure,
    /* DA5 真机对齐探针（档案 §八 DA5）：宿主 AudioContext 关键差异面只存在
     * 于真机（自动播放策略/中断恢复语义/sampleRate/baseLatency 宿主差异）
     * ——demo 模式逐局输出 [demo] audio 探针行，运营者真机矩阵协议机械可
     * 收。ctx 未创建（无手势）时 present=false（state=absent）。 */
    probe: function () {
      if (!ctx) return { present: false, state: 'absent', sampleRate: null, baseLatency: null };
      var bl = (typeof ctx.baseLatency === 'number' && isFinite(ctx.baseLatency)) ? ctx.baseLatency : null;
      return { present: true, state: String(ctx.state), sampleRate: ctx.sampleRate || null, baseLatency: bl };
    },
    isMuted: function () { return muted; },
    toggleMute: function () {
      muted = !muted;
      if (!muted) ensure();
      return muted;
    },
    setMuted: setMuted,
    setVolume: setVolume,
    volume: function () { return volume; },
    setMusic: setMusic,
    musicEnabled: function () { return musicOn; },
    updateWind: updateWind,
    tickMusic: tickMusic,
    setTension: setTension,
    tension: getTension,
    battleTension: battleTension,
    windMood: windMood,
    DESPERATION_T: DESPERATION_T,
    /* da 声景纪律常量公开面（诊断锚消费——diag_audio_spectre DA3 的周期
     * 整除算术断言与 duck 床位判据；公开只读，非调参面） */
    WIND_TAU: WIND_TAU,
    SERVICE_BED: SERVICE_BED,
    WIND_SECONDS: WIND_SECONDS,
    WIND_GUST: WIND_GUST,
    WIND_GUST_D: WIND_GUST_D,
    WIND_PINK: WIND_PINK,
    MOTIF: MOTIF,
    VARIANTS: VARIANTS,
    variantSeq: variantSeq,

    /* —— 具体音效 —— */
    shoot: function () {
      noise(0.18, 0.5, 1400);
      tone(180, 60, 0.22, 0.4, 'triangle');
    },
    /* 爆炸分层：level=威力（1=小档 / 1.4=大档，兼容旧布尔签名）。
     * 低频冲击层（58Hz→24Hz，<80Hz）仅威力档出现；噪声碎裂层
     * cutoff/vol 随威力增强；威力档附回声尾。 */
    explode: function (power) {
      var lvl = power === true ? 1.4 : (power === false || power === undefined || typeof power !== 'number') ? 1 : power;
      /* 碎裂层（噪声）：cutoff 与音量随威力增强 */
      noise(0.55 * lvl, 0.45 + 0.25 * lvl, 620 + 320 * lvl);
      /* 中低频体（历史双层保持） */
      tone(110, 32, 0.5 * lvl, 0.5, 'sine');
      tone(240, 60, 0.18, 0.25, 'square');
      /* 低频冲击层：仅威力档（<80Hz 起振） */
      if (lvl >= 1.2) {
        tone(58, 24, 0.8, 0.65, 'sine');
        /* 回声尾：延迟重播的低音量碎裂 */
        noise(0.5, 0.16, 420, 0.28);
      }
    },
    hitTank: function (level) {
      var f = hitPitch(level);
      tone(f, f * 0.55, 0.12, 0.35, 'square');
      tone(f * 1.44, f * 0.9, 0.08, 0.2, 'sine', 0.04);
    },
    /* radio blip：对手在场的无线电滴声（双滴：人格音高短滴 + 纯五度回滴）。
     * freq 由人格派生自 MOTIF 基频（AG.Rivals.blipFreqOf）；静音/无手势时
     * 内部 ready 门禁零操作——台词文本面不受影响。 */
    blip: function (freq) {
      var f = (typeof freq === 'number' && isFinite(freq) && freq >= 20) ? freq : 220;
      tone(f, f * 0.92, 0.05, 0.22, 'square');
      tone(f * 1.5, f * 1.4, 0.04, 0.14, 'square', 0.07);
    },
    /* 绝境告急音：残血的一次性听觉签名（低鸣双层，<200Hz 起振——
     * 与命中四级 700Hz+ 频率面互异）。 */
    desperate: function () {
      tone(150, 90, 0.5, 0.3, 'sawtooth');
      tone(96, 64, 0.7, 0.22, 'sine', 0.08);
    },
    /* 击杀高光音：决胜时刻的动机碎片上行（MOTIF 前四音上移八度）——
     * p2 归档的高光运镜面的听觉承接。 */
    killHighlight: function () {
      var seq = [MOTIF[0] * 2, MOTIF[2] * 2, MOTIF[3] * 2, MOTIF[4] * 2];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], seq[i], 0.14, 0.28, 'triangle', i * 0.09);
      }
    },
    move: function () {
      tone(340, 340, 0.03, 0.08, 'square');
    },
    click: function () {
      tone(660, 440, 0.06, 0.18, 'square');
    },
    weaponSwitch: function () {
      tone(420, 640, 0.09, 0.16, 'triangle');
    },
    turnChange: function () {
      tone(300, 450, 0.14, 0.15, 'sine');
    },
    /* 凯旋：动机变奏一次性整条（旧独立四音上行序列移除） */
    victory: function () {
      playVariantOnce(VARIANTS.victory);
    },
    /* 落幕：动机变奏一次性整条（旧独立四音下行序列移除） */
    defeat: function () {
      playVariantOnce(VARIANTS.defeat);
    }
  };

  return api;
})();
