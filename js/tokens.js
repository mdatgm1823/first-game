/* 炮火阵地 · 设计令牌系统「暮光战线 TWILIGHT FRONT」（美术方向单点来源）
 * AG.Tokens：三套世界主题表（与地形主题 id 一一联动：草地→暮色草原 /
 * 荒漠→熔金峡谷 / 雪原→极光冻原），每套含天空渐变 stops、主题天体、
 * ≥3 层视差远山层色与速度因子、主题氛围粒子、UI 强调色与文字三级亮度；
 * 另承载动效节奏（MOTION）与辉光后期（POSTFX）参数令牌、像素世界层
 * （PIXEL：低清缓冲倍率/色板派生/量化纯函数）、HUD 现场节奏（HUD）与
 * 界面可见版本标识（VERSION）。
 * —— 设计语义表（令牌的语法，玩家不用读字就知道什么可以碰、什么在响）——
 * 色彩语义：ui.accent=行动/agency（可交互、正在行动的元素——按钮描边/
 *   行动方标识/量角器弧/蓄力环）；ui.accentGlow=冲击/impact（命中、告急、
 *   强调溢出——辉光/飘字/横幅）；textHi/textMid/textLo=信息层级
 *   （读数/辅助/注脚，亮度严格递减 diag_art_tokens T3 锚定）。
 * 转场语法：径向擦除（MOTION.transWipe）=模式切换身份（开局/回菜单——
 *   从炮口视角拉开新局）；暗场（MOTION.transFade）=面板级切换（play→
 *   gameover 的谦逊过场）。何级变化用何式：跨状态用擦除，态内收束用暗场。
 * 镜头语言：camKill=决胜聚焦（高光事件短窗 zoom）、camPulse=冲击波（幅度
 *   随爆炸 blast 成比例）、camPan=回合呼吸（回合切换注意力引导）——三窗
 *   全部作用于像素世界层（像素运镜语法）。
 * AG.Motion：集中缓动库——全部纯函数曲线，端点值与单调/过冲特征
 * 机械锚定（diag_motion 的面）；动效/转场/运镜一律消费本库曲线，
 * 时间推进一律挂固定步长时钟（渲染只读取状态）。 */
AG.Motion = (function () {
  function clamp01(t) {
    return t < 0 ? 0 : (t > 1 ? 1 : t);
  }
  function linear(t) {
    return clamp01(t);
  }
  function easeOutCubic(t) {
    t = clamp01(t);
    return 1 - Math.pow(1 - t, 3);
  }
  function easeInOutCubic(t) {
    t = clamp01(t);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
  var BACK_C1 = 1.70158;
  var BACK_C3 = BACK_C1 + 1;
  function easeOutBack(t) {
    t = clamp01(t);
    /* 端点精确锚定（浮点和与 1 的 ULP 差会让 f(0) 偏离 0——机械锚要求精确） */
    if (t === 0) return 0;
    if (t === 1) return 1;
    var x = t - 1;
    return 1 + BACK_C3 * x * x * x + BACK_C1 * x * x;
  }
  function easeOutElastic(t) {
    t = clamp01(t);
    if (t === 0 || t === 1) return t;
    var c4 = (2 * Math.PI) / 3;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
  }
  /* 脉冲包络：p∈[0,1] 0→0、峰值 1、→0（冲击波/运镜窗的统一形状） */
  function pulse(p) {
    p = clamp01(p);
    return Math.sin(p * Math.PI);
  }
  /* 颜色线性插值（hex #rrggbb，动效面按钮/边框过渡共用） */
  function mixHex(a, b, t) {
    t = clamp01(t);
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    var r = Math.round(((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * t);
    var g = Math.round(((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * t);
    var bl = Math.round((pa & 255) + ((pb & 255) - (pa & 255)) * t);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1);
  }
  return {
    clamp01: clamp01,
    linear: linear,
    easeOutCubic: easeOutCubic,
    easeInOutCubic: easeInOutCubic,
    easeOutBack: easeOutBack,
    easeOutElastic: easeOutElastic,
    pulse: pulse,
    mixHex: mixHex
  };
})();

AG.Tokens = (function () {
  /* —— 世界主题表（暮色草原 / 熔金峡谷 / 极光冻原） ——
   * 结构约定（diag_art_tokens 机械盘点面）：
   *   sky.stops          天空渐变 stops（[色, 位置] 序列，任意两套序列互异）
   *   celestial          主题天体（月亮/落日；haloColor 即体积光晕面）
   *   stars              星空（null = 该主题无星）
   *   aurora             极光幕（仅极光冻原；null = 该主题无极光）
   *   ridges             ≥3 层视差远山：layer 色与形状参数 + 视差速度因子
   *                      （factor 两两不等——同镜头偏移下三层位移量机械互异）
   *   particles          主题氛围粒子（firefly 萤火 / sand 沙尘 / snow 飘雪）
   *   clouds / fog       云色与氛围雾叠层
   *   ui                 UI 强调色（accent/accentGlow）+ 文字三级亮度
   *                      （textHi > textMid > textLo，亮度差机械锚定） */
  var WORLD_THEMES = [
    {
      id: 'grassland', name: '暮色草原',
      sky: { stops: [['#182342', 0], ['#34395e', 0.42], ['#6e5478', 0.72], ['#c8805f', 1]] },
      celestial: { kind: 'moon', x: 1080, y: 118, r: 34, haloColor: 'rgba(255, 236, 200, ', haloR: 92, bite: true },
      stars: { count: 60, rgb: '220, 230, 255' },
      aurora: null,
      ridges: [
        { color: '#1f2a48', baseY: 470, amp: 42, freq: 0.006, factor: 0.12 },
        { color: '#28345a', baseY: 520, amp: 34, freq: 0.009, factor: 0.30 },
        { color: '#33406b', baseY: 566, amp: 26, freq: 0.014, factor: 0.55 }
      ],
      particles: { kind: 'firefly', count: 26, colors: ['#ffe9a0', '#ffd27d'], size: 2.2 },
      clouds: { color: 'rgba(205, 190, 215, 0.16)' },
      fog: { bottom: 'rgba(110, 84, 120, 0.20)' },
      ui: { accent: '#ffd27d', accentGlow: '#ffb84d', textHi: '#fff7ea', textMid: '#d6e2f5', textLo: '#8a94a8' }
    },
    {
      id: 'desert', name: '熔金峡谷',
      sky: { stops: [['#2b1f3e', 0], ['#6e3b56', 0.35], ['#c85a3f', 0.68], ['#f2b05e', 1]] },
      celestial: { kind: 'sun', x: 980, y: 300, r: 46, haloColor: 'rgba(255, 170, 90, ', haloR: 150, bite: false },
      stars: null,
      aurora: null,
      ridges: [
        { color: '#3a2438', baseY: 500, amp: 64, freq: 0.005, factor: 0.10 },
        { color: '#4b2e3c', baseY: 548, amp: 52, freq: 0.008, factor: 0.28 },
        { color: '#5e3a44', baseY: 596, amp: 40, freq: 0.013, factor: 0.52 }
      ],
      particles: { kind: 'sand', count: 40, colors: ['#e8c98a', '#d4a86a'], size: 1.8 },
      clouds: { color: 'rgba(255, 200, 160, 0.12)' },
      fog: { bottom: 'rgba(242, 176, 94, 0.16)' },
      ui: { accent: '#ffb054', accentGlow: '#ff8a3d', textHi: '#fff3dd', textMid: '#f2ddc0', textLo: '#a08668' }
    },
    {
      id: 'snow', name: '极光冻原',
      sky: { stops: [['#0a1226', 0], ['#14224a', 0.40], ['#1e3a5f', 0.72], ['#3d5a80', 1]] },
      celestial: { kind: 'moon', x: 240, y: 110, r: 28, haloColor: 'rgba(190, 230, 255, ', haloR: 80, bite: true },
      stars: { count: 90, rgb: '200, 225, 255' },
      aurora: { colors: ['rgba(90, 255, 200, ', 'rgba(120, 180, 255, ', 'rgba(180, 120, 255, '], baseY: 140, amp: 56 },
      ridges: [
        { color: '#16233f', baseY: 480, amp: 30, freq: 0.007, factor: 0.14 },
        { color: '#1d2e50', baseY: 528, amp: 24, freq: 0.010, factor: 0.32 },
        { color: '#27395e', baseY: 570, amp: 18, freq: 0.015, factor: 0.58 }
      ],
      particles: { kind: 'snow', count: 60, colors: ['#ffffff', '#dceeff'], size: 2.0 },
      clouds: { color: 'rgba(180, 200, 230, 0.14)' },
      fog: { bottom: 'rgba(80, 130, 180, 0.18)' },
      ui: { accent: '#9fe8ff', accentGlow: '#6fd4ff', textHi: '#f2fbff', textMid: '#cfe2f5', textLo: '#7e93ad' }
    }
  ];

  function byId(id) {
    for (var i = 0; i < WORLD_THEMES.length; i++) {
      if (WORLD_THEMES[i].id === id) return WORLD_THEMES[i];
    }
    return null;
  }
  /* 地形主题 id → 世界主题（同源联动的唯一映射；未知 id 回落首套） */
  function forTheme(themeId) {
    return byId(themeId) || WORLD_THEMES[0];
  }
  function randomId() {
    return WORLD_THEMES[Math.floor(Math.random() * WORLD_THEMES.length)].id;
  }
  /* 世界主题选择与地形主题同源：固定偏好直接联动该 id；random 缺省时
   * 随机选一套（调用方一次选定后同时喂给地形与世界两侧 = 同步随机）。 */
  function pickWorldId(pref) {
    if (pref && byId(pref)) return pref;
    return randomId();
  }

  /* —— 动效节奏令牌（推进全部挂固定步长时钟；数值面机械锚定） —— */
  var MOTION = {
    hoverSpeed: 10,      // hover 渐近速率（1/s）
    pressDecay: 5,       // 按下脉冲衰减速率（1/s）
    titleDur: 1.2,       // 标题入场单字时长
    titleStep: 0.12,     // 标题逐字间隔
    transWipe: 0.5,      // 径向擦除转场时长
    transFade: 0.45,     // 暗场转场时长
    radialOpen: 0.12,    // 触控弧带展开渐入时长（d2 触控一等交互件）
    camKill: { dur: 0.9, zoomAmp: 0.16, focusAmp: 0.004 },  // 击杀聚焦窗
    camPulse: { dur: 0.35, zoomPerBlast: 0.00035 },          // 爆炸冲击波（幅度随 blast）
    camPan: { dur: 0.5, amp: 14 }                            // 回合切换微运镜
  };

  /* —— 辉光后期令牌（diag_postfx 机械锚面） ——
   * tierGlow：命中等级 → bloom 叠加强度（严格递增：kill > direct > near > graze）；
   * weaponGlow：弹种 → bloom 强度下限（两两互异，heavy 弹飞行中溢出最强；
   *   i2 三新弹种 append 同表——新弹种尾迹/弹体同进辉光管线）。 */
  var POSTFX = {
    glowScale: 4,        // glow 缓冲降采样倍率（W/4 × H/4）
    glowBase: 0.34,      // 静态基础 bloom 叠加 alpha
    tierGlow: { none: 0.34, graze: 0.38, near: 0.50, direct: 0.66, kill: 0.85 },
    weaponGlow: {
      standard: 0.50, heavy: 0.90, cluster: 0.70, triple: 0.55, bunker: 0.80,
      bounce: 0.58, gravity: 0.76, build: 0.45
    },
    vignetteOuter: 'rgba(4, 6, 12, 0.42)',
    fogTopFrac: 0.62     // 氛围雾叠层起始高度（画面比例）
  };

  /* —— 限时决斗模式令牌（diag_timed_mode 机械锚面；数值即定义表） ——
   * turnSeconds：每回合行动窗口秒数（参数化，只作用于 timed 模式玩家回合）；
   * warnFrac：告急阈值（剩余窗口比例 <25% 时触发变色+脉冲，每回合至多一次）。 */
  var TIMED = {
    turnSeconds: 15,
    warnFrac: 0.25
  };

  /* —— 像素世界层令牌组（diag_pixel_front 机械锚面） ——
   * scale：低清世界缓冲整数倍降采样（缓冲=W/scale × H/scale，主画布
   *   imageSmoothingEnabled=false 整数倍放大 blit——整数保证无半像素错位）；
   * paletteSize：每主题像素色板尺寸（paletteOf 派生全集大小）；
   * worldLayer / uiLayer：世界/界面两 pass 分层规则——世界元素（地形/单位/
   *   弹丸/粒子/氛围/远山）入低清像素层；文字/面板/菜单/帮助保持全分辨率
   *   暮光精绘（「世界是模型，界面是仪器」，可读性自保：文字不进低清层）；
   * outline：像素描边策略——量化使同色块邻接自然成块缘，块缘暗部由色板
   *   暗变体段（paletteOf 扩展段）承担，不引入色板外描边色。
   * paletteOf(theme)：暮光调色板派生确定性纯函数——色板 = 该主题令牌色
   *   （sky.stops 序 / ridges 层色序 / particles 色序 / ui 五色）按固定
   *   顺序的种子段 + 种子暗变体扩展段至 paletteSize（无随机、同主题同色板）；
   * quantizeRgb(r,g,b,palette)：世界层色彩量化纯函数——欧氏最近色板色，
   *   同距取索引小者（确定性 tie-break）。 */
  function hexToRgb(hex) {
    var p = parseInt(hex.slice(1), 16);
    return [(p >> 16) & 255, (p >> 8) & 255, p & 255];
  }
  var PIXEL = {
    scale: 4,
    paletteSize: 24,
    worldLayer: 'pixel',
    uiLayer: 'screen',
    outline: 'palette-dark-segment'
  };
  function paletteOf(theme) {
    var seeds = [];
    var i;
    for (i = 0; i < theme.sky.stops.length; i++) seeds.push(theme.sky.stops[i][0]);
    for (i = 0; i < theme.ridges.length; i++) seeds.push(theme.ridges[i].color);
    for (i = 0; i < theme.particles.colors.length; i++) seeds.push(theme.particles.colors[i]);
    seeds.push(theme.ui.accent, theme.ui.accentGlow, theme.ui.textHi, theme.ui.textMid, theme.ui.textLo);
    var pal = [];
    for (i = 0; i < seeds.length; i++) pal.push(hexToRgb(seeds[i]));
    var k = 0;
    while (pal.length < PIXEL.paletteSize) {
      var s = hexToRgb(seeds[k % seeds.length]);
      pal.push([Math.round(s[0] * 0.45), Math.round(s[1] * 0.45), Math.round(s[2] * 0.45)]);
      k++;
    }
    return pal;
  }
  function quantizeRgb(r, g, b, palette) {
    var best = 0, bd = Infinity;
    for (var i = 0; i < palette.length; i++) {
      var dr = r - palette[i][0], dg = g - palette[i][1], db = b - palette[i][2];
      var d = dr * dr + dg * dg + db * db;
      if (d < bd) { bd = d; best = i; }
    }
    return palette[best];
  }

  /* —— HUD 现场节奏令牌（拟真现场 HUD 生命周期；MOTION 同表纪律：数值面
   * 机械锚定、推进挂固定步长时钟逻辑步、渲染只读取） ——
   * hudFadeIn：现场元素淡入时长；hudHold：驻留窗时长（径向轮 1.2s 驻留
   *   取自设计档案 V-B）；hudFadeOut：淡出时长。生命周期总窗 =
   *   fadeIn + hold + fadeOut（量角器/径向轮统一形状）。 */
  var HUD = {
    hudFadeIn: 0.15,
    hudHold: 1.2,
    hudFadeOut: 0.4
  };

  /* —— 界面可见版本标识（单一事实源；diag_pixel_front 版本盘点面） ——
   * semver：界面可见版本号（主菜单页脚与游戏内帮助底部经 versionLabel()
   * 消费——渲染面禁字面量重复，双源漂移防线=本表唯一修改点）。
   * bump 纪律：major 对齐编排代际（first-game-artillery-7 → 7.x），同系列
   * 每个开发迭代交付 minor +1（d1 → 7.1.0；d2 交付时 → 7.2.0）；patch
   * 保留给迭代内修复热调。〔d1 按 bump 纪律对齐代际：旧值 5.2.0/
   * artillery-5 停留在 artillery-5 代际，随本迭代改齐。〕 */
  var VERSION = { semver: '7.3.0', series: 'artillery-7', iteration: 'da' };
  function versionLabel() {
    return 'v' + VERSION.semver + ' · ' + VERSION.series;
  }

  return {
    WORLD_THEMES: WORLD_THEMES,
    MOTION: MOTION,
    POSTFX: POSTFX,
    TIMED: TIMED,
    PIXEL: PIXEL,
    HUD: HUD,
    VERSION: VERSION,
    versionLabel: versionLabel,
    paletteOf: paletteOf,
    quantizeRgb: quantizeRgb,
    byId: byId,
    forTheme: forTheme,
    randomId: randomId,
    pickWorldId: pickWorldId
  };
})();
